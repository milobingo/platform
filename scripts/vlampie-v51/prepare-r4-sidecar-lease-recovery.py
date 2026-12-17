#!/usr/bin/env python3
"""Pure source derivative: prove the unchanged 10s sidecar lease before adapter spawn.

The DEV coordinator must wait BEFORE collecting a fresh checkpoint, within the
original stop.at+90s budget. This worker never sleeps past a stale checkpoint,
changes the sidecar, retries a rejected start, or extends authority/deadlines.
"""
import argparse
import hashlib
import json
import os
import pathlib

SOURCE_SHA='79727f00732fc18c0f41e77eac8ed8ae3f435ca0caf4ae99fab46747beb2f9b0'
FUNCTION=b'''def require_expired_local_adapter_lease(stop, at):
    require(stop.get('kernelExitConfirmed') is True and type(stop.get('at')) is int and
            stop['at'] + 10000 <= at, 'The actual stopped adapter retains its unchanged ten-second sidecar lease')


'''
FUNCTION_ANCHOR=b'def worker(directory):\n'
SPAWN_ANCHOR=b"    require(milliseconds() < request['deadlineAt'] and milliseconds() < scope['expiresAt'])\n    log = os.open(directory / 'target.log', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)"
SPAWN_INSERT=b'''    if role == 'adapter':
        require_expired_local_adapter_lease(stop, milliseconds())
        validate_request(request, metadata, scope, stop, row, milliseconds())
        require(request['deadlineAt'] <= stop['at'] + 90000, 'Do not extend the original stop-to-recovery budget')
'''


def sha(raw):return hashlib.sha256(raw).hexdigest()


def derive(raw):
    if sha(raw)!=SOURCE_SHA or raw.count(FUNCTION_ANCHOR)!=1 or raw.count(SPAWN_ANCHOR)!=1:
        raise ValueError('Exact reviewed alias-aware recovery source required')
    changed=raw.replace(FUNCTION_ANCHOR,FUNCTION+FUNCTION_ANCHOR).replace(SPAWN_ANCHOR,SPAWN_INSERT+SPAWN_ANCHOR)
    if changed.replace(FUNCTION,b'',1).replace(SPAWN_INSERT,b'',1)!=raw:
        raise ValueError('Only the adapter lease/revalidation admission may change')
    compile(changed,'recover-role-r4-with-sidecar-lease.py','exec')
    return changed


def build(source,destination):
    source,destination=pathlib.Path(source),pathlib.Path(destination)
    if not source.is_absolute() or source.resolve()!=source or not destination.is_absolute() or destination.resolve()!=destination or destination.exists():
        raise ValueError('Exact source and new canonical private destination required')
    st=destination.parent.stat()
    if st.st_uid!=os.getuid() or st.st_mode&0o077:raise ValueError('Own private parent required')
    raw=source.read_bytes();changed=derive(raw);destination.mkdir(mode=0o700)
    p=destination/'recover-role-r4-with-sidecar-lease.py'
    with p.open('xb') as f:os.fchmod(f.fileno(),0o600);f.write(changed);f.flush();os.fsync(f.fileno())
    value={'version':1,'profile':'vlampie-v51-r4-local-sidecar-lease-recovery-source','originalSha256':sha(raw),
        'derivedSha256':sha(changed),'difference':'adapter-only STOP.at+10000 and fresh validate_request immediately before single spawn',
        'sidecarLeaseMsUnchanged':10000,'adapterStopToRecoveryBudgetMs':90000,'checkpointFreshnessMsUnchanged':5000,
        'devWaitBeforeFreshCheckpointIntegrationRequired':True,'executed':False,'processesStarted':0,'signalsSent':0}
    with (destination/'source-derivation.json').open('x') as f:os.fchmod(f.fileno(),0o600);json.dump(value,f,sort_keys=True);f.write('\n');f.flush();os.fsync(f.fileno())
    if source.read_bytes()!=raw:raise ValueError('Original source changed')
    for d in [destination,destination.parent]:
        fd=os.open(d,os.O_RDONLY|os.O_DIRECTORY)
        try:os.fsync(fd)
        finally:os.close(fd)
    return value


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('source',type=pathlib.Path);p.add_argument('destination',type=pathlib.Path);a=p.parse_args()
    print(json.dumps(build(a.source,a.destination)))
