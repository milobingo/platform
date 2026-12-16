import test from 'node:test';
import assert from 'node:assert/strict';
import {runV51RehearsalSoak} from '../scripts/vlampie-v51/rehearsal-soak.mjs';
import {v51Mp4Arguments} from '../scripts/vlampie-v51/rehearsal-mp4.mjs';
test('one-hour threshold and hard expiry cannot be replaced with a shorter successful smoke test',async()=>{
 const basic={gameId:crypto.randomUUID(),generation:1,expiresAt:Date.now()+7200000,sample:()=>assert.fail(),save:()=>{}};
 await assert.rejects(runV51RehearsalSoak({...basic,seconds:60}),{safeCode:'v51_soak_scope'});await assert.rejects(runV51RehearsalSoak({...basic,expiresAt:Date.now()+3599000}),{safeCode:'v51_soak_scope'});
});
test('interruption stores incomplete actual elapsed duration and cannot claim a one-hour pass',async()=>{
 let clock=1797400000000,stored;const controller=new AbortController();const report=await runV51RehearsalSoak({gameId:crypto.randomUUID(),generation:1,expiresAt:clock+7200000,sample:async()=>({version:1,at:clock,width:1280,height:720,paused:false,audioContextState:'running',frames:Math.floor(clock/30),lastFrameAt:clock,audioRmsLatest:.03}),save:async value=>stored=structuredClone(value),signal:controller.signal,now:()=>clock,sleep:async ms=>{clock+=ms;controller.abort();}});assert.equal(report.status,'mislukt');assert.equal(report.observedSeconds,1);assert.equal(stored.status,'mislukt');assert.equal(report.durationPassed,undefined);
});
test('hour-long local clock model checks every sample and keeps missing host/AV-sync metrics explicitly open',async()=>{
 let clock=1797400000000;const report=await runV51RehearsalSoak({gameId:crypto.randomUUID(),generation:1,expiresAt:clock+7200000,sample:async()=>({version:1,at:clock,width:1280,height:720,paused:false,audioContextState:'running',frames:Math.floor(clock/30),uniqueSourceFrames:Math.floor(clock/30),lastFrameAt:clock,audioRmsLatest:.03,source:'3d'}),save:async()=>{},now:()=>clock,sleep:async ms=>{clock+=ms;}});assert.equal(report.status,'geslaagd');assert.equal(report.observedSeconds,3600);assert.equal(report.samples.length,3601);assert.equal(report.metricsMissing.length,2);assert.equal(report.operatorRehearsal,false);
 // This injected clock is a local unit model, not an actual one-hour run.
});
test('offline MP4 conversion maps one video/audio pair, does not overwrite or trim and permits no network protocol',()=>{
 const args=v51Mp4Arguments('/private/in.webm','/private/out.mp4');assert(args.includes('-n'));assert.equal(args[args.indexOf('-protocol_whitelist')+1],'file,pipe');assert(!args.includes('-t'));assert(!args.includes('-ss'));assert(!args.includes('-y'));assert.equal(args[args.indexOf('-fps_mode')+1],'passthrough');assert.equal(args.at(-1),'/private/out.mp4');
});
