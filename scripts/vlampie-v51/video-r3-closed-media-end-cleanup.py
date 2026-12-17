#!/usr/bin/env python3
"""Explicit failed-media R3 shutdown; never claims current verified programme.

The original v4 preservation, process identity, expiry and pidfd mechanics are
loaded byte-for-byte. Only this separately named failed checkpoint is admitted.
No API, restart, permission, renderer or media recovery exists in this tool.
"""
import hashlib
import importlib.util
import json
import pathlib
import re
import sys
import time

BASE_SHA = '8a2f6f161b9208ea513884b98b3420a7630d743d9c28229bf712f348b8af664a'
PROFILE = 'vlampie-v51-r3-closed-publication-loss-end-cleanup'
CHECKPOINT = 'closed-publication-loss-end-cleanup-checkpoint.json'
PUBLISHER = {'pid':241561,'uid':1000,'startTicks':'257232430','cmdSha256':'71d5a197025c54dc55e6db9b71ec4d725d40802f61c05e14a987b14b1a06f14e'}
FAILURE_AT = 1797459719552
OBSERVED_AT = 1797460566029
DIAGNOSTIC_SHA = '423633b2a6c1124e274c01f8261b5e06bf53035518a3bb9c25c8d5769d1678fc'
TERMINAL_SHA = 'c0d7c07c5a1e4f40dc32ece82e8e2f3b3d3c649489f78fdb6257eed5f777f98c'
ROLES_SHA = 'eecfb2df7e0c2ee804ce36cb1cadd5c23eb54922117bf89488672b2941d6f743'
RECORDING = '7c6f5c22-40e2-46cf-aaa9-8ed7441ad9ec'
OFFICIAL = {'drawnCount':66,'epoch':'4066c8ae-3569-4370-9d92-e30090106e04','drawCommitId':'256d3ac6-513f-4d88-ad85-bc171a24cb6b','lastNumber':15,'results':0}


