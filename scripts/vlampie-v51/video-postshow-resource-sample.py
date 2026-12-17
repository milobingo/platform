#!/usr/bin/env python3
"""Read-only startup and render counters for the exact B5 cold/warm pair."""
import argparse
import hashlib
import json
import os
import pathlib
import subprocess
import time

PREFIX = '/tmp/vlampie-v51-video-B5-original-A-queue32-'
RUNTIMES = {PREFIX + name + '-grand-case82-20261216' for name in ['cold', 'warm']}
PROJECT = '/tmp/vlampie-v51-native-20261216/project/DuindorpLive.uproject'
BUILD = '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'


def validate_scope(runtime, intent, pid, ticks, uid, args, actual_ticks):
    if str(runtime) not in RUNTIMES or runtime.resolve() != runtime or uid != 1000 or type(pid) is not int or pid <= 1 or str(ticks) != str(actual_ticks) or intent.get('pid') != pid or intent.get('nativeBuildSha256') != BUILD or args != intent.get('argv') or len(args) < 3 or args[1] != PROJECT or args.count('-VlampiePlatformDirectory=' + str(runtime / 'ipc')) != 1 or args.count('-VlampiePlatformV5') != 1 or '-nosound' not in args:
        raise ValueError('Only the actual identified offline B5 cold/warm process is supported')


def identity(pid):
    process = pathlib.Path('/proc') / str(pid)
    fields = (process / 'stat').read_text().rsplit(') ', 1)[1].split()
    if fields[0] in ['Z', 'X']:
        raise ProcessLookupError('Native process ended')
    raw = (process / 'cmdline').read_bytes()
    return process, fields, [part.decode() for part in raw.split(b'\0') if part], hashlib.sha256(raw).hexdigest()


def sample(runtime, pid, ticks):
    if os.getuid() != 1000:
        raise ValueError('Run read-only sampling as the studio user')
    intent = json.loads((runtime / 'intent.json').read_text())
    process, fields, args, command_sha = identity(pid)
    validate_scope(runtime, intent, pid, ticks, process.stat().st_uid, args, fields[19])
    os.umask(0o077)
    began_at = int(time.time() * 1000)
    previous = None
    count = 0
    deadline = time.monotonic() + 1200
    with (runtime / 'resource-observations-v51-postshow.jsonl').open('x') as out:
        while time.monotonic() < deadline:
            began = time.monotonic()
            try:
                process, fields, current_args, current_sha = identity(pid)
                validate_scope(runtime, intent, pid, ticks, process.stat().st_uid, current_args, fields[19])
                if current_sha != command_sha:
                    raise ValueError('Native process identity changed')
                cpu = (int(fields[11]) + int(fields[12])) / os.sysconf('SC_CLK_TCK')
                memory = next(int(line.split()[1]) * 1024 for line in (process / 'status').read_text().splitlines() if line.startswith('VmRSS:'))
            except (FileNotFoundError, ProcessLookupError, ValueError, StopIteration):
                break
            frame = None
            try:
                frame = json.loads((runtime / 'capture/frame.json').read_text())
            except (FileNotFoundError, json.JSONDecodeError):
                pass
            row = {'version': 1, 'at': int(time.time() * 1000), 'pid': pid, 'startTicks': str(ticks), 'sourceSequence': frame.get('sequence') if frame else None, 'sourceCapturedAt': frame.get('capturedAt') if frame else None, 'captureNotReady': frame is None, 'rssBytes': memory, 'cpuCores': (cpu - previous[1]) / (began - previous[0]) if previous else None, 'gpuCountersScope': 'whole-shared-gpu', 'gpu': None, 'api': False, 'audio': False}
            previous = (began, cpu)
            try:
                gpu = subprocess.run(['nvidia-smi', '--query-gpu=index,memory.used,memory.total,utilization.gpu,utilization.encoder,utilization.decoder', '--format=csv,noheader,nounits'], capture_output=True, text=True, timeout=2)
                if gpu.returncode == 0:
                    row['gpu'] = [dict(zip(['index', 'memoryUsedMiB', 'memoryTotalMiB', 'utilizationPercent', 'encoderPercent', 'decoderPercent'], [int(v.strip()) for v in line.split(',')])) for line in gpu.stdout.strip().splitlines()[:8]]
            except (subprocess.TimeoutExpired, ValueError):
                pass
            out.write(json.dumps(row, separators=(',', ':')) + '\n')
            out.flush()
            count += 1
            time.sleep(max(.1, 2 - (time.monotonic() - began)))
    result = {'version': 1, 'runtime': str(runtime), 'startedAt': began_at, 'finishedAt': int(time.time() * 1000), 'samples': count, 'pid': pid, 'startTicks': str(ticks), 'commandSha256': command_sha, 'api': False, 'signals': False, 'gpuCountersScope': 'whole-shared-gpu'}
    with (runtime / 'resource-complete-v51-postshow.json').open('x') as out:
        out.write(json.dumps(result))
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime', type=pathlib.Path, required=True)
    parser.add_argument('--pid', type=int, required=True)
    parser.add_argument('--start-ticks', required=True)
    args = parser.parse_args()
    print(json.dumps(sample(args.runtime, args.pid, args.start_ticks)))
