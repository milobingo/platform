#!/usr/bin/env python3
"""One reviewed adapter-only repair; default is strictly read-only inspection.

Only --execute-once with a fresh authenticated checkpoint can SIGTERM the exact
old adapter and start the pinned derivative once. No escalation or auto-retry.
Unreal/publisher/receiver/clock, original scope, journal and config stay intact.
"""
import argparse
import copy
import hashlib
import json
import os
import pathlib
import re
import select
import signal
import stat
import subprocess
import threading
import time

R=pathlib.Path('/tmp/vlampie-v51-staging-full-show-r4-20261216')
I=pathlib.Path('/dev/shm/vlampie-v51-staging-full-show-r4-20261216/ipc')
CANDIDATE=pathlib.Path('/tmp/vlampie-v51-r4-artifact-alias-adapter-20261217')
NODE='/tmp/vlampie-v5-tools-20261215/node-v24.18.0-linux-x64/bin/node'
CONFIG=R/'private/adapter.json'
OLD_MANIFEST=R/'private/actual-eight-role-processes.json'
WORK=R/'private/artifact-alias-repair-20261217'
UNTIL=1797477672196
GAME='6927c706-5b2c-4170-8499-9d9a90af449e'
ENGINE='6638053d-12b0-425a-8db6-c26b0baa5163'
CAPTURE='01a28146-926d-743f-9e59-2119dfb25dcd'
RESULT='aff6d720-cef3-4919-a9f8-17e0a75a7339'
OLD_PREP='12bafec0-f2dc-4fbb-9ab7-e00599175a4f'
EPOCH='9be59b5c-2db5-4b74-8b5a-e7d7224eed81'
BUILD='08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'
HASH=re.compile(r'^[a-f0-9]{64}$')
PINS={str(OLD_MANIFEST):'be5e0dce55c646d459f7f8075050e05d701dd1189c2f0608e26b7e7e208341db',
 str(CONFIG):'1e70f393b699c37e325c4f8eed11584b5eb204a4536028245170d459b2991a11',
 str(R/'private/session-metadata.json'):'25b48f5e48d935aa9ca17d503d2ba1212a497f741bd41ce421c4518eb43da746',
 str(R/'private/issued-scope.json'):'5b877f72adf2e53428629593dac487016f16076850bf94a4d19132e77c76d25c',
 str(CANDIDATE/'adapter.mjs'):'e2ea44d6f85563d19045d95a76eeac1a7120b4a19bbbc4d8d4617c2c2eb0b9d5',
 str(CANDIDATE/'native-artifact-alias-r4.mjs'):'c6d91478d8f9bb3f55668b63da27ea4148ee5789c4fe20590767163eb9ea7e2c',
 NODE:'41a74efb34cbde5c7632cdac0cf8bd1a14d0b8d73dc1e82755014d9a9ce70f5c',
 '/tmp/vlampie-v51-native-20261216/project/Binaries/Linux/libUnrealEditor-DuindorpLive.so':BUILD,
 '/workspace/Vlampie/Codex-V51-20261216/originals-before.json':'625654d7d2f1a75fada3850399bb095a7bfd8847b094af8402e9d066d98ae2c4'}


def require(ok,message):
    if not ok:raise ValueError(message)


def now():return int(time.time()*1000)
def sha(raw):return hashlib.sha256(raw).hexdigest()


def sync_directory(path):
    fd=os.open(path,os.O_RDONLY|os.O_DIRECTORY)
    try:os.fsync(fd)
    finally:os.close(fd)


def private(path,maximum=1048576):
    require(path.resolve()==path,'Private path must be canonical without aliases')
    fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW)
    with os.fdopen(fd,'rb') as stream:
        st=os.fstat(stream.fileno())
        require(st.st_uid==1000 and stat.S_IMODE(st.st_mode)==0o600 and stat.S_ISREG(st.st_mode) and
            st.st_nlink==1 and st.st_size<=maximum,'Owned private regular file required')
        raw=stream.read(maximum+1)
        require(len(raw)==st.st_size,'Private file changed while reading')
        return raw


