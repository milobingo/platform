import {confirmedCallFacts} from '../server/live-call-model.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Pool} from 'pg';
import {createPostgresDatabase,createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {generateBooks,makeGame,playerGame,bookCanParticipate,activateBlock,claimContext,beginBingo,claimBook} from '../server/bingo-model.js';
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

test('scans 1, 2, 20, 50 and 150 persist immediately, repeat safely and retain every printed identity',async t=>{
 const h=await fixture(t,151),before=await h.read();
 for(let i=0;i<150;i++){const saved=await h.scan(i);assert.equal(saved.added,true);assert.equal(saved.book.ticket,before.books[i].ticket);assert.equal('token'in saved.book,false);if([1,2,20,50,150].includes(i+1)){const view=await h.call();assert.equal(view.game.books.length,i+1);assert(view.game.books.every(b=>b.pendingAssignment&&b.validForFamily&&!b.digitalEligible&&!b.admitted));}}
 const stored=await h.read();assert.deepEqual(immutable(stored.books),immutable(before.books));assert(stored.books.slice(0,150).every(b=>b.accountId===h.user&&b.profileId===null));
 const repeat=await h.scan(0);assert.equal(repeat.added,false);assert.equal(repeat.replayed,true);assert.equal(repeat.game.books.length,150);
 const full=await h.scan(150,{}, {expected:409});assert.equal(full.error.code,'book_limit');assert.equal((await h.read()).books[150].accountId,null);
});
test('ownership races, wrong show, foreign family and request reuse never overwrite a booklet',async t=>{
 const h=await fixture(t),id=uuid();const result=await h.scan(0,{requestId:id});assert.equal(result.added,true);
 const retry=await h.scan(0,{requestId:id});assert.equal(retry.replayed,true);assert.equal(retry.added,false);await h.scan(1,{requestId:id},{expected:409});await h.scan(0,{}, {account:h.other,expected:409});
 await h.call('register-family',{token:uuid()},{expected:400});
 const race=await Promise.allSettled([h.scan(1),h.scan(1,{}, {account:h.other})]);assert.equal(race.filter(result=>result.status==='fulfilled').length,1);assert.equal(race.find(result=>result.status==='rejected').reason.actual,409);
 const actual=(await h.read()).books[1];assert([h.user,h.other].includes(actual.accountId));assert.equal((await h.store.game(h.game.id)).data.books.filter(b=>b.id===actual.id).length,1);
 assert.equal((await h.read()).books[0].accountId,h.user);
});
test('invalid-code rate limit persists but cannot block a subsequent valid QR or handcode',async t=>{
 const h=await fixture(t);for(let i=0;i<10;i++)await h.call('register-family',{code:'WRONG'+i},{expected:400});await h.call('register-family',{code:'INVALID'},{expected:429});
 assert.equal((await h.scan(0)).added,true);assert.equal((await h.call('register-family',{code:h.game.books[1].code.toLowerCase()})).added,true);assert.equal((await h.family()).codeAttempts.count,0);
});
test('bulk allocation and explicit switches are atomic, current, canonical and preserve person-specific consent',async t=>{
 const h=await fixture(t,20);for(let i=0;i<20;i++)await h.scan(i);
 const before=await h.read(),first=await h.assign(before.books.slice(0,10).map(b=>b.id),h.child.id);assert.equal(first.assigned,10);assert.equal(first.switched,0);
 await h.store.mutate(h.game.id,{},g=>{g.participation=[{id:uuid(),accountId:h.user,profileId:h.child.id,callConsentEnabled:true,callConsentAt:1,parentConsent:true,micChecked:true,callStatus:'accepted'}];g.callHistory=[{profileId:h.child.id,accountId:h.user,at:1}];});
 const preservation=await h.read(),ids=preservation.books.slice(0,3).map(b=>b.id);
 await h.assign(ids,h.profile.id,{}, {expected:409});
 const requestId=uuid(),view=await h.call(),body={bookIds:ids,profileId:h.profile.id,expectedRevision:view.game.familyBooks.assignmentRevision,confirmReassignment:true,requestId};
 assert.equal((await h.call('assign-books',body)).switched,3);assert.equal((await h.call('assign-books',body)).replayed,true);
 const saved=await h.read();assert.deepEqual(immutable(saved.books),immutable(before.books));assert.deepEqual(saved.participation,preservation.participation);assert.deepEqual(saved.callHistory,preservation.callHistory);
 for(const b of saved.books.slice(0,3))assert.deepEqual([b.profileId,b.name,b.age],[h.profile.id,h.profile.name,h.profile.age]);
 await h.call('assign-books',{...body,requestId:uuid()},{expected:409});
 await h.assign([saved.books[10].id,uuid()],h.profile.id,{}, {expected:403});assert.equal((await h.read()).books[10].profileId,null);
});
test('foreign, missing, blocked and deleted profiles cannot receive books, and no caller fields grant consent',async t=>{
 const h=await fixture(t);await h.scan(0,{profileId:h.child.id,callConsent:true,accountId:h.other});const book=(await h.read()).books[0];assert.equal(book.profileId,null);assert.equal(book.accountId,h.user);assert.equal((await h.read()).participation?.length||0,0);
 const otherProfile=(await h.store.family(h.other)).data.profiles[0].id;await h.assign([book.id],otherProfile,{}, {expected:403});
 for(const flag of [{blocked:true},{deletedAt:Date.now()},{active:false}]){await h.store.editFamily(h.user,'',f=>{f.profiles[1]={...h.child,...flag};});await h.assign([book.id],h.child.id,{}, {expected:403});}
 assert.equal((await h.read()).books[0].profileId,null);
});
test('registration and allocation close on finish and a stale draft marker, and flags remain independent',async t=>{
 const h=await fixture(t);await h.scan(0);const snapshot=await h.read();
 for(const patch of [{status:'finished'},{status:'draft',startedAt:1}]){await h.store.mutate(h.game.id,{},g=>Object.assign(g,patch));await h.scan(1,{}, {expected:409});await h.assign([snapshot.books[0].id],h.profile.id,{}, {expected:409});}
 await h.store.mutate(h.game.id,{},g=>{g.status='draft';delete g.startedAt;g.familyBookSettings.wizardEnabled=false;});await h.scan(1,{}, {expected:409});
 const view=await h.call();assert.equal(view.game.books.length,1);assert.equal(view.game.books[0].pendingAssignment,true);assert.equal(view.game.books[0].digitalEligible,false);assert.equal(view.game.familyBooks.wizardEnabled,false);
});
test('revoked, refunded, non-admitted and corrupted order booklets are rejected without changing printed records',async t=>{
 const h=await fixture(t);await h.store.mutate(h.game.id,{},g=>{g.books[0].revokedAt=1;g.books[1].admitted=false;g.books[2].orderId=uuid();g.orders=[{id:uuid(),bookIds:[g.books[3].id],refund:{state:'verified'}}];});const before=await h.read();
 for(let i=0;i<4;i++)await h.scan(i,{}, {expected:409});assert.deepEqual((await h.read()).books,before.books);
});
test('category B cannot begin, claim, join chat, enter a personal raffle or enable calls with wizard off',async t=>{
 const h=await fixture(t,3);await h.scan(0);await h.scan(1);await h.assign([h.game.books[1].id],h.child.id);
 await h.store.mutate(h.game.id,{},g=>{g.familyBookSettings.wizardEnabled=false;g.books[0].profileId=uuid();g.status='running';g.production={calls:{enabled:true}};activateBlock(g,g.plan.blocks.findIndex(b=>b.type==='round'));g.state.control={id:uuid(),until:Date.now()+60000};});
 const current=await h.read(),family=await h.family();assert.equal(bookCanParticipate(current,current.books[2]),true,'unowned paper admission is preserved');assert.equal(bookDigitallyEligible(current,current.books[0],family),false);assert.equal(bookDigitallyEligible(current,current.books[1],family),true);
 assert.throws(()=>claimBook(current,family,h.user,current.books[0].id),{code:'book_forbidden'});
 const familyOnly=structuredClone(current);familyOnly.books[1].profileId=null;assert.throws(()=>beginBingo(familyOnly,family,h.user,uuid()));
 await h.call('participation',{profileId:current.books[0].profileId,kind:'call',enabled:true,consent:true,parentConsent:true},{expected:400});
 const regieId=current.state.control.id;const raffle=await h.call('raffle',{regieId},{account:h.owner,admin:true});assert.deepEqual(raffle.game.results.at(-1).entrants.map(b=>b.bookId),[current.books[1].id]);
 await h.store.mutate(h.game.id,{},g=>{g.books[1].profileId=null;});const chat=await handleChat(new Request(origin+'/api/bingo/games/'+h.game.id+'/chat'),{DB:h.DB,AUTH_IDENTITY:{user:h.user,admin:false}});assert.equal(chat.status,403);
 let external=0;const preflight=await handleLiveKit(new Request(origin+'/api/livekit/preflight',{method:'POST',headers:{Origin:origin,'X-Vlampie-Call':'1','Content-Type':'application/json'},body:JSON.stringify({gameId:h.game.id,profileId:h.child.id})}),{DB:h.DB,AUTH_IDENTITY:{user:h.user,admin:false}},()=>{external++;throw Error('provider forbidden');});assert.equal(preflight.status,403);assert.equal(external,0);
});
test('only owner administration can change the wizard setting and disable never removes owned B records',async t=>{
 const h=await fixture(t);await h.scan(0);const before=(await h.read()).books;
 await h.call('family-book-settings',{wizardEnabled:false,expectedRevision:0},{expected:403});await h.call('family-book-settings',{wizardEnabled:false,expectedRevision:0},{account:h.other,admin:true,expected:403});
 await h.call('family-book-settings',{wizardEnabled:false,expectedRevision:0},{account:h.owner,admin:true});assert.deepEqual((await h.read()).books,before);await h.scan(1,{}, {expected:409});
 await h.call('family-book-settings',{wizardEnabled:true,expectedRevision:0},{account:h.owner,admin:true,expected:409});await h.call('family-book-settings',{wizardEnabled:true,expectedRevision:1},{account:h.owner,admin:true});assert.equal((await h.scan(1)).added,true);
});

test('paid-ready scanning preserves admission, first allocation uses order guards and a later switch preserves admission',async t=>{
 const h=await fixture(t,3);await h.store.mutate(h.game.id,{},g=>{for(let i=0;i<3;i++){const book=g.books[i],id=uuid();Object.assign(book,{accountId:h.user,profileId:null,orderId:id,issueStatus:'paid-ready',admitted:false});g.orders??=[];g.orders.push({id,accountId:h.user,status:'fulfilled',payment:{state:'verified'},quantity:1,bookIds:[book.id],show:{id:g.id,brandId:g.brandId}});}});
 const original=await h.read();const scanned=await h.scan(0);assert.equal(scanned.added,false);assert.equal((await h.read()).books[0].admitted,false);assert.equal((await h.read()).books[0].issueStatus,'paid-ready');
 await h.assign([original.books[0].id],h.child.id);const active=await h.read();assert.equal(active.books[0].admitted,true);assert.equal(active.books[0].issueStatus,'assigned');assert.equal(bookDigitallyEligible(active,active.books[0],await h.family()),true);
 await h.assign([original.books[0].id],h.profile.id,{confirmReassignment:true});const switched=await h.read();assert.equal(switched.books[0].admitted,true);assert.equal(switched.books[0].issueStatus,'assigned');assert.deepEqual(immutable(switched.books),immutable(active.books));
 await h.call('register',{token:original.books[1].token,profileId:h.child.id});assert.equal((await h.read()).books[1].admitted,true);assert.equal((await h.read()).books[1].issueStatus,'assigned');
 await h.store.mutate(h.game.id,{},g=>{g.orders[2].refund={state:'required'};});await h.assign([original.books[2].id],h.child.id,{}, {expected:403});assert.equal((await h.read()).books[2].admitted,false);const view=await h.call();assert.equal(view.game.books.find(book=>book.id===original.books[2].id).validForFamily,false);
});
test('two devices cannot confirm a stale reassignment or exceed the remaining family limit',async t=>{
 const h=await fixture(t,151);await h.store.mutate(h.game.id,{},g=>{for(const book of g.books.slice(0,149))book.accountId=h.user;});
 const competing=await Promise.allSettled([h.scan(149),h.scan(150)]);assert.equal(competing.filter(x=>x.status==='fulfilled').length,1);assert.equal(competing.find(result=>result.status==='rejected').reason.actual,409);assert.equal((await h.read()).books.filter(b=>b.accountId===h.user).length,150);
 const ids=(await h.read()).books.slice(0,2).map(b=>b.id),view=await h.call(),body={bookIds:ids,profileId:h.child.id,expectedRevision:view.game.familyBooks.assignmentRevision};
 const first=await h.call('assign-books',body);assert.equal(first.assigned,2);await h.call('assign-books',{...body,profileId:h.profile.id,confirmReassignment:true},{expected:409});
});

test('an active call cannot silently move to a different player while finished history remains intact',async t=>{
 const h=await fixture(t);await h.scan(0);await h.assign([h.game.books[0].id],h.child.id);const callId=uuid();await h.store.mutate(h.game.id,{},g=>{g.state.callId=callId;g.participation=[{id:uuid(),accountId:h.user,profileId:h.child.id,callId,callConsentEnabled:true}];g.callHistory=[{accountId:h.user,profileId:h.child.id,callId,invitedAt:1}];});const before=await h.read();
 const denied=await h.assign([h.game.books[0].id],h.profile.id,{confirmReassignment:true},{expected:409});assert.equal(denied.error.code,'book_call_active');assert.deepEqual((await h.read()).books,before.books);
 await h.store.mutate(h.game.id,{},g=>{g.state.callId=null;});await h.assign([h.game.books[0].id],h.profile.id,{confirmReassignment:true});assert.deepEqual((await h.read()).callHistory,before.callHistory);assert.deepEqual((await h.read()).participation,before.participation);
});

test('a booklet switch never transfers previously confirmed winning facts to the new player',async t=>{
 const h=await fixture(t);await h.scan(0);await h.assign([h.game.books[0].id],h.child.id);const before=await h.read(),result={id:uuid(),type:'bingo',acknowledged:true,winner:{accountId:h.user,profileId:h.child.id,bookId:before.books[0].id},prize:{title:'Fictieve prijs',description:'',image:''},createdAt:1};result.entrants=[structuredClone(result.winner)];await h.store.mutate(h.game.id,{},g=>{g.results=[result];});await h.assign([before.books[0].id],h.profile.id,{confirmReassignment:true});const g=await h.read();assert.equal(confirmedCallFacts(g,{accountId:h.user,profileId:h.profile.id}).length,0);assert.equal(confirmedCallFacts(g,{accountId:h.user,profileId:h.child.id}).length,1);assert.deepEqual(g.results,[result]);
});


test('late QR, handcode and first allocation work during a running show without reopening a result or changing paper identities',async t=>{
 const h=await fixture(t,4);await h.scan(0);await h.assign([h.game.books[0].id],h.profile.id);
 const result={id:uuid(),acknowledged:true,winner:{accountId:h.user,profileId:h.profile.id,bookId:h.game.books[0].id},prize:{title:'Fictieve prijs'}};result.entrants=[structuredClone(result.winner)];
 await h.store.mutate(h.game.id,{},g=>{g.status='running';g.startedAt=Date.now();g.results=[result];g.state.drawn=[1,7,21];});
 const before=await h.read(),requestId=uuid();const scan=await h.scan(1,{requestId});assert.equal(scan.added,true);assert.equal(scan.game.familyBooks.canRegister,true);assert.equal(scan.game.familyBooks.canAssign,true);assert.equal(scan.game.familyBooks.canReassign,false);
 assert.equal((await h.scan(1,{requestId})).replayed,true);await h.assign([before.books[1].id],h.child.id);
 await h.call('register',{code:before.books[2].code,profileId:h.child.id});await h.call('register',{token:before.books[2].token,profileId:h.child.id});
 const saved=await h.read();assert.deepEqual(immutable(saved.books),immutable(before.books));assert.deepEqual(saved.results,before.results);assert.deepEqual(saved.state,before.state);assert.deepEqual(saved.rulesPublication,before.rulesPublication);assert.deepEqual(saved.plan,before.plan);assert.equal(bookDigitallyEligible(saved,saved.books[1],await h.family()),true);assert.equal(bookDigitallyEligible(saved,saved.books[2],await h.family()),true);
 const refused=await h.assign([before.books[0].id],h.child.id,{confirmReassignment:true},{expected:409});assert.equal(refused.error.code,'book_assignment_closed');assert.equal((await h.read()).books[0].profileId,h.profile.id);
});
test('a previously issued paid-ready booklet can first be assigned after start; finished and cancelled shows remain closed',async t=>{
 const h=await fixture(t,2),orderId=uuid();await h.store.mutate(h.game.id,{},g=>{const book=g.books[0];Object.assign(book,{accountId:h.user,profileId:null,orderId,issueStatus:'paid-ready',admitted:false});g.orders=[{id:orderId,accountId:h.user,status:'fulfilled',payment:{state:'verified'},quantity:1,bookIds:[book.id],show:{id:g.id,brandId:g.brandId}}];g.status='running';g.startedAt=Date.now();});
 await h.scan(0);await h.assign([h.game.books[0].id],h.child.id);const saved=await h.read();assert.equal(saved.books[0].issueStatus,'assigned');assert.equal(saved.books[0].admitted,true);assert.equal(bookDigitallyEligible(saved,saved.books[0],await h.family()),true);
 await h.store.mutate(h.game.id,{},g=>{g.cancelledAt=Date.now();});await h.scan(1,{}, {expected:409});assert.deepEqual((await h.read()).books,saved.books);
});
