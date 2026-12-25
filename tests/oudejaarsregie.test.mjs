import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,normalizeBingoPlan,activateBlock,settleWindow} from '../server/bingo-model.js';
import {oudejaarsSpel,isOudejaarsShow,VLAMPIE_V22_GAMES} from '../server/vlampie-v5-minigames.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {rulesContract,rulesCurrent} from '../server/game-rules.js';
import {showAudioScripts} from '../server/show-audio-manifest.js';
import {obsOutputState} from '../server/node-obs-access.js';
import {prijsmomenten,lotingPrijzen,pasPrijsAan} from '../frontend/oudejaarsprijzen.js';
import {oudejaarsExport} from '../frontend/oudejaars-ue.js';
import {ShowDirector} from '../public/show-director.js';
import {ShowRunner} from '../public/show-runner.js';
import {ShowRuntime} from '../frontend/show-runtime.js';

function setup(){
 const game=makeGame({title:'Oefeneditie',date:'2026-12-31T10:00:00Z',roundCount:4,brandId:'vlampie'},'regie','https://example.test');
 game.rulesPublication={contract:rulesContract(game)};
 game.plan=normalizeBingoPlan(lotingPrijzen(maakOudejaarsplan(game.plan)),game);
 return game;
}
function tie(count,index=0){
 const game=setup();
 game.status='running';
 const blocks=game.plan.blocks;
 activateBlock(game,blocks.indexOf(blocks.filter(b=>b.type==='round')[index]));
 const claims=Array.from({length:count+1},(_,i)=>({id:crypto.randomUUID(),ticket:String(1000+i),name:'Oefenaar '+i,status:'valid',
  accountId:'verborgen-account-'+i,bookId:crypto.randomUUID(),profileId:'verborgen-profiel-'+i,completeAt:i===count?8:7}));
 game.state.window={id:crypto.randomUUID(),status:'open',endsAt:5000,announcements:[],claims};
 const r=settleWindow(game,5001);
 assert.equal(r.entrants.length,count);
 assert.notEqual(r.winner.id,claims.at(-1).id);
 return {game,r};
}
test('Dertien prijzen, tien eigen aankondigingen en drie lotingteksten blijven afzonderlijk bewaard',()=>{
 const game=setup(),rows=prijsmomenten(game.plan);
 assert.equal(rows.length,13);
 assert.equal(rulesCurrent(game),true);
 const original=structuredClone(game.plan);
 const first=rows[0];
 pasPrijsAan(game.plan,first,{...first.prize,speech:'Kijk eens goed naar de eerste prijs!'});
 assert.equal(rulesCurrent(game),true);
 assert.deepEqual(game.plan.prizes,original.prizes);
 assert.throws(()=>pasPrijsAan(game.plan,first,{...first.prize,speech:'Achterhaald'}),/intussen/);
 for(let i=0;i<rows.length;i++){
  const row=prijsmomenten(game.plan)[i];
  pasPrijsAan(game.plan,row,{title:'Prijs '+i,description:'Tekst '+i,speech:'Wij spelen voor prijs '+i+'!'});
  game.plan=normalizeBingoPlan(game.plan,game);
 }
 const result=prijsmomenten(game.plan);
 assert.equal(new Set(result.map(x=>x.prize.id)).size,13);
 assert.equal(rulesCurrent(game),false);
 assert.deepEqual(result.map(x=>x.key),rows.map(x=>x.key));
 const audio=showAudioScripts(game);
 for(const [i,row] of result.entries()){
  assert.equal(row.prize.title,'Prijs '+i);
  assert.equal(row.prize.description,'Tekst '+i);
  assert.equal(row.speech,'Wij spelen voor prijs '+i+'!');
  assert.equal(audio.filter(a=>a.text===row.speech&&a.characterId==='vlampie').length,1);
 }
 const director=new ShowDirector({config:{brandId:'vlampie'}});
 const runner=new ShowRunner(director);
 runner.start(game.plan);
 runner.enter(game.plan.blocks.findIndex(b=>b.type==='round'));
 director.tick(10);director.tick(10);runner.tick(1);
 assert.equal(director.config.prizeSpeech,result[0].speech);
 assert.equal(director.step?.speech,result[0].speech);
});
test('Een lange tekst wordt opgesplitst in de audiovoorbereiding, met dezelfde inhoud',()=>{
 const game=setup(),slot=prijsmomenten(game.plan)[0],speech='Op het strand waait het hard. '.repeat(110).trim();
 pasPrijsAan(game.plan,slot,{...slot.prize,speech});
 const fragments=showAudioScripts(game).filter(a=>a.kind==='prize'&&a.id===slot.goalId);
 assert.ok(fragments.length>1);
 assert.equal(fragments.map(a=>a.text).join(' '),speech);
 assert.throws(()=>normalizeBingoPlan({...game.plan,prizeSpeeches:[...game.plan.prizeSpeeches,...game.plan.prizeSpeeches]}),/één spreektekst/);
 assert.throws(()=>normalizeBingoPlan({...game.plan,prizeSpeeches:[{roundId:slot.roundId,goalId:'onbekend',text:speech}]}),/prijsstap/);
});
test('De spelkeuze respecteert 1–175 finalisten, finale, gewone shows en afgeschermde repetities',()=>{
 for(const [n,id] of [[1,undefined],[2,'plingo'],[6,'plingo'],[7,'race'],[12,'race'],[13,'midnight'],[128,'midnight'],[129,null],[175,null]]){
  const {game,r}=tie(n);
  assert.equal(r.oudejaarsSpel,id);
  assert.equal(r.minigame,null);
  if(!id)assert.throws(()=>oudejaarsExport(game,r.id));
  else{
   const exported=oudejaarsExport(game,r.id);
   assert.equal(exported.entrantIds.length,n);
   assert.equal(exported.winnerId,r.winner.id);
   assert.doesNotMatch(JSON.stringify(exported),/verborgen|ticket|account|bookId|profile|Oefenaar/i);
   assert.throws(()=>oudejaarsExport({...game,state:{...game.state,epoch:crypto.randomUUID()}},r.id));
  }
 }
 assert.equal(tie(2,3).r.oudejaarsSpel,'midnight');
 const game=setup();
 for(const details of [{technicalFixture:{}},{vlampieV5:{}},{brandId:'milo'},{plan:{leadId:'vlampie',blocks:[]}}]){
  const other={...game,...details};assert.equal(isOudejaarsShow(other),false);assert.equal(oudejaarsSpel(other,2),null);
 }
});
test('Alle zeven spellen spelen via de regie en OBS-projectie met dezelfde winnaar en één bevestiging',async()=>{
 for(const spec of VLAMPIE_V22_GAMES){
  const {game,r}=tie(spec.maximumEntrants);
  r.oudejaarsSpel=spec.id;
  const calls=[];
  const engine={game,production:'vlampie',director:{},voicePhase:'idle',audio:{unlock:async()=>{}},post:async()=>{},emit(){},
   async resultNext(){calls.push(game.state.resultId);r.acknowledged=true;game.state.resultId=null;}};
  const runtime=new ShowRuntime(engine);
  await runtime.presentResult();
  const view=runtime.visual();
  assert.equal(view.scene,'minigame');
  const projected=obsOutputState({show:view,producer:{gameId:game.id},snapshot:{gameId:game.id}},{gameId:game.id});
  const result=projected.show.gameStage.result;
  assert.equal(result.oudejaarsSpel,spec.id);
  assert.equal(result.winner.bookId,r.winner.bookId);
  assert.equal(result.entrants.length,spec.maximumEntrants);
  assert.doesNotMatch(JSON.stringify(view.gameStage),/verborgen/);
  runtime.pause(true);runtime.tick(.3);assert.equal(runtime.manual.age,0);runtime.pause(false);
  for(let i=0;i<300;i++)runtime.tick(.35);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[r.id]);
  assert.equal(runtime.manual.scene,'winner');
 }
});

test('Een afgebroken beslisspel kan de vastgelegde winnaar maar één keer bevestigen',async()=>{
 const {game,r}=tie(3),calls=[];
 const engine={game,production:'vlampie',director:{},voicePhase:'idle',audio:{unlock:async()=>{}},post:async()=>{},emit(){},
  async resultNext(){calls.push(game.state.resultId);r.acknowledged=true;game.state.resultId=null;}};
 const runtime=new ShowRuntime(engine);
 await runtime.presentResult();
 await assert.rejects(runtime.announceOudejaarsWinner(crypto.randomUUID()));
 runtime.tick(.35);
 assert.deepEqual(calls,[]);
 await runtime.announceOudejaarsWinner(r.id);
 for(let i=0;i<300;i++)runtime.tick(.35);
 await assert.rejects(runtime.announceOudejaarsWinner(r.id));
 assert.deepEqual(calls,[r.id]);
 assert.equal(runtime.manual,null);
});
