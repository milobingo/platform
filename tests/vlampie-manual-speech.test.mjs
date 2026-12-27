import test from 'node:test';
import assert from 'node:assert/strict';
import {StudioEngine} from '../frontend/engine.js';
import {makeGame} from '../server/bingo-model.js';

const origin='https://studio.example.invalid';
const uuid=()=>crypto.randomUUID();
function fixture(t,{production='vlampie',v51=false,demo=false,ensureError=null}={}){
 const game=makeGame({title:'Fictieve show',date:'2026-12-31T10:00:00Z',roundCount:4,brandId:production},uuid(),origin);
 const characterId=production==='vlampie'?'vlampie':'milo';
 const cue={id:'reserve-fictief',title:'Fictieve reservetekst',text:'Fictieve pauze. Laat je boekje op dezelfde kaart openliggen.',speakerId:characterId,condition:'always'};
 game.plan.manualCues=[cue];game.plan.leadId=characterId;game.status='running';game.state.paused=true;
 const requests=[],ensures=[],spoken=[],e=Object.create(StudioEngine.prototype),server=structuredClone(game);
 Object.assign(e,{game:structuredClone(game),production,demo,disposed:false,settingsReady:true,apiStatus:{configured:true},voiceMode:'ai',voicePhase:'idle',hostId:characterId,characterRevision:1,
  characters:[{id:characterId,revision:1,speed:1.04,voice:'test-voice',customVoiceId:'fictional-voice'}],director:{flow:null,narrationHold:false},showCues:{holding:false},showRuntime:{holding:false},liveCalls:{onAir:false},speechToken:0,
  preparedAudio:{async ensure(options){ensures.push(options);if(ensureError)throw ensureError;},lookup(){return null;}},
  voice:{speak(...args){spoken.push(args);}},audio:{async unlock(){}},async flushPreparation(){},acceptGame(value){this.game=structuredClone(value);},syncGame(){},serverNow:()=>Date.now(),emit(){},stopSpeech(){},
 });
 if(v51)e.vlampieV51Presenter=true;
 const previous=globalThis.fetch;
 globalThis.fetch=async(path,options={})=>{
  const method=options.method||'GET';requests.push({path,method});
  assert.equal(method,'GET');assert.equal(path,'/api/bingo/games/'+game.id);
  return Response.json({game:server});
 };
 t.after(()=>{globalThis.fetch=previous;});
 return {e,cue,server,requests,ensures,spoken};
}

test('Een gewone Vlampie-reserve gebruikt de opgeslagen personagestem en bestaande spraakroute zonder audiovoorbereiding',async t=>{
 const h=fixture(t),before=structuredClone(h.server);
 assert.equal(h.e.audioPreparationContext().enabled,false);
 assert.equal(await h.e.playManualCue(h.cue.id),true);
 assert.deepEqual(h.ensures,[]);
 assert.deepEqual(h.spoken,[[h.cue.text,1.04,{characterId:'vlampie',preparedOnly:false,gameId:h.e.game.id}]]);
 assert.deepEqual(h.requests,[{path:'/api/bingo/games/'+h.e.game.id,method:'GET'}]);
 assert.deepEqual(h.server,before);assert.equal(h.e.game.state.paused,true);assert.equal(h.e.director.narrationHold,true);
});

for(const options of [{production:'milo'},{production:'vlampie',v51:true}])test('De voorbereide '+(options.v51?'V5.1':'Milo')+'-route blijft uitsluitend vooraf ingeladen audio gebruiken',async t=>{
 const h=fixture(t,options),before=structuredClone(h.server),characterId=options.production==='milo'?'milo':'vlampie';
 assert.equal(h.e.audioPreparationContext().enabled,true);
 assert.equal(await h.e.playManualCue(h.cue.id),true);
 assert.deepEqual(h.ensures,[{restoreCached:true}]);
 assert.deepEqual(h.spoken,[[h.cue.text,1.04,{characterId,preparedOnly:true,gameId:h.e.game.id}]]);
 assert.equal(h.requests.length,1);assert.deepEqual(h.server,before);assert.equal(h.e.game.state.paused,true);
});

for(const options of [{production:'milo'},{production:'vlampie',v51:true}])test('Ontbrekende voorbereide audio blokkeert '+(options.v51?'V5.1':'Milo')+' zonder terugval naar nieuwe generatie',async t=>{
 const h=fixture(t,{...options,ensureError:Error('Fictieve audio ontbreekt')});
 await assert.rejects(h.e.playManualCue(h.cue.id),/Fictieve audio ontbreekt/);
 assert.deepEqual(h.ensures,[{restoreCached:true}]);assert.deepEqual(h.spoken,[]);assert.equal(h.requests.length,1);
});

for(const options of [{production:'milo'},{production:'vlampie',v51:true}])test('Een nog niet geladen '+(options.v51?'V5.1':'Milo')+'-context geeft geen toegang tot ongeprepareerde spraak',async t=>{
 const h=fixture(t,options);h.e.settingsReady=false;
 assert.equal(h.e.audioPreparationContext().enabled,false);
 await assert.rejects(h.e.playManualCue(h.cue.id),/vaste showaudio is nog niet beschikbaar/);
 assert.deepEqual(h.ensures,[]);assert.deepEqual(h.spoken,[]);assert.equal(h.requests.length,1);
});

test('Ook gewone Vlampie-reserves blijven geblokkeerd zonder pauze, bij een verkeerde voorwaarde of een live gesprek',async t=>{
 for(const kind of ['unpaused','condition','live-call','drawing','speaking'])await t.test(kind,async t=>{
  const h=fixture(t);
  if(kind==='unpaused')h.server.state.paused=false;
  if(kind==='condition')h.server.plan.manualCues[0].condition='confirmed-tie';
  if(kind==='live-call')h.e.liveCalls.onAir=true;
  if(kind==='drawing')h.e.director.flow={kind:'draw'};
  if(kind==='speaking')h.e.voicePhase='playing';
  await assert.rejects(h.e.playManualCue(h.cue.id));
  assert.deepEqual(h.ensures,[]);assert.deepEqual(h.spoken,[]);assert.equal(h.requests.length,1);
 });
});

test('Een pauze die tijdens het ontgrendelen van audio verdwijnt start geen Vlampie-spraak',async t=>{
 const h=fixture(t);h.e.audio.unlock=async()=>{h.e.game.state.paused=false;};
 await assert.rejects(h.e.playManualCue(h.cue.id),/showstand is gewijzigd/);
 assert.deepEqual(h.ensures,[]);assert.deepEqual(h.spoken,[]);
});
