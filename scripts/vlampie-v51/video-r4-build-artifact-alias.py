#!/usr/bin/env python3
"""Append-only derivative of the exact actual R4 adapter; no runtime action."""
import argparse
import hashlib
import json
import os
import pathlib

ORIGINAL = 'bf0025e61614c7260ee95b69c31638a071e2fae54df0dbcd3184a7e5a18e6474'
BEFORE = 'await atomicJson(resolve5(directory, "private-result-v5.json"), packet);'
AFTER = 'await atomicJson(resolve5(directory, "private-result-v5.json"), await rewriteV51R4NativeArtifactPacket(packet, {directory, now}));'
PREFIX = 'import {rewriteV51R4NativeArtifactPacket} from "./native-artifact-alias-r4.mjs";\n'
VENDOR_RESOURCE = 'vendor/duindorp-v22-20261215/source-v22.json'
VENDOR_SHA = '8044c1aaf1933225cc7c7af385afd2e332e34f6a6b8622dab2b7efe9e7d6a8f9'


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def derive(raw):
    if sha(raw) != ORIGINAL:
        raise ValueError('The exact actual R4 adapter differs')
    text = raw.decode()
    if not text.startswith('#!/usr/bin/env node\n') or text.count(BEFORE) != 1 or 'rewriteV51R4NativeArtifactPacket' in text:
        raise ValueError('Exactly one private-result file write is required')
    first,body=text.split('\n',1)
    value = first+'\n'+PREFIX+body.replace(BEFORE, AFTER)
    if value.replace(PREFIX,'',1).replace(AFTER, BEFORE).encode() != raw:
        raise ValueError('Unrelated adapter code changed')
    return value.encode()


def build(original, destination):
    original,destination=pathlib.Path(original),pathlib.Path(destination)
    if not original.is_absolute() or original.resolve()!=original or original.is_symlink() or destination.exists() or not destination.is_absolute() or destination.resolve()!=destination:
        raise ValueError('Canonical original and exclusive new candidate required')
    if not destination.parent.is_dir() or destination.parent.stat().st_uid!=os.getuid() or destination.parent.stat().st_mode&0o777!=0o700:
        raise ValueError('Private owned candidate parent required')
    raw=original.read_bytes();candidate=derive(raw)
    resource=original.parent/VENDOR_RESOURCE
    if resource.resolve()!=resource or resource.is_symlink():
        raise ValueError('Canonical original geometry-source resource required')
    vendor=resource.read_bytes()
    if len(vendor)!=2380 or sha(vendor)!=VENDOR_SHA:
        raise ValueError('Exact unchanged V22 source manifest required beside relocated adapter')
    helper=pathlib.Path(__file__).with_name('native-artifact-alias-r4.mjs').read_bytes()
    destination.mkdir(mode=0o700)
    values={'adapter.mjs':candidate,'native-artifact-alias-r4.mjs':helper,VENDOR_RESOURCE:vendor}
    receipt={'version':1,'profile':'vlampie-v51-r4-native-artifact-lexical-alias-candidate',
        'originalAdapterSha256':sha(raw),'originalBytes':len(raw),'originalDependenciesRetained':True,
        'exactChangedWrites':1,'nativeBinaryChanged':False,'grantChanged':False,'expiryChanged':False,
        'geometryResourceSha256':VENDOR_SHA,'geometryResourceLookupRelativeToAdapter':True,
        'processesStarted':0,'files':[{'path':p,'bytes':len(v),'sha256':sha(v)} for p,v in values.items()]}
    values['candidate.json']=(json.dumps(receipt,indent=2)+'\n').encode()
    for name,value in values.items():
        (destination/name).parent.mkdir(mode=0o700,parents=True,exist_ok=True)
        fd=os.open(destination/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
        with os.fdopen(fd,'wb') as stream:
            stream.write(value);stream.flush();os.fsync(stream.fileno())
    if original.read_bytes()!=raw or resource.read_bytes()!=vendor:
        raise ValueError('Original source/resource changed during the append-only build')
    for path in [destination/'vendor/duindorp-v22-20261215',destination/'vendor',destination,destination.parent]:
        fd=os.open(path,os.O_RDONLY|os.O_DIRECTORY)
        try:os.fsync(fd)
        finally:os.close(fd)
    return receipt


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--original',required=True)
    parser.add_argument('--destination',required=True)
    args=parser.parse_args()
    print(json.dumps(build(args.original,args.destination)))
