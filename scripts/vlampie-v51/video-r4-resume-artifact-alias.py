#!/usr/bin/env python3
"""One separately reviewed spawn after the observed local ten-second lease.

No signal, sidecar restart, lease edit, grant change or automatic retry exists.
The unsuccessful first start and exact old kernel-exit receipt remain immutable.
"""
import argparse
import copy
import hashlib
import importlib.util
import json
import os
import pathlib
import subprocess
import threading
import time

D=pathlib.Path('/tmp/vlampie-v51-r4-artifact-alias-adapter-20261217')
R=pathlib.Path('/tmp/vlampie-v51-staging-full-show-r4-20261216')
OLD=R/'private/artifact-alias-repair-20261217'
WORK=R/'private/artifact-alias-local-lease-continuation-20261217'
BASE=D/'repair-artifact-alias-paused.py'
BASE_SHA='f575a4a4ad0a3d4aef6045b1f25e508c757c4869af214f56e1270759be0f324b'
JOURNAL_SHA='b18d1a530d0bb98784a817017d5c90ad100ac96ba91bf660d500b9f4149ce111'
PROOFS={'old-kernel-exit.json':'7f6b27a3ad0d2041bc39e1e16fa16143a373680e25d4e71bbe1f95bd4b6efc13',
 'new-start.json':'80ba3a5c6fcc7302468160073ce01290368b09088401b718dd2f4d7d18fee34a',
 'new-adapter.log':'cce4fc6b120f9c78d2e2cb50a7fbb18bb515a2f0aa84add44816e338dcfed3b9',
 'failure-1797470357036.json':'21850f1019588b8c2a5b70f47edec35fd4738641de57c574b82d9d289f80901f'}
PROFILE='vlampie-v51-r4-artifact-alias-spawn-checkpoint'


def require(ok,message):
    if not ok:raise ValueError(message)


def sha(raw):return hashlib.sha256(raw).hexdigest()


def load_base():
    require(BASE.resolve()==BASE and sha(BASE.read_bytes())==BASE_SHA,'Reviewed paused repair source changed')
    spec=importlib.util.spec_from_file_location('r4_alias_reviewed_repair',BASE)
    h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
    h.private(BASE)
    return h


def lease_expired(exit_receipt,at):
    require(exit_receipt.get('kernelExitObserved') is True and exit_receipt.get('method')=='pidfd-after-sigterm' and
        exit_receipt.get('identity',{}).get('pid')==258954 and
        exit_receipt['identity'].get('startTicks')=='257807112' and
        exit_receipt['identity'].get('cmdSha256')=='bafadf3417615f19064fb3a176afcbd145bdf0ea5c2fba35d5d0447f59e0a685' and
        type(exit_receipt.get('observedAt')) is int and exit_receipt['observedAt']+10000<=at,
        'Actual old pidfd exit plus full unchanged local ten-second lease required')


def validate_checkpoint(h,value,at):
    require(value.get('profile')==PROFILE,'Exact separately observed spawn checkpoint required')
    h.validate_checkpoint({**value,'profile':'vlampie-v51-r4-artifact-alias-repair-checkpoint'},at)
    require(value.get('engineConnected') is False and value.get('engineOfflineObserved') is True and
        value.get('knownStorageOrAliasRepairOnly') is True and type(value.get('processSignals')) is int and
        value['processSignals']==0 and type(value.get('engineLastSeen')) is int and
        0<value['engineLastSeen']<=at-10000,'Only the actually observed known adapter-offline state is admitted')
    return value


