#!/usr/bin/env python3
"""Offline-only bounded JPEG component comparison on the same native raw ring.

No programme/session token, network, audio or game writes. This deliberately
cannot target the staging runtime; use the separately guarded real helper there.
"""
import argparse
import hashlib
import importlib.util
import io
import json
import os
import pathlib
import statistics
import time

from PIL import Image

_spec = importlib.util.spec_from_file_location('v51_nvenc_checks', pathlib.Path(__file__).with_name('video-nvenc-capture.py'))
_checks = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_checks)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture', required=True)
    parser.add_argument('--expected', required=True)
    parser.add_argument('--output', required=True)
    parser.add_argument('--seconds', required=True, type=int)
    args = parser.parse_args()
    root = pathlib.Path(args.capture)
    out = pathlib.Path(args.output)
    _checks.require(os.getuid() == 1000 and root.resolve() == root and root.name == 'capture' and root.parent.name.startswith('vlampie-v51-video-'), 'Only an owned local diagnostic is supported')
    _checks.require(1 <= args.seconds <= 300 and out.resolve() == out and not out.exists(), 'A fresh bounded private component output is required')
    expected = json.loads(_checks.read_private(pathlib.Path(args.expected), 65536))
    os.umask(0o077)
    out.mkdir(mode=0o700)
    source_id = None
    last = 0
    times = []
    counters = {'readFrames': 0, 'encodedFrames': 0, 'sourceSequenceSkipped': 0, 'snapshotRaces': 0, 'invalidPolls': 0, 'jpegBytes': 0}
    start = time.monotonic()
    with (out / 'submitted-source-frames.jsonl').open('x') as records:
        while time.monotonic() - start < args.seconds:
            try:
                before = _checks.read_private(root / 'frame.json', 65536)
                meta = _checks.validate(json.loads(before), expected, int(time.time() * 1000))
                if meta['sequence'] == last:
                    time.sleep(.002)
                    continue
                _checks.require((source_id is None or meta['captureId'] == source_id) and meta['sequence'] > last, 'Native capture changed')
                raw = _checks.read_private(root / meta['file'], 1280 * 720 * 4)
                if len(raw) != 1280 * 720 * 4 or _checks.read_private(root / 'frame.json', 65536) != before:
                    counters['snapshotRaces'] += 1
                    continue
                counters['sourceSequenceSkipped'] += max(0, meta['sequence'] - last - 1) if last else 0
                source_id, last = meta['captureId'], meta['sequence']
                counters['readFrames'] += 1
                began = int(time.time() * 1000)
                encoded = io.BytesIO()
                Image.frombytes('RGBA', (1280, 720), raw, 'raw', 'BGRA').convert('RGB').save(encoded, 'JPEG', quality=85, optimize=False)
                data = encoded.getvalue()
                ended = int(time.time() * 1000)
                times.append(ended - began)
                counters['encodedFrames'] += 1
                counters['jpegBytes'] += len(data)
                records.write(json.dumps({'sequence': last, 'captureId': source_id, 'capturedAt': meta['capturedAt'], 'encoderWriteStartedAt': began, 'encoderWriteCompletedAt': ended, 'jpegBytes': len(data)}) + '\n')
                if counters['encodedFrames'] % 30 == 1:
                    (out / 'latest.jpg').write_bytes(data)
            except (OSError, ValueError, KeyError):
                counters['invalidPolls'] += 1
                time.sleep(.005)
    elapsed = time.monotonic() - start
    result = {'version': 1, 'profile': '720p-jpeg-85', 'measurementSeconds': elapsed, 'counters': counters,
              'encoderMs': {'mean': statistics.mean(times) if times else None, 'p95': sorted(times)[int((len(times) - 1) * .95)] if times else None},
              'meanComponentMbitPerSecond': counters['jpegBytes'] * 8 / elapsed / 1000000, 'network': False, 'audio': False,
              'officialServerResult': False, 'receiverMeasured': False, 'nativeBinding': expected,
              'sourceJournalSha256': hashlib.sha256((out / 'submitted-source-frames.jsonl').read_bytes()).hexdigest()}
    (out / 'encoder-result.json').write_text(json.dumps(result, indent=2))
    print(json.dumps({key: value for key, value in result.items() if key != 'nativeBinding'}))


if __name__ == '__main__':
    main()
