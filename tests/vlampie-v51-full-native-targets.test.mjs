import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {FULL_NATIVE_ORIGIN,FULL_NATIVE_TARGETS,fullNativeTarget} from '../scripts/vlampie-v51/full-native-targets.mjs';
import {nativeObservationConfig,normaliseNativeObservation} from '../scripts/vlampie-v51/video-native-observation.mjs';
import {isV51NativeBinding,validateNativeCallMagic,validateNativeResultTimeline} from '../scripts/vlampie-v51/native-call-projection.mjs';
import {privateProgrammeEpochAllowed,nativeFrameMeetsRequirement} from '../scripts/vlampie-v5/private-programme-contract.mjs';

const id=n=>`${n}0000000-0000-4000-8000-000000000000`,now=1000000,targets=Object.values(FULL_NATIVE_TARGETS),legacy=targets.filter(t=>!t.nativeDirectory),r3=targets.find(t=>t.nativeDirectory);
test('three catalogued scopes retain the old two-target companion and separate exact R3 tmpfs companion',async()=>{
 const native=JSON.parse(await readFile(new URL('../unreal/DuindorpV22/runtime-v51-full/private-native-targets.json',import.meta.url)));
 const next=JSON.parse(await readFile(new URL('../unreal/DuindorpV22/runtime-v51-full-r3/private-native-targets.json',import.meta.url)));
 assert.equal(targets.length,3);assert.equal(legacy.length,2);assert.deepEqual(native.targets,legacy);assert.deepEqual(next.targets,[r3]);assert.equal(next.nativeBuildSha256,native.nativeBuildSha256);assert.equal(r3.nativeDirectory,'/dev/shm/vlampie-v51-staging-full-show-r3-20261216/ipc');assert.equal(native.nativeBuildSha256,'08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6');
 for(const value of targets){assert.equal(fullNativeTarget(value.gameId),value);assert.equal(Object.isFrozen(value),true);}
 for(const value of [undefined,null,'__proto__',id(1),'d4d434d0-1339-475c-b207-36c41fbbb735'])assert.equal(fullNativeTarget(value),null);
});
test('both fullshow observations bind their own runtime and marker, never the other target',()=>{
 for(const target of legacy){
  const c={version:1,origin:FULL_NATIVE_ORIGIN,gameId:target.gameId,marker:target.marker,engineId:id(1),epoch:'',followEpoch:true,generation:1,expiresAt:now+3600000,nativeBuildSha256:'a'.repeat(64),nativeDirectory:target.runtime+'/ipc',captureDirectory:target.runtime+'/capture'};
  assert.equal(nativeObservationConfig(c,now),c);
  const other=targets.find(t=>t!==target);
  for(const patch of [{marker:other.marker},{nativeDirectory:other.runtime+'/ipc'},{captureDirectory:other.runtime+'/capture'},{epoch:'',followEpoch:false},{expiresAt:now+4*3600000+1}])assert.throws(()=>nativeObservationConfig({...c,...patch},now));
  // A lobby config is allowed, but never invents a real native receipt/capture.
  assert.throws(()=>normaliseNativeObservation(c,{gameId:target.gameId},{},{},now));
 }
});
test('call and external result clock use the same two exact independent fullshow scopes',()=>{
 const magic={version:1,callId:id(1),magicId:id(2),choice:'stars',startedAt:now-1000,durationMs:9000,elapsedMs:1000,boundToLiveCall:true};
 const timeline={version:1,presentationId:id(1),resultId:id(2),epoch:id(3),clockId:id(4),positionMs:0,durationMs:82000,playing:false,sampledAt:now};
 for(const target of targets){const binding={environment:FULL_NATIVE_ORIGIN,gameId:target.gameId};assert.equal(isV51NativeBinding(binding),true);assert.deepEqual(validateNativeCallMagic(magic,{binding,hold:'call',now}),magic);assert.deepEqual(validateNativeResultTimeline(timeline,{binding,now}),timeline);assert.throws(()=>validateNativeCallMagic(magic,{binding,hold:'pause',now}));}
 assert.equal(isV51NativeBinding({environment:'https://milo.dgwebservices.nl',gameId:targets[1].gameId}),false);
});
test('only either exact fullshow can start an empty 2D lobby; cross-show and old-epoch fallback refuse',()=>{
 for(const target of legacy){
  const config={origin:FULL_NATIVE_ORIGIN,gameId:target.gameId,generation:1},snapshot={gameId:target.gameId,environment:FULL_NATIVE_ORIGIN,generation:1,profile:'duindorp-v22',scope:'private-rehearsal',epoch:'',roundIndex:-1,phase:'lobby',drawn:[],lastNumber:null,commitId:null,result:null,programme:{source:'2d'},scene:'pause'};
  assert.equal(privateProgrammeEpochAllowed(config,snapshot),true);
  assert.equal(privateProgrammeEpochAllowed(config,{...snapshot,phase:'interlude'}),true);
  for(const patch of [{gameId:targets.find(t=>t!==target).gameId},{generation:2},{roundIndex:0},{drawn:[15]},{pending:{}},{result:{}},{resultTimeline:{}},{programme:{source:'3d'}},{scene:'spin'},{environment:'https://milo.dgwebservices.nl'}])assert.equal(privateProgrammeEpochAllowed(config,{...snapshot,...patch}),false);
  assert.equal(privateProgrammeEpochAllowed(config,snapshot,{previousEpoch:id(5)}),false);
  assert.equal(nativeFrameMeetsRequirement({epoch:'',capturedAt:now,appliedVersion:{game:1,studio:1}},{epoch:'',notBefore:now-1,version:{game:1,studio:1}},{now}),false);
 }
 const r3Lobby={origin:FULL_NATIVE_ORIGIN,gameId:r3.gameId,generation:1};assert.equal(privateProgrammeEpochAllowed(r3Lobby,{gameId:r3.gameId,epoch:''}),false,'the original publisher cannot bypass the separately pinned R3 lobby contract');
 const unknown={origin:FULL_NATIVE_ORIGIN,gameId:id(9),generation:1};assert.equal(privateProgrammeEpochAllowed(unknown,{gameId:id(9),epoch:''}),false);
});
