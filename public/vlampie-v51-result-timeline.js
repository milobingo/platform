import {isNativePresentationFixture} from './native-presentation-fixture.js';
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
export function v51ActiveResultTimeline(game){
 const t=game?.v51ResultTimeline,s=game?.state,r=game?.results?.find(r=>r.id===s?.resultId);
 return isNativePresentationFixture(game)&&t?.version===1&&t.gameId===game.id&&t.resultId===r?.id&&!r.acknowledged&&t.epoch===s.epoch&&t.roundIndex===s.roundIndex&&t.goalIndex===s.goalIndex&&uuid(t.clockId)&&uuid(t.presentationId)&&Number.isSafeInteger(t.startedClockMs)&&Number.isSafeInteger(t.durationMs)&&t.durationMs>=1000&&t.durationMs<=120000&&t.status==='playing'?t:null;
}
export function v51ResultClockRunning(game){return !!v51ActiveResultTimeline(game)&&game.status==='running'&&!game.cancelledAt&&!game.state.paused&&!game.state.pending&&!game.state.callId&&!game.state.drawHold&&game.state.window?.status!=='open';}
export function v51ResultTimelineView(game,clock,now=Date.now()){
 const t=v51ActiveResultTimeline(game);if(!t)return null;
 return {version:1,presentationId:t.presentationId,resultId:t.resultId,gameId:game.id,epoch:t.epoch,clockId:t.clockId,gameCode:t.gameCode,positionMs:Math.min(t.durationMs,Math.max(0,clock.elapsedMs-t.startedClockMs)),durationMs:t.durationMs,playing:clock.running&&v51ResultClockRunning(game),sampledAt:now};
}
// Locally composed public game cues, rendered through the existing show bus.
// This schedule never announces a name or computes the winning participant.
export function v51ResultSoundEvents(t){
 if(t?.version!==1||!['plingo','race','stack','wheel','case','pusher','midnight'].includes(t.gameCode)||!Number.isFinite(t.durationMs)||t.durationMs<1000||t.durationMs>120000)return [];
 const end=t.durationMs/1000,events=[{time:0,kind:'count'},{time:1,kind:'count'},{time:2,kind:'count'},{time:3,kind:'go'}],kind={plingo:'bump',race:'hoof',stack:'bump',wheel:'tick',case:'shuffle',pusher:'pop',midnight:'beat'}[t.gameCode],gap=t.gameCode==='wheel'?.36:t.gameCode==='race'?.55:.85;
 for(let time=4;time<end-3;time+=gap)events.push({time,kind});
 for(let time=6;time<end-3;time+=4)events.push({time,kind:'tension'});
 events.push({time:Math.max(3,end-2),kind:'reveal'});return events.sort((a,b)=>a.time-b.time);
}
export function v51ResultAudioPosition(t,now=Date.now()){
 if(t?.version!==1||!Number.isFinite(t.positionMs)||!Number.isFinite(t.sampledAt)||!Number.isFinite(t.durationMs))return null;
 const age=now-t.sampledAt;if(age< -500||age>1500)return null;
 return Math.min(t.durationMs,Math.max(0,t.positionMs+(t.playing?Math.max(0,Math.min(500,age)):0)))/1000;
}
