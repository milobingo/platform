// Artificial observations prove gate behavior, not an actual runtime hour.
import test from 'node:test';
import assert from 'node:assert/strict';
import {waitV51FaultSoakGate} from '../scripts/vlampie-v51/rehearsal-fault-soak-gate.mjs';

function fixture(){
 let at=10000000,complete=false,reads=0;const binding={gameId:'test-only',generation:9,expiresAt:at+7200000};
 const current=()=>({version:1,...binding,at,stage:complete?'recording-after-soak':'recording-and-soak',activeRecording:{file:'/private/actual.webm'},lastSample:{recordingActive:true,matchingCurrentTracks:true,lastFrameAt:at}});
 const soak=()=>({version:1,gameId:binding.gameId,generation:9,executed:true,requiredSeconds:3600,startedAt:at-3600000,finishedAt:complete?at:undefined,observedSeconds:complete?3600:undefined,durationPassed:complete,receiverContinuityPassed:complete,positiveAudioSamples:1,status:complete?'geslaagd':'geblokkeerd',failures:[]});
 return {binding,now:()=>at,readProgress:async()=>{reads++;return current();},readSoak:async()=>soak(),sleep:async ms=>{at+=ms;complete=true;},reads:()=>reads,current,soak,complete:()=>complete=true};
}
test('process-fault gate waits for actual completed continuous soak and a current recording',async()=>{const f=fixture(),r=await waitV51FaultSoakGate(f);assert.equal(f.reads(),2);assert.equal(r.observedSeconds,3600);assert.equal(r.showActions,0);assert.equal(r.recordingContinues,true);});
test('a failed hour cannot authorize a fault or be converted to a timer success',async()=>{const f=fixture();f.readSoak=async()=>({...f.soak(),status:'mislukt',failures:[{code:'receiver-stalled'}]});let slept=false;f.sleep=async()=>{slept=true;};await assert.rejects(waitV51FaultSoakGate(f),e=>e.safeCode==='v51_fault_soak_failed');assert.equal(slept,false);});
test('a completed old recording cannot authorize loss of the current programme',async()=>{for(const change of [v=>v.lastSample.matchingCurrentTracks=false,v=>v.lastSample.recordingActive=false,v=>delete v.activeRecording,v=>v.lastSample.lastFrameAt-=2000]){const f=fixture();f.complete();f.readProgress=async()=>{const v=f.current();change(v);return v;};await assert.rejects(waitV51FaultSoakGate(f),e=>e.safeCode==='v51_fault_soak_current_recording');}});
test('fixed expiry and cancellation remain hard limits before process loss',async()=>{for(const expired of [true,false]){const f=fixture();if(expired)f.binding.expiresAt=f.now()+60000;else f.signal={aborted:true};await assert.rejects(waitV51FaultSoakGate(f),e=>e.safeCode==='v51_fault_soak_expired_or_stopped');assert.equal(f.reads(),0);}});
