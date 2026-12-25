import test from 'node:test';
import assert from 'node:assert/strict';
import {handleBingo} from '../server/bingo.js';
import {BingoStore} from '../server/bingo-store.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {activateBlock,generateBooks,makeGame,normalizeBingoPlan,playerGame} from '../server/bingo-model.js';
import {assertRulesCurrent,publishGameRules,rulesContract,rulesCurrent,prijswijzigingToegestaan} from '../server/game-rules.js';
import {standaardVerrassingen} from '../server/jaarwisselingsprijzen.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {fresh} from '../momenten/model.js';
import {plannedPrizeId} from '../momenten/rundown.js';
import {downloadBookPdf} from '../server/bingo-book-download.js';

const origin='https://show.example.invalid';
const uuid=()=>crypto.randomUUID();
const surprise={title:'Verrassing',description:'',image:''};
const round=plan=>plan.blocks.find(b=>b.type==='round');
const prize=(plan,id)=>plan.prizes.find(p=>p.id===id);
async function setup(t,{regular=false,linked=true,ordered=false,images=new Map()}={}){
 const owner=uuid(),family=uuid();
 const game=makeGame({title:'Oefeneditie',date:'2026-12-31T10:00:00Z',roundCount:4,brandId:'vlampie'},owner,origin);
 publishGameRules(game);
 generateBooks(game,2,uuid(),Date.now(),{mode:'mono',layout:'staple'});
 if(linked)Object.assign(game.books[0],{accountId:family,profileId:uuid(),admitted:true});
 if(ordered)game.orders=[{id:uuid(),accountId:family,status:'pending',quantity:1,bookIds:[]}];
 if(!regular){
  game.plan=normalizeBingoPlan(maakOudejaarsplan(game.plan),game);
  game.showMoments=fresh();
  for(const cue of game.showMoments.cues){
   cue.prizeId='v31-prijs-loting-'+cue.round;
   game.plan.prizes.push({id:cue.prizeId,...surprise,title:'Prijs loting '+cue.round});
  }
 }
 assertRulesCurrent(game);
 const DB=createSqliteDatabase(':memory:'),store=new BingoStore(DB);
 t.after(()=>DB.close());
 await store.create(game);
 const read=async()=>(await store.game(game.id)).data;
 const change=fn=>store.mutate(game.id,{},fn);
 const save=async(plan,extra={},user=owner)=>{
  const body={plan,expectedPreparationRevision:(await read()).preparationRevision,requestId:uuid(),...extra};
  const request=new Request(origin+'/api/bingo/games/'+game.id,{
   method:'PUT',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify(body)
  });
  const response=await handleBingo(request,{DB,AUTH_IDENTITY:{user,admin:user!==family},SETTINGS:{get:key=>images.get(key)}});
  return {status:response.status,...await response.json()};
 };
 return {owner,family,read,save,change};
}

for(const options of [{linked:true},{linked:false,ordered:true}])test('Tien bingoprijzen en drie lotingprijzen blijven bewerkbaar met '+(options.linked?'gekoppeld boekje':'bestelling'),async t=>{
 const h=await setup(t,options),before=await h.read(),base=standaardVerrassingen(before);
 assert.ok(base.prizes.every(p=>p.title==='Verrassing'&&!p.description));
 assert.equal((await h.save(base)).status,200);
 const plan=(await h.read()).plan;
 let count=0;
 for(const r of plan.blocks.filter(b=>b.type==='round'))for(const goal of r.goals){
  goal.prizeId='prijs-'+uuid();
  plan.prizes.push({id:goal.prizeId,title:'Pakket '+(++count),description:'Cadeautje',image:'/api/planner/images/'+uuid()});
 }
 for(const cue of before.showMoments.cues)prize(plan,cue.prizeId).title='Pakket '+(++count);
 assert.equal(count,13);
 const edited=await h.save(plan);
 assert.equal(edited.status,200,JSON.stringify(edited.error));
 assertRulesCurrent(edited.game);
 const saved=await h.read();
 assert.deepEqual(saved.plan,plan);
 assert.deepEqual(rulesContract(saved),rulesContract(before));
 for(const key of ['rulesPublication','rulesHistory','books','batches','orders','results','showMoments','state'])assert.deepEqual(saved[key],before[key],key);
 const live=structuredClone(saved);
 live.status='running';
 activateBlock(live,live.plan.blocks.indexOf(round(live.plan)));
 assert.equal(playerGame(live,h.family).state.goal.prize.title,'Pakket 1');
 const id=round(plan).goals[0].prizeId;
 Object.assign(prize(plan,id),surprise);
 Object.assign(prize(plan,'v31-prijs-loting-1'),surprise);
 assert.equal((await h.save(plan)).status,200);
 assertRulesCurrent(await h.read());
 assert.deepEqual((await h.read()).plan,plan);
});