def inspect(h):
    at=h.now();require(at<h.UNTIL,'Original scope expired')
    for path,expected in h.PINS.items():require(sha(pathlib.Path(path).read_bytes())==expected,'Reviewed source/config bytes changed')
    proofs={}
    for name,pin in PROOFS.items():
        raw=h.private(OLD/name);require(sha(raw)==pin,'Actual prior failure/exit provenance changed')
        if name.endswith('.json'):proofs[name]=json.loads(raw)
    old_exit=proofs['old-kernel-exit.json'];lease_expired(old_exit,at)
    require(proofs['new-start.json'].get('pid')==272921 and
        proofs['new-start.json'].get('journalSha256BeforeStart')==JOURNAL_SHA and
        not pathlib.Path('/proc/258954').exists() and not pathlib.Path('/proc/272921').exists(),
        'Both known old and failed-new PIDs must remain absent')
    require(sha(h.private(R/'private/adapter-journal.json'))==JOURNAL_SHA==sha(h.private(OLD/'old/adapter-journal.json')),
        'Live durable journal must be byte-identical to the actual archived journal')
    ledger=json.loads(h.private(h.OLD_MANIFEST));require(len(ledger['processes'])==8,'Original eight-role ledger required')
    for row in ledger['processes']:
        if row['role']=='adapter':continue
        h.matches(h.identity(row['pid']),row)
        for item in row['files']:require(sha(pathlib.Path(item['path']).read_bytes())==item['sha256'],'Other role source/config changed')
    ack=json.loads((h.I/'response-v5.json').read_bytes());frame=json.loads((R/'capture/frame.json').read_bytes())
    require(ack.get('status')=='applied' and ack.get('captureId')==frame.get('captureId')==h.CAPTURE and
        ack.get('gameId')==h.GAME and ack.get('generation')==15 and ack.get('engineId')==h.ENGINE and
        all(ack.get('resultState',{}).get(k) is False for k in ['loaded','visible','released']),
        'Native must retain the same hidden board/capture; stale delivery is expected until the fresh first ACK')
    p=pathlib.Path('/tmp/vlampie-v51-programme-full-r4-20261216/run/latest-observation.json');o=json.loads(p.read_bytes())
    require(o.get('source')=='2d' and o.get('width')==1280 and o.get('height')==720 and
        h.fresh_timestamp(o.get('at'),at,5000) and o.get('sourceState',{}).get('stopped') is False,
        'Actual current sole 720p programme must remain live in 2D')
    return ledger,ack,old_exit


