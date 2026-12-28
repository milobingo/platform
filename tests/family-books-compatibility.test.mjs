import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Pool} from 'pg';
import {createPostgresDatabase,createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {generateBooks,makeGame,playerGame,bookCanParticipate,activateBlock,claimContext,beginBingo,claimBook} from '../server/bingo-model.js';
import {callEntryAvailability} from '../server/call-cues.js';
import {handleBingo} from '../server/bingo.js';
import {handleChat} from '../server/chat.js';
import {handleLiveKit} from '../server/livekit.js';
import {bookPhysicallyValid,bookValidForAccount,assignedBookProfile,bookDigitallyEligible} from '../server/book-eligibility.js';
import {publishGameRules} from '../server/game-rules.js';
const uuid=()=>crypto.randomUUID(),origin='https://family.example.invalid';
async function database(t){
 if(!process.env.MILO_TEST_DATABASE_URL){const db=createSqliteDatabase(':memory:');t.after(()=>db.close());return db;}
 const source=new URL(process.env.MILO_TEST_DATABASE_URL);assert(['127.0.0.1','localhost','[::1]'].includes(source.hostname)&&/test/i.test(source.pathname),'local fictional test DB only');
 const admin=new Pool({connectionString:source.toString()}),schema='familybooks_'+uuid().replaceAll('-','');let db;
 await admin.query('CREATE SCHEMA '+schema);t.after(async()=>{try{await db?.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');}finally{await admin.end();}});
 const client=await admin.connect();try{await client.query('SET search_path TO '+schema);const dir=new URL('../supabase/migrations/',import.meta.url);for(const name of (await readdir(dir)).filter(n=>n.endsWith('.sql')).sort())await client.query((await readFile(new URL(name,dir),'utf8')).replaceAll('public.',schema+'.').replaceAll('SCHEMA public','SCHEMA '+schema));}finally{client.release();}
 source.searchParams.set('options','-c search_path='+schema);db=await createPostgresDatabase(source.toString(),{allowLoopback:true});return db;
}
async function fixture(t,count=4){
 const DB=await database(t),store=new BingoStore(DB),user=uuid(),owner=uuid(),other=uuid(),profile={id:uuid(),name:'Fictieve ouder',age:35},child={id:uuid(),name:'Fictief kind',age:9},game=makeGame({title:'Fictieve gezinsboekjesproef',brandId:'vlampie',date:'2027-12-31T10:00:00Z'},owner,origin);
 for(let left=count;left>0;left-=150)generateBooks(game,Math.min(left,150),uuid());game.familyBookSettings={version:1,wizardEnabled:true,revision:0};publishGameRules(game);await store.create(game);
 await store.editFamily(user,'parent@example.invalid',f=>{f.profiles=[profile,child];f.onboardingComplete=true;f.accountProfileId=profile.id;});await store.editFamily(other,'other@example.invalid',f=>{f.profiles=[{id:uuid(),name:'Ander fictief gezin',age:40}];});
 const read=async()=>(await store.game(game.id)).data,family=async()=>(await store.family(user)).data;
 const call=async(action='',body=undefined,{account=user,admin=false,expected=200,headers={}}={})=>{
  const path='/api/bingo/games/'+game.id+(action?'/'+action:''),request=new Request(origin+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1',...headers},...(body===undefined?{}:{body:JSON.stringify({requestId:uuid(),...body})})});
  const response=await handleBingo(request,{DB,AUTH_IDENTITY:account?{user:account,admin,email:'fiction@example.invalid'}:null}),value=await response.json();assert.equal(response.status,expected,JSON.stringify(value));return value;
 };
 const scan=(index,body={},options)=>call('register-family',{token:game.books[index].token,...body},options);
 const assign=async(bookIds,profileId=profile.id,body={},options)=>{const view=await call();return call('assign-books',{bookIds,profileId,expectedRevision:view.game.familyBooks.assignmentRevision,...body},options);};
 return {DB,store,user,owner,other,profile,child,game,read,family,call,scan,assign};
}
const immutable=books=>books.map(({accountId,profileId,name,age,...book})=>book);


test('compatible rollback keeps A physically admitted and B owned while denying all personal eligibility',async t=>{
 const h=await fixture(t,4);await h.store.mutate(h.game.id,{},g=>{g.familyBookSettings.wizardEnabled=false;g.books[0].accountId=h.user;Object.assign(g.books[1],{accountId:h.user,profileId:uuid()});Object.assign(g.books[2],{accountId:h.user,profileId:h.child.id,name:h.child.name,age:h.child.age});});
 const g=await h.read(),f=await h.family(),before=structuredClone(g.books);assert.equal(bookPhysicallyValid(g,g.books[3]),true);assert.equal(bookCanParticipate(g,g.books[3]),true);assert.equal(bookCanParticipate(g,g.books[0]),false);
 for(const book of g.books.slice(0,2)){assert.equal(bookValidForAccount(g,book,h.user),true);assert.equal(assignedBookProfile(book,f),null);assert.equal(bookDigitallyEligible(g,book,f),false);}
 assert.equal(bookDigitallyEligible(g,g.books[2],f),true);const view=await h.call();assert.equal(view.game.familyBooks.wizardEnabled,false);assert.equal(view.game.books.filter(b=>b.digitalEligible).length,1);assert.equal(view.game.books.filter(b=>b.pendingAssignment).length,2);
 const host=await h.call('',undefined,{account:h.owner,admin:true});assert.deepEqual(host.game.familyBookStats,{owned:3,assigned:1,pendingAssignment:2,digitalEligible:1});assert.deepEqual((await h.read()).books,before);
});
test('compatible rollback cannot start or announce with only B, and rejects a dangling profile claim',async t=>{
 const h=await fixture(t,2);await h.store.mutate(h.game.id,{},g=>{g.books[0].accountId=h.user;Object.assign(g.books[1],{accountId:h.user,profileId:uuid()});g.familyBookSettings.wizardEnabled=false;});
 await h.call('start',{regieId:uuid()},{account:h.owner,admin:true,expected:400});
 await h.store.mutate(h.game.id,{},g=>{g.status='running';activateBlock(g,g.plan.blocks.findIndex(b=>b.type==='round'));});
 const g=await h.read();await h.call('begin',{claimContext:claimContext(g)},{expected:403});await h.call('claim',{bookId:g.books[1].id,claimContext:claimContext(g)},{expected:403});assert.deepEqual((await h.read()).books,g.books);
});
test('compatible rollback rechecks real profiles for the raffle, chat and call preflight without provider calls',async t=>{
 const h=await fixture(t,3);await h.store.mutate(h.game.id,{},g=>{g.books[0].accountId=h.user;Object.assign(g.books[1],{accountId:h.user,profileId:uuid()});Object.assign(g.books[2],{accountId:h.user,profileId:h.child.id,name:h.child.name,age:h.child.age});g.familyBookSettings.wizardEnabled=false;g.status='running';g.production={calls:{enabled:true}};activateBlock(g,g.plan.blocks.findIndex(b=>b.type==='round'));});
 let g=await h.read();const draw=await h.call('raffle',{regieId:uuid()},{account:h.owner,admin:true});assert.deepEqual(draw.game.results.at(-1).entrants.map(e=>e.bookId),[g.books[2].id]);
 await h.store.mutate(h.game.id,{},game=>{game.books[2].profileId=null;});g=await h.read();const before=g.books;
 const chat=await handleChat(new Request(origin+'/api/bingo/games/'+h.game.id+'/chat'),{DB:h.DB,AUTH_IDENTITY:{user:h.user,admin:false}});assert.equal(chat.status,403);
 let external=0;const response=await handleLiveKit(new Request(origin+'/api/livekit/preflight',{method:'POST',headers:{Origin:origin,'X-Vlampie-Call':'1','Content-Type':'application/json'},body:JSON.stringify({gameId:h.game.id,profileId:h.child.id})}),{DB:h.DB,AUTH_IDENTITY:{user:h.user,admin:false}},()=>{external++;throw Error('provider forbidden');});assert.equal(response.status,403);assert.equal(external,0);assert.deepEqual((await h.read()).books,before);
});
test('compatible rollback excludes removed-profile call consent without erasing its original history',async t=>{
 const h=await fixture(t,2),now=Date.now();await h.store.mutate(h.game.id,{},g=>{Object.assign(g.books[0],{accountId:h.user,profileId:uuid()});g.production={calls:{enabled:true}};g.participation=[{id:uuid(),accountId:h.user,profileId:g.books[0].profileId,name:'Fictieve vroegere speler',child:true,parentConsent:true,callConsentEnabled:true,callConsentAt:now,callPresenceAt:now,micChecked:true,headphones:true,connectionChecked:true,technicalReadyAt:now}];g.callHistory=[{accountId:h.user,profileId:g.books[0].profileId,at:1}];});
 const g=await h.read(),family=await h.family(),before=structuredClone(g);assert.equal(callEntryAvailability(g,g.participation[0],now,{families:new Map([[h.user,family]])}).available,false);assert.deepEqual(g,before);
});

test('compatible order responses project the current family and never mark a dangling profile digitally ready',async t=>{
 const h=await fixture(t,2),orderId=uuid();await h.store.mutate(h.game.id,{},g=>{g.familyBookSettings.wizardEnabled=false;Object.assign(g.books[0],{accountId:h.user,profileId:uuid()});Object.assign(g.books[1],{accountId:h.user,profileId:h.child.id});g.orders=[{id:orderId,accountId:h.user,status:'requested',quantity:1,bookIds:[],show:{id:g.id,title:g.title,date:g.date}}];});
 const value=await h.call('orders/'+orderId);assert.equal(value.game.books[0].pendingAssignment,true);assert.equal(value.game.books[0].digitalEligible,false);assert.equal(value.game.books[1].pendingAssignment,false);assert.equal(value.game.books[1].digitalEligible,true);assert.equal(value.game.familyBooks.wizardEnabled,false);
});

test('legacy QR registration rejects an inactive own profile without changing booklet ownership',async t=>{
 const h=await fixture(t,1),before=(await h.read()).books;
 for(const patch of [{blocked:true},{deletedAt:Date.now()},{active:false}]){await h.store.editFamily(h.user,'',f=>{f.profiles=[h.profile,{...h.child,...patch}];});await h.call('register',{token:h.game.books[0].token,profileId:h.child.id},{expected:400});assert.deepEqual((await h.read()).books,before);}
});
