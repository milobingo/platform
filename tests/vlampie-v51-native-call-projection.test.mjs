import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateNativeCallMagic,isV51NativeBinding} from '../scripts/vlampie-v51/native-call-projection.mjs';
import {BROADCAST_READY_FULL_GAME,ORIGINAL_PRIVATE_FIXTURE_GAME,PRIVATE_FIXTURE_ORIGIN} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
const now=1000000,binding={environment:PRIVATE_FIXTURE_ORIGIN,gameId:BROADCAST_READY_FULL_GAME};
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
