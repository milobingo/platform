import {fixture as liveCallFixture} from '../scripts/live-calls-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Pool} from 'pg';
import {createPostgresDatabase,createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame,generateBooks} from '../server/bingo-model.js';
import {publishGameRules} from '../server/game-rules.js';
import {handleBingo} from '../server/bingo.js';
import {callConsentDecision} from '../public/family-call-consent.js';
const uuid=()=>crypto.randomUUID(),origin='https://consent.example.invalid';
async function fixture(t){
 let DB;
 if(process.env.MILO_TEST_DATABASE_URL){
  const source=new URL(process.env.MILO_TEST_DATABASE_URL);assert(['127.0.0.1','localhost','[::1]'].includes(source.hostname)&&/test/i.test(source.pathname));
  const admin=new Pool({connectionString:source.toString()}),schema='consent_'+uuid().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
  const client=await admin.connect();try{await client.query('SET search_path TO '+schema);const dir=new URL('../supabase/migrations/',import.meta.url);for(const file of (await readdir(dir)).filter(n=>n.endsWith('.sql')).sort())await client.query((await readFile(new URL(file,dir),'utf8')).replaceAll('public.',schema+'.').replaceAll('SCHEMA public','SCHEMA '+schema));}finally{client.release();}
  source.searchParams.set('options','-c search_path='+schema);DB=await createPostgresDatabase(source.toString(),{allowLoopback:true});t.after(async()=>{try{await DB.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');}finally{await admin.end();}});
 }else{DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());}
 const store=new BingoStore(DB),user=uuid(),other=uuid(),people=[{id:uuid(),name:'Fictieve ouder',age:36},{id:uuid(),name:'Fictief kind',age:9}],game=makeGame({title:'Fictieve beltoestemming',brandId:'vlampie',date:'2029-12-31T10:00:00Z'},uuid(),origin);
 generateBooks(game,2,uuid());game.production={calls:{enabled:true}};for(const [i,book] of game.books.entries())Object.assign(book,{accountId:user,profileId:people[i].id,name:people[i].name,age:people[i].age});publishGameRules(game);await store.create(game);
 await store.editFamily(user,'parent@example.invalid',f=>Object.assign(f,{profiles:people,onboardingComplete:true,accountProfileId:people[0].id}));await store.editFamily(other,'other@example.invalid',f=>{f.profiles=[{id:uuid(),name:'Andere ouder',age:42}];});
 const read=async()=>(await store.game(game.id)).data;
 const call=async(body,{action='call-consent',account=user,expected=200,headers={}}={})=>{const response=await handleBingo(new Request(origin+'/api/bingo/games/'+game.id+'/'+action,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1',...headers},body:JSON.stringify({requestId:uuid(),...body})}),{DB,AUTH_IDENTITY:account?{user:account,email:'fiction@example.invalid',admin:false}:null});const result=await response.json();assert.equal(response.status,expected,JSON.stringify(result));return result;};
 const choice=(kind='all',extra={})=>({choice:kind,profileIds:people.map(p=>p.id),selectedProfileIds:kind==='all'?people.map(p=>p.id):kind==='selection'?[people[1].id]:[],expectedRevision:0,parentConsent:true,...extra});
 return {DB,store,user,other,people,game,read,call,choice};
}
test('all, selection and no are stored per owned player with a server-confirmed revision and without technical permission',async t=>{
 const h=await fixture(t),before=await h.read();const yes=await h.call(h.choice());assert.equal(yes.consent.revision,1);assert.equal(yes.game.production.callConsentRevision,1);assert.equal(yes.game.production.callConsentPromptVersion,1);assert.equal(yes.game.production.participation.length,2);
 for(const entry of yes.game.production.participation){assert.equal(callConsentDecision(entry),'yes');assert.equal(entry.micChecked,false);assert.equal(entry.connectionChecked,false);assert.equal(entry.headphones,false);assert.equal(entry.technicalReadyAt,null);assert.equal(entry.callStatus,'requested');assert(!('accountId'in entry));}
 const selection=await h.call(h.choice('selection',{expectedRevision:1}));assert.deepEqual(selection.game.production.participation.map(callConsentDecision),['no','yes']);
 const no=await h.call(h.choice('none',{expectedRevision:2}));assert(no.game.production.participation.every(e=>callConsentDecision(e)==='no'&&!e.parentConsent&&!e.callConsentEnabled&&!e.micChecked));
 const saved=await h.read();assert.deepEqual(saved.books,before.books);assert.deepEqual(saved.state,before.state);assert.deepEqual(saved.rulesPublication,before.rulesPublication);assert.deepEqual(saved.plan,before.plan);assert.deepEqual(saved.results,before.results);
});
test('children require an explicit parent confirmation and all validation is atomic',async t=>{
 const h=await fixture(t),before=await h.read();await h.call(h.choice('all',{parentConsent:false}),{expected:400});assert.deepEqual(await h.read(),before);
 await h.call(h.choice('selection',{selectedProfileIds:[h.people[0].id],parentConsent:false}));const saved=await h.read();assert.deepEqual(saved.participation.map(callConsentDecision),['yes','no']);assert.equal(saved.participation[0].parentConsent,false);
});
test('a consent choice also works before the first booklet; it does not assign books or make a sound check green',async t=>{
 const h=await fixture(t);await h.store.mutate(h.game.id,{},g=>{for(const book of g.books)Object.assign(book,{accountId:null,profileId:null,name:'',age:null});});const before=await h.read();const saved=await h.call(h.choice());assert.deepEqual((await h.read()).books,before.books);assert(saved.game.production.participation.every(e=>e.callConsentEnabled&&!e.micChecked&&!e.technicalReadyAt));
});
test('lost-response replay is idempotent and a request ID cannot be reused for a different choice',async t=>{
 const h=await fixture(t),body=h.choice('all',{requestId:uuid()});await h.call(body);const once=await h.read(),retry=await h.call(body);assert.equal(retry.replayed,true);assert.deepEqual(await h.read(),once);await h.call({...body,choice:'none',selectedProfileIds:[]},{expected:409});assert.deepEqual(await h.read(),once);
});
test('other families, a changed player list, unknown IDs, unauthenticated requests and forged consent cannot grant permission',async t=>{
 const h=await fixture(t),before=await h.read();await h.call(h.choice(),{account:h.other,expected:409});await h.call(h.choice('selection',{selectedProfileIds:[uuid()]}),{expected:400});await h.call(h.choice('all',{profileIds:[h.people[0].id],selectedProfileIds:[h.people[0].id]}),{expected:409});await h.call(h.choice(),{account:null,expected:401});await h.call(h.choice(),{expected:403,headers:{Origin:'https://foreign.example.invalid'}});assert.deepEqual(await h.read(),before);
});
test('concurrent tabs and the existing per-player permission screen cannot overwrite a stale family choice',async t=>{
 const h=await fixture(t),race=await Promise.allSettled([h.call(h.choice('all')),h.call(h.choice('none'))]);assert.equal(race.filter(r=>r.status==='fulfilled').length,1);assert.equal(race.find(r=>r.status==='rejected').reason.actual,409);
 const saved=await h.read();await h.call({profileId:h.people[0].id,kind:'call',enabled:false},{action:'participation'});assert.equal((await h.read()).callConsentRevisions[h.user],2);await h.call(h.choice('selection',{expectedRevision:1}),{expected:409});assert.deepEqual((await h.read()).books,saved.books);
});
test('saving an unchanged positive choice preserves real technical checks and completed call history',async t=>{
 const h=await fixture(t);await h.call(h.choice());await h.store.mutate(h.game.id,{},g=>{Object.assign(g.participation[0],{micChecked:true,headphones:true,connectionChecked:true,technicalReadyAt:123,technicalContext:uuid(),callStatus:'done'});g.callHistory=[{accountId:h.user,profileId:h.people[0].id,at:1}];});const before=await h.read();await h.call(h.choice('all',{expectedRevision:1}));const after=await h.read();for(const key of ['micChecked','headphones','connectionChecked','technicalReadyAt','technicalContext','callStatus'])assert.deepEqual(after.participation[0][key],before.participation[0][key]);assert.deepEqual(after.callHistory,before.callHistory);
});
test('running shows allow consent; finished shows allow withdrawal and keep new opt-ins closed',async t=>{
 const h=await fixture(t);await h.store.mutate(h.game.id,{},g=>{g.status='running';g.startedAt=Date.now();});await h.call(h.choice());await h.store.mutate(h.game.id,{},g=>{g.status='finished';});await h.call(h.choice('all',{expectedRevision:1}),{expected:409});await h.call(h.choice('none',{expectedRevision:1}));assert((await h.read()).participation.every(e=>callConsentDecision(e)==='no'));
});

test('withdrawal through the real live-call route invalidates an older family-modal choice',async t=>{
 const h=await liveCallFixture(t,{postgres:!!process.env.MILO_TEST_DATABASE_URL});await h.prepare();await h.bingo.mutate(h.game.id,{},g=>{g.callConsentRevisions={family:7};});
 const family=(await h.bingo.family('family')).data,profileIds=family.profiles.map(p=>p.id);
 await h.step('player','withdraw-consent');const after=(await h.bingo.game(h.game.id)).data;assert.equal(after.callConsentRevisions.family,8);assert.equal(callConsentDecision(after.participation.find(e=>e.id===h.entryId)),'no');
 const response=await handleBingo(new Request('https://studio.example/api/bingo/games/'+h.game.id+'/call-consent',{method:'POST',headers:{Origin:'https://studio.example','Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify({requestId:uuid(),choice:'all',profileIds,selectedProfileIds:profileIds,parentConsent:true,expectedRevision:7})}),{...h.env,AUTH_IDENTITY:{user:'family',email:'family@example.invalid',admin:false}});
 assert.equal(response.status,409);assert.equal((await response.json()).error.code,'call_consent_conflict');assert.equal(callConsentDecision((await h.bingo.game(h.game.id)).data.participation.find(e=>e.id===h.entryId)),'no');
});

test('an old technical-check tab cannot re-enable consent after a newer No choice',async t=>{
 const h=await fixture(t);await h.call(h.choice());await h.call(h.choice('none',{expectedRevision:1}));
 for(const body of [{},{expectedConsentRevision:1},{enabled:1}])await h.call({profileId:h.people[0].id,kind:'call',enabled:true,consent:true,parentConsent:true,micChecked:true,headphones:true,connectionChecked:true,...body},{action:'participation',expected:409});
 assert((await h.read()).participation.every(e=>callConsentDecision(e)==='no'));await h.call({profileId:h.people[0].id,kind:'call',enabled:true,consent:true,parentConsent:false,expectedConsentRevision:2},{action:'participation'});assert.equal(callConsentDecision((await h.read()).participation[0]),'yes');
});
test('bulk No immediately closes a modern prepared call even without legacy state.callId',async t=>{
 const h=await liveCallFixture(t,{postgres:!!process.env.MILO_TEST_DATABASE_URL});await h.backstage();await h.calls.mutate('host',c=>{c.issuedRooms=['backstage'];c.resourcesClosed=false;return c;});await h.bingo.mutate(h.game.id,{},g=>{delete g.state.callId;g.brandId='milo';});
 const family=(await h.bingo.family('family')).data,profileIds=family.profiles.map(p=>p.id),originalFetch=globalThis.fetch;
 try{
  globalThis.fetch=async input=>{const url=String(input);assert(url.includes('/twirp/'),'Only fixture room cleanup is allowed');return Response.json(url.endsWith('/ListRooms')?{rooms:[]}:{});};
  const response=await handleBingo(new Request('https://studio.example/api/bingo/games/'+h.game.id+'/call-consent',{method:'POST',headers:{Origin:'https://studio.example','Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify({requestId:uuid(),choice:'none',profileIds,selectedProfileIds:[],parentConsent:false,expectedRevision:0})}),{...h.env,AUTH_IDENTITY:{user:'family',email:'family@example.invalid',admin:false}});
  assert.equal(response.status,200,JSON.stringify(await response.clone().json()));const call=await h.current();assert.equal(call.phase,'returning');assert.equal(call.muted,true);assert.equal(call.resourcesClosed,true);const game=(await h.bingo.game(h.game.id)).data;assert(game.state.drawHold,'the draw hold remains until regie confirms the return');assert(game.participation.every(e=>e.accountId!=='family'||callConsentDecision(e)==='no'));
 }finally{globalThis.fetch=originalFetch;}
});

test('provider cleanup failure is returned visibly; the same No request can retry cleanup without restoring consent or releasing the hold',async t=>{
 const h=await liveCallFixture(t,{postgres:!!process.env.MILO_TEST_DATABASE_URL});await h.backstage();await h.calls.mutate('host',c=>{c.issuedRooms=['backstage'];c.resourcesClosed=false;return c;});
 const family=(await h.bingo.family('family')).data,profileIds=family.profiles.map(p=>p.id),body={requestId:uuid(),choice:'none',profileIds,selectedProfileIds:[],expectedRevision:0,parentConsent:false};
 const request=()=>new Request('https://studio.example/api/bingo/games/'+h.game.id+'/call-consent',{method:'POST',headers:{Origin:'https://studio.example','Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify(body)}),identity={user:'family',email:'family@example.invalid',admin:false};
 const failure=await handleBingo(request(),{...h.env,AUTH_IDENTITY:identity,PROVIDER_CLEANUP_FETCH:async()=>new Response('Fictieve storing',{status:503})});assert.equal(failure.status,200);const visible=await failure.json();assert.equal(visible.callCleanup.pending,true);assert.match(visible.callCleanup.message,/trekking blijft geblokkeerd/);assert.equal((await h.current()).resourcesClosed,false);assert.equal((await h.current()).muted,true);const first=(await h.bingo.game(h.game.id)).data;assert(first.state.drawHold);assert.equal(first.callConsentRevisions.family,1);assert(first.participation.every(e=>e.accountId!=='family'||callConsentDecision(e)==='no'));
 const retried=await handleBingo(request(),{...h.env,AUTH_IDENTITY:identity,PROVIDER_CLEANUP_FETCH:async()=>Response.json({})});assert.equal(retried.status,200);const confirmed=await retried.json();assert.equal(confirmed.replayed,true);assert.equal(confirmed.callCleanup.pending,false);assert.equal((await h.current()).resourcesClosed,true);const after=(await h.bingo.game(h.game.id)).data;assert.equal(after.callConsentRevisions.family,1);assert(after.state.drawHold);assert(after.participation.every(e=>e.accountId!=='family'||callConsentDecision(e)==='no'));
});
