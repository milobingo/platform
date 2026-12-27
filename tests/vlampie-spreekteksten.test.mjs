import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Pool} from 'pg';
import {normalizePlan} from '../server/plan-model.js';
import {normalizePlan as browserNormalizePlan} from '../public/plan-model.js';
import {makeGame,generateBooks,normalizeBingoPlan} from '../server/bingo-model.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {BingoStore} from '../server/bingo-store.js';
import {createSqliteDatabase,createPostgresDatabase} from '../server/node-storage.js';
import {handleBingo} from '../server/bingo.js';
import {publishGameRules,rulesContract,rulesCurrent} from '../server/game-rules.js';
import {showAudioScripts} from '../server/show-audio-manifest.js';
import {vlampieCallMoment,vlampieCallContext} from '../frontend/vlampie-call-plan.js';
import {manualCueAvailability} from '../server/manual-cues.js';

const origin='https://show.example.invalid';
const uuid=()=>crypto.randomUUID();
const game=()=>{
 const g=makeGame({title:'Fictieve Oudejaarsshow',date:'2026-12-31T10:00:00Z',roundCount:4,brandId:'vlampie'},uuid(),origin);
 g.plan=maakOudejaarsplan(g.plan);
 return g;
};

async function database(t){
 const value=process.env.MILO_TEST_DATABASE_URL;
 if(!value){const db=createSqliteDatabase(':memory:');t.after(()=>db.close());return db;}
 const url=new URL(value);
 assert(['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&/test/i.test(url.pathname),'Alleen een lokale testdatabase is toegestaan.');
 const admin=new Pool({connectionString:url.toString()}),schema='spreektekst_'+uuid().replaceAll('-','');
 await admin.query('CREATE SCHEMA '+schema);
 let db;
 t.after(async()=>{try{await db?.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');}finally{await admin.end();}});
 const client=await admin.connect();
 try{
  await client.query('SET search_path TO '+schema);
  const migrations=new URL('../supabase/migrations/',import.meta.url);
  for(const name of (await readdir(migrations)).filter(name=>name.endsWith('.sql')).sort()){
   const sql=await readFile(new URL(name,migrations),'utf8');
   await client.query(sql.replaceAll('public.',schema+'.').replaceAll('SCHEMA public','SCHEMA '+schema));
  }
 }finally{client.release();}
 url.searchParams.set('options','-c search_path='+schema);
 return db=await createPostgresDatabase(url.toString(),{allowLoopback:true});
}

for(const normalize of [normalizePlan,browserNormalizePlan])test('De gespreksleidraad blijft op het belblok bewaard bij server- en browsernormalisatie',()=>{
 const g=game(),block=g.plan.blocks.find(block=>block.id==='v31-bel-loting-2');
 block.presenterNote='  Vraag de fictieve gast om een machinegeluid en wacht op vrijgave.  ';
 const before=structuredClone(g.plan),plan=normalize(g.plan),saved=plan.blocks.find(item=>item.id===block.id);
 assert.equal(saved.presenterNote,block.presenterNote.trim());
 assert.equal(saved.text,block.text);
 assert.equal(saved.operatorNotes,block.operatorNotes);
 assert.deepEqual(g.plan,before);
 block.presenterNote='x'.repeat(301);
 assert.throws(()=>normalize(g.plan),/Gespreksleidraad/);
 block.presenterNote={note:'ongeldig'};
 assert.throws(()=>normalize(g.plan),/Gespreksleidraad/);
});

test('Alle zeven Vlampie-belblokken gebruiken hun eigen regienotitie zonder deze uit te spreken',()=>{
 const g=game();g.status='running';
 for(const block of g.plan.blocks.filter(block=>/^v31-bel-/.test(block.id))){
  block.presenterNote='Private fictieve leidraad voor '+block.id+'.';
  g.state.blockIndex=g.plan.blocks.indexOf(block);
  const plan=vlampieCallMoment(g),context=vlampieCallContext(plan,'Oefengast');
  assert.equal(context.note,block.presenterNote);
  assert.equal(context.callName,'Oefengast');
  assert.equal(plan.id,block.id);
  assert(!showAudioScripts(g).some(item=>item.text.includes('Private fictieve leidraad')));
 }
 assert.equal(g.plan.blocks.filter(block=>/^v31-bel-/.test(block.id)).length,7);
});

test('Een leeg of ongeldig notitieveld laat de bestaande gespreksbegeleiding beschikbaar',()=>{
 const g=game();g.status='running';
 const block=g.plan.blocks.find(block=>block.id==='v31-bel-loting-1');
 g.state.blockIndex=g.plan.blocks.indexOf(block);
 for(const value of [undefined,'','   ','x'.repeat(301),[],false]){
  block.presenterNote=value;
  const plan=vlampieCallMoment(g);
  assert(!Object.hasOwn(plan,'presenterNote'));
  assert.match(vlampieCallContext(plan,'Oefengast').note,/rode knop/);
 }
});

test('Herstartkaarten zijn exact aan één ronde en prijsstap gekoppeld en veranderen geen showstaat',()=>{
 const g=game();g.status='running';g.state.paused=true;
 const cues=g.plan.blocks.filter(b=>b.type==='round').flatMap((round,roundIndex)=>round.goals.map((goal,goalIndex)=>({
  id:'herstart-'+roundIndex+'-'+goalIndex,title:'Herstart '+round.title,text:'Verder met '+round.title+' en '+g.plan.patterns.find(p=>p.id===goal.patternId).title+'.',speakerId:'vlampie',condition:'always',roundIndex,goalIndex,
 })));
 assert.equal(cues.length,10);
 g.plan.manualCues=cues;
 for(const cue of cues){
  Object.assign(g.state,{roundIndex:cue.roundIndex,goalIndex:cue.goalIndex});
  const before=structuredClone(g);
  assert.deepEqual(cues.filter(item=>manualCueAvailability(item,g).allowed),[cue]);
  assert.deepEqual(g,before);
  assert(!/\[[A-Z]+\]/.test(cue.text));
 }
 const audio=showAudioScripts(g).filter(item=>item.kind==='manual');
 assert.equal(audio.length,10);
 assert(audio.every(item=>item.characterId==='vlampie'));
});

test('Opslaan via de gewone show-API bewaart alle fictieve 175 boekjes, 700 kaarten, QR-index en spelregels',async t=>{
 const DB=await database(t),store=new BingoStore(DB),g=game();
 publishGameRules(g);
 await store.create(g);
 await store.mutate(g.id,{},draft=>{generateBooks(draft,150,uuid());generateBooks(draft,25,uuid());draft.books[0].accountId=uuid();draft.books[0].profileId=uuid();});
 const before=(await store.game(g.id)).data,index=await DB.prepare('SELECT code,game_id FROM bingo_codes ORDER BY code').all();
 assert.equal(index.results.length,175);
 const plan=structuredClone(before.plan),call=plan.blocks.find(b=>b.id==='v31-bel-loting-1');
 call.presenterNote='Vraag de oefengast om een kort tromgeroffel.';
 plan.manualCues=[{id:'v31-reserve-test',title:'Fictieve pauzetekst',text:'De fictieve trekking staat stil.',speakerId:'vlampie',condition:'always',notes:'Alleen na een echte serverpauze.'}];
 const first=plan.blocks.find(b=>b.type==='round');
 plan.prizeSpeeches=[{roundId:first.id,goalId:first.goals[0].id,text:'Een fictieve verrassing voor deze vier hoeken.'}];
 const requestId=uuid(),body={plan,expectedPreparationRevision:before.preparationRevision,requestId};
 const request=()=>new Request(origin+'/api/bingo/games/'+g.id,{method:'PUT',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify(body)});
 const env={DB,AUTH_IDENTITY:{user:g.ownerId,admin:true}};
 const response=await handleBingo(request(),env),saved=await response.json();
 assert.equal(response.status,200,saved.error?.message);
 const after=(await store.game(g.id)).data;
 assert.deepEqual(after.books,before.books);
 assert.deepEqual(after.batches,before.batches);
 assert.deepEqual(after.state,before.state);
 assert.deepEqual(after.settings,before.settings);
 assert.deepEqual(after.results,before.results);
 assert.deepEqual(after.rulesPublication,before.rulesPublication);
 assert.deepEqual(rulesContract(after),rulesContract(before));
 assert(rulesCurrent(after));
 assert.equal(after.plan.blocks.find(b=>b.id===call.id).presenterNote,call.presenterNote);
 assert.deepEqual(after.plan,normalizeBingoPlan(plan,after));
 assert.equal(after.books.reduce((n,b)=>n+b.cards.length,0),700);
 assert.deepEqual((await DB.prepare('SELECT code,game_id FROM bingo_codes ORDER BY code').all()).results,index.results);
 assert.equal(after.preparationRevision,before.preparationRevision+1);
 assert.equal((await handleBingo(request(),env)).status,200);
 assert.deepEqual((await store.game(g.id)).data,after);
});
