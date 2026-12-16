#!/usr/bin/env python3
"""Private candidate7: full-ICE STUN request attributes; no crypto/guard relaxation."""
import argparse
import hashlib
import importlib.util
import json
import os
import pathlib
import shutil
import time

DTLS_SHA='310d6bf0fe5c7ca8ea75bf907dbfb4d04d3951e320291a4f99ccc3e56e41a864'
WHIP_SHA='b67021f05416cc21b356c191e2e88d90db2754089ffa7e999882cc9f63e6c94c'
OLD_BINARY_SHA='42fa0a5faf817f473e3e94f7166856219cfc661f65e5476d21beb2232193303a'

def patch_whip(raw):
    if hashlib.sha256(raw).hexdigest()!=WHIP_SHA:raise ValueError('The signed FFmpeg8.0.4 WHIP source differs')
    s=raw.decode()
    replacements=[
      ('    STUN_ATTR_USERNAME                  = 0x0006,', '    STUN_ATTR_PRIORITY                  = 0x0024,\n    STUN_ATTR_ICE_CONTROLLING           = 0x802A,\n    STUN_ATTR_USERNAME                  = 0x0006,'),
      ('    AVLFG rnd;', '    AVLFG rnd;\n    uint64_t ice_controlling_tie_breaker;'),
      ('    snprintf(whip->ice_ufrag_local, sizeof(whip->ice_ufrag_local),', '    whip->ice_controlling_tie_breaker = ((uint64_t)av_lfg_get(&whip->rnd) << 32) | av_lfg_get(&whip->rnd);\n\n    snprintf(whip->ice_ufrag_local, sizeof(whip->ice_ufrag_local),'),
      ('    /* Write the use-candidate attribute */', '    /* Full ICE peers require priority and one stable controlling tie breaker. */\n    avio_wb16(pb, STUN_ATTR_PRIORITY);\n    avio_wb16(pb, 4);\n    avio_wb32(pb, 0x7EFFFFFF);\n    avio_wb16(pb, STUN_ATTR_ICE_CONTROLLING);\n    avio_wb16(pb, 8);\n    avio_wb64(pb, whip->ice_controlling_tie_breaker);\n\n    /* Write the use-candidate attribute */')]
    for before,after in replacements:
        if s.count(before)!=1:raise ValueError('Only the exact four scoped STUN source replacements are supported')
        s=s.replace(before,after)
    return s.encode()

def load_dtls():
    p=pathlib.Path(__file__).with_name('video-direct-whip-dtls-candidate.py')
    if hashlib.sha256(p.read_bytes()).hexdigest()!=DTLS_SHA:raise ValueError('Preserved candidate4 builder differs')
    spec=importlib.util.spec_from_file_location('dtls_candidate4',p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

def compile_candidate():
    dtls=load_dtls();static=dtls.load_static();base=static.load_base();base.require(os.getuid()!=0,'Private build is never root');os.sched_setaffinity(0,{max(os.sched_getaffinity(0))});os.nice(19);base.capacity()
    root=static.ROOT;old=root/'dtls-candidate4';source=root/'source/ffmpeg-8.0.4/libavformat/whip.c'
    base.require(base.digest(old/'ffmpeg')==OLD_BINARY_SHA and base.digest(root/'sources.json')==static.SOURCES_SHA,'Preserved binary and signed-source receipt differ')
    patched=patch_whip(source.read_bytes());target=root/'ice-candidate7'
    # Copy only the previous private build objects. The new local whip.c overrides
    # the original source through make's ordinary current-directory lookup.
    shutil.copytree(old,target,symlinks=True);os.chmod(target,0o700)
    local=target/'libavformat/whip.c';base.require(not local.exists(),'Never overwrite a source or previous candidate')
    fd=os.open(local,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'wb')as f:f.write(patched);f.flush();os.fsync(f.fileno())
    # The relocated C file still needs its unchanged same-library headers.
    for header in sorted(source.parent.glob('*.h')):shutil.copy2(header,target/'libavformat'/header.name)
    base.save(target/'ice-intent.json',{'version':1,'at':int(time.time()*1000),'candidate':7,'sourceSha256':base.digest(pathlib.Path(__file__)),'originalWhipSha256':WHIP_SHA,'patchedWhipSha256':base.digest(local),'previousBinarySha256':OLD_BINARY_SHA,'gpuUsed':False,'externalPublication':False,'securityRelaxed':False,'handshakeTimeoutChanged':False})
    configure=base.run(dtls.configure_argv(static,root/'prefix')+['--enable-muxer=rtp'],'53-ice-rtp-ffmpeg-configure',target,120)
    phase=base.run(['make','-j1','ffmpeg'],'54-ice-rtp-ffmpeg-build',target,120)
    result={'version':1,'profile':'vlampie-v51-direct-whip-ice-build','candidate':7,'at':int(time.time()*1000),'binary':str(target/'ffmpeg'),'binarySha256':base.digest(target/'ffmpeg'),'binaryBytes':(target/'ffmpeg').stat().st_size,'patchedWhipSha256':base.digest(local),'originalWhipSha256':base.digest(source),'previousBinarySha256':base.digest(old/'ffmpeg'),'sourceSha256':base.digest(pathlib.Path(__file__)),'configurePhase':configure,'phase':phase,'gpuUsed':False,'actualWhipTested':False,'originalFilesPreserved':True}
    base.require(result['originalWhipSha256']==WHIP_SHA and result['previousBinarySha256']==OLD_BINARY_SHA,'Original source or binary changed');base.save(target/'ice-build.json',result);return result

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--compile-ice-candidate7',action='store_true');a=p.parse_args();print(json.dumps(compile_candidate()if a.compile_ice_candidate7 else {'version':1,'readOnly':True,'candidate':7,'originalWhipSha256':WHIP_SHA,'gpuUsed':False}))
