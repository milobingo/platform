import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,chmod,utimes} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {nativeReceiptConfig,sampleNativeReceipt,validateNativeReceiptEnvelope,importNativeReceiptEnvelope} from '../scripts/vlampie-v5/private-native-receipt.mjs';
import {NATIVE_TYPES} from '../scripts/vlampie-v5/native-controls.mjs';

const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),game='e3a59cb6-f6f5-4a92-aad8-24561316915c';
function fixture(directory){const now=Date.now(),config={version:1,origin:'https://milo-staging.dgwebservices.nl',gameId:game,engineId:id(1),generation:3,epoch:id(2),nativeBuildSha256:'a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0',expiresAt:now+60000,nativeDirectory:directory},receipt={version:1,profile:'duindorp-v22',gameId:game,environment:config.origin,engineId:id(1),sessionId:id(3),captureId:id(4),generation:3,sequence:8,status:'applied',appliedVersion:{game:3,studio:4},drawn:[1,15],lastNumber:15,audioOwner:'existing-output',localAudio:false,programmeConfirmed:false,programmeSource:'3d',controlProtocolVersion:3,resultProtocolVersion:1,nativeBuildSha256:config.nativeBuildSha256,resultState:{loaded:true,visible:true,released:true,frame:2009,frameCount:2010,gameCode:'plingo',presentationId:id(5),resultId:id(6),geometrySha256:'b'.repeat(64),preparationHash:'c'.repeat(64),localAudio:false,visibleMeshes:0,objectCount:343}},projection={gameId:game,engineId:id(1),environment:config.origin,generation:3,sessionId:id(3),sequence:8,issuedAt:now,expiresAt:now+10000,snapshot:{epoch:id(2),version:receipt.appliedVersion}};return {now,config,receipt,projection};}
async function files(directory,f){
 f.receipt.supportedFunctions??=[...NATIVE_TYPES];
 for(const [name,value]of [['response-v5.json',f.receipt],['platform-v5.json',f.projection]]){
  const path=join(directory,name);
  await writeFile(path,JSON.stringify(value),{mode:0o600});
  // The actual file timestamp and injected capture clock use the same fixture time.
  await utimes(path,new Date(f.now),new Date(f.now));
 }
}
test('native read-only sampler binds the exact receipt to its current projection and safely imports the unchanged result',async()=>{const directory=await mkdtemp(join(tmpdir(),'v5-native-receipt-'));try{const f=fixture(directory);await files(directory,f);const envelope=await sampleNativeReceipt(f.config,{now:()=>f.now});assert.deepEqual(envelope.receipt,f.receipt);assert.equal(envelope.receipt.resultState.visibleMeshes,0);const result=await importNativeReceiptEnvelope(envelope,f.config,{now:f.now,directory});assert.equal(result.gameStateChanged,false);assert.deepEqual(JSON.parse(await readFile(join(directory,'result-native-receipt-plingo.json'),'utf8')),envelope);}finally{await rm(directory,{recursive:true,force:true});}});
test('sampler rejects stale files, changed sessions/projections and a wrong module before exporting',async()=>{const directory=await mkdtemp(join(tmpdir(),'v5-native-receipt-'));try{for(const change of [f=>f.receipt.sessionId=id(20),f=>f.receipt.nativeBuildSha256='d'.repeat(64),f=>f.projection.snapshot.epoch=id(21),f=>f.projection.sequence++,f=>f.receipt.resultState.released=false,f=>f.receipt.accessToken='never-export']){const f=fixture(directory);change(f);await files(directory,f);await assert.rejects(sampleNativeReceipt(f.config,{now:()=>f.now}));}const f=fixture(directory);await files(directory,f);await utimes(join(directory,'response-v5.json'),new Date(f.now-3000),new Date(f.now-3000));await assert.rejects(sampleNativeReceipt(f.config,{now:()=>f.now}),/receipt_envelope_freshness/);await files(directory,f);await utimes(join(directory,'response-v5.json'),new Date(f.now+300),new Date(f.now+300));await assert.rejects(sampleNativeReceipt(f.config,{now:()=>f.now}),/receipt_envelope_freshness/);}finally{await rm(directory,{recursive:true,force:true});}});
test('import preserves the captured source time; transport cannot renew a stale receipt or change winner metadata',async()=>{const directory=await mkdtemp(join(tmpdir(),'v5-native-receipt-'));try{const f=fixture(directory);await files(directory,f);const good=await sampleNativeReceipt(f.config,{now:()=>f.now});for(const change of [e=>e.capturedAt-=11000,e=>e.sourceModifiedAt-=3000,e=>e.projectionIssuedAt-=3000,e=>e.capturedAt+=300,e=>e.sourceModifiedAt+=300,e=>e.projectionIssuedAt+=300,e=>e.epoch=id(22),e=>e.receipt.resultState.preparationHash='d'.repeat(64)]){const envelope=structuredClone(good);change(envelope);assert.throws(()=>validateNativeReceiptEnvelope(envelope,f.config,{now:f.now}));}await chmod(directory,0o755);await assert.rejects(importNativeReceiptEnvelope(good,f.config,{now:f.now,directory}));}finally{await rm(directory,{recursive:true,force:true});}});
test('receipt tool is restricted to this separate staging fixture, expiry and private canonical directories',()=>{const f=fixture('/tmp/private-native'),now=f.now;assert.equal(nativeReceiptConfig(f.config,{now}),f.config);for(const edit of [v=>v.origin='https://milo.dgwebservices.nl',v=>v.gameId=id(20),v=>v.expiresAt=now,v=>v.epoch='none',v=>v.nativeDirectory='/tmp/native/../other',v=>v.grantToken='never-allowed']){const raw=structuredClone(f.config);edit(raw);assert.throws(()=>nativeReceiptConfig(raw,{now}));}});
test('actual native supportedFunctions catalog is accepted, unknown or duplicate functions are refused',async()=>{const directory=await mkdtemp(join(tmpdir(),'v5-native-receipt-'));try{const f=fixture(directory);f.receipt.supportedFunctions=[...NATIVE_TYPES];await files(directory,f);const envelope=await sampleNativeReceipt(f.config,{now:()=>f.now});assert.deepEqual(envelope.receipt.supportedFunctions,NATIVE_TYPES);for(const functions of [[...NATIVE_TYPES,'game.draw'],[...NATIVE_TYPES.slice(1),NATIVE_TYPES[1]]]){f.receipt.supportedFunctions=functions;await files(directory,f);await assert.rejects(sampleNativeReceipt(f.config,{now:()=>f.now}),/receipt_native_functions/);}}finally{await rm(directory,{recursive:true,force:true});}});

test('fixture timestamps stay consistent after work exceeds the future-receipt tolerance',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'v5-native-receipt-'));
 try{
  const f=fixture(directory);
  await delay(300);
  await files(directory,f);
  const envelope=await sampleNativeReceipt(f.config,{now:()=>f.now});
  assert.equal(envelope.capturedAt,f.now);
  assert.ok(Math.abs(envelope.sourceModifiedAt-f.now)<=1);
  assert.equal(envelope.projectionIssuedAt,f.now);
  assert.equal(validateNativeReceiptEnvelope(envelope,f.config,{now:f.now}),envelope);
  assert.throws(()=>validateNativeReceiptEnvelope(envelope,f.config,{now:f.now+10001}),/receipt_envelope_freshness/);
 }finally{await rm(directory,{recursive:true,force:true});}
});
