import test from 'node:test';
import assert from 'node:assert/strict';
import {StudioEngine} from '../frontend/engine.js';
import {ShowRuntime} from '../frontend/show-runtime.js';
import {showAudioScripts} from '../server/show-audio-manifest.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {handleBingo} from '../server/bingo.js';
import {prijsmomenten,lotingPrijzen,pasPrijsAan,legePrijs,verrassing,standaardPrijszin,neutraleAankondiging} from '../frontend/oudejaarsprijzen.js';
import {roundBlocks,roundEditAccess} from '../frontend/round-editor-model.js';
import {generateBooks,makeGame,normalizeBingoPlan} from '../server/bingo-model.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {publishGameRules,rulesCurrent} from '../server/game-rules.js';
import {prepareOudejaarsPrijzen,standaardVerrassingen} from '../server/jaarwisselingsprijzen.js';
import {fresh} from '../momenten/model.js';

function setup({order=false}={}){
 const game=makeGame({title:'Oefeneditie',date:'2026-12-31T10:00:00Z',roundCount:4,brandId:'vlampie'},crypto.randomUUID(),'https://example.invalid');
 publishGameRules(game);
 generateBooks(game,2,crypto.randomUUID());
 if(order)game.orders=[{id:crypto.randomUUID(),status:'pending'}];
 else Object.assign(game.books[0],{accountId:crypto.randomUUID(),profileId:crypto.randomUUID(),admitted:true});
 game.plan=normalizeBingoPlan(lotingPrijzen(maakOudejaarsplan(game.plan)),game);
 game.showMoments=fresh();
 for(const cue of game.showMoments.cues)cue.prizeId='v31-prijs-loting-'+cue.round;
 const save=(plan,options)=>{
  const normalized=normalizeBingoPlan(plan,game);
  prepareOudejaarsPrijzen(game,normalized,options);
  game.plan=normalized;
  assert.equal(rulesCurrent(game),true);
 };
 save(standaardVerrassingen(game));
 const engine=Object.assign(Object.create(StudioEngine.prototype),{demo:false,runner:{active:false},game,emit(){}});
 const rows=()=>prijsmomenten(game.plan,game.showMoments.cues);
 function edit(i,fields){
  const row=rows()[i];
  let update;
  engine.editPlan(plan=>{update=pasPrijsAan(plan,row,fields,game.showMoments.cues);});
  save(engine.game.plan,update.options);
  engine.game=game;
  assert.equal(rows()[i].prize.id,update.id);
  return update;
 }
 return {game,engine,edit,rows};
}
for(const order of [false,true])test('Voeg alle 13 prijzen toe, wijzig en verwijder ze na '+(order?'een bestelling':'het koppelen van een boekje'),()=>{
 const {game,edit,rows}=setup({order});
 const original=structuredClone(game);
 assert.equal(rows().length,13);
 assert.equal(rows().every(r=>legePrijs(r.prize)),true);
 assert.equal(roundEditAccess(game).goalsLocked,true);
 for(let i=0;i<13;i++){
  const before=structuredClone(rows());
  const fields={title:'Spel '+i,description:'Op het scherm '+i,speech:'Dat is een mooie prijs '+i+'!'};
  edit(i,fields);
  const old=rows()[i].prize.id;
  edit(i,{...fields,title:'Cadeau '+i});
  const current=rows()[i];
  assert.equal(current.prize.id,old);
  assert.equal(current.prize.title,'Cadeau '+i);
  assert.equal(current.prize.description,fields.description);
  assert.equal(current.speech,fields.speech);
  assert.deepEqual(rows().filter((_,j)=>j!==i),before.filter((_,j)=>j!==i));
 }
 assert.equal(new Set(rows().map(r=>r.prize.id)).size,13);
 for(let i=12;i>=0;i--){
  const {speech,prize}=rows()[i];
  game.showMoments.art[prize.id]='/api/planner/images/'+crypto.randomUUID();
  const {options}=edit(i,{remove:true,keepSpeech:true});
  assert.equal(options.verwijderPrijsfoto,prize.id);
  assert.equal(legePrijs(rows()[i].prize,game.showMoments.art[prize.id]),true);
  assert.equal(rows()[i].speech,speech);
  assert.equal(rows()[i].prize.title,verrassing);
 }
 assert.equal(original.plan.patterns.length,game.plan.patterns.length);
 assert.deepEqual(rows().map(r=>r.key),prijsmomenten(original.plan).map(r=>r.key));
 for(const key of ['books','orders','batches','rulesPublication','state','results'])assert.deepEqual(game[key],original[key]);
 assert.deepEqual(game.showMoments,original.showMoments);
 assert.match(standaardPrijszin(' '),/Verrassing/);
});

