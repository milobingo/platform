#!/usr/bin/env python3
"""Package only the six separate fault-admission sources; no runtime action."""
import argparse
import hashlib
import json
import os
import pathlib
import subprocess

REPOSITORY = pathlib.Path(__file__).resolve().parents[2]
SOURCES = {'diagnostics/' + name: 'scripts/vlampie-v51/' + name for name in ['video-r4-process-control.py', 'video-r4-end-cleanup.py', 'video-r4-fault-common.py', 'video-r4-after-seven-process.py', 'video-r4-eighth-process-control.py']}
SOURCES['native/private_issued_scope_v51_r4.py'] = 'unreal/DuindorpV22/runtime-v51-full-r4/private_issued_scope_v51_r4.py'


def build(directory):
    if not directory.is_absolute() or directory.resolve() != directory or directory.exists():
        raise ValueError('New canonical private bundle directory required')
    parent = directory.parent.stat()
    if parent.st_uid != os.getuid() or parent.st_mode & 0o077:
        raise ValueError('Existing own private parent required')
    files = []
    for destination, source in SOURCES.items():
        path = REPOSITORY / source
        if path.is_symlink() or not path.is_file() or path.stat().st_mode & 0o022:
            raise ValueError('Owned non-writable source required')
        raw = path.read_bytes(); compile(raw, str(path), 'exec')
        files.append((destination, raw))
    commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=REPOSITORY, text=True).strip()
    dirty = subprocess.check_output(['git', 'status', '--porcelain', '--', *SOURCES.values()], cwd=REPOSITORY, text=True)
    if dirty:
        raise ValueError('Commit exact selected fault sources before packaging')
    directory.mkdir(mode=0o700)
    rows = []
    for destination, raw in files:
        output = directory / destination; output.parent.mkdir(mode=0o700, exist_ok=True)
        with output.open('xb') as f:
            os.fchmod(f.fileno(), 0o600); f.write(raw); f.flush(); os.fsync(f.fileno())
        rows.append({'path': destination, 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest()})
    manifest = {'version': 1, 'profile': 'vlampie-v51-r4-separate-fault-tools', 'gameId': '6927c706-5b2c-4170-8499-9d9a90af449e', 'sourceCommit': commit, 'selectedSourceGraphClean': True, 'scopeIssued': False, 'processesStarted': 0, 'processesSignalled': 0, 'apiCalls': 0, 'providerCalls': 0, 'files': sorted(rows, key=lambda x:x['path'])}
    with (directory / 'bundle-manifest.json').open('x') as f:
        os.fchmod(f.fileno(), 0o600); json.dump(manifest, f, separators=(',', ':')); f.write('\n'); f.flush(); os.fsync(f.fileno())
    fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
    try: os.fsync(fd)
    finally: os.close(fd)
    return {'version': 1, 'directory': str(directory), 'manifestSha256': hashlib.sha256((directory / 'bundle-manifest.json').read_bytes()).hexdigest(), 'files': len(rows), 'sourceCommit': commit, 'scopeIssued': False, 'processesSignalled': 0}


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__); p.add_argument('directory', type=pathlib.Path)
    print(json.dumps(build(p.parse_args().directory)))
