#!/usr/bin/env python3
"""Append-only finite fault/end/recovery derivative for the new alias adapter.

Reads only a byte-pinned six-file JPEG guard bundle and the original 202 recovery
source. Writes a new private source bundle; never imports or executes its modules.
"""
import argparse
import hashlib
import json
import os
import pathlib

SOURCE_MANIFEST='8da2a32c2be38dbd6c3bc622a2fb688e6b7ee1772aa4410e8ae8814fb0131d08'
END_SHA='7260071301dc0ea214484b52e227f472a464c97c14350a853b2546d4e0922ecc'
COMMON_SHA='073138274fe667231f3434594e9e6876d37d06b052b07122d1dfe63e95b89f2c'
RECOVERY_SHA='15ae64e9503a57870a3fe31a2b4ec0ce37686c064f02ef048914f35a0982409a'
FILES={'diagnostics/'+n for n in ['video-r4-process-control.py','video-r4-end-cleanup.py','video-r4-fault-common.py','video-r4-after-seven-process.py','video-r4-eighth-process-control.py']}|{'native/private_issued_scope_v51_r4.py'}
NEW_ROOT='/tmp/vlampie-v51-r4-fault-tools-v3-artifact-alias-20261217'
ADAPTER='/tmp/vlampie-v51-r4-artifact-alias-adapter-20261217/adapter.mjs'
HELPER='/tmp/vlampie-v51-r4-artifact-alias-adapter-20261217/native-artifact-alias-r4.mjs'
ARGV_ANCHOR=b"    if role == 'adapter':\n        helper('video-r4-process-control.py').validate_argv(role, args)"
ARGV_INSERT=("    if role == 'adapter' and args == [NODE, '"+ADAPTER+"', str(RUNTIME / 'private/adapter.json')]:\n        return\n").encode()
FILES_ANCHOR=b"    role, args = row['role'], row['argv']\n"
FILES_INSERT=("    if role == 'adapter' and args == [NODE, '"+ADAPTER+"', str(RUNTIME / 'private/adapter.json')]:\n        return [(pathlib.Path(args[1]), False), (pathlib.Path('"+HELPER+"'), False), (pathlib.Path(args[2]), True)]\n").encode()
OLD_FAULT=b"FAULT = pathlib.Path('/tmp/vlampie-v51-native-r4-fault-tools-v1-20261216')"
NEW_FAULT=("FAULT = pathlib.Path('"+NEW_ROOT+"')").encode()


def require(ok,message):
    if not ok:raise ValueError(message)


def sha(raw):return hashlib.sha256(raw).hexdigest()


def derive(end,common,recovery):
    require(sha(end)==END_SHA and sha(common)==COMMON_SHA and sha(recovery)==RECOVERY_SHA,'Exact reviewed original guard/recovery bytes required')
    require(end.count(ARGV_ANCHOR)==1 and end.count(FILES_ANCHOR)==1 and common.count(END_SHA.encode())==1 and recovery.count(OLD_FAULT)==1,'Exact finite anchors required')
    changed=end.replace(ARGV_ANCHOR,ARGV_INSERT+ARGV_ANCHOR).replace(FILES_ANCHOR,FILES_ANCHOR+FILES_INSERT)
    pinned=common.replace(END_SHA.encode(),sha(changed).encode())
    recovered=recovery.replace(OLD_FAULT,NEW_FAULT)
    require(changed.replace(ARGV_INSERT,b'',1).replace(FILES_INSERT,b'',1)==end and
        pinned.replace(sha(changed).encode(),END_SHA.encode())==common and recovered.replace(NEW_FAULT,OLD_FAULT)==recovery,
        'Only exact alias argv/source pins and fault-root may change')
    for name,value in [('end',changed),('common',pinned),('recovery',recovered)]:compile(value,name,'exec')
    return changed,pinned,recovered


def write(path,raw):
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'wb') as stream:stream.write(raw);stream.flush();os.fsync(stream.fileno())


def build(source,destination,recovery_source):
    source,destination,recovery_source=map(pathlib.Path,[source,destination,recovery_source])
    require(source.is_absolute() and source.resolve()==source and destination.is_absolute() and destination.resolve()==destination and not destination.exists(),'New canonical private destination required')
    st=destination.parent.stat();require(st.st_uid==os.getuid() and st.st_mode&0o077==0,'Own private parent required')
    manifest_raw=(source/'bundle-manifest.json').read_bytes();require(sha(manifest_raw)==SOURCE_MANIFEST,'Reviewed JPEG guard manifest differs')
    manifest=json.loads(manifest_raw);require({r['path'] for r in manifest['files']}==FILES and len(manifest['files'])==6,'Exact six source files required')
    data={}
    for row in manifest['files']:
        p=source/row['path'];require(p.resolve()==p and not p.is_symlink(),'Canonical original guard source required')
        raw=p.read_bytes();require(len(raw)==row['bytes'] and sha(raw)==row['sha256'],'Original guard source changed');data[row['path']]=raw
    before={n:sha(v) for n,v in data.items()};recovery=recovery_source.read_bytes()
    end,common,recovered=derive(data['diagnostics/video-r4-end-cleanup.py'],data['diagnostics/video-r4-fault-common.py'],recovery)
    data['diagnostics/video-r4-end-cleanup.py']=end;data['diagnostics/video-r4-fault-common.py']=common
    destination.mkdir(mode=0o700)
    for name,raw in data.items():
        p=destination/name;p.parent.mkdir(mode=0o700,exist_ok=True);write(p,raw)
    value={**manifest,'files':sorted([{'path':n,'bytes':len(v),'sha256':sha(v)} for n,v in data.items()],key=lambda r:r['path']),
        'derivation':{'profile':'one-exact-artifact-alias-adapter-argv','sourceManifestSha256':SOURCE_MANIFEST,
            'originalFilesSha256':before,'runtime202Modified':False,'originalSourcesUnchanged':True,
            'processesStarted':0,'signalsSent':0}}
    write(destination/'bundle-manifest.json',(json.dumps(value,sort_keys=True)+'\n').encode())
    write(destination/'recover-role-r4.py',recovered)
    proof={'version':1,'profile':'vlampie-v51-r4-artifact-alias-fault-derivative','manifestSha256':sha((destination/'bundle-manifest.json').read_bytes()),
        'endSha256':sha(end),'commonSha256':sha(common),'recoverySha256':sha(recovered),'recoveryOriginalSha256':RECOVERY_SHA,
        'recoveryDifference':'FAULT root only; existing actual-role argv is retained','adapterPath':ADAPTER,'helperPath':HELPER,
        'processesStarted':0,'signalsSent':0,'modulesImported':False,'runtime202Modified':False}
    write(destination/'source-derivation.json',(json.dumps(proof,sort_keys=True)+'\n').encode())
    require((source/'bundle-manifest.json').read_bytes()==manifest_raw and recovery_source.read_bytes()==recovery and
        all(sha((source/n).read_bytes())==v for n,v in before.items()),'Original bytes changed during derivative')
    for folder in [destination/'diagnostics',destination/'native',destination,destination.parent]:
        fd=os.open(folder,os.O_RDONLY|os.O_DIRECTORY)
        try:os.fsync(fd)
        finally:os.close(fd)
    return proof


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('source',type=pathlib.Path);p.add_argument('destination',type=pathlib.Path)
    p.add_argument('--recovery-source',required=True,type=pathlib.Path);args=p.parse_args()
    print(json.dumps(build(args.source,args.destination,args.recovery_source)))