def load_base():
    p=pathlib.Path(__file__).with_name('video-r3-end-cleanup.py')
    if p.is_symlink()or hashlib.sha256(p.read_bytes()).hexdigest()!=BASE_SHA:raise ValueError('Frozen original R3 v4 cleanup source differs')
    spec=importlib.util.spec_from_file_location('r3_closed_base',p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

base=load_base()
require=base.require


def validate_checkpoint(v,scope,metadata,now,original=None,original_raw=None):
    base.validate_binding(scope,metadata,now)
    require(v.get('version')==1 and v.get('profile')==PROFILE and all(v.get(k)==x for k,x in {'gameId':base.GAME,'marker':base.MARKER,'ownerId':base.OWNER,'origin':base.ORIGIN,'generation':metadata['generation'],'expiresAt':metadata['expiresAt']}.items()),'Only the same actual R3 failed-media shutdown is supported')
    require(type(v.get('at'))is int and now-30000<=v['at']<=now+500 and v.get('normalApiOnly')is True and v.get('scopeExtended')is False,'Fresh original-scope ordinary shutdown required')
    require(v.get('programmeSourceBeforeRevoke')=='2d' and v.get('programmeOutputBeforeRevoke')=='unavailable' and v.get('historical2DOnly')is True and all(v.get(k)is False for k in ['mediaRecovered','outputVerifiedNow','currentRecorderClaimed']),'Failed output must not be reported as current verified media')
    require(all(v.get(k)is True for k in ['broadcastEnded','engineGrantRevoked','compositorGrantRevoked','obsAccessRevoked','controlExpired','producerExpired','receiverFinalized','rawRehashConfirmed']),'Normal API shutdown, natural expiry and receiver finalization are mandatory')
    require(all(base.is_sha(v.get(k))for k in ['receiverProofSha256','receiverFinalizationSha256','canonicalBeforeSha256'])and v.get('canonicalAfterSha256')==v['canonicalBeforeSha256'],'Actual receiver hashes and unchanged official state required')
    p=v.get('preserved',{});require(p.get('status')in ['running','ended','finished']and(p.get('paused')is True or p['status']in ['ended','finished'])and all(p.get(k)is False for k in ['pending','resultHold','windowOpen','call','drawHold']),'No unresolved official work may be stopped')
    require(v.get('officialStateSeal')==OFFICIAL,'Actual retained66-ball board/result seal differs')
    history=v.get('history',{});require(history.get('hourPassed')is False and history.get('hourAcceptance')=='failed-no-hour-credit' and history.get('oldRawDeletion')is False,'Failed hours and historical received RAWs must remain explicit')
    failed=v.get('failedMedia',{});pub=failed.get('publisher',{})
    require(pub=={'identity':PUBLISHER,'kernelExitObserved':True,'kernelExitMethod':'proc-stat-enoent','observedAt':OBSERVED_AT,'reportedFailureAt':FAILURE_AT,'diagnosticSha256':DIAGNOSTIC_SHA,'terminalProofSha256':TERMINAL_SHA,'previousRoleManifestSha256':ROLES_SHA},'Exact archived programme identity, observed absence and failure provenance required')
    require(OBSERVED_AT<=v['at'],'Actual absence observation cannot come from the future')
    receiver=failed.get('receiver',{});rows=receiver.get('recordings',[])
    require(receiver.get('recordingId')==RECORDING and receiver.get('failed')is True and receiver.get('finalizationSha256')==v['receiverFinalizationSha256'] and base.is_sha(receiver.get('reportSha256'))and len(rows)==2,'Both actual closed received chapters and failed finalization are mandatory')
    require(len({x.get('recordingId')for x in rows})==2 and RECORDING in {x.get('recordingId')for x in rows}and len({x.get('file')for x in rows})==2,'Distinct original and replacement recordings are required')
    for x in rows:
        f=x.get('file','');require(re.fullmatch(r'[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}',x.get('recordingId',''))and isinstance(f,str)and f.startswith('/dev/shm/vlampie-v51-full-receiver-r3-')and pathlib.Path(f).is_absolute()and str(pathlib.Path(f))==f and '..'not in pathlib.Path(f).parts and f.endswith('.webm')and base.is_sha(x.get('sha256'))and type(x.get('bytes'))is int and x['bytes']>0 and x.get('complete')is True,'Only actual durable complete received RAW hashes are supported')
    actions=v.get('actions',[]);require(len(actions)==4 and [x.get('name')for x in actions]==['broadcast-stop','revoke-engine','revoke-compositor','revoke-obs'],'Exactly four ordinary API operations required')
    reference=v['at']
    if 'originalCleanupAt'in v:
        require(isinstance(original,dict)and isinstance(original_raw,bytes)and 'originalCleanupAt'not in original and base.digest(original_raw)==v.get('originalCleanupCheckpointSha256')and original.get('at')==v['originalCleanupAt']and v.get('revalidatedAt')==v['at'],'Actual immutable original cleanup provenance required')
        validate_checkpoint(original,scope,metadata,original['at'])
        excluded=['at','originalCleanupAt','originalCleanupCheckpointSha256','revalidatedAt','revalidation']
        require({k:x for k,x in v.items()if k not in excluded}=={k:x for k,x in original.items()if k!='at'},'Read-only reseal changed historical facts or action timestamps')
        require(v.get('revalidation')=={'method':'same-existing-context-inert-readonly-tab','ordinaryGetRequests':6,'appBundleLoaded':False,'producerBooted':False,'scopeExtended':False,'apiMutations':0},'Six current read-only observations, no action replay required')
        reference=original['at']
    require(all(x.get('status')==200 and type(x.get('at'))is int and type(x.get('responseAt'))is int and x['at']<=x['responseAt']<=reference and reference-x['at']<=180000 for x in actions),'Original operations must succeed within their original180-second window')
    return v


def read_checkpoint(scope,metadata):
    raw=base.file_bytes(base.RUNTIME/'private'/CHECKPOINT);v=json.loads(raw);old=base.file_bytes(base.RUNTIME/'private'/CHECKPOINT.replace('.json','-original.json'))if 'originalCleanupAt'in v else None
    validate_checkpoint(v,scope,metadata,int(time.time()*1000),json.loads(old)if old else None,old);return raw


_actual_identity=base.actual_identity

def actual_identity(row):
    result=_actual_identity(row)
    if row.get('role')=='programme':require(result.get('alreadyGone')is True and all(row.get(k)==v for k,v in PUBLISHER.items()),'The exact failed publisher must still be absent; no current publisher may be signalled')
    return result

base.validate_checkpoint=validate_checkpoint
base.read_checkpoint=read_checkpoint
base.actual_identity=actual_identity

if __name__=='__main__':
    require('--capture-from'not in sys.argv,'Use the already independently captured actual role manifest; no reconstructed identities')
    base.main()
