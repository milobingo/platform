#!/usr/bin/env python3
"""Private bounded GPU video candidate, raw ring -> latest-frame worker -> NVENC.

No network, audio, producer or game writes. Every submitted frame retains the
actual source sequence/time in JSONL. Encoder metadata never proves cadence.
Use alongside a bound private native diagnostic; programme publishing remains
an explicit action of the existing authorised owner.
"""
import argparse
import hashlib
import json
import os
import pathlib
import queue
import signal
import stat
import subprocess
import threading
import time


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read_private(path, maximum):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        s = os.fstat(fd)
        require(stat.S_ISREG(s.st_mode) and s.st_nlink == 1 and s.st_uid == os.getuid() and s.st_mode & 0o777 == 0o600 and s.st_size <= maximum, 'A private owned regular file is required')
        return os.read(fd, maximum + 1)
    finally:
        os.close(fd)


def validate(meta, expected, now):
    require(meta.get('role', 'programme') == 'programme' and meta.get('audio') is False, 'Programme-only silent input required')
    require(all(meta.get(k) == expected[k] for k in ['gameId', 'engineId', 'generation', 'environment', 'nativeBuildSha256']), 'Native source binding differs')
    require(meta.get('width') == 1280 and meta.get('height') == 720 and meta.get('pixelFormat') == 'BGRA8', '720p BGRA capture required')
    require(type(meta.get('sequence')) is int and meta['sequence'] > 0 and meta.get('slot') == meta['sequence'] % 3 and meta.get('file') == 'frame-' + str(meta['slot']) + '.bgra', 'Raw ring slot differs')
    require(0 <= now - meta.get('capturedAt', 0) <= 250 and now < meta.get('expiresAt', 0), 'Source is not fresh')
    return meta


def offer_latest(pending, item):
    """Never wait for an encoder. Drop only the queued old frame, not in-flight."""
    dropped = 0
    try:
        pending.put_nowait(item)
    except queue.Full:
        try:
            pending.get_nowait()
            dropped = 1
        except queue.Empty:
            pass
        try:
            pending.put_nowait(item)
        except queue.Full:
            dropped += 1
    return dropped


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--capture', required=True)
    p.add_argument('--expected', required=True)
    p.add_argument('--output', required=True)
    p.add_argument('--seconds', required=True, type=int)
    a = p.parse_args()
    require(1 <= a.seconds <= 7200, 'Bound the capture duration')
    capture = pathlib.Path(a.capture)
    output = pathlib.Path(a.output)
    require(capture.is_absolute() and capture.resolve() == capture and capture.parent.name.startswith('vlampie-v51-') and capture.name == 'capture', 'Only a V5.1 private capture directory is accepted')
    expected = json.loads(read_private(pathlib.Path(a.expected), 65536))
    require(output.is_absolute() and output.resolve() == output and not output.exists(), 'A fresh private output directory is required')
    os.umask(0o077)
    output.mkdir(mode=0o700)
    stop = threading.Event()
    for sig in [signal.SIGTERM, signal.SIGINT]:
        signal.signal(sig, lambda *_: stop.set())
    pending = queue.Queue(maxsize=1)
    counters = {'readFrames': 0, 'submittedFrames': 0, 'queuedFramesDropped': 0, 'sourceSequenceSkipped': 0, 'snapshotRaces': 0, 'invalidPolls': 0}
    errors = []
    args = ['ffmpeg', '-hide_banner', '-nostdin', '-loglevel', 'warning', '-f', 'rawvideo', '-pixel_format', 'bgra', '-video_size', '1280x720', '-framerate', '30', '-use_wallclock_as_timestamps', '1', '-i', 'pipe:0',
            '-an', '-c:v', 'h264_nvenc', '-preset', 'p4', '-tune', 'ull', '-rc', 'cbr', '-b:v', '3500k', '-maxrate', '3500k', '-bufsize', '350k', '-g', '30', '-bf', '0',
            '-fps_mode', 'passthrough', '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-f', 'mp4', str(output / 'video-candidate.mp4')]
    log = open(output / 'encoder.log', 'xb')
    proc = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=log)
    records = open(output / 'submitted-source-frames.jsonl', 'x')
    def encode():
        try:
            while not stop.is_set() or not pending.empty():
                try:
                    meta, raw, read_at = pending.get(timeout=.1)
                except queue.Empty:
                    continue
                if int(time.time() * 1000) - meta['capturedAt'] > 250:
                    counters['queuedFramesDropped'] += 1
                    continue
                began = int(time.time() * 1000)
                proc.stdin.write(raw)
                proc.stdin.flush()
                counters['submittedFrames'] += 1
                records.write(json.dumps({'sequence': meta['sequence'], 'captureId': meta['captureId'], 'capturedAt': meta['capturedAt'], 'sourceWrittenAt': meta['writtenAt'], 'readAt': read_at, 'encoderWriteStartedAt': began, 'encoderWriteCompletedAt': int(time.time() * 1000)}) + '\n')
                records.flush()
        except BaseException as error:
            errors.append(str(error))
            stop.set()
    worker = threading.Thread(target=encode)
    worker.start()
    started = time.monotonic()
    seen = None
    capture_id = None
    try:
        while not stop.is_set() and time.monotonic() - started < a.seconds:
            try:
                before = read_private(capture / 'frame.json', 65536)
                meta = validate(json.loads(before), expected, int(time.time() * 1000))
                if meta['sequence'] == seen:
                    time.sleep(.002)
                    continue
                require(capture_id is None or meta['captureId'] == capture_id, 'Capture process changed; a new explicit run is required')
                require(seen is None or meta['sequence'] > seen, 'Native sequence went backwards')
                raw = read_private(capture / meta['file'], 1280 * 720 * 4)
                if len(raw) != 1280 * 720 * 4 or read_private(capture / 'frame.json', 65536) != before:
                    counters['snapshotRaces'] += 1
                    continue
                counters['sourceSequenceSkipped'] += max(0, meta['sequence'] - seen - 1) if seen else 0
                capture_id, seen = meta['captureId'], meta['sequence']
                counters['readFrames'] += 1
                counters['queuedFramesDropped'] += offer_latest(pending, (meta, raw, int(time.time() * 1000)))
            except (OSError, ValueError, KeyError):
                counters['invalidPolls'] += 1
                time.sleep(.005)
        stop.set()
    finally:
        worker.join(timeout=10)
        if worker.is_alive():
            proc.terminate()
            worker.join(timeout=5)
            errors.append('Encoder worker exceeded shutdown budget')
        if proc.stdin:
            proc.stdin.close()
        try:
            proc.wait(timeout=15)
        except subprocess.TimeoutExpired:
            proc.terminate()
            proc.wait(timeout=10)
        records.close()
        log.close()
        result = {'version': 1, 'profile': '720p30-h264-nvenc-3.5Mbit', 'measurementSeconds': time.monotonic() - started, 'counters': counters, 'encoderExitCode': proc.returncode,
                  'errors': errors, 'network': False, 'audio': False, 'officialServerResult': False, 'receiverMeasured': False, 'encoderTimestamps': 'wallclock-input-passthrough-no-duplicate-frames', 'nativeBinding': expected,
                  'videoSha256': hashlib.sha256((output / 'video-candidate.mp4').read_bytes()).hexdigest()}
        with open(output / 'encoder-result.json', 'x') as stream:
            json.dump(result, stream, indent=2)
        print(json.dumps({key: value for key, value in result.items() if key != 'nativeBinding'}))


if __name__ == '__main__':
    main()