test('Alleen expliciet verwijderen vervangt de oude aankondiging voor tien patronen en drie lotingen',()=>{
 const {game,edit,rows}=setup();
 const calls=()=>game.plan.blocks.filter(b=>b.id.startsWith('v31-bel-loting-'));
 const before=structuredClone(calls());
 for(let i=0;i<13;i++){
  const speech='De oude rode step gaat naar de winnaar!';
  edit(i,{title:'Step',description:'Rood',speech});
  edit(i,{title:'Rode step',description:'Gloednieuw'});
  assert.equal(rows()[i].speech,speech);
  edit(i,{remove:true,speech:'Rode step uit het formulier.'});
  const slot=rows()[i];
  assert.equal(slot.speech,slot.loting?neutraleAankondiging(slot):'');
  const scripts=showAudioScripts(game).filter(script=>slot.loting
   ?script.kind==='plan'&&script.id===slot.key
   :script.kind==='prize'&&script.id===slot.goalId);
  assert.deepEqual(scripts.map(script=>script.text),[neutraleAankondiging(slot)]);
  assert.doesNotMatch(scripts[0].text,/step/i);
  if(slot.loting)assert.match(scripts[0].text,/loting!.*boekje.*vier de cijfers.*lotnummer/);
  else assert.match(scripts[0].text,/Verrassing/);
 }
 assert.equal(before.length,3);
 assert.deepEqual(calls(),before);
 edit(12,{title:'Spel',description:'Blauwe doos'});
 assert.ok(showAudioScripts(game).some(s=>s.id===rows()[12].goalId&&s.kind==='prize'&&s.text===standaardPrijszin('Spel')));
});

test('Een leeg prijsmoment neemt geen omschrijving of foto over van de eerste prijs of de vorige scène',()=>{
 const {game,engine,edit,rows}=setup();
 edit(12,{title:'Fiets',description:'Rode fiets',speech:'We verloten een fiets.'});
 edit(12,{remove:true});
 const image='/api/planner/images/'+crypto.randomUUID();
 Object.assign(game.plan.prizes[0],{description:'Andere prijs',image});
 const runtime=new ShowRuntime(engine);
 game.state.roundIndex=0;
 game.state.goalIndex=0;
 assert.equal(runtime.baseConfig().prizeImage,image);
 game.state.roundIndex=3;
 const previous={prize:'Anders',prizeDescription:'Vorige prijs',prizeImage:image};
 runtime.manual={scene:'prize'};
 const empty=show=>{
  assert.equal(show.prize,verrassing);
  assert.equal(show.prizeImage,'');
  assert.equal(show.prizeDescription,'');
 };
 empty(runtime.baseConfig());
 empty(runtime.visual(previous));
 engine.production='vlampie';
 engine.director={visual:()=>({...previous,scene:'call'})};
 for(const row of rows().filter(r=>r.loting)){
  game.state.blockIndex=game.plan.blocks.findIndex(b=>b.id===row.key);
  const {show}=engine.stage();
  assert.equal(show.planKind,'loting');
  empty(show);
 }
});

test('Een gedeelde loting krijgt een eigen prijs en foto zonder wijziging aan het patroon',()=>{
 const {game,edit,rows}=setup();
 const old=rows()[0].prize.id;
 game.showMoments.cues[0].prizeId=old;
 game.showMoments.art[old]='/api/planner/images/'+crypto.randomUUID();
 const {id,options}=edit(3,{title:'Boek',description:'Met een mooie kaft',speech:rows()[3].speech});
 assert.notEqual(id,old);
 assert.deepEqual(options.lotingPrijsWijziging,{round:1,from:old,to:id});
 assert.equal(game.showMoments.art[id],game.showMoments.art[old]);
 edit(3,{title:'Boek',description:'Met een mooie kaft',speech:rows()[3].speech,art:''});
 assert.equal(game.showMoments.art[id],undefined);
 assert.ok(game.showMoments.art[old]);
 assert.equal(rows()[0].prize.title,verrassing);
 edit(3,{remove:true});
 assert.equal(rows()[3].prize.id,id);
 assert.equal(game.showMoments.cues[0].prizeId,id);
 assert.ok(game.showMoments.art[old]);
});

