#!/usr/bin/env python3
"""Append-only derivative for the two actual R4 JPEG argv vectors. No runtime action."""
import argparse
import hashlib
import json
import os
import pathlib

REPOSITORY = pathlib.Path(__file__).resolve().parents[2]
END_SHA = 'cb18a4fd5142393add2aac0245494e16e0aac434b2bab61ae921f0b2e9555386'
NAMES = ['video-r4-process-control.py', 'video-r4-end-cleanup.py', 'video-r4-fault-common.py', 'video-r4-after-seven-process.py', 'video-r4-eighth-process-control.py']
INSERT = """    # Only the two actual issued R4 helper invocations; all prior cases remain exact.
    actual_jpeg = {
        'programme-jpeg': ['python3', '-B', str(TOOLS / 'native/private-jpeg-capture-v51.py'), '--runtime', str(RUNTIME), '--quality', '85', '--fps', '30'],
        'preview-jpeg': ['python3', '-B', str(TOOLS / 'native/private-preview-jpeg-v51.py'), '--runtime', str(RUNTIME), '--quality', '75', '--fps', '4'],
    }
    if role in actual_jpeg and args == actual_jpeg[role]:
        return
"""

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def derive(end, common):
    if sha(end) != END_SHA:
        raise ValueError('Frozen 202 end guard differs')
    anchor = b"    if role == 'adapter':\n        helper('video-r4-process-control.py').validate_argv(role, args)"
    if end.count(anchor) != 1 or common.count(END_SHA.encode()) != 1:
        raise ValueError('Exact original guard/pin anchor required')
    changed = end.replace(anchor, INSERT.encode() + anchor)
    pinned = common.replace(END_SHA.encode(), sha(changed).encode())
    if changed.replace(INSERT.encode(), b'') != end or pinned.replace(sha(changed).encode(), END_SHA.encode()) != common:
        raise ValueError('Derivative changed more than the finite argv and pin')
    return changed, pinned

def build(directory):
    directory = pathlib.Path(directory)
    if not directory.is_absolute() or directory.resolve() != directory or directory.exists():
        raise ValueError('New canonical private destination required')
    info = directory.parent.stat()
    if info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise ValueError('Own private parent required')
    sources = {'diagnostics/' + n: REPOSITORY / 'scripts/vlampie-v51' / n for n in NAMES}
    sources['native/private_issued_scope_v51_r4.py'] = REPOSITORY / 'unreal/DuindorpV22/runtime-v51-full-r4/private_issued_scope_v51_r4.py'
    data = {n: p.read_bytes() for n, p in sources.items()}
    before = {n: sha(v) for n, v in data.items()}
    data['diagnostics/video-r4-end-cleanup.py'], data['diagnostics/video-r4-fault-common.py'] = derive(data['diagnostics/video-r4-end-cleanup.py'], data['diagnostics/video-r4-fault-common.py'])
    for name, raw in data.items():
        compile(raw, name, 'exec')
    directory.mkdir(mode=0o700)
    rows = []
    for name, raw in data.items():
        path = directory / name; path.parent.mkdir(mode=0o700, exist_ok=True)
        with path.open('xb') as f:
            os.fchmod(f.fileno(), 0o600); f.write(raw); f.flush(); os.fsync(f.fileno())
        rows.append({'path': name, 'bytes': len(raw), 'sha256': sha(raw)})
    if before != {n: sha(p.read_bytes()) for n, p in sources.items()}:
        raise ValueError('Original source changed during derivative')
    value = {'version': 1, 'profile': 'vlampie-v51-r4-separate-fault-tools', 'gameId': '6927c706-5b2c-4170-8499-9d9a90af449e', 'scopeIssued': False, 'files': sorted(rows, key=lambda x: x['path']), 'derivation': {'profile': 'two-exact-actual-jpeg-argv-only', 'originalFilesSha256': before, 'originalSourcesUnchanged': True, 'runtime202Modified': False, 'processesStarted': 0, 'processesSignalled': 0}}
    with (directory / 'bundle-manifest.json').open('x') as f:
        os.fchmod(f.fileno(), 0o600); json.dump(value, f, sort_keys=True); f.write('\n'); f.flush(); os.fsync(f.fileno())
    fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
    try: os.fsync(fd)
    finally: os.close(fd)
    return {'version': 1, 'directory': str(directory), 'manifestSha256': sha((directory / 'bundle-manifest.json').read_bytes()), 'endSha256': sha(data['diagnostics/video-r4-end-cleanup.py']), 'commonSha256': sha(data['diagnostics/video-r4-fault-common.py']), 'files': len(rows), 'processesStarted': 0, 'processesSignalled': 0}

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__); parser.add_argument('directory', type=pathlib.Path)
    print(json.dumps(build(parser.parse_args().directory)))
