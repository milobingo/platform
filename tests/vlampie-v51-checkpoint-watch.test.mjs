import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,chmod,link,symlink,rm,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {readV51RuntimeJson} from '../scripts/vlampie-v51/rehearsal-full.mjs';
import {v51CheckpointRequestBlocked,v51FirstRoundCheckpoint,v51CheckpointRunnerTarget,readV51CheckpointJson,keepV51CheckpointGuardUntilRunnerExit} from '../scripts/vlampie-v51/rehearsal-checkpoint-watch.mjs';
const binding={gameId:'25adab81-caf4-4f25-b6c0-2cc3a30ba93a',marker:'c5b67543-005d-42cc-9b80-1c0c36305683',ownerId:'23258f80-b4b4-490b-84a3-81cf5ae0416e',generation:6,clientId:crypto.randomUUID(),instanceId:crypto.randomUUID(),expiresAt:1797433053321};
test('checkpoint guard only aborts new own-show call preparation or invitation and never fakes a response',()=>{
 const request={url:'https://milo-staging.dgwebservices.nl/api/live-calls',method:'POST',body:{gameId:binding.gameId,clientId:binding.clientId,role:'host',action:'prepare'}};
 for(const action of ['prepare','ring','cue-invite'])assert.equal(v51CheckpointRequestBlocked({...request,body:{...request.body,action}},binding),true);
 for(const action of ['finish','cancel','confirm-return','resume-draw','heartbeat','poll'])assert.equal(v51CheckpointRequestBlocked({...request,body:{...request.body,action}},binding),false);
 for(const change of [value=>value.method='GET',value=>value.url='https://milo.dgwebservices.nl/api/live-calls',value=>value.url+='/token',value=>value.body.gameId=crypto.randomUUID(),value=>value.body.clientId=crypto.randomUUID(),value=>value.body.role='player',value=>value.body=null]){const changed=structuredClone(request);change(changed);assert.equal(v51CheckpointRequestBlocked(changed,binding),false);}
});
test('stop requires all three first-round official steps and the actual completed third native film and 2D return evidence',()=>{
 const resultId=crypto.randomUUID(),journal={binding,officialResults:{a:'x',b:'y',c:'z'},steps:Object.fromEntries([0,1,2].map(i=>['goal-3-'+i,{status:'geslaagd',evidence:{resultId}}]))},ports={binding,results:{[resultId]:{evidence:{officialResultId:resultId,gameCode:'stack',fullAnimation:true,returned2D:true,passed:true,simulated:false,recordingSha256:'a'.repeat(64),measuredAt:100}}}};
 assert.equal(v51FirstRoundCheckpoint(journal,ports,binding).officialResults,3);
 for(const change of [value=>value.steps['goal-3-2'].status='mislukt',value=>delete value.steps['goal-3-1'],value=>delete value.officialResults.c,value=>value.binding.generation++]){const changed=structuredClone(journal);change(changed);assert.equal(v51FirstRoundCheckpoint(changed,ports,binding),null);}
 for(const change of [value=>value.results[resultId].evidence.returned2D=false,value=>value.results[resultId].evidence.fullAnimation=false,value=>value.results[resultId].evidence.gameCode='plingo',value=>value.results[resultId].evidence.simulated=true,value=>value.binding.instanceId=crypto.randomUUID()]){const changed=structuredClone(ports);change(changed);assert.equal(v51FirstRoundCheckpoint(journal,changed,binding),null);}
});
test('checkpoint may signal only its own unchanged runner process with the exact startup identity and command',()=>{
 const expected={pid:3693680,startTimeTicks:'61446246',cmdlineSha256:'a'.repeat(64),script:'/private/full-runtime/run-full-attempt2.mjs'},current={...expected,uid:process.getuid(),args:['node',expected.script]};assert.equal(v51CheckpointRunnerTarget(expected,current),expected.pid);
 for(const change of [value=>value.pid++,value=>value.uid++,value=>value.startTimeTicks='99',value=>value.cmdlineSha256='b'.repeat(64),value=>value.args[1]='/private/other.mjs',value=>value.args.push('--inspect')]){const changed=structuredClone(current);change(changed);assert.throws(()=>v51CheckpointRunnerTarget(expected,changed),{safeCode:'v51_checkpoint_runner_changed'});}
});
test('checkpoint reopens an atomically replaced unlinked journal without accepting relaxed file permissions or hardlinks',async()=>{
 const row={isFile:()=>true,uid:process.getuid(),mode:0o100600,size:20,nlink:1,ino:2,dev:1};let opens=0,closes=0;
 const options={openFile:async()=>{const index=opens++;return {stat:async()=>({...row,ino:index?2:1,nlink:index?1:0}),readFile:async()=>' {"actual":true}',close:async()=>{closes++;}};},lstatFile:async()=>row};
 assert.deepEqual(await readV51CheckpointJson('/private/journal.json',options),{actual:true});assert.equal(opens,2);assert.equal(closes,2);
 for(const change of [r=>r.mode=0o100644,r=>r.uid++,r=>r.nlink=2,r=>r.ino=1,r=>r.size=9*1024*1024]){const next={...row};change(next);opens=0;await assert.rejects(readV51CheckpointJson('/private/journal.json',{...options,lstatFile:async()=>next}),{safeCode:'v51_full_private_file'});assert.equal(opens,1);}
 opens=0;await assert.rejects(readV51CheckpointJson('/private/journal.json',{...options,openFile:async()=>({stat:async()=>({...row,nlink:2}),close:async()=>{}})}),{safeCode:'v51_full_private_file'});
});
test('measurement failure retains the call guard until the original runner has actually exited, never signals early or treats a read error as exit',async()=>{
 const expected={pid:12345,startTimeTicks:'100'};let reads=0,waits=0,errors=0;
 const result=await keepV51CheckpointGuardUntilRunnerExit(expected,{readRunner:async()=>{reads++;if(reads===1)throw Object.assign(Error('transient proc read'),{code:'EIO'});if(reads===4)throw Object.assign(Error('gone'),{code:'ENOENT'});return {startTimeTicks:'100'};},sleep:async()=>{waits++;},onWaiting:async()=>{errors++;}});
 assert.deepEqual(result,{originalRunnerExited:true,pidReused:false});assert.equal(reads,4);assert.equal(waits,3);assert.equal(errors,1);
 assert.deepEqual(await keepV51CheckpointGuardUntilRunnerExit(expected,{readRunner:async()=>({startTimeTicks:'101'}),sleep:async()=>assert.fail('reused PID must not be signalled or waited on')}),{originalRunnerExited:true,pidReused:true});
});