test('Gedeelde prijzen worden losgekoppeld en foto’s blijven bij de juiste prijs',async t=>{
 const h=await setup(t);
 const old='prijs-verrassing',image='/api/planner/images/'+uuid();
 await h.change(g=>{
  g.showMoments.cues[0].prizeId=old;
  g.showMoments.art[old]=image;
 });
 const before=await h.read(),plan=structuredClone(before.plan),id='prijs-'+uuid();
 plan.prizes.push({id,...surprise,title:'Ballonvaart'});
 const split={round:1,from:old,to:id};
 const stale=await h.save(plan,{lotingPrijsWijziging:{...split,round:2}});
 assert.equal(stale.status,409);
 assert.deepEqual(await h.read(),before);
 const save=await h.save(plan,{lotingPrijsWijziging:split});
 assert.equal(save.status,200,JSON.stringify(save.error));
 let g=await h.read();
 assert.equal(plannedPrizeId(g,g.showMoments.cues[0]),id);
 assert.equal(round(g.plan).goals[0].prizeId,old);
 assert.equal(g.showMoments.art[id],image);
 assert.equal(g.showMoments.art[old],image);
 assert.equal((await h.save(plan,{verwijderPrijsfoto:id})).status,200);
 g=await h.read();
 assert.deepEqual(g.showMoments.art,{[old]:image});
 assert.equal(prize(g.plan,id).title,'Ballonvaart');
 const second='prijs-'+uuid();
 round(plan).goals[0].prizeId=second;
 plan.prizes.push({id:second,...surprise,title:'Spel'});
 assert.equal((await h.save(plan)).status,200);
 assert.equal((await h.read()).showMoments.art[second],image);
 Object.assign(prize(plan,second),surprise);
 assert.equal((await h.save(plan,{verwijderPrijsfoto:second})).status,200);
 assert.deepEqual((await h.read()).showMoments.art,{[old]:image});
 assert.deepEqual((await h.read()).rulesPublication,before.rulesPublication);
});

test('Alleen de eigenaar mag de prijzen van het actuele concept aanpassen',async t=>{
 const h=await setup(t),before=await h.read(),plan=standaardVerrassingen(before);
 for(const user of [h.family,uuid()])assert.equal((await h.save(plan,{},user)).status,403);
 assert.equal((await h.save(plan,{expectedPreparationRevision:98})).status,409);
 assert.deepEqual(await h.read(),before);
 await h.change(g=>{g.status='running';});
 assert.equal((await h.save(plan)).status,409);
 assert.deepEqual((await h.read()).plan,before.plan);
});

test('Bevestigde regels, lotingen, patronen en prijsstappen blijven beschermd',async t=>{
 const h=await setup(t),before=await h.read();
 const valid=standaardVerrassingen(before);
 assert.equal((await h.save(valid)).status,200);
 const current=await h.read();
 for(const edit of [
  p=>{round(p).goals[0].patternId=round(p).goals[1].patternId;},
  p=>{round(p).goals[0].id='andere-stap';},
  p=>{round(p).goals.shift();},
  p=>{round(p).title='Gewijzigd';}
 ]){
  const plan=structuredClone(current.plan);
  edit(plan);
  assert.equal(prijswijzigingToegestaan(current,plan),false);
  assert.ok((await h.save(plan)).status>=400);
 }
 const missing=structuredClone(current.plan);
 missing.prizes=missing.prizes.filter(p=>p.id!=='v31-prijs-loting-1');
 assert.equal((await h.save(missing)).status,409);
 const altered=structuredClone(current.plan);
 prize(altered,'prijs-hoofdprijs').title='Test';
 assert.equal((await h.save(altered,{settings:{...current.settings,claimSeconds:42}})).status,409);
 assert.equal(rulesCurrent({...current,plan:altered}),false);
 assert.deepEqual(await h.read(),current);
});

