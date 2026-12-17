// Actual offline package construction/import; synthetic input to pure gates.
// This grants no R3 authority and runs no browser, decoder, show or provider.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,chmod,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {buildV51R3Runtime,V51_R3_RUNTIME_ENTRIES} from '../scripts/vlampie-v51/build-r3-runtime.mjs';

test('new private R3 source closure includes offline first-film inspection and the unchanged pure hour gate',async t=>{
 const parent=await mkdtemp(join(tmpdir(),'v51-r3-complete-package-'));await chmod(parent,0o700);t.after(()=>rm(parent,{recursive:true,force:true}));const root=join(parent,'unissued'),manifest=await buildV51R3Runtime(root);
 for(const name of ['rehearsal-fault-soak-gate.mjs','rehearsal-media-inspect.mjs','rehearsal-r3-full-clock.mjs']){
  assert(V51_R3_RUNTIME_ENTRIES.includes(name));assert.equal(manifest.entries[name],join(root,'source/scripts/vlampie-v51',name));
  const path='scripts/vlampie-v51/'+name,bytes=await readFile(join(root,'source',path));assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.files[path].sha256);
 }
 const clockEntry=await import(pathToFileURL(manifest.entries['rehearsal-r3-full-clock.mjs']));assert.equal(clockEntry.V51_CLOCK_PAIR_LIMIT,96);const ntpPath='scripts/vlampie-v5/private-clock-ntp.py';assert.equal(createHash('sha256').update(await readFile(join(root,'source',ntpPath))).digest('hex'),clockEntry.V51_NTP_SCRIPT_SHA256);
 assert(manifest.files['scripts/load/browser-probe.mjs'],'the actual programme builder needs its browser receiver entry');
 const programme=await import(pathToFileURL(join(root,'source/scripts/vlampie-v51/build-r3-programme.mjs'))),telemetry=await import(pathToFileURL(join(root,'source/scripts/vlampie-v51/build-r3-telemetry.mjs')));
 const builtProgramme=await programme.buildPrivateProgramme(join(parent,'programme')),builtTelemetry=await telemetry.buildV51TelemetryBundle(join(parent,'telemetry.mjs'));
 assert.deepEqual(builtProgramme.files.map(f=>f.name),['publisher.js','receiver.js','run.mjs']);assert(builtProgramme.files.every(f=>f.bytes>1000));assert.equal(builtTelemetry.libraryEntryInert,true);assert.equal(builtTelemetry.providerRequests,0);
 assert(manifest.files['scripts/load/timecode.mjs']);assert(manifest.files['scripts/vlampie-v51/rehearsal-full.mjs'],'the hour-gate dependency closure must be copied too');
 const inspector=await import(pathToFileURL(manifest.entries['rehearsal-media-inspect.mjs'])),gate=await import(pathToFileURL(manifest.entries['rehearsal-fault-soak-gate.mjs'])),clock=await import(pathToFileURL(join(root,'source/scripts/load/timecode.mjs')));
 const at=1797400000123,pixels=Buffer.alloc(1280*2*3);for(const [index,bit]of clock.encodeFrameTime(at).entries())if(bit)pixels.fill(255,(16+index*19)*3,(16+(index+1)*19)*3);pixels[(1280+10)*3+1]=230;assert.deepEqual(inspector.v51RecordedPixels(pixels),{sourceAt:at,source:'3d'});
 const now=1800000000000,binding={gameId:'fe57ac30-6154-4f65-8c5a-59709715438b',generation:17,expiresAt:now+600000},current={version:1,gameId:binding.gameId,generation:17,at:now,stage:'recording-after-soak',activeRecording:{file:'/private/synthetic-unit.webm'},lastSample:{recordingActive:true,matchingCurrentTracks:true,lastFrameAt:now}},soak={version:1,gameId:binding.gameId,generation:17,executed:true,requiredSeconds:3600,startedAt:now-3600000,finishedAt:now,observedSeconds:3600,durationPassed:true,status:'geslaagd',receiverContinuityPassed:true,failures:[],positiveAudioSamples:1};
 const proof=await gate.waitV51FaultSoakGate({binding,readProgress:async()=>current,readSoak:async()=>soak,now:()=>now});assert.equal(proof.completed,true);assert.equal(proof.observedSeconds,3600);
 await assert.rejects(gate.waitV51FaultSoakGate({binding,readProgress:async()=>current,readSoak:async()=>({...soak,status:'mislukt',failures:[{code:'synthetic-fixture-failure'}]}),now:()=>now}),{safeCode:'v51_fault_soak_failed'});
 for(const field of ['scopeIssued','processesStarted','providerRequests','hostWrites','productionChanged'])assert.equal(manifest[field],field==='scopeIssued'||field==='productionChanged'?false:0);
});
