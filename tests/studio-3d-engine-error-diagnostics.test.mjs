import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {startSidecar,safeEngineErrorCode,readEngineErrorCode} from '../scripts/studio-3d/sidecar.mjs';
import {createAdapter,binding,engineConflictBackoff} from '../scripts/vlampie-v5/adapter.mjs';
import {FakeDuindorpNative} from '../scripts/vlampie-v5/fake-native.mjs';
import {makeStudioPrivateFixture} from './helpers/studio-private-fixture.mjs';

const B={gameId:randomUUID(),engineId:randomUUID(),generation:3,environment:'https://milo-staging.dgwebservices.nl'};
const SECRET='never-reflect-this-provider-key-or-session';
test('engine diagnostics distinguish fixed conflict, authority, sequence and grant codes',async()=>{
 for(const [status,code] of [[409,'conflict'],[409,'producer_control_changed'],[409,'engine_sequence'],[409,'applied_version'],[401,'grant_expired'],[401,'grant_invalid']]){
  assert.equal(safeEngineErrorCode({error:{code,message:SECRET}},status),code);
  assert.equal(await readEngineErrorCode(new Response(JSON.stringify({error:{code,message:SECRET}}),{status})),code);
 }
 for(const value of [{error:{code:SECRET}},{code:'conflict\n'+SECRET},{code:'conflict',error:{code:'engine_sequence'}},{error:{code:'conflict'}},{}]){
  assert.equal(safeEngineErrorCode(value,401),'upstream_unknown');
 }
 assert.equal(await readEngineErrorCode(new Response(SECRET,{status:409})),'upstream_unknown');
 assert.equal(await readEngineErrorCode(new Response(JSON.stringify({error:{code:'conflict',message:SECRET.repeat(200)}}),{status:409})),'upstream_unknown');
});

