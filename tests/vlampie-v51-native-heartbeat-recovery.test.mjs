import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {nativeHeartbeatRecovery} from '../scripts/vlampie-v51/native-heartbeat-recovery.mjs';
import {createAdapter} from '../scripts/vlampie-v5/adapter.mjs';
import {FakeDuindorpNative} from '../scripts/vlampie-v5/fake-native.mjs';
const B={gameId:'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6',engineId:'10000000-0000-4000-8000-000000000002',generation:8,environment:'https://milo-staging.dgwebservices.nl'};
const error=(status=502,action='heartbeat')=>({upstreamStatus:status,upstreamAction:action});
test('only authenticated exact R2 heartbeat502 has a bounded recovery budget',()=>{
 assert.deepEqual(nativeHeartbeatRecovery(B,error(),{now:1000,grantExpiresAt:50000}),{startedAt:1000,retryAfterMs:1000,nextAttemptAt:2000});
 assert.equal(nativeHeartbeatRecovery(B,error(),{now:30000,grantExpiresAt:50000,startedAt:0}),null);
 assert.equal(nativeHeartbeatRecovery(B,error(),{now:1000,grantExpiresAt:2000}),null);
 for(const b of [{...B,gameId:'25adab81-caf4-4f25-b6c0-2cc3a30ba93a'},{...B,environment:'https://milo.dgwebservices.nl'}])assert.equal(nativeHeartbeatRecovery(b,error(),{now:1000,grantExpiresAt:50000}),null);
 for(const status of [400,401,403,409,500,503])assert.equal(nativeHeartbeatRecovery(B,error(status),{now:1000,grantExpiresAt:50000}),null);
 for(const action of ['ack','presentation','presentation-ack','presentation-complete','preview-frame'])assert.equal(nativeHeartbeatRecovery(B,error(502,action),{now:1000,grantExpiresAt:50000}),null);
});
async function fixture(t,b=B){
 const root=await mkdtemp(join(tmpdir(),'v51-r2-heartbeat-'));t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(join(root,'native'),{mode:0o700});await writeFile(join(root,'token'),'fictitious-isolated-loopback-token-only',{mode:0o600});
 let clock=Date.now(),responseStatus=200,afterFetch=null,afterText=null;
 const p={version:1,gameId:b.gameId,environment:b.environment,generation:b.generation,serverTime:clock,grant:{role:'engine',expiresAt:clock+60000},snapshot:{schemaVersion:1,profile:'duindorp-v22',brandId:'vlampie',gameId:b.gameId,environment:b.environment,generation:b.generation,version:{game:1,studio:1},roundIndex:0,goalIndex:0,epoch:randomUUID(),drawn:[],lastNumber:null,commitId:null,phase:'playing',hold:null,scene:'drawing',programme:{source:'2d',camera:'wide'},preview:{camera:null},audio:{owner:'existing-output',speaking:false,mouth:0},replayEffects:false},commands:[]};
 const actions=[],applications=[],native=new FakeDuindorpNative(b),config={...b,sidecarUrl:'http://127.0.0.1:18058/bridge',localTokenFile:join(root,'token'),journalFile:join(root,'journal'),nativeDirectory:join(root,'native')};
 const adapter=await createAdapter(config,{now:()=>clock,fetchImpl:async(_url,request)=>{const body=JSON.parse(request.body);actions.push(body);const response=new Response(responseStatus===200?JSON.stringify({...p,serverTime:clock}):JSON.stringify({error:'fictitious502'}),{status:responseStatus,headers:{'Content-Type':'application/json'}});if(afterFetch)afterFetch();if(afterText){const read=response.text.bind(response);response.text=async()=>{const text=await read();afterText();return text;};}return response;},nativeApply:async q=>{applications.push(structuredClone(q));return native.apply(q);}});
 return {adapter,actions,applications,native,p,config,setStatus:s=>responseStatus=s,advance:ms=>clock+=ms,afterFetch:fn=>afterFetch=fn,afterText:fn=>afterText=fn,clock:()=>clock};
}
test('502 wait sends no command/ACK/reveal/audio/mouth replay; a fresh snapshot restores once',async t=>{
 const f=await fixture(t);await f.adapter.step();f.setStatus(502);let result=await f.adapter.step();assert.equal(result.presentation,null);assert.equal(result.status.waitingStudio,true);assert.equal(result.status.applied,false);assert.equal(f.applications.length,1);
 const count=f.actions.length;await f.adapter.step();assert.equal(f.actions.length,count);assert.equal(f.applications.length,1);
 f.advance(1001);f.setStatus(200);f.p.snapshot.drawn=[15];f.p.snapshot.lastNumber=15;f.p.snapshot.commitId=randomUUID();f.p.snapshot.version.game++;
 f.p.snapshot.audio={owner:'existing-output',speaking:true,mouth:0.9};const commandId=randomUUID();f.p.commands=[{id:commandId,sequence:1,type:'camera.take',payload:{camera:'ball',transition:'cut',durationMs:0},gameId:B.gameId,generation:B.generation,version:f.p.snapshot.version,expiresAt:f.clock()+10000}];
 result=await f.adapter.step();assert.equal(result.presentation.recovery,true);assert.equal(result.presentation.reveal,null);assert.equal(result.presentation.replayAudio,false);assert.deepEqual(result.presentation.snapshot.audio,{owner:'existing-output',speaking:false,mouth:0});assert.equal(result.presentation.commands[0].recovered,true);assert.equal(f.native.state.camera,'wide');assert.deepEqual(f.native.state.reveals,[]);assert.equal(f.native.state.playedAudio,0);assert.equal(result.status.waitingStudio,false);
 assert.equal(f.actions.filter(a=>a.action==='ack'&&a.status==='applied').length,0);const journal=JSON.parse(await readFile(f.config.journalFile));assert.equal(journal.runtime.recoveryRequired,true);
});
test('initial unauthenticated502 and old full fixture retain immediate stop',async t=>{
 for(const b of [B,{...B,gameId:'25adab81-caf4-4f25-b6c0-2cc3a30ba93a'}]){const f=await fixture(t,b);if(b!==B)await f.adapter.step();f.setStatus(502);await assert.rejects(f.adapter.step(),/not confirmed/);await assert.rejects(f.adapter.step(),/Presentation is stopped/);}
});
test('revoke and takeover during recovery stop immediately without native application',async t=>{
 for(const status of [401,403,409]){const f=await fixture(t);await f.adapter.step();f.setStatus(502);await f.adapter.step();f.advance(1001);f.setStatus(status);await assert.rejects(f.adapter.step(),/not confirmed/);assert.equal(f.applications.length,1);await assert.rejects(f.adapter.step(),/Presentation is stopped/);}
});
test('existing grant and 30second limit are checked before a delayed retry',async t=>{
 for(const ms of [30001,60001]){const f=await fixture(t);await f.adapter.step();f.setStatus(502);await f.adapter.step();const count=f.actions.length;f.advance(ms);await assert.rejects(f.adapter.step(),/expired|bounded/);assert.equal(f.actions.length,count);assert.equal(f.applications.length,1);}
});
test('grant expiry after either awaited network operation prevents application and ACK',async t=>{
 for(const stage of ['afterFetch','afterText']){const f=await fixture(t);await f.adapter.step();f.setStatus(502);await f.adapter.step();f.advance(1001);f.setStatus(200);f[stage](()=>f.advance(60000));await assert.rejects(f.adapter.step(),/expired/);assert.equal(f.applications.length,1);assert.equal(f.actions.some(a=>a.action==='ack'),false);}
});
