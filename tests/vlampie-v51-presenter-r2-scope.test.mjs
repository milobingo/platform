// Local scope/CLI checks only; no provider, host, viewer or media request.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {v51FullRehearsalTarget,v51FullRuntimeScope,V51_FULL_REHEARSAL_SCOPES} from '../scripts/vlampie-v51/rehearsal-targets.mjs';
import {v51HlsRehearsalConfig} from '../scripts/vlampie-v51/rehearsal-hls.mjs';
import {v51OwnerHlsConfig} from '../scripts/vlampie-v51/rehearsal-hls-control.mjs';
import {v51FullClockConfig} from '../scripts/vlampie-v51/rehearsal-full-clock.mjs';
import {v51ViewerKeeperConfig} from '../scripts/vlampie-v51/rehearsal-viewer-keeper.mjs';
import {v51TelemetryConfig} from '../scripts/vlampie-v51/rehearsal-telemetry.mjs';
import {runV51Number58Diagnostic} from '../scripts/vlampie-v51/rehearsal-script-diagnostic.mjs';
import {v51ReceivedClipPlan} from '../scripts/vlampie-v51/rehearsal-clips.mjs';
const first='25adab81-caf4-4f25-b6c0-2cc3a30ba93a',r2='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6',now=1797424500000;
const base={version:1,gameId:first,marker:v51FullRehearsalTarget(first).marker,ownerId:v51FullRehearsalTarget(first).ownerId,origin:'https://milo-staging.dgwebservices.nl',generation:6,expiresAt:1797433053321,realParticipants:0,syntheticFamilies:true,workDirectory:'/private/full-runtime',familyBrowserFile:'/private/family.json',familyIndex:0,seconds:90,workRoot:'/private/hls',ownerBrowserFile:'/private/owner.json',viewerSessionFile:'/private/viewer.json',clientId:crypto.randomUUID(),instanceId:crypto.randomUUID(),proxyOrigin:'https://4gfnut4nr5l0xr-19123.proxy.runpod.net',secret:'a'.repeat(64)};
test('all private presenter/clock/viewer/HLS helpers share only the actually issued scopes; R2 cannot copy the first grant',()=>{
 assert(v51FullRehearsalTarget(r2));assert.equal(v51FullRuntimeScope({...base,gameId:r2,marker:v51FullRehearsalTarget(r2).marker}),false);
 for(const validate of [v51HlsRehearsalConfig,v51OwnerHlsConfig,v51FullClockConfig,v51ViewerKeeperConfig,v51TelemetryConfig]){
  assert.equal(validate(base,{now}).gameId,first);
  for(const patch of [{gameId:r2,marker:v51FullRehearsalTarget(r2).marker,workDirectory:'/private/full-runtime-r2'},{generation:7},{expiresAt:base.expiresAt+1},{gameId:crypto.randomUUID()}])assert.throws(()=>validate({...base,...patch},{now}));
  const issued=V51_FULL_REHEARSAL_SCOPES[r2];if(issued){const own={...base,...issued,gameId:r2,marker:v51FullRehearsalTarget(r2).marker,workDirectory:'/private/full-runtime-r2'};assert.equal(validate(own,{now:issued.expiresAt-3600000}).gameId,r2);}
 }
});
test('R2 script diagnosis remains closed before any host/database/provider operation until its exact producer is issued',async()=>{
 await assert.rejects(runV51Number58Diagnostic(r2),{safeCode:'v51_script_diagnostic_scope'});
 await assert.rejects(runV51Number58Diagnostic(crypto.randomUUID()),{safeCode:'v51_script_diagnostic_scope'});
});
test('host-watch emitter obtains the same canonical scope and cannot emit an unissued or arbitrary remote sampler',()=>{
 const file=new URL('../scripts/vlampie-v51/rehearsal-host-watch.py',import.meta.url).pathname;
 const good=spawnSync('python3',[file,'--emit'],{encoding:'utf8',timeout:10000});assert.equal(good.status,0,good.stderr);assert(good.stdout.includes(first)&&good.stdout.includes('1797433053321')&&good.stdout.includes("'generation': 6"));
 const compiled=spawnSync('python3',['-c','import sys;compile(sys.stdin.read(),"private-watch","exec")'],{input:good.stdout,encoding:'utf8',timeout:5000});assert.equal(compiled.status,0,compiled.stderr);
 const next=spawnSync('python3',[file,'--emit','--game',r2],{encoding:'utf8',timeout:10000});if(V51_FULL_REHEARSAL_SCOPES[r2]){assert.equal(next.status,0,next.stderr);assert(next.stdout.includes(r2));}else{assert.notEqual(next.status,0);assert.equal(next.stdout,'');}
 const bad=spawnSync('python3',[file,'--emit','--game',crypto.randomUUID()],{encoding:'utf8',timeout:10000});assert.notEqual(bad.status,0);assert.equal(bad.stdout,'');
});
test('offline clip export recognizes only the two exact fullshow identities without requiring active credentials',()=>{
 for(const gameId of [first,r2])assert.deepEqual(v51ReceivedClipPlan({gameId,journal:{version:1,binding:{gameId},results:{}},recordings:[]}).clips,[]);
 const gameId=crypto.randomUUID();assert.throws(()=>v51ReceivedClipPlan({gameId,journal:{version:1,binding:{gameId},results:{}},recordings:[]}));
});
