#!/usr/bin/env python3
"""Append-only derivative of the actual R3 adapter; no dependency rebuild."""
import argparse
import hashlib
import json
import os
import pathlib

ORIGINAL_SHA = '53d716baa2fca746abe37d4baa86aed13b607829eeaee6969cdfa52ae85816cf'
BEFORE = 'const code2 = await readEngineErrorCode(r), delay = engineConflictBackoff(action, r.status, code2, retries, deadline - Date.now());'
AFTER = 'const code2 = await readEngineErrorCode(r), delay = engineConflictBackoff(action, r.status, code2, retries, deadline - Date.now()) ?? nativeInflightBackoff(config, {action, status:r.status, code:code2, retries, remainingMs:deadline-Date.now(), now:now(), grantExpiresAt:lastGrantExpiresAt});'
HELPER = pathlib.Path(__file__).with_name('native-request-inflight-recovery-r3.mjs')


def sha(raw): return hashlib.sha256(raw).hexdigest()


def derive(raw, helper):
    if sha(raw) != ORIGINAL_SHA: raise ValueError('Actual original R3 adapter differs')
    source = raw.decode()
    if source.count(BEFORE) != 1 or 'function nativeR3ScopeBinding(' not in source or 'nativeInflightBackoff' in source: raise ValueError('Exact single guarded branch required')
    text = helper.decode()
    first, body = text.split('\n', 1)
    if first != "import {nativeR3ScopeBinding} from './native-r3-scope.mjs';" or body.count('export function nativeInflightBackoff(') != 1: raise ValueError('Only the reviewed pure helper is supported')
    added = '\n// Exact R3 local-rejection recovery; all original dependency bytes retained.\n' + body.replace('export function nativeInflightBackoff(', 'function nativeInflightBackoff(')
    patched = source.replace(BEFORE, AFTER) + added
    if patched.removesuffix(added).replace(AFTER, BEFORE).encode() != raw: raise ValueError('Unrelated adapter bytes changed')
    return patched.encode()


def build(original, destination):
    if not original.is_absolute() or original.resolve() != original or original.is_symlink() or destination.exists() or destination.resolve() != destination or not destination.is_absolute(): raise ValueError('Canonical original and exclusive new destination required')
    old = original.read_bytes(); helper = HELPER.read_bytes(); candidate = derive(old, helper)
    destination.mkdir(mode=0o700)
    path = destination / 'adapter.mjs'
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'wb') as stream: stream.write(candidate); stream.flush(); os.fsync(stream.fileno())
    value = {'version':1,'profile':'vlampie-v51-r3-adapter-local-inflight-candidate','originalAdapterSha256':sha(old),'originalBytes':len(old),'helperSha256':sha(helper),'builderSha256':sha(pathlib.Path(__file__).read_bytes()),'candidateSha256':sha(candidate),'candidateBytes':len(candidate),'exactReplacedBranches':1,'allOriginalDependenciesRetained':True,'originalFilesOverwritten':False,'processesStarted':0,'authorityChanged':False,'requestDeadlineChanged':False}
    fd = os.open(destination / 'candidate.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w') as stream: json.dump(value,stream,separators=(',',':'));stream.flush();os.fsync(stream.fileno())
    return value


if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--original',type=pathlib.Path,required=True);p.add_argument('--destination',type=pathlib.Path,required=True);a=p.parse_args();print(json.dumps(build(a.original,a.destination)))
