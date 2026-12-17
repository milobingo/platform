// Explicit local protocol simulations only. Six-second elapsed time is injected;
// no network/provider call, actual heartbeat or native restart is performed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createAdapter} from '../scripts/vlampie-v5/adapter.mjs';
import {FakeDuindorpNative} from '../scripts/vlampie-v5/fake-native.mjs';
import {observeV51AdapterRequest} from '../scripts/vlampie-v51/adapter-exit-diagnostic.mjs';
import {nativeHeartbeatTimeoutRecovery} from '../scripts/vlampie-v51/native-heartbeat-timeout-recovery.mjs';
const EXPIRY=1797448310363,B={gameId:'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6',engineId:'10000000-0000-4000-8000-000000000002',generation:9,environment:'https://milo-staging.dgwebservices.nl'};
async function classified(action='heartbeat',error=new DOMException('SIMULATED request timeout','TimeoutError'),ms=6002){let at=0;try{await observeV51AdapterRequest(action,async()=>{at+=ms;throw error;},{now:()=>at});}catch(actual){return actual;}}
test('only observed six-second heartbeat timeouts in the already issued exact R2 pairing schedule at most three retries',async()=>{
 const error=await classified(),options={now:EXPIRY-600000,grantExpiresAt:EXPIRY};assert.equal(nativeHeartbeatTimeoutRecovery(B,error,options).retryAfterMs,1000);assert.equal(nativeHeartbeatTimeoutRecovery(B,error,{...options,retries:1}).retryAfterMs,2000);assert.equal(nativeHeartbeatTimeoutRecovery(B,error,{...options,retries:2}).retryAfterMs,4000);assert.equal(nativeHeartbeatTimeoutRecovery(B,error,{...options,retries:3}),null);
 for(const change of [{generation:8},{gameId:randomUUID()},{environment:'https://milo.dgwebservices.nl'}])assert.equal(nativeHeartbeatTimeoutRecovery({...B,...change},error,options),null);
 for(const change of [{grantExpiresAt:0},{grantExpiresAt:EXPIRY+1},{now:EXPIRY},{startedAt:options.now-30000}])assert.equal(nativeHeartbeatTimeoutRecovery(B,error,{...options,...change}),null);
 for(const [action,cause,ms]of [['ack',undefined,6002],['presentation-complete',undefined,6002],['heartbeat',{name:'TimeoutError',upstreamAction:'heartbeat'},6002],['heartbeat',new TypeError('SIMULATED'),6002],['heartbeat',undefined,100]])assert.equal(nativeHeartbeatTimeoutRecovery(B,await classified(action,cause,ms),options),null);
 assert.equal(nativeHeartbeatTimeoutRecovery(B,new DOMException('unobserved','TimeoutError'),options),null);
});
async function fixture(t,b=B){
 const directory=await mkdtemp(join(tmpdir(),'v51-timeout-SIMULATED-'));t.after(()=>rm(directory,{recursive:true,force:true}));await mkdir(join(directory,'native'),{mode:0o700});await writeFile(join(directory,'token'),'SIMULATED-private-native-token-1234567890',{mode:0o600});let clock=EXPIRY-600000,mode='ok',afterFetch=null;
 const packet={version:1,gameId:b.gameId,environment:b.environment,generation:b.generation,serverTime:clock,grant:{role:'engine',expiresAt:EXPIRY},snapshot:{schemaVersion:1,profile:'duindorp-v22',brandId:'vlampie',gameId:b.gameId,environment:b.environment,generation:b.generation,version:{game:1,studio:1},roundIndex:0,goalIndex:0,epoch:randomUUID(),drawn:[],lastNumber:null,commitId:null,phase:'playing',hold:null,scene:'drawing',programme:{source:'2d',camera:'wide'},preview:{camera:null},audio:{owner:'existing-output',speaking:false,mouth:0},replayEffects:false},commands:[]},requests=[],applications=[],native=new FakeDuindorpNative(b,{now:()=>clock});
 const adapter=await createAdapter({...b,localTokenFile:join(directory,'token'),nativeDirectory:join(directory,'native'),journalFile:join(directory,'journal')},{now:()=>clock,fetchImpl:async(_url,request)=>{const body=JSON.parse(request.body);requests.push(body);assert(request.signal instanceof AbortSignal);if(mode==='timeout'){clock+=6002;throw new DOMException('SIMULATED six-second request deadline','TimeoutError');}if(mode==='typeerror')throw new TypeError('SIMULATED non-timeout');packet.serverTime=clock;const response=typeof mode==='number'?Response.json({error:{code:'engine_generation'}},{status:mode}):Response.json(packet);afterFetch?.();return response;},nativeApply:async p=>{applications.push(structuredClone(p));return native.apply(p);}});
 return {adapter,packet,requests,applications,clock:()=>clock,advance:ms=>clock+=ms,setMode:value=>mode=value,afterFetch:value=>afterFetch=value};
}
test('retry wait applies no stale snapshot; only a newly authenticated full snapshot recovers board with neutral mouth and no reveal/audio',async t=>{
 const f=await fixture(t);await f.adapter.step();f.setMode('timeout');const waiting=await f.adapter.step();assert.equal(waiting.presentation,null);assert.equal(waiting.status.waitingStudio,true);assert.equal(f.applications.length,1);const count=f.requests.length;await f.adapter.step();assert.equal(f.requests.length,count);
 f.advance(1001);f.setMode('ok');Object.assign(f.packet.snapshot,{drawn:[15],lastNumber:15,commitId:randomUUID(),audio:{owner:'existing-output',speaking:true,mouth:.9}});f.packet.snapshot.version.game++;
 const recovered=await f.adapter.step();assert.equal(recovered.presentation.recovery,true);assert.equal(recovered.presentation.reveal,null);assert.equal(recovered.presentation.replayAudio,false);assert.deepEqual(recovered.presentation.snapshot.audio,{owner:'existing-output',speaking:false,mouth:0});assert.deepEqual(recovered.presentation.snapshot.drawn,[15]);assert(f.requests.every(r=>r.action==='heartbeat'));assert.equal(f.applications.length,2);
});
test('fourth consecutive proven timeout stops: three scheduled retries, unchanged six-second attempts and no native/ACK effects',async t=>{
 const f=await fixture(t);await f.adapter.step();f.setMode('timeout');for(const delay of [1000,2000,4000]){const value=await f.adapter.step();assert.equal(value.status.waitingStudio,true);assert.equal(value.status.retryAfterMs,delay);assert.equal(f.applications.length,1);f.advance(delay+1);}await assert.rejects(f.adapter.step(),{name:'TimeoutError'});assert.equal(f.requests.length,5);assert(f.requests.every(r=>r.action==='heartbeat'));assert.equal(f.applications.length,1);await assert.rejects(f.adapter.step(),/Presentation is stopped/);
});
test('initial timeout, revocation/takeover, changed grant, stale response, expiry and recovery-budget loss all fail closed',async t=>{
 for(const scenario of ['initial','401','403','409','grant','generation','stale','expiry','budget','late-success','typeerror']){const f=await fixture(t);if(scenario!=='initial')await f.adapter.step();f.setMode('timeout');if(scenario==='initial'){await assert.rejects(f.adapter.step(),{name:'TimeoutError'});assert.equal(f.applications.length,0);continue;}await f.adapter.step();f.advance(1001);f.setMode('ok');if(['401','403','409'].includes(scenario))f.setMode(Number(scenario));if(scenario==='grant')f.packet.grant.expiresAt++;if(scenario==='generation')f.packet.generation++;if(scenario==='stale')f.afterFetch(()=>f.advance(10001));if(scenario==='expiry')f.afterFetch(()=>f.advance(600000));if(scenario==='budget')f.advance(30001);if(scenario==='late-success')f.afterFetch(()=>f.advance(30001));if(scenario==='typeerror')f.setMode('typeerror');await assert.rejects(f.adapter.step());assert.equal(f.applications.length,1);assert(f.requests.every(r=>r.action==='heartbeat'));}
});
