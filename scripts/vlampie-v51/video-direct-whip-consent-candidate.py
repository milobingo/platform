#!/usr/bin/env python3
"""Private candidate8: answer existing ICE consent requests during media delivery."""
import argparse
import hashlib
import importlib.util
import json
import os
import pathlib
import shutil
import time
ICE_SOURCE_SHA='fea63139a4bf8479fb8144843c94de6e241dab8eb322654316b4b5e23c05f22e'
ICE_BINARY_SHA='c472c15d452e1aa2760620b90aa95e05047313d9e349e00cc6c761c6621c4fa7'
ICE_WHIp_SHA='f13d0bd050117986c52fb507fa2f1bfbe57ae56fcb1733b2fb9c2fdbf74a0ea1'
BEFORE='''    if (ret > 0) {
        if (is_dtls_packet(whip->buf, ret)) {'''
AFTER='''    if (ret > 0) {
        if (ice_is_binding_request(whip->buf, ret)) {
            if ((ret = ice_handle_binding_request(s, whip->buf, ret)) < 0)
                goto end;
        } else if (is_dtls_packet(whip->buf, ret)) {'''

def patch_consent(raw):
    if hashlib.sha256(raw).hexdigest()!=ICE_WHIp_SHA:raise ValueError('Exact tested candidate7 WHIP source required')
    s=raw.decode()
    if s.count(BEFORE)!=1:raise ValueError('One specific media-path response branch required')
    return s.replace(BEFORE,AFTER).encode()

def load_ice():
    p=pathlib.Path(__file__).with_name('video-direct-whip-ice-candidate.py')
    if hashlib.sha256(p.read_bytes()).hexdigest()!=ICE_SOURCE_SHA:raise ValueError('Tested candidate7 builder must be preserved')
    spec=importlib.util.spec_from_file_location('ice_candidate7',p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

def compile_candidate():
    ice=load_ice();dtls=ice.load_dtls();static=dtls.load_static();base=static.load_base();base.require(os.getuid()!=0,'Private build is never root');os.sched_setaffinity(0,{max(os.sched_getaffinity(0))});os.nice(19);base.capacity()
    root=static.ROOT;old=root/'ice-candidate7';base.require(base.digest(old/'ffmpeg')==ICE_BINARY_SHA,'Preserved candidate7 binary differs');original=(old/'libavformat/whip.c').read_bytes();patched=patch_consent(original);target=root/'consent-candidate8';shutil.copytree(old,target,symlinks=True);os.chmod(target,0o700)
    # Replace only the newly copied private C file; original candidate7 is immutable.
    p=target/'libavformat/whip.c';p.write_bytes(patched)
    with p.open('rb')as f:os.fsync(f.fileno())
    base.save(target/'consent-intent.json',{'version':1,'at':int(time.time()*1000),'sourceSha256':base.digest(pathlib.Path(__file__)),'originalWhipSha256':ICE_WHIp_SHA,'patchedWhipSha256':base.digest(p),'previousBinarySha256':ICE_BINARY_SHA,'onlyDelta':'answer existing ICE binding requests in media path using existing responder','handshakeTimeoutChanged':False,'certificateValidationRelaxed':False,'gpuUsed':False,'externalPublication':False})
    phase=base.run(['make','-j1','ffmpeg'],'61-consent-ffmpeg-build',target,120)
    value={'version':1,'profile':'vlampie-v51-direct-whip-consent-build','candidate':8,'at':int(time.time()*1000),'binary':str(target/'ffmpeg'),'binaryBytes':(target/'ffmpeg').stat().st_size,'binarySha256':base.digest(target/'ffmpeg'),'sourceSha256':base.digest(pathlib.Path(__file__)),'patchedWhipSha256':base.digest(p),'previousBinarySha256':base.digest(old/'ffmpeg'),'phase':phase,'gpuUsed':False,'originalFilesPreserved':True};base.require(value['previousBinarySha256']==ICE_BINARY_SHA and (old/'libavformat/whip.c').read_bytes()==original,'Previous candidate changed');base.save(target/'consent-build.json',value);return value

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--compile-consent-candidate8',action='store_true');a=p.parse_args();print(json.dumps(compile_candidate()if a.compile_consent_candidate8 else {'version':1,'readOnly':True,'candidate':8,'gpuUsed':False}))
