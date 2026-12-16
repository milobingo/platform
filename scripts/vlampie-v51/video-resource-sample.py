#!/usr/bin/env python3
"""Read-only process/GPU sampler for an existing owned offline V5.1 renderer.

GPU counters cover the whole shared GPU and are explicitly labelled as such.
This never starts/stops a renderer and never calls a game/provider API.
"""
import argparse
import json
import os
import pathlib
import subprocess
import time


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime', required=True)
    args = parser.parse_args()
    root = pathlib.Path(args.runtime)
    if os.getuid() != 1000 or root.resolve() != root or root.parent != pathlib.Path('/tmp') or not root.name.startswith('vlampie-v51-video-') or root.stat().st_uid != 1000:
        raise ValueError('Only the existing owned offline runtime is supported')
    pid = json.loads((root / 'intent.json').read_text())['pid']
    process = pathlib.Path('/proc') / str(pid)
    if process.stat().st_uid != 1000 or b'-VlampiePlatformV5' not in (process / 'cmdline').read_bytes().split(b'\0'):
        raise ValueError('The actual native process differs')
    os.umask(0o077)
    previous = None
    deadline = time.monotonic() + 1200
    with (root / 'resource-observations.jsonl').open('x') as out:
        while process.exists() and time.monotonic() < deadline:
            began = time.monotonic()
            try:
                fields = (process / 'stat').read_text().rsplit(') ', 1)[1].split()
                cpu = (int(fields[11]) + int(fields[12])) / os.sysconf('SC_CLK_TCK')
                memory = next(int(line.split()[1]) * 1024 for line in (process / 'status').read_text().splitlines() if line.startswith('VmRSS:'))
                frame = json.loads((root / 'capture/frame.json').read_text())
                row = {'version': 1, 'at': int(time.time() * 1000), 'pid': pid, 'sourceSequence': frame['sequence'],
                       'sourceCapturedAt': frame['capturedAt'], 'rssBytes': memory,
                       'cpuCores': (cpu - previous[1]) / (began - previous[0]) if previous else None,
                       'gpuCountersScope': 'whole-shared-gpu', 'gpu': None}
                previous = (began, cpu)
                gpu = subprocess.run(['nvidia-smi', '--query-gpu=memory.used,memory.total,utilization.gpu,utilization.encoder,utilization.decoder', '--format=csv,noheader,nounits'], capture_output=True, text=True, timeout=2)
                if gpu.returncode == 0:
                    values = gpu.stdout.strip().split(',')
                    row['gpu'] = dict(zip(['memoryUsedMiB', 'memoryTotalMiB', 'utilizationPercent', 'encoderPercent', 'decoderPercent'], [int(v.strip()) for v in values]))
                out.write(json.dumps(row, separators=(',', ':')) + '\n')
                out.flush()
            except (FileNotFoundError, ProcessLookupError, json.JSONDecodeError, StopIteration, subprocess.TimeoutExpired):
                pass
            time.sleep(max(.1, 2 - (time.monotonic() - began)))


if __name__ == '__main__':
    main()