def save(path,value):
    raw=(json.dumps(value,indent=2)+'\n').encode()
    save_raw(path,raw)
    return sha(raw)


def save_raw(path,raw):
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'wb') as stream:stream.write(raw);stream.flush();os.fsync(stream.fileno())
    sync_directory(path.parent)


def identity(pid):
    p=pathlib.Path('/proc')/str(pid);raw=(p/'stat').read_text();fields=raw[raw.rfind(')')+2:].split();command=(p/'cmdline').read_bytes()
    require(fields[0] not in ['Z','X'],'Owned process is no longer live')
    return {'pid':pid,'uid':p.stat().st_uid,'startTicks':fields[19],'cmdSha256':sha(command),'executable':str((p/'exe').resolve())}


def matches(actual,row):
    require(actual['pid']==row['pid'] and actual['uid']==row['uid']==1000 and str(actual['startTicks'])==str(row['startTicks']) and
        actual['cmdSha256']==row['cmdSha256'] and actual['executable']==row['executable'],'Exact actual owned process changed')


def validate_checkpoint(value,at):
    require(value.get('version')==1 and value.get('profile')=='vlampie-v51-r4-artifact-alias-repair-checkpoint' and
        value.get('gameId')==GAME and value.get('generation')==15 and value.get('expiresAt')==UNTIL and
        type(value.get('at')) is int and value['at']<=at<=value['at']+5000 and at<UNTIL,
        'Fresh original R4 checkpoint required')
    expected={'source':'2d','paused':False,'resultId':RESULT,'presentationId':OLD_PREP,'released':False,
              'nativeStatus':'failed','appliedAt':None,'presenting':False,'voiceIdle':True,
              'noPendingBall':True,'programmeConnected':True,'fullRunnerInactive':True}
    require(all(type(value.get(k)) is type(v) and value.get(k)==v for k,v in expected.items()),
        'Unrevealed failed result/source/voice checkpoint changed')
    require(type(value.get('canonicalSha256')) is str and HASH.fullmatch(value['canonicalSha256']),'Canonical read-only seal required')
    return value


def validate_neutral(packet,previous_ack,at):
    s=packet.get('snapshot',{})
    require(packet.get('gameId')==GAME and packet.get('generation')==15 and packet.get('engineId')==ENGINE and
        packet.get('environment')=='https://milo-staging.dgwebservices.nl' and packet.get('profile')=='duindorp-v22' and
        packet.get('sessionId') and packet['sessionId']!=previous_ack['sessionId'] and
        packet.get('recovery') is True and packet.get('reveal') is None and packet.get('replayAudio') is False and
        packet.get('programmeSource')=='2d' and not packet.get('resultPresentation') and
        all(x.get('recovered') is True for x in packet.get('commands',[])) and
        s.get('audio')=={'owner':'existing-output','speaking':False,'mouth':0} and
        s.get('epoch')==EPOCH and s.get('hold')=='result' and s.get('scene')=='checking' and s.get('drawn')==previous_ack['drawn'] and
        s.get('lastNumber')==previous_ack['lastNumber'] and not s.get('result') and not s.get('callMagic') and
        type(packet.get('issuedAt')) is int and at-1500<=packet['issuedAt']<=at+500 and
        type(packet.get('expiresAt')) is int and at<packet['expiresAt']<=UNTIL,
        'First recovery packet is not the unchanged neutral checking board')
    return packet


