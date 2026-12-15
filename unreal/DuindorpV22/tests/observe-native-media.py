#!/usr/bin/env python3
"""Bounded private read-only comparison of native and JPEG frame clocks."""
import argparse
import json
import os
import pathlib
import stat
import time

from private_native_targets import BUILD, ORIGIN, native_target


def owned(path, maximum=65536):
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o777 != 0o600 or info.st_nlink != 1 or info.st_size > maximum or info.st_size < 1:
        raise ValueError('Unsafe private media metadata')
    return json.loads(path.read_bytes())


def directory(path):
    info = path.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o777 != 0o700:
        raise ValueError('Unsafe private media directory')


def sample(runtime, config, now):
    raw = owned(runtime / 'capture/frame.json')
    jpeg = owned(runtime / 'capture-jpeg/frame.json')
    metrics = owned(runtime / 'capture-jpeg/metrics.json')
    for frame in [raw, jpeg]:
        if frame.get('gameId') != config['gameId'] or frame.get('engineId') != config['engineId'] or frame.get('generation') != config['generation'] or frame.get('environment') != ORIGIN or frame.get('nativeBuildSha256') != BUILD or frame.get('audio') is not False or frame.get('width') != 1280 or frame.get('height') != 720 or not isinstance(frame.get('capturedAt'), int) or not 0 <= now - frame['capturedAt'] <= 1000 or frame.get('expiresAt', 0) <= now:
            raise ValueError('Stale or differently bound native media')
    if raw['captureId'] != jpeg['captureId'] or raw['epoch'] != jpeg['epoch'] or jpeg.get('encoding') != 'jpeg' or jpeg.get('jpegQuality') not in [65, 75, 85] or metrics.get('captureId') != raw['captureId'] or metrics.get('nativeBuildSha256') != BUILD or metrics.get('gameId') != config['gameId'] or metrics.get('engineId') != config['engineId'] or metrics.get('generation') != config['generation'] or not 0 <= now - metrics['at'] <= 2500:
        raise ValueError('Incoherent native media clocks')
    fields = ['captureId', 'sequence', 'capturedAt', 'epoch', 'appliedVersion', 'droppedFrames']
    return {'version': 1, 'capturedAt': now, 'gameId': config['gameId'], 'engineId': config['engineId'], 'generation': config['generation'], 'nativeBuildSha256': BUILD,
            'raw': {key: raw.get(key) for key in fields}, 'jpeg': {key: jpeg.get(key) for key in fields + ['encodedAt', 'bytes', 'jpegQuality', 'compressorDroppedFrames', 'transportSequence']},
            'metrics': {key: metrics.get(key) for key in ['startedAt', 'at', 'encodedFrames', 'compressorDroppedFrames', 'metadataReadRetries', 'invalidSourcePolls', 'encodeMs', 'jpegBytesMean']}, 'audio': False, 'network': False, 'ipcWrites': False, 'programmeReceived': False}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--runtime', required=True)
    parser.add_argument('--seconds', required=True, type=int)
    args = parser.parse_args()
    runtime = pathlib.Path(args.runtime)
    target = native_target(runtime)
    if os.getuid() != 1000 or not 1 <= args.seconds <= 7200:
        raise ValueError('Invalid private media observation duration or owner')
    for path in [runtime, runtime / 'private', runtime / 'capture', runtime / 'capture-jpeg']:
        directory(path)
    config = owned(runtime / 'private/generic-receipt.json')
    if config['gameId'] != target['gameId'] or config['nativeBuildSha256'] != BUILD or config['origin'] != ORIGIN or config['nativeDirectory'] != str(runtime / 'ipc'):
        raise ValueError('Invalid private media fixture binding')
    output = runtime / 'native-media-observer'
    output.mkdir(mode=0o700, exist_ok=True)
    directory(output)
    destination = output / ('events-' + str(time.time_ns()) + '.jsonl')
    fd = os.open(destination, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    expires = min(config['expiresAt'], int(time.time() * 1000) + args.seconds * 1000)
    count = rejected = 0
    with os.fdopen(fd, 'w', buffering=1) as stream:
        while int(time.time() * 1000) < expires and stream.tell() < 8 * 1024 * 1024:
            try:
                event = sample(runtime, config, int(time.time() * 1000))
                stream.write(json.dumps(event, separators=(',', ':')) + '\n')
                count += 1
            except (OSError, ValueError, KeyError, TypeError):
                rejected += 1
            time.sleep(1)
    print(json.dumps({'completed': True, 'events': count, 'rejectedPolls': rejected, 'destination': str(destination), 'network': False, 'ipcWrites': False}), flush=True)


if __name__ == '__main__':
    main()
