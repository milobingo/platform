import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateNativeCallMagic,isV51NativeBinding,validateNativeResultTimeline,validateNativeResultObservation} from '../scripts/vlampie-v51/native-call-projection.mjs';
import {BROADCAST_READY_FULL_GAME,BROADCAST_READY_FULL_R5_GAME,ORIGINAL_PRIVATE_FIXTURE_GAME,PRIVATE_FIXTURE_ORIGIN} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
import {V51_REHEARSAL_TARGETS} from '../server/vlampie-v51-fixture.js';
const now=1000000,binding={environment:PRIVATE_FIXTURE_ORIGIN,gameId:BROADCAST_READY_FULL_GAME};
test('R5 uses the registered staging timeline and call schema without matching ordinary shows or other origins',()=>{
 const r5={...binding,gameId:BROADCAST_READY_FULL_R5_GAME};
 assert.equal(V51_REHEARSAL_TARGETS[r5.gameId],'9fe7da6c-adfd-48bc-81f7-ff1064065631');
 const timeline={version:1,presentationId:v.callId,resultId:v.magicId,epoch:'10000000-0000-4000-8000-000000000033',
  clockId:'10000000-0000-4000-8000-000000000044',positionMs:42000,durationMs:82000,playing:true,sampledAt:now};
 assert.deepEqual(validateNativeResultTimeline(timeline,{binding:r5,now}),timeline);
 assert.deepEqual(validateNativeCallMagic(v,{binding:r5,hold:'call',now}),v);
 for(const other of [{...r5,environment:'https://example.invalid'},{...r5,gameId:ORIGINAL_PRIVATE_FIXTURE_GAME}]){
  assert.throws(()=>validateNativeResultTimeline(timeline,{binding:other,now}));
  assert.throws(()=>validateNativeCallMagic(v,{binding:other,hold:'call',now}));
 }
});
const v={version:1,callId:'10000000-0000-4000-8000-000000000001',magicId:'10000000-0000-4000-8000-000000000002',choice:'stars',startedAt:now-1000,durationMs:9000,elapsedMs:1000,boundToLiveCall:true};
test('public visual envelope forwards only the exact live-call data and no private fields',()=>{assert.deepEqual(validateNativeCallMagic(v,{binding,hold:'call',now}),v);assert.equal(validateNativeCallMagic(null,{binding,hold:null,now}),null);assert.throws(()=>validateNativeCallMagic({...v,childName:'not allowed'},{binding,hold:'call',now}));});
test('wrong show, environment or hold refuses public magic before native delivery',()=>{for(const options of [{binding:{...binding,gameId:ORIGINAL_PRIVATE_FIXTURE_GAME},hold:'call',now},{binding:{...binding,environment:'https://milo.dgwebservices.nl'},hold:'call',now},{binding,hold:null,now},{binding,hold:'pause',now}])assert.throws(()=>validateNativeCallMagic(v,options));assert.equal(isV51NativeBinding(binding),true);});
test('stale, malformed, expired or changed choice duration fails closed',()=>{for(const change of [{callId:'bad'},{magicId:'bad'},{choice:'confetti'},{startedAt:now+201},{elapsedMs:9000},{elapsedMs:-1},{elapsedMs:2001},{durationMs:6000},{boundToLiveCall:false}])assert.throws(()=>validateNativeCallMagic({...v,...change},{binding,hold:'call',now}));assert.deepEqual(validateNativeCallMagic({...v,choice:'bubbles',durationMs:6000},{binding,hold:'call',now}),{...v,choice:'bubbles',durationMs:6000});});
import {nativePacket} from '../scripts/studio-3d/sidecar.mjs';
import {DuindorpProjection} from '../scripts/vlampie-v5/adapter.mjs';
test('actual sidecar projection then adapter preserves public visual and call lip envelope without clearing hold',()=>{
 const b={...binding,engineId:'10000000-0000-4000-8000-000000000003',generation:3};
 const value={version:1,gameId:b.gameId,environment:b.environment,generation:b.generation,serverTime:now,grant:{role:'engine',expiresAt:now+60000},snapshot:{schemaVersion:1,profile:'duindorp-v22',brandId:'vlampie',gameId:b.gameId,environment:b.environment,generation:b.generation,version:{game:1,studio:1},roundIndex:0,goalIndex:0,epoch:'10000000-0000-4000-8000-000000000004',drawn:[15],lastNumber:15,commitId:'10000000-0000-4000-8000-000000000005',phase:'playing',hold:'call',scene:'call',programme:{source:'2d',camera:'wide'},preview:{camera:'host'},audio:{owner:'existing-output',speaking:true,mouth:.75},callMagic:v,replayEffects:false,privateGuest:{name:'PRIVATE',audioTrack:'PRIVATE'}},commands:[]};
 const relayed=nativePacket(value,b),q=new DuindorpProjection(b,{now:()=>now}).translate(relayed);
 assert.deepEqual(q.snapshot.callMagic,v);assert.deepEqual(q.snapshot.audio,{owner:'existing-output',speaking:true,mouth:.75});assert.equal(q.snapshot.hold,'call');assert.deepEqual(q.snapshot.drawn,[15]);assert.equal(q.reveal,null);assert.doesNotMatch(JSON.stringify(q),/PRIVATE/);
 const old={...b,gameId:ORIGINAL_PRIVATE_FIXTURE_GAME},legacy=structuredClone(value);legacy.gameId=legacy.snapshot.gameId=old.gameId;delete legacy.snapshot.callMagic;
 assert.deepEqual(new DuindorpProjection(old,{now:()=>now}).translate(nativePacket(legacy,old)).snapshot.audio,{owner:'existing-output',speaking:false,mouth:0});
});
import {nativeRequest} from '../scripts/studio-3d/sidecar.mjs';
const timeline={version:1,presentationId:v.callId,resultId:v.magicId,epoch:'10000000-0000-4000-8000-000000000004',clockId:'10000000-0000-4000-8000-000000000006',positionMs:82000,durationMs:82000,playing:false,sampledAt:now};
test('external result clock is confined to the new fixtures and rejects malformed position, identity and hidden data',()=>{
 assert.deepEqual(validateNativeResultTimeline(timeline,{binding,now}),timeline);
 for(const change of [{positionMs:82001},{positionMs:-1},{durationMs:112001},{durationMs:82501},{clockId:'bad'},{epoch:'bad'},{playing:1},{sampledAt:now+201},{privateWinner:'PRIVATE'}])assert.throws(()=>validateNativeResultTimeline({...timeline,...change},{binding,now}));
 assert.throws(()=>validateNativeResultTimeline(timeline,{binding:{...binding,gameId:ORIGINAL_PRIVATE_FIXTURE_GAME},now}));
});
test('actual native geometry preparation and completed actor receipt use distinct narrow observations',()=>{
 const prepared={frameCount:2460,frameRate:30,geometrySha256:'a'.repeat(64),nativeBuildSha256:'b'.repeat(64)};
 const complete={presentationId:timeline.presentationId,resultId:timeline.resultId,captureId:timeline.clockId,frame:2459,frameCount:2460,geometrySha256:prepared.geometrySha256,nativeBuildSha256:prepared.nativeBuildSha256,capturedAt:now};
 assert.deepEqual(validateNativeResultObservation(prepared),prepared);assert.deepEqual(validateNativeResultObservation(complete,{complete:true}),complete);
 for(const change of [{frame:2458},{frameCount:2461},{capturedAt:0},{captureId:'wrong'},{fakeReceived:true}])assert.throws(()=>validateNativeResultObservation({...complete,...change},{complete:true}));
 const config={...binding,engineId:'10000000-0000-4000-8000-000000000007',generation:5};
 assert.deepEqual(nativeRequest({action:'presentation-complete',engineId:config.engineId,sequence:1,presentationId:timeline.presentationId,resultId:timeline.resultId,observed:complete},config).observed,complete);
 assert.throws(()=>nativeRequest({action:'presentation-complete',engineId:config.engineId,sequence:2,presentationId:timeline.presentationId,resultId:timeline.resultId,observed:complete},{...config,gameId:ORIGINAL_PRIVATE_FIXTURE_GAME}));
});
test('pre-announcement native presentation travels through actual relay and adapter only with explicit V51 authorisation',()=>{
 const b={...binding,engineId:'10000000-0000-4000-8000-000000000003',generation:5};
 const value={version:1,gameId:b.gameId,environment:b.environment,generation:b.generation,serverTime:now,grant:{role:'engine',expiresAt:now+60000},snapshot:{schemaVersion:1,profile:'duindorp-v22',brandId:'vlampie',gameId:b.gameId,environment:b.environment,generation:5,version:{game:1,studio:1},roundIndex:0,goalIndex:0,epoch:timeline.epoch,drawn:[15],lastNumber:15,commitId:'10000000-0000-4000-8000-000000000005',phase:'result',hold:'result',scene:'checking',programme:{source:'2d',camera:'wide'},preview:{camera:'host'},audio:{owner:'existing-output',speaking:false,mouth:0},resultTimeline:{...timeline,gameId:b.gameId,gameCode:'plingo'},result:{id:timeline.resultId,roundIndex:0,goalIndex:0,acknowledged:false,presentationAuthorized:true,presenting:true,winner:{name:'Fictieve winnaar',ticket:'TEST'},entrants:[{name:'Fictieve winnaar',ticket:'TEST'}]},replayEffects:false},commands:[]};
 const output=new DuindorpProjection(b,{now:()=>now}).translate(nativePacket(value,b));
 assert.equal(output.snapshot.result.acknowledged,false);assert.equal(output.snapshot.result.presentationAuthorized,true);assert.equal(output.snapshot.hold,'result');assert.deepEqual(output.snapshot.resultTimeline,timeline);assert.equal(output.reveal,null);
 const unauthorised=structuredClone(value);delete unauthorised.snapshot.result.presentationAuthorized;delete unauthorised.snapshot.resultTimeline;
 assert.equal(new DuindorpProjection(b,{now:()=>now}).translate(nativePacket(unauthorised,b)).snapshot.result,undefined);
 const old={...b,gameId:ORIGINAL_PRIVATE_FIXTURE_GAME},legacy=structuredClone(value);legacy.gameId=legacy.snapshot.gameId=old.gameId;delete legacy.snapshot.resultTimeline;
 assert.equal(new DuindorpProjection(old,{now:()=>now}).translate(nativePacket(legacy,old)).snapshot.result,undefined);
});