def validate_ack(ack,packet,at):
    state=ack.get('resultState',{})
    require(ack.get('status')=='applied' and ack.get('captureId')==CAPTURE and
        ack.get('gameId')==GAME and ack.get('engineId')==ENGINE and ack.get('generation')==15 and
        ack.get('sessionId')==packet['sessionId'] and ack.get('sequence')==packet['sequence'] and
        ack.get('nativeBuildSha256')==BUILD and ack.get('appliedVersion')==packet['snapshot']['version'] and
        ack.get('drawn')==packet['snapshot']['drawn'] and ack.get('lastNumber')==packet['snapshot']['lastNumber'] and
        ack.get('localAudio') is False and ack.get('audioOwner')=='existing-output' and
        ack.get('programmeSource')=='2d' and ack.get('programmeConfirmed') is False and
        type(ack.get('capturedAt')) is int and at-1500<=ack['capturedAt']<=at+500 and at<UNTIL and
        state.get('loaded') is False and state.get('visible') is False and state.get('released') is False,
        'Matching first native ACK changed')
    return ack


class FirstRecovery:
    """The first changed session is final evidence, including a rejected packet."""
    def __init__(self,previous_ack):self.previous_ack=previous_ack;self.packet=None;self.error=None
    def observe(self,packet,at):
        if self.packet is None and packet.get('sessionId')!=self.previous_ack['sessionId']:
            self.packet=copy.deepcopy(packet)
            try:validate_neutral(packet,self.previous_ack,at)
            except (ValueError,KeyError,TypeError) as error:self.error=error
        return self.packet


def fresh_timestamp(value,at,maximum):
    return type(value) is int and at-maximum<=value<=at+500


def inspect():
    require(now()<UNTIL,'Original scope expired')
    for path,expected in PINS.items():require(sha(pathlib.Path(path).read_bytes())==expected,'Reviewed input bytes changed')
    for p in [CANDIDATE/'adapter.mjs',CANDIDATE/'native-artifact-alias-r4.mjs',CONFIG,R/'private/session-metadata.json',R/'private/issued-scope.json']:
        private(p)
    value=json.loads(private(OLD_MANIFEST));require(len(value['processes'])==8,'Original eight-role ledger required')
    require({x['role'] for x in value['processes']}=={'native','adapter','sidecar','geometry','programme-jpeg','preview-jpeg','programme','telemetry'},'Eight exact original roles required')
    for row in value['processes']:
        matches(identity(row['pid']),row)
        for source in row['files']:require(sha(pathlib.Path(source['path']).read_bytes())==source['sha256'],'Original role source/config changed')
    old=next(x for x in value['processes'] if x['role']=='adapter')
    require(old['pid']==258954 and str(old['startTicks'])=='257807112' and
        old['cmdSha256']=='bafadf3417615f19064fb3a176afcbd145bdf0ea5c2fba35d5d0447f59e0a685','Original adapter identity differs')
    ack=json.loads((I/'response-v5.json').read_bytes());frame=json.loads((R/'capture/frame.json').read_bytes());at=now()
    require(ack.get('status')=='applied' and fresh_timestamp(ack.get('capturedAt'),at,5000) and
        ack.get('captureId')==frame.get('captureId')==CAPTURE and frame.get('generation')==15 and
        fresh_timestamp(frame.get('capturedAt'),at,1000) and not ack['resultState']['loaded'] and
        not ack['resultState']['visible'] and not ack['resultState']['released'],'Current native preparation/capture is not the unchanged hidden state')
    failed=json.loads((I/'private-result-response-v5.json').read_bytes())
    require(failed.get('status')=='failed' and failed.get('presentationId')==OLD_PREP and failed.get('resultId')==RESULT,'Original failed receipt differs')
    observation=json.loads(pathlib.Path('/tmp/vlampie-v51-programme-full-r4-20261216/run/latest-observation.json').read_bytes())
    require(observation.get('source')=='2d' and fresh_timestamp(observation.get('at'),at,5000),'Existing 2D programme is not current')
    return value,old,ack


def signal_old_once(old,checkpoint):
    validate_checkpoint(checkpoint,now());fd=os.pidfd_open(old['pid'],0)
    try:
        matches(identity(old['pid']),old)
        validate_checkpoint(checkpoint,now())
        signal.pidfd_send_signal(fd,signal.SIGTERM,None,0)
        waiter=select.poll();waiter.register(fd,select.POLLIN)
        require(waiter.poll(8000),'Old adapter did not exit after normal SIGTERM; no escalation/start')
    finally:os.close(fd)


