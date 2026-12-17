// Real OutputBridge activation/scheduler; deferred local audio/transport doubles.
// This proves call order and ownership, never actual browser audio or CI0955's cause.
import test from 'node:test';
import assert from 'node:assert/strict';
import {OutputBridge} from '../public/output-bridge.js';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
 let resolve;const held=new Promise(yes=>resolve=yes),calls={resume:0,unlock:0,reads:0,probes:0,tones:0,heartbeats:0},now=Date.now(),state={producer:{id:'producer',generation:1,gameId:'game',until:now+15000},seq:1,publishedAt:now,snapshot:{gameId:'game'},output:null},small={},button={};
 const bridge=Object.assign(Object.create(OutputBridge.prototype),{isOutput:true,obs:true,id:'output',targetGameId:'game',latest:state,automaticAudioBlocked:true,nextAutomaticAt:0,offset:0,accessEpoch:0,audioGraphReady:true,context:{state:'suspended',resume(){calls.resume++;return held;}},showAudio:{unlock:async()=>{calls.unlock++;return true;},setMuted(){},stop(){}},panel:{hidden:false,querySelector:selector=>selector==='small'?small:button},gain:{},api:async()=>{calls.reads++;return state;},playActivationProbe:async()=>{calls.probes++;},playProgramTest:async()=>{calls.tones++;},heartbeat:async()=>{calls.heartbeats++;},cancelOutputVoice(){}});
 return {bridge,state,calls,finishResume(){bridge.context.state='running';resolve();},resolve};
}
test('visible needs-gesture blocks automatic retries so an explicit activation synchronously resumes audio and plays exactly one programme test',async()=>{
 const h=fixture();assert.equal(h.bridge.scheduleAutomaticActivation(h.state),false);await flush();assert.equal(h.calls.resume,0);assert.equal(h.bridge.activating,undefined);
 const manual=h.bridge.activate();assert.equal(h.calls.resume,1,'resume must be invoked inside the explicit user gesture, before awaiting');assert.equal(h.calls.unlock,1);assert.equal(h.calls.tones,0);h.finishResume();await manual;
 assert.deepEqual(h.calls,{resume:1,unlock:1,reads:1,probes:0,tones:1,heartbeats:1});assert.equal(h.bridge.active,true);assert.equal(h.bridge.audioReady,true);assert.equal(h.bridge.automaticAudioBlocked,false);assert.equal(h.bridge.panel.hidden,true);
});
test('a queued automatic attempt rechecks a newly observed autoplay block before starting; the following manual gesture is retained',async()=>{
 const h=fixture();h.bridge.automaticAudioBlocked=false;assert.equal(h.bridge.scheduleAutomaticActivation(h.state),true);h.bridge.automaticAudioBlocked=true;await flush();assert.equal(h.calls.resume,0);assert.equal(h.bridge.activating,undefined);const manual=h.bridge.activate();assert.equal(h.calls.resume,1);h.finishResume();await manual;assert.equal(h.calls.tones,1);assert.equal(h.calls.probes,0);
});
test('without an autoplay block the ordinary automatic OBS path still uses its single silent activation probe',async()=>{
 const h=fixture();h.bridge.automaticAudioBlocked=false;assert.equal(h.bridge.scheduleAutomaticActivation(h.state),true);await flush();assert.equal(h.calls.resume,1);h.finishResume();await flush();await flush();assert.equal(h.calls.probes,1);assert.equal(h.calls.tones,0);assert.equal(h.calls.heartbeats,1);assert.equal(h.bridge.active,true);
});
for(const cause of ['another-output','expired-producer','stale-publication','other-show','changed-access'])test('manual autoplay recovery cannot sound a test after '+cause,async()=>{
 const h=fixture(),manual=h.bridge.activate();assert.equal(h.calls.resume,1);if(cause==='another-output')h.state.output={id:'other',until:Date.now()+7000};if(cause==='expired-producer')h.state.producer.until=Date.now();if(cause==='stale-publication')h.state.publishedAt=Date.now()-8001;if(cause==='other-show')h.state.snapshot.gameId='other';if(cause==='changed-access')h.bridge.accessEpoch++;h.finishResume();await assert.rejects(manual);assert.equal(h.calls.tones,0);assert.equal(h.calls.probes,0);assert.equal(h.calls.heartbeats,0);assert.equal(h.bridge.active,false);assert.equal(h.bridge.audioReady,false);assert.equal(h.bridge.panel.hidden,false);
});
test('a still suspended real readiness result never receives audioReady or a played test acknowledgement',async()=>{
 const h=fixture(),manual=h.bridge.activate();h.resolve();await assert.rejects(manual,/Geluid is nog geblokkeerd/);assert.equal(h.calls.tones,0);assert.equal(h.calls.heartbeats,0);assert.equal(h.bridge.audioReady,false);assert.equal(h.bridge.panel.hidden,false);
});
test('an actual rejected automatic readiness exposes needs-gesture and waits for the next explicit activation instead of racing it',async()=>{
 const h=fixture();h.bridge.automaticAudioBlocked=false;const automatic=h.bridge.activate({automatic:true});h.resolve();await assert.rejects(automatic,/Geluid is nog geblokkeerd/);assert.equal(h.bridge.automaticAudioBlocked,true);assert.equal(h.bridge.activating,null);h.bridge.nextAutomaticAt=Date.now()-1;assert.equal(h.bridge.scheduleAutomaticActivation(h.state),false);await flush();assert.equal(h.calls.resume,1);
 h.bridge.context.resume=()=>{h.calls.resume++;h.bridge.context.state='running';return Promise.resolve();};const manual=h.bridge.activate();assert.equal(h.calls.resume,2);await manual;assert.equal(h.calls.tones,1);assert.equal(h.calls.probes,0);assert.equal(h.bridge.active,true);assert.equal(h.bridge.automaticAudioBlocked,false);
});
test('a manual gesture that resumes the actual context but hits a transport failure still permits the ordinary automatic transport retry',async()=>{
 const h=fixture();h.bridge.api=async()=>{h.calls.reads++;throw Object.assign(Error('local synthetic unavailable'),{status:503});};const manual=h.bridge.activate();h.finishResume();await assert.rejects(manual,/synthetic unavailable/);assert.equal(h.bridge.context.state,'running');assert.equal(h.bridge.automaticAudioBlocked,false);assert.equal(h.calls.tones,0);assert.equal(h.calls.heartbeats,0);assert.equal(h.bridge.audioReady,false);h.bridge.api=async()=>h.state;h.bridge.nextAutomaticAt=0;assert.equal(h.bridge.scheduleAutomaticActivation(h.state),true);await flush();await flush();assert.equal(h.calls.probes,1);assert.equal(h.calls.heartbeats,1);assert.equal(h.calls.tones,0);
});