test('full runtime uses the same bounded atomic reader; repeated replacements stop after exactly3 closed descriptors',async()=>{
 const row={isFile:()=>true,uid:process.getuid(),mode:0o100600,size:20,nlink:0,ino:1,dev:1};let opens=0,closes=0,stats=0;const path='/private/external-progress.json';
 await assert.rejects(readV51RuntimeJson(path,{openFile:async file=>{assert.equal(file,path);opens++;return {stat:async()=>({...row,ino:opens}),close:async()=>{closes++;}};},lstatFile:async file=>{assert.equal(file,path);stats++;return {...row,nlink:1,ino:opens+1};}}),{safeCode:'v51_full_private_replaced'});assert.equal(opens,3);assert.equal(closes,3);assert.equal(stats,3);
 await assert.rejects(readV51RuntimeJson(path,{maximumBytes:0}),{safeCode:'v51_full_private_size'});await assert.rejects(readV51RuntimeJson(path,{maximumBytes:8*1024*1024+1}),{safeCode:'v51_full_private_size'});
});
test('actual private runtime reader keeps size, permissions, hardlink and symlink rejection intact',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'v51-private-json-'));await chmod(directory,0o700);t.after(()=>rm(directory,{recursive:true,force:true}));const file=join(directory,'progress.json');await writeFile(file,'{"actual":true}',{mode:0o600});assert.deepEqual(await readV51RuntimeJson(file),{actual:true});await assert.rejects(readV51RuntimeJson(file,{maximumBytes:2}),{safeCode:'v51_full_private_file'});
 const linked=join(directory,'hardlink.json');await link(file,linked);await assert.rejects(readV51RuntimeJson(file),{safeCode:'v51_full_private_file'});await unlink(linked);await chmod(file,0o644);await assert.rejects(readV51RuntimeJson(file),{safeCode:'v51_full_private_file'});await chmod(file,0o600);const symbolic=join(directory,'symlink.json');await symlink(file,symbolic);await assert.rejects(readV51RuntimeJson(symbolic),{code:'ELOOP'});assert.deepEqual(await readV51RuntimeJson(file),{actual:true});
});
