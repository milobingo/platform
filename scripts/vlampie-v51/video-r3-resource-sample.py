#!/usr/bin/env python3
"""Read-only resource observations for only the independent R3 private V5.1 full show.

No renderer, game, provider or process-control operations. GPU counters describe
the whole shared device, rather than attributing other applications to Unreal.
"""
import argparse
import importlib.util
import hashlib
import json
import os
import pathlib
import re
import stat
import subprocess
import time

ROOT = pathlib.Path('/tmp/vlampie-v51-staging-full-show-r3-20261216')
GAME = 'fe57ac30-6154-4f65-8c5a-59709715438b'
MARKER = 'b2a9ee00-4733-4992-b3c3-497dc70d7112'
TARGETS = {str(ROOT): {'gameId': GAME, 'marker': MARKER}}
BUILD = '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'
ORIGIN = 'https://milo-staging.dgwebservices.nl'


def require(ok):
    if not ok:
        raise ValueError('The actual private full-show observation binding differs')


def private_json(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        before = os.fstat(fd)
        require(stat.S_ISREG(before.st_mode) and before.st_uid == 1000 and before.st_nlink == 1 and before.st_mode & 0o777 == 0o600 and 2 <= before.st_size <= 131072)
        raw = os.read(fd, 131073)
        after = os.fstat(fd)
        require((before.st_ino, before.st_size, before.st_mtime_ns) == (after.st_ino, after.st_size, after.st_mtime_ns))
        return json.loads(raw), hashlib.sha256(raw).hexdigest()
    finally:
        os.close(fd)


def resource_target(runtime):
    path = pathlib.Path(runtime)
    require(path.resolve() == path and str(path) in TARGETS)
    return TARGETS[str(path)]


def validate_metadata(value, now, root=ROOT, scope=None):
    helper = pathlib.Path(__file__).resolve().parents[2] / 'unreal/DuindorpV22/runtime-v51-full-r3/private_issued_scope_v51_r3.py'
    if not helper.is_file():
        helper = pathlib.Path(__file__).resolve().parent.parent / 'native/private_issued_scope_v51_r3.py'
    spec = importlib.util.spec_from_file_location('v51_r3_sampler_scope', helper)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.validate_r3_issued_scope(scope, value, now)
    target = resource_target(root)
    require(value.get('version') == 1 and value.get('origin') == ORIGIN and value.get('gameId') == target['gameId'] and value.get('fixtureMarker') == target['marker'] and value.get('nativeBuildSha256') == BUILD and value.get('ownerId') == '23258f80-b4b4-490b-84a3-81cf5ae0416e')
    require(type(value.get('generation')) is int and value['generation'] > 0 and type(value.get('expiresAt')) is int and now < value['expiresAt'] <= now + 4 * 3600000)
    require(isinstance(value.get('engineId'), str) and re.fullmatch(r'[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}', value['engineId']) is not None)
    return value


def process_sample(process, expected_ticks, root=ROOT):
    resource_target(root)
    require(process.stat().st_uid == 1000)
    argv = (process / 'cmdline').read_bytes().split(b'\0')
    bindings = [arg for arg in argv if arg.startswith(b'-VlampiePlatformDirectory=')]
    native_ipc = b'/dev/shm/vlampie-v51-staging-full-show-r3-20261216/ipc'
    alias = root / 'ipc'
    if bindings == [b'-VlampiePlatformDirectory=' + str(alias).encode()]:
        target = pathlib.Path(native_ipc.decode())
        require(alias.is_symlink() and os.readlink(alias) == str(target) and alias.lstat().st_uid == 1000 and alias.resolve(strict=True) == target)
        for directory in [root, target.parent, target]:
            info = directory.lstat()
            require(stat.S_ISDIR(info.st_mode) and not directory.is_symlink() and directory.resolve() == directory and info.st_uid == 1000 and stat.S_IMODE(info.st_mode) == 0o700)
        native_ipc = str(alias).encode()
    require(b'-VlampiePlatformV5' in argv and b'-VlampieV51ShadowQueue' in argv and bindings == [b'-VlampiePlatformDirectory=' + native_ipc])
    fields = (process / 'stat').read_text().rsplit(') ', 1)[1].split()
    require(int(fields[19]) == expected_ticks)
    cpu = (int(fields[11]) + int(fields[12])) / os.sysconf('SC_CLK_TCK')
    rss = next(int(line.split()[1]) * 1024 for line in (process / 'status').read_text().splitlines() if line.startswith('VmRSS:'))
    return cpu, rss


def frame_observation(frame, metadata, now):
    require(all(frame.get(key) == metadata[key] for key in ['gameId', 'engineId', 'generation', 'nativeBuildSha256']))
    require(frame.get('environment') == ORIGIN and frame.get('role') == 'programme' and frame.get('audio') is False and frame.get('width') == 1280 and frame.get('height') == 720)
    require(type(frame.get('sequence')) is int and frame['sequence'] > 0 and type(frame.get('capturedAt')) is int)
    return {'sourceSequence': frame['sequence'], 'sourceCapturedAt': frame['capturedAt'], 'sourceAgeMs': now - frame['capturedAt'], 'sourceFresh': 0 <= now - frame['capturedAt'] <= 1500 and frame.get('expiresAt', 0) > now, 'captureId': frame.get('captureId'), 'epoch': frame.get('epoch'), 'appliedVersion': frame.get('appliedVersion')}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pid', required=True, type=int)
    parser.add_argument('--start-ticks', required=True, type=int)
    parser.add_argument('--runtime', choices=list(TARGETS), default=str(ROOT))
    args = parser.parse_args()
    require(os.getuid() == 1000 and args.pid > 1 and args.start_ticks > 0)
    root = pathlib.Path(args.runtime)
    target = resource_target(root)
    for path in [root, root / 'private', root / 'capture']:
        info = path.lstat()
        require(path.resolve() == path and not path.is_symlink() and path.is_dir() and info.st_uid == 1000 and info.st_mode & 0o777 == 0o700)
    metadata, metadata_hash = private_json(root / 'private/session-metadata.json')
    scope, scope_hash = private_json(root / 'private/issued-scope.json')
    validate_metadata(metadata, int(time.time() * 1000), root, scope)
    process = pathlib.Path('/proc') / str(args.pid)
    process_sample(process, args.start_ticks, root)
    os.umask(0o077)
    previous = None
    sampler_hash = hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest()
    output = root / ('resource-observations-' + str(args.pid) + '-' + str(args.start_ticks) + '-' + sampler_hash[:12] + '.jsonl')
    with output.open('x') as out:
        while int(time.time() * 1000) < metadata['expiresAt']:
            began = time.monotonic()
            try:
                current, current_hash = private_json(root / 'private/session-metadata.json')
                current_scope, current_scope_hash = private_json(root / 'private/issued-scope.json')
                require(current_hash == metadata_hash and current == metadata and current_scope_hash == scope_hash and current_scope == scope)
                cpu, rss = process_sample(process, args.start_ticks, root)
                now = int(time.time() * 1000)
                row = {'version': 1, 'at': now, 'gameId': target['gameId'], 'engineId': metadata['engineId'], 'generation': metadata['generation'], 'nativeBuildSha256': BUILD, 'expiresAt': metadata['expiresAt'], 'metadataSha256': metadata_hash, 'issuedScopeSha256': scope_hash, 'samplerSha256': sampler_hash, 'pid': args.pid, 'processStartTicks': args.start_ticks, 'rssBytes': rss, 'cpuCores': (cpu - previous[1]) / (began - previous[0]) if previous else None, 'gpuCountersScope': 'whole-shared-gpu', 'gpu': None, 'sourceFresh': False, 'programmeReceived': False, 'audio': False}
                previous = (began, cpu)
                try:
                    frame, _ = private_json(root / 'capture/frame.json')
                    row.update(frame_observation(frame, metadata, now))
                except (FileNotFoundError, ValueError, json.JSONDecodeError):
                    pass
                gpu = subprocess.run(['nvidia-smi', '--query-gpu=memory.used,memory.total,utilization.gpu,utilization.encoder,utilization.decoder', '--format=csv,noheader,nounits'], capture_output=True, text=True, timeout=2)
                if gpu.returncode == 0:
                    values = [int(value.strip()) for value in gpu.stdout.strip().split(',')]
                    require(len(values) == 5)
                    row['gpu'] = dict(zip(['memoryUsedMiB', 'memoryTotalMiB', 'utilizationPercent', 'encoderPercent', 'decoderPercent'], values))
                out.write(json.dumps(row, separators=(',', ':')) + '\n')
                out.flush()
            except (FileNotFoundError, ProcessLookupError):
                break
            except (subprocess.TimeoutExpired, StopIteration):
                pass
            time.sleep(max(.1, 5 - (time.monotonic() - began)))


if __name__ == '__main__':
    main()
