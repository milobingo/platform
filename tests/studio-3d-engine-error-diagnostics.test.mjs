import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startSidecar,safeEngineErrorCode,readEngineErrorCode} from '../scripts/studio-3d/sidecar.mjs';
import {createAdapter,binding} from '../scripts/vlampie-v5/adapter.mjs';
import {FakeDuindorpNative} from '../scripts/vlampie-v5/fake-native.mjs';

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

async function fixture(t,{failureAt=1,code='conflict',status=409}={}){
 const dir=await mkdtemp(join(tmpdir(),'studio-engine-diagnostics-')),requests=[],fake=new FakeDuindorpNative(B);
 const oldCommand=randomUUID(),journal={version:1,binding:binding(B),commits:{},commands:{[oldCommand]:{status:'applied',content:'preserved-existing-command'}}};
 const config={...B,origin:B.environment,port:0,grantTokenFile:join(dir,'grant'),localTokenFile:join(dir,'local-token'),sequenceFile:join(dir,'sidecar-sequence.json')};
 const epoch=randomUUID(),now=Date.now(),packet={version:1,gameId:B.gameId,environment:B.environment,generation:B.generation,serverTime:now,grant:{role:'engine',expiresAt:now+60000},commands:[],snapshot:{schemaVersion:1,profile:'duindorp-v22',brandId:'vlampie',gameId:B.gameId,environment:B.environment,generation:B.generation,version:{game:1,studio:1},roundIndex:0,goalIndex:0,epoch,drawn:[],lastNumber:null,commitId:null,replayEffects:false,phase:'running',hold:'pause',scene:'pause',programme:{source:'2d',camera:'wide'},preview:{},audio:{owner:'existing-output',speaking:false,mouth:0}}};
 const sidecar=await startSidecar(config,{grantToken:'isolated-fake-grant-1234567890',localToken:'isolated-local-diagnostics-1234567890',fetchImpl:async(_url,input)=>{
  const body=JSON.parse(input.body);requests.push(body);
  if(requests.length===failureAt)return new Response(JSON.stringify({error:{code,message:SECRET},token:SECRET}),{status});
  return new Response(JSON.stringify({...packet,serverTime:Date.now()}),{status:200});
 }});
 const journalFile=join(dir,'adapter-journal.json');await writeFile(journalFile,JSON.stringify(journal),{mode:0o600});
 let nativeCalls=0;
 const adapter=await createAdapter({...B,sidecarUrl:'http://127.0.0.1:'+sidecar.port+'/bridge',localTokenFile:config.localTokenFile,journalFile,nativeDirectory:join(dir,'native')},{nativeApply:async p=>{nativeCalls++;return fake.apply(p);}});
 t.after(async()=>{await sidecar.close();await rm(dir,{recursive:true,force:true});});
 return{adapter,requests,packet,nativeCalls:()=>nativeCalls,journalFile,oldCommand};
}
test('real sidecar and adapter expose only an allowlisted failure and stop without ACK, retry or journal loss',async t=>{
 for(const [status,code] of [[409,'conflict'],[409,'producer_control_changed'],[409,'engine_sequence'],[401,'grant_expired'],[409,SECRET]]){
  const f=await fixture(t,{status,code}),before=await readFile(f.journalFile,'utf8');
  await assert.rejects(f.adapter.step(),error=>{assert.equal(error.code,code===SECRET?'upstream_unknown':code);assert.equal(error.upstreamStatus,status);assert.equal(error.upstreamAction,'heartbeat');assert.equal(error.safeForLog,true);assert.doesNotMatch(error.message,new RegExp(SECRET));return true;});
  assert.equal(f.nativeCalls(),0);assert.deepEqual(f.requests.map(r=>r.action),['heartbeat']);
  await assert.rejects(f.adapter.step(),/stopped/);assert.equal(f.requests.length,1);
  assert.equal(await readFile(f.journalFile,'utf8'),before);
 }
});
test('an accepted-ACK failure never delivers or repeats the queued command',async t=>{
 const f=await fixture(t,{failureAt:3,code:'command_expired'});await f.adapter.step();
 const id=randomUUID();f.packet.commands=[{id,sequence:1,type:'effect.play',payload:{effect:'confetti'},gameId:B.gameId,generation:B.generation,version:{game:1,studio:1},createdAt:Date.now(),expiresAt:Date.now()+10000}];
 await assert.rejects(f.adapter.step(),error=>error.code==='command_expired'&&error.upstreamAction==='ack');
 assert.equal(f.nativeCalls(),1);assert.deepEqual(f.requests.map(r=>r.action),['heartbeat','heartbeat','ack']);
 assert.equal(f.requests.at(-1).status,'accepted');assert.equal(f.requests.at(-1).commandId,id);
 await assert.rejects(f.adapter.step(),/stopped/);assert.equal(f.requests.length,3);assert.equal(f.nativeCalls(),1);
 assert.equal(JSON.parse(await readFile(f.journalFile)).commands[f.oldCommand].status,'applied');
});
