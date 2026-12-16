import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {observeV51AdapterRequest,v51AdapterExitDiagnostic} from '../scripts/vlampie-v51/adapter-exit-diagnostic.mjs';
import {createAdapter} from '../scripts/vlampie-v5/adapter.mjs';
import {FakeDuindorpNative} from '../scripts/vlampie-v5/fake-native.mjs';
const EXPIRY=1797448310363,B={gameId:'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6',engineId:'10000000-0000-4000-8000-000000000002',generation:9,environment:'https://milo-staging.dgwebservices.nl'};

test('real original exception identity and first request timing survive classification',async()=>{
 let clock=100;const error=Object.assign(new TypeError('PRIVATE_URL_AND_TOKEN'),{cause:{code:'UND_ERR_CONNECT_TIMEOUT',message:'PRIVATE_BODY'}});
 await assert.rejects(observeV51AdapterRequest('heartbeat',async()=>{clock=6101;throw error;},{now:()=>clock}),e=>e===error);
 const value=v51AdapterExitDiagnostic(error,{config:B,grantExpiresAt:EXPIRY,at:EXPIRY-10000});
 assert.equal(value.name,'TypeError');assert.equal(value.causeCode,'UND_ERR_CONNECT_TIMEOUT');assert.equal(value.upstreamAction,'heartbeat');assert.equal(value.elapsedMs,6001);assert.equal(value.originalRuntimeAdapterSha256,'b000580096a9ca38d55475b3138a10b94d2c839a5863ce31a08d5a370b0323d6');
 assert.equal(JSON.stringify(value).includes('PRIVATE_'),false);assert.equal(value.retryPolicyChanged,false);
});
test('nested observation retains original failure; unknown names and values cannot leak',async()=>{
 const error={name:'PRIVATE_NAME',code:'PRIVATE_KEY',cause:{code:'PRIVATE_CODE'},upstreamAction:'PRIVATE_URL',upstreamStatus:2000,get message(){throw Error('message must never be read');},get stack(){throw Error('stack must never be read');}};
 let clock=0;await assert.rejects(observeV51AdapterRequest('poll',()=>observeV51AdapterRequest('heartbeat',async()=>{clock=120;throw error;},{now:()=>clock}),{now:()=>clock}),e=>e===error);
 const value=v51AdapterExitDiagnostic(error,{config:B,grantExpiresAt:EXPIRY,at:1000});assert.equal(value.name,'unknown');assert.equal(value.code,null);assert.equal(value.causeCode,null);assert.equal(value.upstreamAction,'heartbeat');assert.equal(value.elapsedMs,120);assert.equal(value.status,null);assert.equal(JSON.stringify(value).includes('PRIVATE_'),false);
});
test('diagnostic exists only for issued exact R2 generation and unchanged grant expiry',()=>{
 const args={config:B,grantExpiresAt:EXPIRY,at:1000};assert.ok(v51AdapterExitDiagnostic(new Error(),args));
 for(const change of [{config:{...B,generation:8}},{config:{...B,gameId:'25adab81-caf4-4f25-b6c0-2cc3a30ba93a'}},{config:{...B,environment:'https://milo.dgwebservices.nl'}},{grantExpiresAt:EXPIRY+1}])assert.equal(v51AdapterExitDiagnostic(new Error(),{...args,...change}),null);
 assert.equal(v51AdapterExitDiagnostic(new TypeError(),{...args,grantExpiresAt:0}).grantExpiryServerConfirmed,false);
 assert.equal(v51AdapterExitDiagnostic(new TypeError(),args).grantExpiryServerConfirmed,true);
 for(const status of [401,403,409,502])assert.equal(v51AdapterExitDiagnostic({name:'Error',upstreamAction:'heartbeat',upstreamStatus:status},{...args}).status,status);
});
test('normal adapter fatal fetch still stops once without retries, replay or changed error',async t=>{
 const root=await mkdtemp(join(tmpdir(),'v51-adapter-exit-'));t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(join(root,'native'),{mode:0o700});await writeFile(join(root,'token'),'fictitious-loopback-token-only',{mode:0o600});const now=EXPIRY-600000;
 const packet={version:1,gameId:B.gameId,environment:B.environment,generation:9,serverTime:now,grant:{role:'engine',expiresAt:EXPIRY},snapshot:{schemaVersion:1,profile:'duindorp-v22',brandId:'vlampie',gameId:B.gameId,environment:B.environment,generation:9,version:{game:1,studio:1},roundIndex:0,goalIndex:0,epoch:randomUUID(),drawn:[],lastNumber:null,commitId:null,phase:'playing',hold:'pause',scene:'pause',programme:{source:'2d',camera:'wide'},preview:{camera:null},audio:{owner:'existing-output',speaking:false,mouth:0},replayEffects:false},commands:[]};
 let fatal=false,requests=0,applications=0;const native=new FakeDuindorpNative(B,{now:()=>now}),error=Object.assign(new TypeError('PRIVATE_FETCH_URL'),{cause:{code:'ECONNRESET'}});
 const adapter=await createAdapter({...B,sidecarUrl:'http://127.0.0.1:18058/bridge',localTokenFile:join(root,'token'),journalFile:join(root,'journal'),nativeDirectory:join(root,'native')},{now:()=>now,fetchImpl:async()=>{requests++;if(fatal)throw error;return new Response(JSON.stringify(packet),{status:200});},nativeApply:async p=>{applications++;return native.apply(p);}});
 await adapter.step();fatal=true;await assert.rejects(adapter.step(),e=>e===error);const value=adapter.status.exitDiagnostic;assert.equal(value.name,'TypeError');assert.equal(value.causeCode,'ECONNRESET');assert.equal(value.upstreamAction,'heartbeat');assert.equal(value.retryPolicyChanged,false);assert.equal(JSON.stringify(value).includes('PRIVATE_'),false);assert.equal(applications,1);const count=requests;await assert.rejects(adapter.step(),/stopped/);assert.equal(requests,count);assert.equal(native.state.playedAudio,0);assert.deepEqual(native.state.reveals,[]);
});