test('Een nieuwe PNG krijgt een eigen patroonprijs, een losse spreektekst deelt de oorspronkelijke prijs',()=>{
 const {edit,rows}=setup();
 const [first,second]=rows();
 edit(0,{title:'',description:'',speech:'Dit blijft nog geheim.'});
 assert.equal(rows()[0].prize.id,first.prize.id);
 const {id}=edit(0,{title:'',description:'',speech:rows()[0].speech,art:'data:image/png;base64,test'});
 assert.notEqual(id,second.prize.id);
 assert.deepEqual(rows()[1],second);
});

test('Ongeldige wijzigingen, oude gegevens en reeds gestarte shows blijven vergrendeld',()=>{
 const {game,engine,edit,rows}=setup();
 const slot=structuredClone(rows()[0]);
 const before=structuredClone(game.plan);
 for(const mutate of [
  p=>{roundBlocks(p)[0].goals[0].patternId='patroon-vol';},
  p=>{roundBlocks(p)[0].goals.pop();},
  p=>{p.patterns[0].title='Ander patroon';},
  p=>{roundBlocks(p)[0].interval++;}
 ]){
  assert.throws(()=>engine.editPlan(mutate),/staan vast/);
  assert.deepEqual(game.plan,before);
 }
 assert.throws(()=>edit(3,{title:'Nieuw',description:'',speech:' '}),/aankondiging/);
 edit(0,{title:'Speelgoed',description:'',speech:''});
 assert.throws(()=>pasPrijsAan(structuredClone(game.plan),slot,{remove:true}),/intussen/);
 game.status='running';
 assert.throws(()=>edit(0,{remove:true}),/gestart/);
});

test('Opslaan gebruikt de voorbereidingsrevisie en wacht op serverbevestiging voor loting en prijs',async t=>{
 const {game,engine,rows}=setup();
 game.showMoments.cues[0].prizeId=rows()[0].prize.id;
 const before=structuredClone(game),slot=rows()[3];
 const fields={title:'Fiets',description:'Blauwe fiets',speech:'Dit is de eerste loting.'};
 const DB=createSqliteDatabase(':memory:'),store=new BingoStore(DB);
 t.after(()=>DB.close());
 await store.create({...game,preparationRevision:7});
 engine.production='vlampie';
 engine.syncGame=()=>{};
 engine.preparationAutosave=engine.makePreparationAutosave();
 engine.preparationAutosave.reset(7);
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url,request)=>{
  assert.equal(url,'/api/bingo/games/'+game.id);
  assert.equal(request.method,'PUT');
  assert.deepEqual(engine.game,before);
  const input=JSON.parse(request.body);
  assert.equal(input.expectedPreparationRevision,7);
  assert.equal(input.publishRules,undefined);
  assert.equal(input.lotingPrijsWijziging.from,slot.prize.id);
  assert.equal(input.lotingPrijsWijziging.round,1);
  if(++calls===1)return Response.json({error:{code:'preparation_conflict',message:'Verouderd'}},{status:409});
  const origin='https://example.invalid';
  const response=await handleBingo(new Request(origin+url,{...request,headers:{...request.headers,Origin:origin}}),{DB,AUTH_IDENTITY:{user:game.ownerId,admin:true}});
  return response;
 });
 await assert.rejects(engine.saveOudejaarsPrijs(slot,fields,game.showMoments.cues),e=>e.code==='preparation_conflict');
 assert.deepEqual(engine.game,before);
 const result=await engine.saveOudejaarsPrijs(slot,fields,game.showMoments.cues);
 assert.equal(calls,2);
 assert.equal(engine.preparationAutosave.revision,8);
 const persisted=(await store.game(game.id)).data;
 assert.equal(persisted.showMoments.cues[0].prizeId,result.id);
 assert.deepEqual(engine.game.plan,persisted.plan);
 const saved=prijsmomenten(engine.game.plan,persisted.showMoments.cues);
 assert.equal(saved[3].prize.title,'Fiets');
 assert.equal(saved[0].prize.title,verrassing);
 assert.equal(rulesCurrent(engine.game),true);
 assert.deepEqual(engine.game.books,before.books);
});