def launch_sources():
    require(now()<UNTIL,'Original scope expired before spawn')
    for path in [CANDIDATE/'adapter.mjs',CANDIDATE/'native-artifact-alias-r4.mjs',CONFIG]:
        require(sha(private(path))==PINS[str(path)],'Pinned launch source/config changed before spawn')
    require(sha(pathlib.Path(NODE).read_bytes())==PINS[NODE],'Pinned Node executable changed before spawn')


def execute(checkpoint_path,checkpoint_sha):
    raw=private(checkpoint_path);require(sha(raw)==checkpoint_sha,'Actual fresh checkpoint bytes differ')
    checkpoint=validate_checkpoint(json.loads(raw),now())
    ledger,old,previous_ack=inspect()
    require(not WORK.exists(),'One repair intent already exists; preserve it')
    WORK.mkdir(mode=0o700);sync_directory(WORK.parent)
    save(WORK/'intent.json',{'profile':'r4-known-artifact-path-repair','at':now(),'checkpointSha256':checkpoint_sha,
        'oldIdentity':identity(old['pid']),'candidateSha256':PINS[str(CANDIDATE/'adapter.mjs')],
        'scopeExtended':False,'plannedFault':False})
    signal_old_once(old,checkpoint)
    save(WORK/'old-kernel-exit.json',{'identity':old,'observedAt':now(),'method':'pidfd-after-sigterm','kernelExitObserved':True})
    old_ack=json.loads((I/'response-v5.json').read_bytes())
    require(old_ack.get('sessionId')==previous_ack['sessionId'],'Old session ACK changed before spawn')
    save(WORK/'last-observed-old-native-ack.json',old_ack)
    config=json.loads(private(CONFIG));journal=pathlib.Path(config['journalFile'])
    require(journal==R/'private/adapter-journal.json','Existing exact private journal path required')
    archive=WORK/'old';archive.mkdir(mode=0o700);sync_directory(WORK)
    for p in [journal,I/'private-result-v5.json',I/'private-result-response-v5.json']:
        save_raw(archive/p.name,private(p))
    journal_sha=sha(private(journal));launch_sources();validate_checkpoint(checkpoint,now())
    first=FirstRecovery(previous_ack);matched=[];errors=[];watching=True
    def watch():
        while watching and now()<UNTIL and not errors and not matched:
            try:
                packet=json.loads((I/'platform-v5.json').read_bytes())
                if first.packet is None and packet.get('sessionId')!=previous_ack['sessionId']:
                    save(WORK/'first-session-packet.json',packet);first.observe(packet,now())
                    if first.error:errors.append(first.error);break
                if first.packet:
                    ack=json.loads((I/'response-v5.json').read_bytes());p=first.packet
                    if ack.get('sessionId')==p['sessionId'] and ack.get('sequence')==p['sequence']:
                        validate_ack(ack,p,now());save(WORK/'first-neutral-ack.json',ack);matched.append(ack)
            except (OSError,json.JSONDecodeError):pass
            except (ValueError,KeyError,TypeError) as error:errors.append(error)
            time.sleep(.005)
    thread=threading.Thread(target=watch,daemon=True);thread.start()
    log=os.open(WORK/'new-adapter.log',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    try:
        target=subprocess.Popen([NODE,str(CANDIDATE/'adapter.mjs'),str(CONFIG)],stdin=subprocess.DEVNULL,
            stdout=log,stderr=subprocess.STDOUT,start_new_session=True,env={**os.environ,'HOME':'/home/ubuntu','TMPDIR':'/tmp'})
    finally:os.close(log)
    save(WORK/'new-start.json',{'at':now(),'pid':target.pid,'journalSha256BeforeStart':journal_sha,'scopeExtended':False})
    try:
        deadline=min(now()+90000,UNTIL)
        while now()<deadline and target.poll() is None and not matched and not errors:time.sleep(.02)
        require(not errors,'First recovery packet/ACK rejected; preserve it and do not relaunch')
        require(matched and target.poll() is None,'New adapter did not prove first neutral matching ACK; no automatic second launch')
        require(now()<UNTIL,'Original scope expired before confirmed repair')
        actual=identity(target.pid)
        require(actual['uid']==1000 and actual['executable']==NODE,'New adapter identity differs')
        cmd=(pathlib.Path('/proc')/str(target.pid)/'cmdline').read_bytes()
        require([x.decode() for x in cmd.split(b'\0') if x]==[NODE,str(CANDIDATE/'adapter.mjs'),str(CONFIG)],'New adapter arguments differ')
        row={'role':'adapter',**actual,'argv':[NODE,str(CANDIDATE/'adapter.mjs'),str(CONFIG)],'files':[]}
        for path,secret in [(CANDIDATE/'adapter.mjs',False),(CANDIDATE/'native-artifact-alias-r4.mjs',False),(CONFIG,True)]:
            data=private(path);require(sha(data)==PINS[str(path)],'New source/config changed')
            row['files'].append({'path':str(path),'private':secret,'bytes':len(data),'sha256':sha(data)})
        for oldrow in ledger['processes']:
            if oldrow['role']!='adapter':matches(identity(oldrow['pid']),oldrow)
        ledger=copy.deepcopy(ledger);ledger['processes']=[row if x['role']=='adapter' else x for x in ledger['processes']]
        ledger['at']=now();ledger_path=R/'private/actual-eight-role-processes-after-artifact-alias.json';ledger_sha=save(ledger_path,ledger)
        result={'version':1,'profile':'vlampie-v51-r4-known-artifact-alias-repair','at':now(),'identity':actual,
            'neutralPacketSha256':sha(private(WORK/'first-session-packet.json')),
            'neutralAckSha256':sha(private(WORK/'first-neutral-ack.json')),'captureIdUnchanged':True,
            'observedAcknowledgementGapMs':matched[0]['capturedAt']-old_ack['capturedAt'],
            'oldAckCapturedAt':old_ack['capturedAt'],'firstNeutralAckCapturedAt':matched[0]['capturedAt'],
            'gapIsSampledAcknowledgementDifference':True,
            'oldManifestSha256':PINS[str(OLD_MANIFEST)],'newManifestFile':str(ledger_path),'newManifestSha256':ledger_sha,
            'plannedFault':False,'nativeRestarted':False,'publisherRestarted':False,'scopeExtended':False,
            'configChanged':False,'journalEdited':False,'historicalCueReplayed':False}
        save(WORK/'completed.json',result);return result
    finally:
        watching=False;thread.join(timeout=1)


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--execute-once',action='store_true')
    parser.add_argument('--checkpoint',type=pathlib.Path);parser.add_argument('--checkpoint-sha256');parser.add_argument('--self-sha256',required=True)
    args=parser.parse_args();require(sha(pathlib.Path(__file__).read_bytes())==args.self_sha256,'Controller source changed')
    if os.getuid()==0:os.setgroups([]);os.setgid(1000);os.setuid(1000)
    require(os.getuid()==1000,'Studio UID1000 required');os.umask(0o077)
    if args.execute_once:
        require(args.checkpoint is not None and HASH.fullmatch(args.checkpoint_sha256 or ''),'Actual checkpoint path/SHA required')
        try:result=execute(args.checkpoint,args.checkpoint_sha256)
        except BaseException as error:
            if WORK.exists():save(WORK/('failure-'+str(now())+'.json'),{'at':now(),'type':type(error).__name__,'reason':str(error),'automaticSecondLaunch':False})
            raise
    else:
        _,old,ack=inspect();result={'inspectionOnly':True,'processesStarted':0,'signalsSent':0,
            'oldIdentity':identity(old['pid']),'captureId':ack['captureId'],'candidateSha256':PINS[str(CANDIDATE/'adapter.mjs')]}
    print(json.dumps(result))


if __name__=='__main__':main()
