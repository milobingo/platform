// Real projection/player/call classes, with local DOM/SDK/media fixtures.
// Actual browser WSS, decoded frames and audio are separate staging evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeV5Fixture,makeV5BroadcastFixture,seedV5PlingoFixture} from '../scripts/vlampie-v5/staging-fixture.mjs';
import {playerGame} from '../server/bingo-model.js';
import {makeLiveCall,transitionLiveCall} from '../server/live-call-model.js';
import {PlayerLiveCallController} from '../frontend/player-live-call.js';
import {ProgramBroadcastController} from '../frontend/program-broadcast-player.js';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function projection(privateBroadcast=true){
 const accounts=['regie','player','player'].map(role=>({id:crypto.randomUUID(),role,email:'programme-calls@example.invalid'})),manifest={mode:'private-broadcast',gameId:crypto.randomUUID(),marker:crypto.randomUUID(),accounts},made=(privateBroadcast?makeV5BroadcastFixture:makeV5Fixture)(manifest),game=made.game;
 if(privateBroadcast)seedV5PlingoFixture(game);game.programBroadcast={version:1,enabled:true,status:'live'};return {made,game,accounts};
}
test('only the separate V5 broadcast marker exposes the own programme to its permitted family projection',()=>{
 const own=projection(),old=projection(false),view=playerGame(own.game,own.accounts[1].id);assert.deepEqual(view.programBroadcast,{enabled:true,state:'live',privateRehearsal:true});assert.equal(view.callProfile,'vlampie-v5-prepared-v1');assert.equal(playerGame(old.game,old.accounts[1].id).programBroadcast,undefined);
 const ordinary=structuredClone(own.game);delete ordinary.vlampieV5;assert.equal(playerGame(ordinary,own.accounts[1].id).programBroadcast,undefined);ordinary.brandId='milo';assert.deepEqual(playerGame(ordinary,own.accounts[1].id).programBroadcast,{enabled:true,state:'live'});
});
class Element{
 constructor(tag){this.tagName=tag;this.listeners=new Map();this.children=[];this.paused=true;this.muted=true;this.readyState=4;this.volume=1;}
 setAttribute(){}append(element){this.children.push(element);}remove(){}pause(){this.paused=true;}play(){this.paused=false;this.listeners.get('playing')?.();return Promise.resolve();}
 addEventListener(name,fn){this.listeners.set(name,fn);}removeEventListener(name){this.listeners.delete(name);}requestVideoFrameCallback(fn){this.frame=fn;return 1;}cancelVideoFrameCallback(){this.frame=null;}
}
async function clients(t){
 const h=projection(),view=playerGame(h.game,h.accounts[1].id),events=[],actions=[];
 class Room{constructor(){this.handlers=new Map();this.remoteParticipants=new Map();this.state='disconnected';this.canPlaybackAudio=true;}on(name,fn){this.handlers.set(name,fn);}off(name){this.handlers.delete(name);}async connect(){this.state='connected';}async disconnect(){this.state='disconnected';}async startAudio(){}}
 class Cast{constructor(){this.active=false;}async stop(){events.push('actual-programme-cast-stop');if(this.refuse)throw Error('Receiver stop not confirmed');}dispose(){}}
 const document={createElement:tag=>new Element(tag)},programme=new ProgramBroadcastController({document,Cast,loadSDK:async()=>({Room}),request:async()=>({url:'wss://private.example.invalid',token:'UNIT_ONLY',publisherIdentity:'programme-'+h.game.id,programTrackNames:{video:'synthesized-camera',audio:'synthesized-microphone'}})});programme.mount(new Element('div'),{gameId:h.game.id,config:{state:'live',hls:{available:false}}});await flush();
 for(const kind of ['video','audio'])programme.room.handlers.get('trackSubscribed')({kind,sid:kind,mediaStreamTrack:{readyState:'live'},attach(){},detach(){}},{kind,trackName:programme.credentials.programTrackNames[kind],trackSid:kind},{identity:programme.credentials.publisherIdentity});await programme.activateAudio();
 let call={...makeLiveCall(h.game,{id:crypto.randomUUID(),accountId:h.accounts[1].id,profileId:h.game.books[0].profileId,name:'Proefkind A'},{clientId:crypto.randomUUID(),outputId:crypto.randomUUID(),character:{id:'vlampie',name:'Vlampie',realtimeVoice:'test'},context:{},maxSeconds:45}),callProfile:'vlampie-v5-prepared-v1',mode:'prepared',privateProgramme:true};transitionLiveCall(call,'ring','host');
 class Connection{constructor(input){this.input=input;this.call=call;}async action(action,body){events.push('action:'+action);actions.push({action,...body});transitionLiveCall(call,action,'player',{...body,clientId:crypto.randomUUID()});this.call=call;this.input.onChange(structuredClone(call));return {call};}leave(){}dispose(){}}
 class Media{constructor(){this.state={connected:false};}async disconnect(){events.push('call-disconnected');this.state.connected=false;}async connect(target){events.push('call-connected:'+target);this.state={connected:true,target};}getState(){return this.state;}async dispose(){}}
 const player=new PlayerLiveCallController({accountId:h.accounts[1].id,getGame:()=>view,broadcast:programme,Connection,Media,timers:false});player.accept(structuredClone(call));await flush();t.after(async()=>{programme.dispose();await player.dispose();});
 return {...h,programme,player,view,events,actions,get call(){return call;},setReturning(){call.phase='returning';call.endedAt=Date.now();call.resourcesClosed=true;player.accept(structuredClone(call));}};
}
test('V5 answer goes through the actual programme silence/receiver-stop gate before the existing private connection',async t=>{
 const h=await clients(t);h.programme.cast.refuse=true;await assert.rejects(h.player.answer({heard:true,cardsUpdated:true}),/Receiver stop/);assert.equal(h.actions.length,0);assert(!h.events.includes('call-connected:backstage'));
 h.programme.cast.refuse=false;await h.player.answer({heard:true,cardsUpdated:true});await flush();const answer=h.actions[0];assert.equal(answer.programmeSilenced,true);assert.equal(answer.youtubeMuted,undefined);assert.equal(answer.checkpointId,h.call.checkpoint.id);assert(h.events.indexOf('actual-programme-cast-stop')<h.events.indexOf('action:answer'));assert(h.events.indexOf('action:answer')<h.events.indexOf('call-connected:backstage'));assert.equal(h.programme.getSnapshot().muted,true);
});
test('V5 return uses actual decoded-frame callbacks and playing audio, retains the hold, and rejects stale or missing playback',async t=>{
 const h=await clients(t);await h.player.answer({heard:true,cardsUpdated:true});h.setReturning();await flush();await h.player.resumeVideo();await assert.rejects(h.player.confirmReturn({heardNormalShow:true}),/nieuw beeld/);h.programme.video.frame(0,{presentedFrames:10});assert(h.programme.getInfo().audioPlaying);await assert.rejects(h.player.confirmReturn({heardNormalShow:false}),/Bevestig/);await h.player.confirmReturn({heardNormalShow:true});const returned=h.actions.find(action=>action.action==='player-returned');assert.equal(returned.playbackInfo.source,'private-livekit-programme-and-parent-confirmation');assert.equal(returned.playbackInfo.decodedFrames,10);assert.equal(h.call.returnState.method,'private-livekit-playback-and-parent');assert.equal(h.call.drawHeld,true);assert.equal(h.actions.some(action=>action.action==='resume-draw'),false);
});
