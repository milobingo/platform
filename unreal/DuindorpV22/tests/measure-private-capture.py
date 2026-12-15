#!/usr/bin/env python3
"""Read-only bounded cadence measurement; this is not programme/decoder proof."""
import argparse
import json
import os
import pathlib
import statistics
import time
from private_native_targets import native_target

ORIGIN = 'https://milo-staging.dgwebservices.nl'
BUILD = 'a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0'


def owned(path, directory=False):
    info = path.lstat()
    if path.is_symlink() or info.st_uid != os.getuid() or info.st_mode & 0o777 != (0o700 if directory else 0o600):
        raise ValueError('Private capture path differs')
    if directory and (not path.is_dir() or path.resolve() != path):
        raise ValueError('Private capture directory differs')
    if not directory and (not path.is_file() or info.st_nlink != 1 or info.st_size > 65536):
        raise ValueError('Private capture file differs')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime', required=True)
    parser.add_argument('--seconds', type=int, default=120)
    parser.add_argument('--warmup', type=int, default=30)
    parser.add_argument('--output', required=True, help='New JSON filename within the private runtime')
    args = parser.parse_args()
    root = pathlib.Path(args.runtime)
    target = native_target(root)
    GAME = target['gameId']
    owned(root, directory=True)
    if not 30 <= args.seconds <= 600 or not 0 <= args.warmup <= 60 or pathlib.Path(args.output).name != args.output or not args.output.endswith('.json'):
        raise ValueError('Bounded capture measurement required')
    output = root / args.output
    if output.exists() or output.is_symlink():
        raise ValueError('Refusing to overwrite previous capture evidence')
    meta_path = root / 'private/session-metadata.json'
    owned(meta_path)
    expected = json.loads(meta_path.read_text())
    if expected.get('gameId') != GAME or expected.get('origin') != ORIGIN or expected.get('nativeBuildSha256') != BUILD:
        raise ValueError('Wrong private staging binding')
    for path in [root / 'ipc', root / 'capture']:
        owned(path, directory=True)
    seen = {}
    invalid_warmup = 0
    invalid_measurement = 0
    capture_id = None
    started = time.monotonic()
    measurement_start = started + args.warmup
    until = measurement_start + args.seconds
    while time.monotonic() < until:
        at = time.monotonic()
        try:
            path = root / 'capture/frame.json'
            owned(path)
            frame = json.loads(path.read_text())
            now = int(time.time() * 1000)
            if not all(frame.get(key) == expected[key] for key in ['gameId', 'engineId', 'generation', 'nativeBuildSha256']):
                raise ValueError('Capture binding mismatch')
            if frame.get('environment') != ORIGIN or frame.get('pixelFormat') != 'BGRA8' or frame.get('width') != 1280 or frame.get('height') != 720 or frame.get('audio') is not False or frame.get('expiresAt', 0) <= now or expected['expiresAt'] <= now or not 0 <= now - frame.get('capturedAt', 0) <= 250:
                raise ValueError('Capture is not fresh and valid')
            if capture_id is None:
                capture_id = frame['captureId']
            if capture_id != frame['captureId']:
                raise RuntimeError('Native process restarted during measurement; no continuous qualification')
            if at >= measurement_start:
                seen[frame['sequence']] = frame
        except (OSError, ValueError, KeyError):
            if at < measurement_start:
                invalid_warmup += 1
            else:
                invalid_measurement += 1
        time.sleep(.005)
    frames = sorted(seen.values(), key=lambda item: item['sequence'])
    if len(frames) < 2:
        raise RuntimeError('No sustained native capture was observed')
    first, last = frames[0], frames[-1]
    seconds = (last['capturedAt'] - first['capturedAt']) / 1000
    if seconds < args.seconds - 1:
        raise RuntimeError('The active window was incomplete; no continuous qualification')
    intervals = sorted(frames[index]['capturedAt'] - frames[index - 1]['capturedAt'] for index in range(1, len(frames)))
    def quantile(p):
        return intervals[min(len(intervals) - 1, int((len(intervals) - 1) * p))]
    proof = {'version': 1, 'scope': 'actual protected staging fixture; native GPU capture only', 'programmeConfirmed': False,
             'gameId': GAME, 'engineId': expected['engineId'], 'generation': expected['generation'], 'nativeBuildSha256': BUILD,
             'warmupSeconds': args.warmup, 'measurementSeconds': seconds, 'uniqueCompletedFramesObserved': len(frames),
             'observedCompletedFpsLowerBound': (len(frames) - 1) / seconds,
             'enqueuedSequenceFps': (last['sequence'] - first['sequence']) / seconds,
             'droppedFramesDelta': last['droppedFrames'] - first['droppedFrames'],
             'intervalMs': {'p50': statistics.median(intervals), 'p95': quantile(.95), 'max': max(intervals)},
             'invalidWarmupPolls': invalid_warmup, 'invalidMeasurementPolls': invalid_measurement,
             'epochsObserved': sorted(set(item['epoch'] for item in frames)), 'first': first, 'last': last}
    with output.open('x') as stream:
        os.chmod(output, 0o600)
        json.dump(proof, stream, indent=2)
    print(json.dumps({'completed': True, 'output': str(output), 'measurementSeconds': seconds,
                      'observedCompletedFpsLowerBound': proof['observedCompletedFpsLowerBound'],
                      'programmeConfirmed': False, 'gameStateChanged': False}))


if __name__ == '__main__':
    main()
