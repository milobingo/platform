#!/usr/bin/env python3
"""Explicit UE-only end-still restart. Does not own API, game, source or adapter state."""
import argparse
import hashlib
import json
import os
import pathlib
import shutil
import signal
import stat
import subprocess
import time
from private_native_targets import native_target, native_game

BUNDLE = pathlib.Path('/tmp/vlampie-v5-vervolg-20261215/project')
LOADER = '/tmp/vlampie-v5-vulkan-loader-20261215/deps/usr/lib/x86_64-linux-gnu'
BUILD = 'a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0'


def owned(path, directory=False):
    info = path.lstat()
    if path.is_symlink() or info.st_uid != os.getuid() or info.st_mode & 0o777 != (0o700 if directory else 0o600) or directory and (not path.is_dir() or path.resolve() != path) or not directory and (not path.is_file() or info.st_nlink != 1):
        raise ValueError('Private restart ownership differs')


def read(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        before = os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or before.st_uid != os.getuid() or before.st_mode & 0o777 != 0o600 or before.st_nlink != 1 or before.st_size > 65536:
            raise ValueError('Private restart file differs')
        with os.fdopen(fd, 'rb', closefd=False) as stream:
            data = stream.read(65537)
        after = os.fstat(fd)
        if before.st_ino != after.st_ino or before.st_size != after.st_size or before.st_mtime_ns != after.st_mtime_ns:
            raise ValueError('Private restart source changed')
        return json.loads(data)
    finally:
        os.close(fd)


def state(RUNTIME):
    p = read(RUNTIME / 'ipc/platform-v5.json')
    r = read(RUNTIME / 'ipc/response-v5.json')
    c = read(RUNTIME / 'capture/frame.json')
    if p != read(RUNTIME / 'ipc/platform-v5.json'):
        raise ValueError('Private restart projection changed')
    return {'projection': p, 'receipt': r, 'capture': c}


def guard(value, expected, now):
    p, r, c = value['projection'], value['receipt'], value['capture']
    s, result = p['snapshot'], r['resultState']
    if native_game(p['gameId']) is None or p['environment'] != 'https://milo-staging.dgwebservices.nl' or not all(p[k] == r[k] == c[k] == expected[k] for k in ['gameId', 'engineId', 'generation']) or r['nativeBuildSha256'] != BUILD or c['nativeBuildSha256'] != BUILD or p['sessionId'] != r['sessionId'] or p['sequence'] != r['sequence'] or s['version'] != r['appliedVersion'] or c['appliedVersion'] != r['appliedVersion'] or c['epoch'] != s['epoch'] or c['captureId'] != r['captureId']:
        raise ValueError('Private restart binding differs')
    if p['programmeSource'] != '2d' or r['programmeSource'] != '2d' or s['hold'] != 'pause' or p.get('reveal') is not None or p['replayAudio'] is not False or r['status'] != 'applied' or r['localAudio'] is not False or r['programmeConfirmed'] is not False or r['audioOwner'] != 'existing-output' or r['commands'] or s['audio']['speaking'] is not False or s['audio']['mouth'] != 0 or s['drawn'] != r['drawn'] or s['lastNumber'] != r['lastNumber']:
        raise ValueError('Private restart requires a silent confirmed 2D manual pause')
    if result['loaded'] is not True or result['visible'] is not True or result['released'] is not True or result['localAudio'] is not False or result['frame'] != result['frameCount'] - 1 or not s.get('result', {}).get('acknowledged') or not s['result'].get('presenting') or s['result']['id'] != result['resultId']:
        raise ValueError('Private restart requires the exact official end still')
    if p['expiresAt'] <= now or not 0 <= now - p['issuedAt'] <= 2000 or c['expiresAt'] <= now or not 0 <= now - c['capturedAt'] <= 500:
        raise ValueError('Private restart evidence is stale')
    return value


def restored(before, after):
    a, b = before['receipt'], after['receipt']
    keys = ['gameCode', 'presentationId', 'resultId', 'geometrySha256', 'preparationHash', 'frame', 'frameCount', 'loaded', 'visible', 'released', 'localAudio']
    return a['captureId'] != b['captureId'] and a['sessionId'] == b['sessionId'] and a['drawn'] == b['drawn'] and a['lastNumber'] == b['lastNumber'] and before['projection']['snapshot']['epoch'] == after['projection']['snapshot']['epoch'] and all(a['resultState'][k] == b['resultState'][k] for k in keys) and after['projection'].get('resultPresentation', {}).get('mode') in ['restore', 'continue']


def write_new(path, value):
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    try:
        os.write(fd, json.dumps(value, separators=(',', ':')).encode())
        os.fsync(fd)
    finally:
        os.close(fd)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime', required=True)
    parser.add_argument('--expected-pid', type=int, required=True)
    args = parser.parse_args()
    RUNTIME = pathlib.Path(args.runtime)
    target = native_target(RUNTIME)
    if os.getuid() != 1000 or args.expected_pid <= 1:
        raise ValueError('Only the protected staging native process can restart')
    for path in [RUNTIME, RUNTIME / 'ipc', RUNTIME / 'capture', RUNTIME / 'private']:
        owned(path, directory=True)
    expected = read(RUNTIME / 'private/session-metadata.json')
    if expected['gameId'] != target['gameId'] or expected['nativeBuildSha256'] != BUILD or expected['expiresAt'] - int(time.time() * 1000) < 660000:
        raise ValueError('Insufficient private grant lifetime for a bounded restart')
    before = guard(state(RUNTIME), expected, int(time.time() * 1000))
    process = pathlib.Path('/proc', str(args.expected_pid))
    argv = [part.decode() for part in (process / 'cmdline').read_bytes().split(b'\0') if part]
    if process.stat().st_uid != 1000 or not argv[0].endswith('/UnrealEditor') or '-VlampiePlatformDirectory=' + str(RUNTIME / 'ipc') not in argv or '-VlampiePrivateBroadcastV5' not in argv or '-nosound' not in argv:
        raise ValueError('The expected PID is not this private native process')
    module = BUNDLE / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so'
    if hashlib.sha256(module.read_bytes()).hexdigest() != BUILD:
        raise ValueError('The native module changed')
    directory = RUNTIME / 'native-restarts'
    directory.mkdir(mode=0o700, exist_ok=True)
    owned(directory, directory=True)
    proof = directory / str(time.time_ns())
    proof.mkdir(mode=0o700)
    started = int(time.time() * 1000)
    write_new(proof / 'before.json', {'version': 1, 'at': started, 'oldPid': args.expected_pid, **before})
    os.kill(args.expected_pid, signal.SIGTERM)
    stop_deadline = time.monotonic() + 30
    while process.exists() and time.monotonic() < stop_deadline:
        time.sleep(.1)
    if process.exists():
        raise ValueError('The own native process did not stop gracefully; no replacement was started')
    archive = proof / 'old-capture'
    archive.mkdir(mode=0o700)
    for path in (RUNTIME / 'capture').iterdir():
        if path.name == 'frame.json' or path.name in ['frame-0.bgra', 'frame-1.bgra', 'frame-2.bgra', 'frame-0.rgba', 'frame-1.rgba', 'frame-2.rgba']:
            owned(path)
            shutil.copyfile(path, archive / path.name)
            os.chmod(archive / path.name, 0o600)
    launcher = RUNTIME / 'tools/Start-Private-Rehearsal.sh'
    argv = ['/bin/bash', str(launcher), str(BUNDLE), str(RUNTIME), LOADER, '--private-broadcast', '--reuse-runtime', '--private-file-cache']
    log = open(proof / 'native.log', 'xb', buffering=0)
    os.chmod(proof / 'native.log', 0o600)
    child = subprocess.Popen(argv, stdin=subprocess.DEVNULL, stdout=log, stderr=log, start_new_session=True)
    launched = int(time.time() * 1000)
    write_new(proof / 'launch.json', {'version': 1, 'launchedAt': launched, 'newPid': child.pid, 'argv': argv, 'adapterRestarted': False, 'nativeBuildSha256': BUILD})
    print(json.dumps({'started': True, 'newPid': child.pid, 'proofDirectory': str(proof), 'adapterRestarted': False, 'maximumSeconds': 600}), flush=True)
    deadline = time.monotonic() + 600
    while child.poll() is None and time.monotonic() < deadline:
        try:
            after = guard(state(RUNTIME), expected, int(time.time() * 1000))
            if restored(before, after):
                result = {'version': 1, 'status': 'passed', 'startedAt': started, 'launchedAt': launched, 'readyAt': int(time.time() * 1000), 'oldPid': args.expected_pid, 'newPid': child.pid, 'nativeBuildSha256': BUILD, 'adapterRestarted': False, 'oldCapturePreserved': True, 'localAudio': False, 'gameStateWritten': False, 'programmeReceived': False, 'after': after}
                write_new(proof / 'result.json', result)
                print(json.dumps({key: value for key, value in result.items() if key != 'after'}), flush=True)
                return
        except (OSError, ValueError, KeyError, TypeError):
            pass
        time.sleep(.2)
    write_new(proof / 'failed.json', {'version': 1, 'status': 'failed', 'at': int(time.time() * 1000), 'newPid': child.pid, 'exitCode': child.poll(), 'reason': 'No matching official restored end still within the bounded wait', 'adapterRestarted': False, 'gameStateWritten': False})
    raise ValueError('The bounded native restore did not pass; keep the existing 2D output')


if __name__ == '__main__':
    main()