def execute(h,path,pin):
    raw=h.private(path);require(sha(raw)==pin,'Actual fresh checkpoint SHA differs')
    checkpoint=validate_checkpoint(h,json.loads(raw),h.now());ledger,previous_ack,old_exit=inspect(h)
    require(not WORK.exists(),'This separately authorized spawn is single use')
    WORK.mkdir(mode=0o700);h.sync_directory(WORK.parent)
    h.save(WORK/'intent.json',{'at':h.now(),'checkpointSha256':pin,'oldExitSha256':PROOFS['old-kernel-exit.json'],
        'failedNewLogSha256':PROOFS['new-adapter.log'],'signalsSent':0,'automaticRetry':False,'originalDeadline':h.UNTIL})
    h.save(WORK/'before-native-ack.json',previous_ack)
    first=h.FirstRecovery(previous_ack);matched=[];errors=[];watching=True
    def watch():
        while watching and h.now()<h.UNTIL and not matched and not errors:
            try:
                packet=json.loads((h.I/'platform-v5.json').read_bytes())
                if first.packet is None and packet.get('sessionId')!=previous_ack['sessionId']:
                    h.save(WORK/'first-session-packet.json',packet);first.observe(packet,h.now())
                    if first.error:errors.append(first.error);break
                if first.packet:
                    ack=json.loads((h.I/'response-v5.json').read_bytes());p=first.packet
                    if ack.get('sessionId')==p['sessionId'] and ack.get('sequence')==p['sequence']:
                        h.validate_ack(ack,p,h.now());h.save(WORK/'first-neutral-ack.json',ack);matched.append(ack)
            except (OSError,json.JSONDecodeError):pass
            except (ValueError,TypeError,KeyError) as error:errors.append(error)
            time.sleep(.005)
    thread=threading.Thread(target=watch,daemon=True);thread.start()
    target=None
    try:
        h.launch_sources();lease_expired(old_exit,h.now());validate_checkpoint(h,checkpoint,h.now())
        require(not pathlib.Path('/proc/258954').exists() and not pathlib.Path('/proc/272921').exists(),
            'Known predecessor PIDs reappeared before spawn')
        log=os.open(WORK/'new-adapter.log',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
        try:target=subprocess.Popen([h.NODE,str(D/'adapter.mjs'),str(h.CONFIG)],stdin=subprocess.DEVNULL,
            stdout=log,stderr=subprocess.STDOUT,start_new_session=True,env={**os.environ,'HOME':'/home/ubuntu','TMPDIR':'/tmp'})
        finally:os.close(log)
        h.save(WORK/'new-start.json',{'at':h.now(),'pid':target.pid,'journalSha256BeforeStart':JOURNAL_SHA,'signalsSent':0})
        deadline=min(h.now()+90000,h.UNTIL)
        while h.now()<deadline and target.poll() is None and not matched and not errors:time.sleep(.02)
        require(not errors and matched and target.poll() is None and h.now()<h.UNTIL,
            'First neutral matching native ACK not proved; no automatic second start')
        actual=h.identity(target.pid);argv=[h.NODE,str(D/'adapter.mjs'),str(h.CONFIG)]
        require(actual['uid']==1000 and actual['executable']==h.NODE and
            (pathlib.Path('/proc')/str(target.pid)/'cmdline').read_bytes()==('\0'.join(argv)+'\0').encode(),
            'Actual new adapter identity/argv changed')
        row={'role':'adapter',**actual,'argv':argv,'files':[]}
        for file,private in [(D/'adapter.mjs',False),(D/'native-artifact-alias-r4.mjs',False),(h.CONFIG,True)]:
            data=h.private(file);require(sha(data)==h.PINS[str(file)],'New source/config changed')
            row['files'].append({'path':str(file),'private':private,'bytes':len(data),'sha256':sha(data)})
        for prior in ledger['processes']:
            if prior['role']!='adapter':h.matches(h.identity(prior['pid']),prior)
        ledger=copy.deepcopy(ledger);ledger['processes']=[row if r['role']=='adapter' else r for r in ledger['processes']]
        ledger['at']=h.now();ledger_file=R/'private/actual-eight-role-processes-after-artifact-alias.json';ledger_sha=h.save(ledger_file,ledger)
        result={'version':1,'profile':'vlampie-v51-r4-known-artifact-alias-repair','at':h.now(),'identity':actual,
            'newManifestFile':str(ledger_file),'newManifestSha256':ledger_sha,
            'neutralPacketSha256':sha(h.private(WORK/'first-session-packet.json')),
            'neutralAckSha256':sha(h.private(WORK/'first-neutral-ack.json')),'captureIdUnchanged':True,
            'oldAckCapturedAt':previous_ack['capturedAt'],'firstNeutralAckCapturedAt':matched[0]['capturedAt'],
            'observedAcknowledgementGapMs':matched[0]['capturedAt']-previous_ack['capturedAt'],
            'gapIsSampledAcknowledgementDifference':True,'nativeRestarted':False,'publisherRestarted':False,
            'plannedFault':False,'scopeExtended':False,'configChanged':False,'journalEdited':False,
            'historicalCueReplayed':False,'signalsSent':0,'localTenSecondLeasePreserved':True}
        h.save(WORK/'completed.json',result);return result
    finally:watching=False;thread.join(timeout=1)


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--execute-once',action='store_true')
    p.add_argument('--checkpoint',type=pathlib.Path);p.add_argument('--checkpoint-sha256');p.add_argument('--self-sha256',required=True);a=p.parse_args()
    require(sha(pathlib.Path(__file__).read_bytes())==a.self_sha256,'Continuation source changed')
    if os.getuid()==0:os.setgroups([]);os.setgid(1000);os.setuid(1000)
    require(os.getuid()==1000,'Studio UID1000 required');os.umask(0o077);h=load_base()
    if a.execute_once:
        require(a.checkpoint is not None and h.HASH.fullmatch(a.checkpoint_sha256 or ''),'Actual checkpoint required')
        try:v=execute(h,a.checkpoint,a.checkpoint_sha256)
        except BaseException as error:
            if WORK.exists():h.save(WORK/('failure-'+str(h.now())+'.json'),{'at':h.now(),'type':type(error).__name__,'reason':str(error),'automaticSecondLaunch':False})
            raise
    else:
        _,_,old_exit=inspect(h);v={'inspectionOnly':True,'signalsSent':0,'processesStarted':0,'leaseExpired':True,'oldExitObservedAt':old_exit['observedAt']}
    print(json.dumps(v))


if __name__=='__main__':main()