test('Gewone shows hebben geen uitzondering voor prijzen',async t=>{
 const h=await setup(t,{regular:true}),before=await h.read(),plan=structuredClone(before.plan);
 plan.prizes[0].title='Andere prijs';
 assert.equal(prijswijzigingToegestaan(before,plan),false);
 assert.equal((await h.save(plan)).status,409);
 assert.deepEqual(await h.read(),before);
});

test('De oorspronkelijke V3-download blijft op dezelfde drukversie en dezelfde cacheverwijzing',async t=>{
 const h=await setup(t),before=await h.read(),keys=[];
 const env={SETTINGS:{get:async key=>{keys.push(key);return {body:'opgeslagen proefdruk'};}}};
 async function pdf(game){
  const batch=game.batches[0];
  const response=await downloadBookPdf({game,batch,bookIds:batch.bookIds,fileId:batch.id,params:new URLSearchParams(),env});
  assert.equal(await response.text(),'opgeslagen proefdruk');
 }
 await pdf(before);
 assert.equal((await h.save(standaardVerrassingen(before))).status,200);
 await pdf(await h.read());
 assert.match(keys[0],/vlampie-v3/);
 assert.equal(keys[0],keys[1]);
});

test('Verrassing vervangt uitsluitend ongewijzigde standaardprijzen',async t=>{
 const h=await setup(t),game=await h.read();
 prize(game.plan,'prijs-verrassing').title='Zelf ingevuld';
 prize(game.plan,'prijs-hoofdprijs').description='Een eigen omschrijving';
 game.showMoments.art['v31-prijs-loting-1']='eigen-foto';
 const plan=standaardVerrassingen(game);
 for(const id of ['prijs-verrassing','prijs-hoofdprijs','v31-prijs-loting-1'])
  assert.deepEqual(prize(plan,id),prize(game.plan,id));
 assert.equal(prize(plan,'v31-prijs-loting-2').title,'Verrassing');
 assert.equal(prize(game.plan,'v31-prijs-loting-2').title,'Prijs loting 2');
});

test('Een al vastgelegde loting kan ook bij een afwijkende conceptstatus niet worden herschreven',async t=>{
 const h=await setup(t);
 await h.change(g=>{g.showMoments.results[1]={id:uuid(),prizeId:'v31-prijs-loting-1',prize:'Prijs loting 1'};});
 const before=await h.read(),plan=structuredClone(before.plan);
 prize(plan,'v31-prijs-loting-1').title='Andere verrassing';
 assert.equal((await h.save(plan)).status,409);
 assert.deepEqual(await h.read(),before);
});

test('Een prijsfoto voor het gezin en de LED-wand wordt in één voorbereiding opgeslagen',async t=>{
 const images=new Map(),h=await setup(t,{images}),initial=await h.read();
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDv3WQAAAABJRU5ErkJggg==','base64');
 const object={httpMetadata:{contentType:'image/png'},arrayBuffer:()=>Uint8Array.from(bytes).buffer};
 for(const id of ['prijs-hoofdprijs','v31-prijs-loting-3']){
  const before=await h.read(),plan=structuredClone(before.plan),imageId=uuid();
  const item=prize(plan,id);
  item.image='/api/planner/images/'+imageId;
  images.set('show-prizes/'+uuid()+'/'+imageId,object);
  assert.equal((await h.save(plan,{prijsfoto:id})).status,404);
  assert.deepEqual(await h.read(),before);
  images.set('show-prizes/'+h.owner+'/'+imageId,object);
  assert.equal((await h.save(plan,{prijsfoto:id})).status,200);
  const current=await h.read();
  assert.equal(prize(current.plan,id).image,item.image);
  assert.equal(current.showMoments.art[id],'/api/bingo/games/'+current.id+'/moments/images/'+imageId);
  assert.deepEqual(current.rulesPublication,initial.rulesPublication);
  assert.deepEqual(current.books,initial.books);
  assert.ok(rulesCurrent(current));
 }
});
