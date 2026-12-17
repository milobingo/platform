#!/usr/bin/env python3
"""Source-only exact recovery companion for the separate JPEG argv guard.

No import, subprocess, request, grant, signal, session or runtime action exists
here. The original 202 recovery file remains unchanged.
"""
import argparse
import hashlib
import json
import os
import pathlib

SOURCE_SHA = '15ae64e9503a57870a3fe31a2b4ec0ce37686c064f02ef048914f35a0982409a'
OLD = b"FAULT = pathlib.Path('/tmp/vlampie-v51-native-r4-fault-tools-v1-20261216')"
NEW = b"FAULT = pathlib.Path('/tmp/vlampie-v51-r4-fault-tools-v2-jpeg4-20261216')"
SOURCE = pathlib.Path(__file__).resolve().with_name('video-r4-recover-role.py')

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def derive(raw):
    if sha(raw) != SOURCE_SHA or raw.count(OLD) != 1 or NEW in raw:
        raise ValueError('Frozen unchanged 202 recovery source required')
    changed = raw.replace(OLD, NEW)
    if changed.replace(NEW, OLD) != raw:
        raise ValueError('Only the exact fault-tools path may change')
    compile(changed, 'recover-role-r4.py', 'exec')
    return changed

def build(directory):
    directory = pathlib.Path(directory)
    if not directory.is_absolute() or directory.resolve() != directory or directory.exists():
        raise ValueError('New canonical private source directory required')
    st = directory.parent.stat()
    if st.st_uid != os.getuid() or st.st_mode & 0o077:
        raise ValueError('Own private source parent required')
    raw = SOURCE.read_bytes(); changed = derive(raw)
    directory.mkdir(mode=0o700)
    with (directory / 'recover-role-r4.py').open('xb') as f:
        os.fchmod(f.fileno(), 0o600); f.write(changed); f.flush(); os.fsync(f.fileno())
    if SOURCE.read_bytes() != raw:
        raise ValueError('Original source changed during source preparation')
    receipt = {'version': 1, 'profile': 'vlampie-v51-r4-jpeg-recovery-source-derivative', 'sourceSha256': sha(raw), 'derivedSha256': sha(changed), 'difference': 'FAULT constant only', 'faultToolsDirectory': '/tmp/vlampie-v51-r4-fault-tools-v2-jpeg4-20261216', 'originalSourceUnchanged': True, 'runtime202Modified': False, 'modulesImported': False, 'processesStarted': 0, 'signalsSent': 0}
    with (directory / 'source-derivation.json').open('x') as f:
        os.fchmod(f.fileno(), 0o600); json.dump(receipt, f, sort_keys=True); f.write('\n'); f.flush(); os.fsync(f.fileno())
    fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
    try: os.fsync(fd)
    finally: os.close(fd)
    return receipt

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__); parser.add_argument('directory', type=pathlib.Path)
    print(json.dumps(build(parser.parse_args().directory)))
