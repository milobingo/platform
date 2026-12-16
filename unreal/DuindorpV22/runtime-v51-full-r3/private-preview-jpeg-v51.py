#!/usr/bin/env python3
"""Bounded private raw→JPEG transport. No network, audio, game or native writes."""
import argparse
import collections
import fcntl
import hashlib
import io
import json
import os
import pathlib
import re
import signal
import stat
import statistics
import time
import uuid
from PIL import Image, features
from private_native_targets_v51 import native_target_v51 as native_target, BUILD

ORIGIN = 'https://milo-staging.dgwebservices.nl'



def owned(path, directory=False):
    info = path.lstat()
    if path.is_symlink() or info.st_uid != os.getuid() or info.st_mode & 0o777 != (0o700 if directory else 0o600):
        raise ValueError('Private transport ownership differs')
    if directory and (not path.is_dir() or path.resolve() != path):
        raise ValueError('Private transport directory differs')
    if not directory and (not path.is_file() or info.st_nlink != 1):
        raise ValueError('Private transport file differs')


def read_owned(path, maximum):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o777 != 0o600 or info.st_nlink != 1 or info.st_size > maximum:
            raise ValueError('Private transport file differs')
        with os.fdopen(fd, 'rb', closefd=False) as stream:
            return stream.read(maximum + 1)
    finally:
        os.close(fd)


