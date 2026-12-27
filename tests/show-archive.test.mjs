import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Pool} from 'pg';
import {createPostgresDatabase,createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {generateBooks,makeGame} from '../server/bingo-model.js';
import {handleBingo} from '../server/bingo.js';
import {orderingAvailable} from '../server/bingo-order-model.js';
import {publishGameRules} from '../server/game-rules.js';
import {updateV5Operations} from '../server/vlampie-v5-operations-model.js';

const origin='https://studio.example.invalid',uuid=()=>crypto.randomUUID();
async function database(t){
 const url=process.env.MILO_TEST_DATABASE_URL;
 if(!url){const db=createSqliteDatabase(':memory:');t.after(()=>db.close());return db;}
 const source=new URL(url);
 assert(['127.0.0.1','localhost','[::1]'].includes(source.hostname)&&/test/i.test(source.pathname),'Use a local test database only');
 const admin=new Pool({connectionString:url}),schema='archive_'+uuid().replaceAll('-','');let db;
 await admin.query('CREATE SCHEMA '+schema);
 t.after(async()=>{try{await db?.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');}finally{await admin.end();}});
 const client=await admin.connect();
 try{
  await client.query('SET search_path TO '+schema);
  const migrations=new URL('../supabase/migrations/',import.meta.url);
  for(const name of (await readdir(migrations)).filter(n=>n.endsWith('.sql')).sort())await client.query((await readFile(new URL(name,migrations),'utf8')).replaceAll('public.',schema+'.').replaceAll('SCHEMA public','SCHEMA '+schema));
 }finally{client.release();}
 source.searchParams.set('options','-c search_path='+schema);
 db=await createPostgresDatabase(source.toString(),{allowLoopback:true});return db;
}
async function fixture(t){
 const DB=await database(t),store=new BingoStore(DB),owner=uuid(),family=uuid(),profileId=uuid(),customer=uuid(),stranger=uuid();
 const game=makeGame({title:'Fictieve archiefshow',brandId:'vlampie',date:'2027-12-31T10:00:00Z',roundCount:4},owner,origin);
 game.ordering={enabled:true,unitPriceCents:100,maxQuantity:10};publishGameRules(game);await store.create(game);
 await store.editFamily(family,'familie@example.invalid',f=>{f.profiles=[{id:profileId,name:'Fictieve speler',age:30}];f.ownerName='Fictieve speler';});
 const read=async()=>(await store.game(game.id)).data;
 const call=async(path='',body,status=200,options={})=>{
  const {identity={user:owner,admin:true},headers={},method=body===undefined?'GET':'POST'}=options;
  const request=new Request(origin+'/api/bingo/'+path,{method,headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const response=await handleBingo(request,{DB,AUTH_IDENTITY:identity}),value=await response.json();
  assert.equal(response.status,status,JSON.stringify(value));assert.match(response.headers.get('cache-control'),/no-store/);return value;
 };
 const action=async(name,body={},status=200,options={})=>{
  const current=await read();return call('games/'+game.id+'/'+name,{requestId:uuid(),expectedRevision:current.v5Operations?.revision||0,expectedTitle:current.title,confirm:true,...body},status,options);
 };
 return {DB,store,owner,family,profileId,customer,stranger,game,read,call,action};
}
const player=user=>({identity:{user,admin:false,email:'gezin@example.invalid'}});

test('beheer archiveert en herstelt dezelfde show met behoud van 175 boekjes, 700 kaarten, QR-codes en gezinnen',async t=>{
 const h=await fixture(t);
 await h.store.mutate(h.game.id,{},g=>{
  for(const count of [25,50,100])generateBooks(g,count,uuid());
  Object.assign(g.books[0],{accountId:h.family,profileId:h.profileId,name:'Fictieve speler',age:30});
  g.orders=[{id:uuid(),number:'MF-TEST01',accountId:h.customer,status:'requested',quantity:1,show:{id:g.id,title:g.title},createdAt:Date.now(),bookIds:[]}];
  g.showMoments={version:1,keep:'fictieve spreektekst'};g.v5Operations={revision:0,announcements:[{id:'behoud'}],shots:[{id:uuid()}],reviews:{},events:[]};
 });
 const before=await h.read(),familyBefore=(await h.store.family(h.family)).document,codesBefore=(await h.DB.prepare('SELECT code,game_id FROM bingo_codes ORDER BY code').all()).results;
 assert.equal(before.books.length,175);assert.equal(before.books.reduce((n,b)=>n+b.cards.length,0),700);assert.equal(codesBefore.length,175);
 assert.equal(orderingAvailable(before),true);
 const {game:archived}=await h.action('archive');assert(archived.archivedAt>0);assert.equal(archived.archiveRevision,1);assert.equal(archived.v5Operations.archive.by,h.owner);assert(!('deck'in archived.state));
 assert.equal(orderingAvailable(await h.read()),false);
 await h.call('games/'+h.game.id+'/start',{requestId:uuid(),regieId:uuid()},409);
 await h.call('games/'+h.game.id+'/orders',{requestId:uuid(),quantity:1,fulfillmentChoice:'print'},409,player(h.family));
 for(const field of ['books','batches','orders','results','plan','settings','state','showMoments','production','participation'])assert.deepEqual((await h.read())[field],before[field],field);
 assert.deepEqual((await h.read()).v5Operations.announcements,before.v5Operations.announcements);
 assert.deepEqual((await h.read()).v5Operations.shots,before.v5Operations.shots);
 const restored=await h.action('restore');assert.equal(restored.game.archivedAt,null);assert.equal(restored.game.archiveRevision,2);assert.equal(orderingAvailable(await h.read()),true);
 for(const field of ['books','batches','orders','results','plan','settings','state','showMoments','production','participation'])assert.deepEqual((await h.read())[field],before[field],field);
 assert.equal((await h.store.family(h.family)).document,familyBefore);assert.deepEqual((await h.DB.prepare('SELECT code,game_id FROM bingo_codes ORDER BY code').all()).results,codesBefore);
});

test('archief verdwijnt uit algemeen aanbod terwijl eigen boekjes, QR-koppeling en bestelgeschiedenis beschikbaar blijven',async t=>{
 const h=await fixture(t);
 await h.store.mutate(h.game.id,{},g=>{generateBooks(g,2,uuid());Object.assign(g.books[0],{accountId:h.family,profileId:h.profileId,name:'Fictieve speler',age:30});g.orders=[{id:uuid(),number:'MF-TEST02',accountId:h.customer,status:'requested',quantity:1,show:{id:g.id,title:g.title},createdAt:Date.now(),bookIds:[]}];});
 const before=await h.read();await h.action('archive');
 assert.equal((await h.call('games',undefined,200,player(h.stranger))).games.length,0);
 assert.equal((await h.call('orders',undefined,200,player(h.stranger))).shows.length,0);
 assert.equal((await h.call('games')).games.length,1);
 assert.equal((await h.call('games',undefined,200,{headers:{'X-Vlampie-Player':'1'}})).games.length,0);
 for(const account of [h.family,h.customer])assert.equal((await h.call('games',undefined,200,player(account))).games[0].id,h.game.id);
 const history=await h.call('orders',undefined,200,player(h.customer));assert.equal(history.shows[0].available,false);assert.equal(history.orders[0].id,before.orders[0].id);
 const viewed=await h.call('games/'+h.game.id,undefined,200,player(h.family));assert.equal(viewed.game.books[0].id,before.books[0].id);assert.deepEqual(viewed.game.books[0].cards,before.books[0].cards);assert(!('token'in viewed.game.books[0]));
 // A printed code remains the same and can still be connected to its family.
 await h.call('games/'+h.game.id+'/register',{requestId:uuid(),profileId:h.profileId,token:before.books[1].token},200,player(h.family));
 assert.equal((await h.read()).books[1].code,before.books[1].code);assert.equal((await h.read()).books[1].accountId,h.family);assert.equal((await h.read()).status,'draft');
 await h.action('restore');assert.equal((await h.call('games',undefined,200,player(h.stranger))).games.length,1);
});

test('alleen de eigenaar met beheerrechten en dezelfde oorsprong mag archiveren of herstellen',async t=>{
 const h=await fixture(t),before=await h.read();
 await h.action('archive',{},401,{identity:null});
 await h.action('archive',{},403,player(h.family));
 await h.action('archive',{},403,{identity:{user:uuid(),admin:true}});
 await h.action('archive',{},403,{headers:{Origin:'https://ander.example.invalid'}});
 await h.action('archive',{},403,{headers:{'Sec-Fetch-Site':'cross-site'}});
 await h.action('archive',{},403,{headers:{'X-Vlampie-Bingo':''}});
 await h.action('archive',{},415,{headers:{'Content-Type':'text/plain'}});
 await h.call('games/'+h.game.id+'/archive',undefined,405);
 for(const body of [{confirm:false},{expectedTitle:'Andere show'},{expectedRevision:-1},{expectedRevision:null},{requestId:'kort'}])await h.action('archive',body,400);
 assert.deepEqual(await h.read(),before);
});

test('lopende en gepauzeerde shows en nog open spelhandelingen kunnen niet worden gearchiveerd of hersteld',async t=>{
 const h=await fixture(t),base=await h.read();
 const cases=[g=>{g.status='running';},g=>{g.status='running';g.state.paused=true;},g=>{g.state.pending={id:uuid()};},g=>{g.state.window={status:'open'};},g=>{g.state.resultId=uuid();},g=>{g.state.callId=uuid();},g=>{g.state.drawHold={id:uuid()};}];
 for(const change of cases){
  await h.store.mutate(h.game.id,{},g=>{g.status=base.status;g.state=structuredClone(base.state);change(g);});
  const before=await h.read();for(const name of ['archive','restore']){const result=await h.action(name,{},409);assert.equal(result.error.code,'archive_active');assert.deepEqual(await h.read(),before);}
 }
});

test('herhaalde archiefaanvraag is idempotent en gewijzigde invoer of verouderde revisie overschrijft niets',async t=>{
 const h=await fixture(t),body={requestId:uuid(),expectedRevision:0,expectedTitle:h.game.title,confirm:true};
 await h.action('archive',body);const saved=await h.read();
 const retry=await h.action('archive',body);assert.equal(retry.replayed,true);assert.deepEqual(await h.read(),saved);
 const conflict=await h.action('archive',{...body,expectedTitle:'Gewijzigd'},409);assert.equal(conflict.error.code,'request_conflict');assert.deepEqual(await h.read(),saved);
 const stale=await h.action('restore',{expectedRevision:0},409);assert.equal(stale.error.code,'operations_conflict');assert.deepEqual(await h.read(),saved);
 await h.action('restore');assert.equal((await h.read()).v5Operations.archive,null);
});

test('bestaande V5-beoordelingen en de algemene beheeractie delen hetzelfde omkeerbare archief en revisiecontract',async t=>{
 const h=await fixture(t);await h.action('archive');const archived=(await h.read()).v5Operations.archive;
 await h.store.mutate(h.game.id,{},g=>updateV5Operations(g,{action:'review',expectedRevision:1,sourceKey:'fictieve-showversie',requestId:uuid(),itemId:'rules',status:'open',note:'Fictieve controle'},{sourceKey:'fictieve-showversie',actor:h.owner,release:null}));
 const listed=(await h.call('games')).games[0];assert.equal(listed.archiveRevision,2);assert.equal(listed.archivedAt,archived.at);
 const host=(await h.call('games/'+h.game.id)).game;assert.equal(host.archiveRevision,2);
 await h.action('restore',{expectedRevision:1},409);await h.action('restore');
 const restored=await h.read();assert.equal(restored.v5Operations.archive,null);assert.equal(restored.v5Operations.revision,3);assert.equal(restored.v5Operations.reviews.rules.note,'Fictieve controle');assert.deepEqual(restored.v5Operations.events.map(e=>e.type),['archive','review','restore']);
});

test('afgeronde en geannuleerde shows behouden hun historische checkpoint en kunnen na sluiten van de uitvoer worden gearchiveerd',async t=>{
 const h=await fixture(t);
 await h.store.mutate(h.game.id,{},g=>{g.status='finished';g.finishedAt=Date.now();g.cancelledAt=Date.now();g.cancellation={at:g.cancelledAt,by:h.owner,reason:'Fictieve annulering'};g.state.phase='complete';g.state.paused=true;g.state.pending={id:uuid()};g.state.window={status:'cancelled',announcements:[],claims:[]};g.state.resultId=uuid();});
 const before=await h.read(),output={producer:{id:uuid(),gameId:h.game.id,until:Date.now()+60000}};
 await h.DB.prepare('INSERT INTO studio_outputs (owner_id,revision,document) VALUES (?,1,?)').bind(h.owner,JSON.stringify(output)).run();
 assert.equal((await h.action('archive',{},409)).error.code,'archive_active');assert.deepEqual(await h.read(),before);
 output.producer.until=Date.now()-1;await h.DB.prepare('UPDATE studio_outputs SET revision=2,document=? WHERE owner_id=?').bind(JSON.stringify(output),h.owner).run();
 await h.action('archive');assert((await h.read()).v5Operations.archive.at>0);await h.action('restore');
 const restored=await h.read();for(const field of ['status','finishedAt','cancelledAt','cancellation','state','books','results','plan','settings'])assert.deepEqual(restored[field],before[field],field);
 // A remaining real call or draw hold still needs its own cleanup.
 for(const field of ['callId','drawHold']){
  await h.store.mutate(h.game.id,{},g=>{g.state[field]=field==='callId'?uuid():{id:uuid()};});
  assert.equal((await h.action('archive',{},409)).error.code,'archive_active');
  await h.store.mutate(h.game.id,{},g=>{g.state[field]=null;});
 }
});

test('twee gelijktijdige beheervensters kunnen dezelfde revisie slechts eenmaal archiveren',async t=>{
 const h=await fixture(t);
 const make=()=>new Request(origin+'/api/bingo/games/'+h.game.id+'/archive',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify({requestId:uuid(),expectedRevision:0,expectedTitle:h.game.title,confirm:true})});
 const responses=await Promise.all([make(),make()].map(request=>handleBingo(request,{DB:h.DB,AUTH_IDENTITY:{user:h.owner,admin:true}})));
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 const saved=await h.read();assert.equal(saved.v5Operations.revision,1);assert.equal(saved.v5Operations.events.length,1);assert.equal(saved.v5Operations.events[0].type,'archive');
});
