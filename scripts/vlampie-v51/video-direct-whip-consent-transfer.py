#!/usr/bin/env python3
"""Append-only transfer of one compiled component; never executes it or uses GPU."""
import argparse
import base64
import hashlib
import json
import os
import pathlib
import stat
import zlib

ROOT = pathlib.Path('/tmp/vlampie-v51-direct-whip-consent-component-20261216')
BINARY_SHA = '29c9e332ebf867bcb960d22e7f5235d59d8f7324cfdd8cf4649f160ccb49c2f0'
BINARY_BYTES = 6547744
MAX_COMPRESSED = 4*1024*1024
CHUNK_BYTES = 96*1024
OWNER = 1000


def require(value):
    if not value:
        raise ValueError('The exact owned component transfer differs')


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def put(path, raw):
    with path.open('xb') as f:
        os.fchmod(f.fileno(),0o600);f.write(raw);f.flush();os.fsync(f.fileno())
    fd=os.open(path.parent,os.O_RDONLY|os.O_DIRECTORY)
    try:os.fsync(fd)
    finally:os.close(fd)


def directory():
    p=ROOT.lstat()
    require(ROOT.resolve()==ROOT and stat.S_ISDIR(p.st_mode) and not ROOT.is_symlink() and p.st_uid==OWNER and stat.S_IMODE(p.st_mode)==0o700)


def receive_chunk(offset, parts, expected):
    directory();require(type(offset)is int and offset>=0 and offset%CHUNK_BYTES==0 and len(parts)<=44 and all(isinstance(p,str)and len(p)<=3000 for p in parts))
    raw=base64.b64decode(''.join(parts),validate=True);require(0<len(raw)<=CHUNK_BYTES and sha(raw)==expected and offset+len(raw)<=MAX_COMPRESSED)
    path=ROOT/('chunk-'+str(offset)+'.bin');put(path,raw)
    return {'version':1,'offset':offset,'bytes':len(raw),'sha256':sha(raw),'writtenOnce':True,'executed':False}


def finish(compressed_bytes, compressed_sha):
    directory();require(type(compressed_bytes)is int and 0<compressed_bytes<=MAX_COMPRESSED)
    digest=hashlib.sha256();decoder=zlib.decompressobj(16+zlib.MAX_WBITS);result=bytearray()
    for offset in range(0,compressed_bytes,CHUNK_BYTES):
        p=ROOT/('chunk-'+str(offset)+'.bin');i=p.lstat();require(stat.S_ISREG(i.st_mode)and not p.is_symlink()and i.st_uid==OWNER and stat.S_IMODE(i.st_mode)==0o600 and i.st_nlink==1)
        raw=p.read_bytes();require(len(raw)==min(CHUNK_BYTES,compressed_bytes-offset));digest.update(raw);result.extend(decoder.decompress(raw,BINARY_BYTES+1-len(result)));require(len(result)<=BINARY_BYTES and not decoder.unconsumed_tail)
    result.extend(decoder.flush(BINARY_BYTES+1-len(result)))
    require(decoder.eof and not decoder.unused_data and len(result)==BINARY_BYTES and sha(result)==BINARY_SHA and digest.hexdigest()==compressed_sha)
    binary=ROOT/'ffmpeg-candidate8';put(binary,result);binary.chmod(0o700)
    value={'version':1,'binary':str(binary),'bytes':len(result),'sha256':BINARY_SHA,'compressedBytes':compressed_bytes,'compressedSha256':compressed_sha,'chunksPreserved':True,'executed':False,'gpuUsed':False,'whipSessionStarted':False}
    put(ROOT/'transfer-complete.json',(json.dumps(value,separators=(',',':'))+'\n').encode());return value


def main():
    p=argparse.ArgumentParser(description=__doc__);g=p.add_mutually_exclusive_group();g.add_argument('--begin',action='store_true');g.add_argument('--chunk',type=int);g.add_argument('--finish',action='store_true');p.add_argument('--part',nargs='+',default=[]);p.add_argument('--sha256');p.add_argument('--bytes',type=int);a=p.parse_args()
    if not(a.begin or a.chunk is not None or a.finish):return {'version':1,'readOnly':True,'root':str(ROOT),'binarySha256':BINARY_SHA,'bytes':BINARY_BYTES,'processesStarted':0}
    if os.getuid()==0:os.setgroups([]);os.setgid(1000);os.setuid(1000)
    require(os.getuid()==OWNER)
    if a.begin:ROOT.mkdir(mode=0o700);return {'version':1,'begun':True,'root':str(ROOT),'executed':False}
    if a.chunk is not None:return receive_chunk(a.chunk,a.part,a.sha256)
    return finish(a.bytes,a.sha256)

if __name__=='__main__':print(json.dumps(main(),separators=(',',':')))
