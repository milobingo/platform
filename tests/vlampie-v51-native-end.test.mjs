// Local protocol observations only; no staging, renderer, media or provider.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {makeV51RehearsalFixture,V51_REHEARSAL_TARGETS} from '../scripts/vlampie-v51/rehearsal-fixture.mjs';
import {PRIVATE_FIXTURE_ACCOUNTS} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
import {activateBlock} from '../server/bingo-model.js';
import {assertV51ResultEnd} from '../server/vlampie-v51-result.js';
import {v51NativeResultEndReady} from '../scripts/vlampie-v51/rehearsal-native-end.mjs';
function fixture(){
 const now=1797400000000,target=V51_REHEARSAL_TARGETS['ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'],game=makeV51RehearsalFixture({...target,accounts:PRIVATE_FIXTURE_ACCOUNTS},now).game;game.status='running';activateBlock(game,game.plan.blocks.findIndex(b=>b.type==='round'),0,now);
 const resultId=randomUUID(),presentationId=randomUUID(),captureId=randomUUID(),result={id:resultId,epoch:game.state.epoch,roundIndex:0,goalIndex:0,minigame:'plingo',acknowledged:false};game.results=[result];game.state.resultId=resultId;game.state.paused=false;game.state.phase='result';game.state.goalWon=true;game.state.pending=null;game.state.callId=null;game.state.drawHold=null;game.state.window=null;
 game.v51ResultTimeline={version:1,gameId:game.id,resultId,presentationId,epoch:game.state.epoch,roundIndex:0,goalIndex:0,gameCode:'plingo',clockId:randomUUID(),startedClockMs:0,durationMs:82000,status:'playing',startedAt:now-82000,initialFrameCounter:100};
 game.vlampieV5Media={version:1,clock:{version:1,elapsedMs:82000,lastAt:now,running:true},assets:[],queue:[]};
 const state={gameId:game.id,resultPresentation:{id:presentationId,resultId,nativeComplete:{at:now-100,capturedAt:now-150,captureId}},compositor:{outputProof:{kind:'private-whip-rehearsal',source:'3d',videoActive:true,audioOwner:'existing-output',at:now-50,frameCounter:200}}};
 const evidence={version:1,method:'receiver-measurement',presentationId,resultId,confirmed:true,receivedAt:now-25,captureId,sourceAt:now-100,frameCounter:200,width:1280,height:720,audioMeasuredAt:now-1500,audioRms:.04,videoTrackId:'received-video',audioTrackId:'received-audio'};
 return {game,state,evidence,presentationId,resultId,now};
}
const server=(h,now=h.now)=>assertV51ResultEnd(h.game,{resultPresentations:{[h.resultId]:h.state.resultPresentation},compositor:h.state.compositor},{resultId:h.resultId,nativeEndEvidence:h.evidence},now);
test('independent received end waits for the actual asynchronous compositor ACK before any finish action',async()=>{
 const h=fixture();h.state.compositor.outputProof.at=h.state.resultPresentation.nativeComplete.at-1;h.state.compositor.outputProof.frameCounter=100;let finishes=0,reads=0,releaseAck;const ack=new Promise(resolve=>{releaseAck=resolve;});
 const poll=async()=>{while(reads++<4){if(v51NativeResultEndReady(h,h.now)){server(h);finishes++;return;}if(reads===1){assert.throws(()=>server(h),{code:'v51_result_end_unconfirmed'});releaseAck();}await ack;h.state.compositor.outputProof={...h.state.compositor.outputProof,at:h.now-50,frameCounter:200};}assert.fail('fresh actual ACK was not admitted');};
 assert.equal(v51NativeResultEndReady(h,h.now),false);await poll();assert.equal(reads,2);assert.equal(finishes,1);assert.equal(h.game.results[0].acknowledged,false,'read-only readiness never acknowledges the official result');
});
test('all native, programme, clock and measured A/V end conditions remain identical to the real server validator',()=>{
 const good=fixture();assert.equal(v51NativeResultEndReady(good,good.now),true);assert.doesNotThrow(()=>server(good));
 const changes=[h=>delete h.game.v51ResultTimeline,h=>h.state.resultPresentation.nativeComplete=null,h=>h.state.compositor.outputProof.kind='accepted-only',h=>h.state.compositor.outputProof.source='2d',h=>h.state.compositor.outputProof.videoActive=false,h=>h.state.compositor.outputProof.audioOwner='other',h=>h.state.compositor.outputProof.at=h.now-5001,h=>h.state.compositor.outputProof.at=h.state.resultPresentation.nativeComplete.at-1,h=>h.state.compositor.outputProof.frameCounter=100,h=>h.game.vlampieV5Media.clock.elapsedMs=81999,h=>h.evidence.receivedAt=h.now-5001,h=>h.evidence.receivedAt=h.state.resultPresentation.nativeComplete.at-1,h=>h.evidence.confirmed=false,h=>h.evidence.captureId=randomUUID(),h=>h.evidence.sourceAt=h.now-151,h=>h.evidence.frameCounter=1,h=>h.evidence.width=640,h=>h.evidence.audioRms=0,h=>h.evidence.audioMeasuredAt=h.now-6100,h=>h.evidence.videoTrackId='invalid/id'];
 for(const change of changes){const h=structuredClone(good);change(h);assert.throws(()=>server(h));assert.equal(v51NativeResultEndReady(h,h.now),false);}
 for(const change of [h=>h.state.gameId=randomUUID(),h=>h.presentationId=randomUUID(),h=>h.resultId=randomUUID()]){const h=structuredClone(good);change(h);assert.equal(v51NativeResultEndReady(h,h.now),false);}
});
test('server clock evaluation cannot mutate the caller snapshot on successful or waiting readiness',()=>{
 for(const waiting of [false,true]){const h=fixture();h.game.vlampieV5Media.clock.lastAt-=100;h.game.vlampieV5Media.clock.elapsedMs=81900;if(waiting)h.state.compositor.outputProof.at=h.state.resultPresentation.nativeComplete.at-1;const original=structuredClone(h);assert.equal(v51NativeResultEndReady(h,h.now),!waiting);assert.deepEqual(h,original);}
});