def atomic(path, data):
    temp = path.with_name(path.name + '.' + uuid.uuid4().hex + '.tmp')
    fd = os.open(temp, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(data)
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime', required=True)
    parser.add_argument('--quality', type=int, choices=[65, 75, 85], default=75)
    parser.add_argument('--fps', type=int, default=8)
    args = parser.parse_args()
    root = pathlib.Path(args.runtime)
    target = native_target(root)
    GAME = target['gameId']
    if args.quality not in [65, 75, 85] or not 1 <= args.fps <= 8:
        raise ValueError('Only the bounded protected staging transport is allowed')
    owned(root, directory=True)
    source = root / 'preview-capture'
    owned(source, directory=True)
    expected = json.loads(read_owned(root / 'private/session-metadata.json', 65536))
    if expected.get('gameId') != GAME or expected.get('origin') != ORIGIN or expected.get('nativeBuildSha256') != BUILD or expected.get('fixtureMarker', expected.get('marker')) != target['marker'] or expected.get('ownerId') != target['ownerId']:
        raise ValueError('Wrong protected staging transport')
    destination = root / 'preview-jpeg'
    destination.mkdir(mode=0o700, exist_ok=True)
    owned(destination, directory=True)
    lock_fd = os.open(destination / '.jpeg-helper.lock', os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    fcntl.flock(lock_fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    stop = False
    def finish(_signal, _frame):
        nonlocal stop
        stop = True
    signal.signal(signal.SIGTERM, finish)
    signal.signal(signal.SIGINT, finish)
    encoded = 0
    skipped = 0
    retries = 0
    invalid = 0
    last_sequence = 0
    capture_id = None
    retired = set()
    last_identity = None
    next_frame = time.monotonic()
    last_metrics = 0
    encode_times = collections.deque(maxlen=1024)
    sizes = collections.deque(maxlen=1024)
    started_at = int(time.time() * 1000)
    print(json.dumps({'started': True, 'mode': 'private-preview-jpeg-only', 'quality': args.quality,
                      'maxFps': args.fps, 'pillowVersion': Image.__version__,
                      'libjpegTurbo': features.check_feature('libjpeg_turbo'), 'network': False, 'audio': False}), flush=True)
    while not stop and int(time.time() * 1000) < expected['expiresAt']:
        now_monotonic = time.monotonic()
        if now_monotonic < next_frame:
            time.sleep(min(.005, next_frame - now_monotonic))
            continue
        try:
            before = read_owned(source / 'frame.json', 65536)
            meta = json.loads(before)
            identity = (meta['captureId'], meta['sequence'])
            if identity == last_identity:
                time.sleep(.002)
                continue
            now = int(time.time() * 1000)
            if not all(meta.get(key) == expected[key] for key in ['gameId', 'engineId', 'generation', 'nativeBuildSha256']):
                raise ValueError('Wrong capture binding')
            if meta.get('role') != 'preview' or meta.get('independentCamera') is not True or meta.get('environment') != ORIGIN or meta.get('pixelFormat') not in ['BGRA8', 'RGBA8'] or meta.get('width') != 640 or meta.get('height') != 360 or meta.get('audio') is not False or meta.get('expiresAt', 0) <= now or not 0 <= now - meta.get('capturedAt', 0) <= 250 or not re.fullmatch(r'frame-[012]\.(bgra|rgba)', meta.get('file', '')) or meta.get('slot') != meta['sequence'] % 3:
                raise ValueError('Stale or incompatible capture')
            receipt = json.loads(read_owned(pathlib.Path(target['nativeDirectory']) / 'response-v5.json', 65536))
            if receipt.get('previewState', {}).get('captureId') != meta['captureId'] or receipt.get('previewState', {}).get('available') is not True or receipt.get('status') != 'applied' or not all(receipt.get(key) == expected[key] for key in ['gameId', 'engineId', 'generation', 'nativeBuildSha256']):
                raise ValueError('Capture has no matching applied native receipt')
            raw = read_owned(source / meta['file'], 640 * 360 * 4)
            if len(raw) != 640 * 360 * 4 or read_owned(source / 'frame.json', 65536) != before:
                retries += 1
                continue
            if capture_id != meta['captureId']:
                if meta['captureId'] in retired:
                    raise ValueError('Refusing an old capture process')
                if capture_id:
                    retired.add(capture_id)
                capture_id = meta['captureId']
                last_sequence = 0
            if last_sequence and meta['sequence'] <= last_sequence:
                raise ValueError('Non-monotonic capture sequence')
            began = time.monotonic()
            image = Image.frombytes('RGBA', (640, 360), raw, 'raw', 'BGRA' if meta['pixelFormat'] == 'BGRA8' else 'RGBA').convert('RGB')
            buffer = io.BytesIO()
            image.save(buffer, 'JPEG', quality=args.quality, subsampling=2, optimize=False)
            jpeg = buffer.getvalue()
            encoded_at = int(time.time() * 1000)
            if encoded_at - meta['capturedAt'] > 250 or meta['expiresAt'] <= encoded_at:
                invalid += 1
                continue
            skipped += max(0, meta['sequence'] - last_sequence - 1) if last_sequence else 0
            last_sequence = meta['sequence']
            last_identity = identity
            filename = 'frame-' + str(meta['sequence'] % 3) + '.jpg'
            output = {**meta, 'file': filename, 'rawFile': meta['file'], 'encoding': 'jpeg', 'mediaType': 'image/jpeg',
                      'jpegQuality': args.quality, 'bytes': len(jpeg), 'encodedAt': encoded_at,
                      'camera': receipt.get('previewState', {}).get('camera'), 'rawMetadataSha256': hashlib.sha256(before).hexdigest(),
                      'compressorDroppedFrames': skipped, 'transportSequence': encoded + 1}
            atomic(destination / filename, jpeg)
            atomic(destination / 'frame.json', json.dumps(output, separators=(',', ':')).encode())
            encoded += 1
            encode_times.append((time.monotonic() - began) * 1000)
            sizes.append(len(jpeg))
            # Include source reads in the frame period. Starting the throttle
            # after raw IO would add that IO cost to every 33ms interval.
            next_frame = max(next_frame + 1 / args.fps, time.monotonic())
            if now_monotonic - last_metrics >= 1:
                ordered = sorted(encode_times)
                metrics = {'version': 1, 'startedAt': started_at, 'at': encoded_at, 'maxFps': args.fps,
                           'encodedFrames': encoded, 'compressorDroppedFrames': skipped,
                           'metadataReadRetries': retries, 'invalidSourcePolls': invalid,
                           'encodeMs': {'p50': statistics.median(ordered), 'p95': ordered[int((len(ordered) - 1) * .95)], 'max': max(ordered)},
                           'jpegBytesMean': statistics.mean(sizes), 'captureId': capture_id, 'sourceSequence': last_sequence,
                           'gameId': GAME, 'engineId': expected['engineId'], 'generation': expected['generation'],
                           'nativeBuildSha256': BUILD, 'network': False, 'audio': False}
                atomic(destination / 'metrics.json', json.dumps(metrics, separators=(',', ':')).encode())
                last_metrics = now_monotonic
        except (OSError, ValueError, KeyError):
            invalid += 1
            time.sleep(.01)
    os.close(lock_fd)
    print(json.dumps({'stopped': True, 'encodedFrames': encoded, 'audio': False, 'gameStateChanged': False}), flush=True)


if __name__ == '__main__':
    main()