async function fixture(t,{failureAt=1,failureCount=1,code='conflict',status=409,onRequest=()=>{},adapterNow=Date.now,serverNow=()=>Date.now()}={}){
 const dir=await makeStudioPrivateFixture('studio-engine-diagnostics-'),requests=[],fake=new FakeDuindorpNative(B,{now:adapterNow});
 let sidecar;
 t.after(async()=>{await sidecar?.close();await rm(dir,{recursive:true,force:true});});
 const oldCommand=randomUUID(),journal={version:1,binding:binding(B),commits:{},commands:{[oldCommand]:{status:'applied',content:'preserved-existing-command'}}};
 const config={...B,origin:B.environment,port:0,grantTokenFile:join(dir,'grant'),localTokenFile:join(dir,'local-token'),sequenceFile:join(dir,'sidecar-sequence.json')};
 const epoch=randomUUID(),now=serverNow(),packet={version:1,gameId:B.gameId,environment:B.environment,generation:B.generation,serverTime:now,grant:{role:'engine',expiresAt:now+60000},commands:[],snapshot:{schemaVersion:1,profile:'duindorp-v22',brandId:'vlampie',gameId:B.gameId,environment:B.environment,generation:B.generation,version:{game:1,studio:1},roundIndex:0,goalIndex:0,epoch,drawn:[],lastNumber:null,commitId:null,replayEffects:false,phase:'running',hold:'pause',scene:'pause',programme:{source:'2d',camera:'wide'},preview:{},audio:{owner:'existing-output',speaking:false,mouth:0}}};
 sidecar=await startSidecar(config,{grantToken:'isolated-fake-grant-1234567890',localToken:'isolated-local-diagnostics-1234567890',now:serverNow,fetchImpl:async(_url,input)=>{
  const body=JSON.parse(input.body);requests.push(body);
  onRequest(body,requests.length,packet);
  if(requests.length>=failureAt&&requests.length<failureAt+failureCount)return new Response(JSON.stringify({error:{code,message:SECRET},token:SECRET}),{status});
  return new Response(JSON.stringify({...packet,serverTime:serverNow()}),{status:200});
 }});
 const journalFile=join(dir,'adapter-journal.json');await writeFile(journalFile,JSON.stringify(journal),{mode:0o600});
 let nativeCalls=0;
 const adapter=await createAdapter({...B,sidecarUrl:'http://127.0.0.1:'+sidecar.port+'/bridge',localTokenFile:config.localTokenFile,journalFile,nativeDirectory:join(dir,'native')},{now:adapterNow,nativeApply:async p=>{nativeCalls++;return fake.apply(p);}});
 return{adapter,requests,packet,fake,nativeCalls:()=>nativeCalls,journalFile,oldCommand};
}
test('real sidecar and adapter keep authority and unknown failures fatal without ACK, retry or journal loss',async t=>{
 for(const [status,code] of [[409,'producer_control_changed'],[409,'engine_sequence'],[409,'engine_busy'],[409,'applied_version'],[401,'grant_expired'],[403,'role'],[409,SECRET]]){
  const f=await fixture(t,{status,code}),before=await readFile(f.journalFile,'utf8');
  await assert.rejects(f.adapter.step(),error=>{assert.equal(error.code,code===SECRET?'upstream_unknown':code);assert.equal(error.upstreamStatus,status);assert.equal(error.upstreamAction,'heartbeat');assert.equal(error.safeForLog,true);assert.doesNotMatch(error.message,new RegExp(SECRET));return true;});
  assert.equal(f.nativeCalls(),0);assert.deepEqual(f.requests.map(r=>r.action),['heartbeat']);
  await assert.rejects(f.adapter.step(),/stopped/);assert.equal(f.requests.length,1);
  assert.equal(await readFile(f.journalFile,'utf8'),before);
 }
});
test('an accepted-ACK conflict never delivers or repeats the queued command',async t=>{
 const f=await fixture(t,{failureAt:3,code:'conflict'});await f.adapter.step();
 const id=randomUUID();f.packet.commands=[{id,sequence:1,type:'effect.play',payload:{effect:'confetti'},gameId:B.gameId,generation:B.generation,version:{game:1,studio:1},createdAt:Date.now(),expiresAt:Date.now()+10000}];
 await assert.rejects(f.adapter.step(),error=>error.code==='conflict'&&error.upstreamAction==='ack');
 assert.equal(f.nativeCalls(),1);assert.deepEqual(f.requests.map(r=>r.action),['heartbeat','heartbeat','ack']);
 assert.equal(f.requests.at(-1).status,'accepted');assert.equal(f.requests.at(-1).commandId,id);
 await assert.rejects(f.adapter.step(),/stopped/);assert.equal(f.requests.length,3);assert.equal(f.nativeCalls(),1);
 assert.equal(JSON.parse(await readFile(f.journalFile)).commands[f.oldCommand].status,'applied');
});
test('only proven heartbeat/poll conflicts have at most three retries inside the original request deadline',()=>{
 for(const action of ['heartbeat','poll']){
  assert.deepEqual([0,1,2,3,4].map(n=>engineConflictBackoff(action,409,'conflict',n,6000)),[100,200,400,null,null]);
  assert.equal(engineConflictBackoff(action,409,'conflict',0,100),null);
 }
 for(const action of ['ack','presentation','presentation-ack','draw',''])assert.equal(engineConflictBackoff(action,409,'conflict',0,6000),null);
 for(const code of ['engine_sequence','producer_control_changed','upstream_unknown','grant_expired'])assert.equal(engineConflictBackoff('heartbeat',409,code,0,6000),null);
 assert.equal(engineConflictBackoff('heartbeat',403,'conflict',0,6000),null);
});
test('actual sidecar conflict recovery requests fresh snapshots with increasing sequences and applies only the final snapshot',async t=>{
 const f=await fixture(t,{failureCount:2,onRequest:(_r,n,p)=>{p.snapshot.version.game=n;p.snapshot.drawn=[15];p.snapshot.lastNumber=15;p.snapshot.commitId='10000000-0000-4000-8000-000000000015';}});
 const result=await f.adapter.step();assert.equal(result.status.applied,true);assert.equal(result.presentation.snapshot.version.game,3);assert.equal(result.presentation.snapshot.lastNumber,15);assert.equal(result.presentation.reveal,null);assert.equal(result.presentation.replayAudio,false);assert.equal(result.receipt.localAudio,false);
 assert.equal(f.nativeCalls(),1);assert.deepEqual(f.requests.map(r=>r.sequence),[1,2,3]);assert.deepEqual(f.requests.map(r=>r.action),['heartbeat','heartbeat','heartbeat']);assert.equal(new Set(f.requests.map(r=>r.engineId)).size,1);assert.equal(f.requests.some(r=>r.action==='ack'),false);
});
test('persistent heartbeat conflict stops after initial request plus three retries without touching native state or commands',async t=>{
 const f=await fixture(t,{failureCount:20}),before=await readFile(f.journalFile,'utf8'),started=Date.now();
 await assert.rejects(f.adapter.step(),e=>e.code==='conflict'&&e.upstreamAction==='heartbeat');
 assert.equal(f.requests.length,4);assert.deepEqual(f.requests.map(r=>r.sequence),[1,2,3,4]);assert.equal(f.nativeCalls(),0);assert.ok(Date.now()-started<6000);assert.equal(await readFile(f.journalFile,'utf8'),before);
 await assert.rejects(f.adapter.step(),/stopped/);assert.equal(f.requests.length,4);
});
test('heartbeat conflict recovery cannot replay an already applied effect or audio',async t=>{
 const f=await fixture(t,{failureAt:5});await f.adapter.step();f.packet.snapshot.hold=null;
 const id=randomUUID();f.packet.commands=[{id,sequence:1,type:'effect.play',payload:{effect:'confetti'},gameId:B.gameId,generation:B.generation,version:{game:1,studio:1},createdAt:Date.now(),expiresAt:Date.now()+10000}];
 await f.adapter.step();assert.equal(f.fake.state.appliedControls.filter(x=>x.type==='effect.play').length,1);
 // The real server excludes a command after its applied ACK. Keep the durable native/journal history.
 f.packet.commands=[];
 const result=await f.adapter.step();assert.equal(result.status.applied,true);assert.equal(result.presentation.replayAudio,false);assert.equal(f.fake.state.playedAudio,0);assert.equal(f.fake.state.appliedControls.filter(x=>x.type==='effect.play').length,1);
 assert.deepEqual(f.requests.map(r=>r.sequence),[1,2,3,4,5,6]);assert.deepEqual(f.requests.map(r=>r.action),['heartbeat','heartbeat','ack','ack','heartbeat','heartbeat']);
});
test('a backoff timer that overshoots the six-second deadline cannot send another request',async t=>{
 const realNow=Date.now;let jumpTimer;
 const f=await fixture(t,{failureCount:20,onRequest:(_r,n)=>{if(n===1)jumpTimer=setTimeout(()=>{Date.now=()=>realNow()+6100;},10);}});
 try{
  await assert.rejects(f.adapter.step(),e=>e.code==='conflict'&&e.upstreamAction==='heartbeat');
  assert.equal(f.requests.length,1);assert.equal(f.nativeCalls(),0);
  await assert.rejects(f.adapter.step(),/stopped/);assert.equal(f.requests.length,1);
 }finally{clearTimeout(jumpTimer);Date.now=realNow;}
});
test('a backoff that outlives the already observed grant cannot send a fresh request',async t=>{
 let clock=Date.now(),jumpTimer;const now=()=>clock;
 const f=await fixture(t,{failureAt:2,failureCount:20,adapterNow:now,serverNow:now,onRequest:(_r,n)=>{
  if(n===2)jumpTimer=setTimeout(()=>{clock+=300;},10);
 }});
 try{
  f.packet.grant.expiresAt=clock+250;await f.adapter.step();
  await assert.rejects(f.adapter.step(),e=>e.code==='conflict'&&e.upstreamAction==='heartbeat');
  assert.ok(clock>=f.packet.grant.expiresAt);
  assert.equal(f.requests.length,2);assert.equal(f.nativeCalls(),1);
 }finally{clearTimeout(jumpTimer);}
});
