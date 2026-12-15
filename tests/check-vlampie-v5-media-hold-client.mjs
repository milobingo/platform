import test from 'node:test';
import assert from 'node:assert/strict';
import {StudioEngine} from '../frontend/engine.js';
import {ShowDirector} from '../public/show-director.js';
import {ShowRunner} from '../public/show-runner.js';
import {makeGame,activateBlock} from '../server/bingo-model.js';
import {STANDARD_DRAW_LEAD_MS,isStandardMiloGame} from '../server/standard-show.js';
const origin='https://milo-staging.dgwebservices.nl';
function fixture(brand='vlampie'){
 const owner=crypto.randomUUID(),game=makeGame({brandId:brand,title:'Private media hold',date:'2026-12-20T14:00',timeZone:'Europe/Amsterdam'},owner,origin);game.revision=1;game.status='running';const index=game.plan.blocks.findIndex(block=>block.type==='round');game.plan.blocks[index].interval=15;activateBlock(game,index);if(brand==='vlampie')game.vlampieV5={version:1,rehearsal:true,profile:'duindorp-v22',gameId:game.id,ownerId:owner};
 const director=new ShowDirector({config:{brandId:brand,voice:false,sound:false}}),runner=new ShowRunner(director),engine=Object.create(StudioEngine.prototype);let draws=0;director.draw=()=>{draws++;return true;};director.tick=()=>{};Object.assign(runner,{plan:game.plan,index,phase:'drawing',active:true,autoDraw:true,age:14.9});
 Object.assign(engine,{game,production:brand,demo:true,localPreviewAvailable:true,runner,director,voicePhase:'idle',lastHeartbeat:performance.now(),lastEmit:performance.now(),assertPlayableShow(){},assertTimelineAvailable(){},emit(){},announceServerWindow(){},updateBackgroundAudio(){},post(){assert.fail('The media hold must prevent all reserve/commit requests');}});
 const view=(revision,status='queued',requestedStatus='playing')=>({version:1,gameId:game.id,revision,queue:[{target:'program',status,requestedStatus}]});
 const tick=()=>{engine.lastFrame=performance.now()-100;engine.tick();};return {engine,game,director,runner,view,tick,draws:()=>draws};
}
test('a newer authenticated media view blocks manual and automatic drawing immediately without replacing the canonical game',async()=>{
 const h=fixture(),before=JSON.stringify(h.game);assert(h.engine.acceptProgramMediaView(h.view(2)));assert(h.engine.programMediaHeld());assert(h.director.drawBlocked);assert(h.engine.drawBlocked());assert.equal(JSON.stringify(h.game),before,'a media projection does not become a second game document');
 await assert.rejects(h.engine.draw(),/programmamedia/);for(let n=0;n<600;n++)h.tick();assert.equal(h.draws(),0);assert.equal(h.runner.age,14.9,'the held interval never ages or retries');assert.equal(h.engine.autoDrawBlocked,true);
});
test('media completion starts a full Vlampie interval instead of catching up missed balls',()=>{
 const h=fixture();h.engine.acceptProgramMediaView(h.view(2));for(let n=0;n<300;n++)h.tick();h.engine.acceptProgramMediaView(h.view(3,'ended',null));assert.equal(h.runner.age,0);assert.equal(h.engine.programMediaHeld(),false);for(let n=0;n<149;n++)h.tick();assert.equal(h.draws(),0);for(let n=0;n<2;n++)h.tick();assert.equal(h.draws(),1);
});
test('late media/full-game responses cannot clear a newer hold; a current full game becomes authoritative again',()=>{
 const h=fixture();h.engine.acceptProgramMediaView(h.view(5));assert.equal(h.engine.acceptProgramMediaView(h.view(4,'ended',null)),false);assert.equal(h.engine.acceptProgramMediaView({...h.view(6),gameId:crypto.randomUUID()}),false);assert(h.engine.programMediaHeld());
 const older={...structuredClone(h.game),revision:3};assert(h.engine.acceptGame(older));h.engine.syncGame();assert(h.engine.programMediaHeld());assert.equal(h.engine.programMediaView.revision,5);
 const current={...structuredClone(h.game),revision:6,vlampieV5Media:{version:1,assets:[],queue:[]}};assert(h.engine.acceptGame(current));h.engine.syncGame();assert.equal(h.engine.programMediaView,null);assert.equal(h.engine.programMediaHeld(),false);assert.equal(h.runner.age,0);assert.equal(h.engine.acceptProgramMediaView(h.view(5)),false);
});
test('releasing media preserves independent pause, call, claim-window and result holds',()=>{
 for(const change of [state=>{state.paused=true;},state=>{state.drawHold={callId:'existing-call'};},state=>{state.window={id:'open-window',status:'open'};},state=>{state.resultId='canonical-result';}]){
  const h=fixture();change(h.game.state);const before=structuredClone(h.game.state);h.engine.acceptProgramMediaView(h.view(2));h.tick();h.engine.acceptProgramMediaView(h.view(3,'paused','paused'));assert.equal(h.engine.programMediaHeld(),false);assert(h.engine.drawBlocked());assert.deepEqual(h.game.state,before);for(let n=0;n<200;n++)h.tick();assert.equal(h.draws(),0);
 }
});
test('the existing official Milo timer restarts after a derived hold without an immediate reservation',()=>{
 const h=fixture('milo');assert(isStandardMiloGame(h.game));let held=true,now=1000;h.engine.programMediaHeld=()=>held;h.engine.serverNow=()=>now;h.game.state.drawClock={nextAt:0};h.engine.syncProgramMediaHold();h.engine.autoDrawTick();assert.equal(h.draws(),0);held=false;now=100000;h.engine.syncProgramMediaHold();h.engine.autoDrawTick();assert.equal(h.engine.localDrawNextAt,115000);assert.equal(h.draws(),0);now=115000-STANDARD_DRAW_LEAD_MS-1;h.engine.autoDrawTick();assert.equal(h.draws(),0);now++;h.engine.autoDrawTick();assert.equal(h.draws(),1);
});
test('ordinary Milo/Vlampie shows never acquire a V5 programme hold from a browser-only projection',()=>{
 for(const brand of ['milo','vlampie']){const h=fixture(brand);delete h.game.vlampieV5;h.engine.acceptProgramMediaView(h.view(2));assert.equal(h.engine.programMediaHeld(),false);assert.equal(h.director.drawBlocked,false);}
});
