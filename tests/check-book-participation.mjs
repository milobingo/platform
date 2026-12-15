import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,generateBooks,activateBlock,activeGoal,familyDefault,bookCanParticipate,assertOwnedBook,beginBingo,claimBook,claimContext,playerGame} from '../server/bingo-model.js';
import {callEntryAvailability,eligibleCallEntries} from '../server/call-cues.js';
import {handleBingo} from '../server/bingo.js';
import {handleLiveKit} from '../server/livekit.js';
import {handleProgramBroadcast} from '../server/program-broadcast.js';
import {BingoStore} from '../server/bingo-store.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {publishGameRules} from '../server/game-rules.js';

const origin='https://milo-staging.dgwebservices.nl';
function fixture(brandId='vlampie'){
 const owner=crypto.randomUUID(),accountId=crypto.randomUUID(),goodAccount=crypto.randomUUID(),regieId=crypto.randomUUID(),game=makeGame({title:'Fictieve historische terugbetalingsproef',brandId,date:'2027-01-01T10:00:00Z'},owner,origin),family=familyDefault('fictief@example.invalid'),goodFamily=familyDefault('ander-fictief@example.invalid'),now=Date.now();
 generateBooks(game,2,'private-generated-books');const [book,goodBook]=game.books;
 for(const [b,account,f] of [[book,accountId,family],[goodBook,goodAccount,goodFamily]]){const profile={id:crypto.randomUUID(),name:'Fictief proefkind',age:9};f.profiles.push(profile);Object.assign(b,{accountId:account,profileId:profile.id,name:profile.name,admitted:true,orderId:crypto.randomUUID(),issueStatus:'assigned'});}
 game.orders=[book,goodBook].map((b,index)=>({id:b.orderId,accountId:b.accountId,status:'fulfilled',payment:{state:'verified'},quantity:1,bookIds:[b.id],show:{id:game.id,brandId},...(index===0?{refund:{state:'verified'}}:{})}));
 publishGameRules(game);game.status='running';activateBlock(game,game.plan.blocks.findIndex(b=>b.type==='round'));game.state.control={id:regieId,until:now+120000};game.production={calls:{enabled:true}};
 const entry=b=>({id:crypto.randomUUID(),accountId:b.accountId,profileId:b.profileId,name:b.name,child:true,callConsentEnabled:true,callConsentAt:now,parentConsent:true,callPresenceAt:now,micChecked:true,headphones:true,connectionChecked:true,technicalReadyAt:now,technicalGameId:game.id});
 game.participation=[entry(book),entry(goodBook)];return {owner,accountId,goodAccount,regieId,game,family,goodFamily,book,goodBook,now};
}
async function api(t,brand){
 const h=fixture(brand),DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const store=new BingoStore(DB);await store.create(h.game);for(const [account,family] of [[h.accountId,h.family],[h.goodAccount,h.goodFamily]])await store.editFamily(account,family.email,f=>Object.assign(f,family));
 const env={DB,APP_URL:origin},request=(path,body,header={})=>new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',...header},...(body?{body:JSON.stringify(body)}:{})});
 const call=async(action,body={},identity={user:h.owner,admin:true},overrides={})=>{const response=await handleBingo(request('/api/bingo/games/'+h.game.id+(action?'/'+action:''),action?{regieId:h.regieId,requestId:crypto.randomUUID(),...body}:null,{'X-Vlampie-Bingo':'1'}),{...env,...overrides,AUTH_IDENTITY:identity});return {status:response.status,data:await response.json()};};
 return {...h,DB,store,env,request,call,read:async()=>(await store.game(h.game.id)).data};
}
for(const brand of ['milo','vlampie'])test(brand+': historical refund denies eligibility through either order relation, without mutating cards or results',()=>{
 for(const state of ['required','processing','failed','verified'])for(const relation of ['orderId','bookIds']){
  const h=fixture(brand);h.game.orders[0].refund.state=state;if(relation==='bookIds')delete h.book.orderId;else h.game.orders[0].bookIds=[];
  const before=structuredClone(h.game);assert.equal(bookCanParticipate(h.game,h.book),false);assert.equal(bookCanParticipate(h.game,h.goodBook),true);assert.throws(()=>assertOwnedBook(h.game,h.accountId,h.book.id),{code:'book_forbidden'});assert.equal(assertOwnedBook(h.game,h.goodAccount,h.goodBook.id).id,h.goodBook.id);
  assert.equal(playerGame(h.game,h.accountId).books[0].admitted,false);assert.equal(h.book.admitted,true);assert.equal(h.book.revokedAt,undefined);assert.deepEqual(h.game,before);
 }
 const h=fixture(brand);delete h.goodBook.orderId;h.game.orders=[];assert.equal(bookCanParticipate(h.game,h.goodBook),true);assert.equal(bookCanParticipate(h.game,{...h.goodBook,admitted:false}),false);assert.equal(bookCanParticipate(h.game,{...h.goodBook,revokedAt:1}),false);
});
for(const brand of ['milo','vlampie'])test(brand+': refunded legacy card cannot open a claim window, claim through another family, raffle or re-admit; valid order still participates',async t=>{
 const h=await api(t,brand),identity={user:h.accountId,admin:false},goodIdentity={user:h.goodAccount,admin:false},before=await h.read();
 const denied=await h.call('begin',{claimContext:claimContext(before)},identity);assert.equal(denied.status,403);assert.deepEqual((await h.read()).state,before.state);
 const opened=await h.call('begin',{claimContext:claimContext(await h.read())},goodIdentity);assert.equal(opened.status,200,JSON.stringify(opened.data));
 assert.equal((await h.call('claim',{bookId:h.book.id,claimContext:claimContext(await h.read())},identity)).status,403);
 await h.store.mutate(h.game.id,{},g=>{g.state.window=null;g.state.phase='running';});const raffled=await h.call('raffle');assert.equal(raffled.status,200,JSON.stringify(raffled.data));assert.deepEqual(raffled.data.game.results.at(-1).entrants.map(e=>e.bookId),[h.goodBook.id]);
 await h.store.mutate(h.game.id,{},g=>{g.status='draft';g.state.resultId=null;g.state.phase='lobby';g.results=[];g.books[0].admitted=false;});const readmitted=await h.call('admit',{bookId:h.book.id,admitted:true});assert.equal(readmitted.status,400);assert.equal((await h.read()).books[0].admitted,false);assert.equal((await h.call('admit',{bookId:h.goodBook.id,admitted:true})).status,200);
});
test('current call candidates, family participation, preflight and broadcast access exclude legacy refunded cards without provider calls',async t=>{
 const h=await api(t,'milo'),refunded=h.game.participation[0],valid=h.game.participation[1];assert.equal(callEntryAvailability(h.game,refunded,h.now).available,false);assert.equal(callEntryAvailability(h.game,valid,h.now).available,true);assert.deepEqual(eligibleCallEntries(h.game,h.now).map(e=>e.id),[valid.id]);
 const before=(await h.store.game(h.game.id)).document,identity={user:h.accountId,admin:false};const denied=await h.call('participation',{profileId:h.book.profileId,kind:'call',enabled:true,consent:true,parentConsent:true},identity);assert.equal(denied.status,400);assert.equal((await h.store.game(h.game.id)).document,before);
 let external=0;const fetcher=()=>{external++;throw Error('No external provider expected');};
 const preflight=await handleLiveKit(h.request('/api/livekit/preflight',{gameId:h.game.id,profileId:h.book.profileId},{'X-Vlampie-Call':'1'}),{...h.env,AUTH_IDENTITY:identity},fetcher);assert.equal(preflight.status,403);
 const allowedPreflight=await handleLiveKit(h.request('/api/livekit/preflight',{gameId:h.game.id,profileId:h.goodBook.profileId},{'X-Vlampie-Call':'1'}),{...h.env,AUTH_IDENTITY:{user:h.goodAccount,admin:false}},fetcher);assert.equal(allowedPreflight.status,503,'Valid order reaches configuration check');
 const view=who=>handleProgramBroadcast(h.request('/api/broadcast/'+h.game.id+'/status'),{...h.env,AUTH_IDENTITY:{user:who,admin:false}},fetcher);assert.equal((await view(h.accountId)).status,403);assert.equal((await view(h.goodAccount)).status,200);assert.equal(external,0);
 const allowed=await h.call('participation',{profileId:h.goodBook.profileId,kind:'greeting',enabled:true,consent:true},{user:h.goodAccount,admin:false});assert.equal(allowed.status,200,JSON.stringify(allowed.data));
});
test('pure claim validation rejects a refunded book even with a pre-existing window, while immutable published results remain visible',()=>{
 const h=fixture(),goal=activeGoal(h.game);h.game.state.drawn=goal.pattern.cells.map(cell=>h.goodBook.cards[0][cell]).filter(Boolean);beginBingo(h.game,h.goodFamily,h.goodAccount,'valid-open',h.now);assert.throws(()=>beginBingo(h.game,h.family,h.accountId,'refunded-open',h.now));assert.throws(()=>claimBook(h.game,h.family,h.accountId,h.book.id,h.now+1),{code:'book_forbidden'});assert.equal(claimBook(h.game,h.goodFamily,h.goodAccount,h.goodBook.id,h.now+1).status,'valid');
 const winner={bookId:h.book.id,accountId:h.accountId,profileId:h.book.profileId,name:h.book.name,ticket:h.book.ticket};const result={id:crypto.randomUUID(),type:'bingo',acknowledged:true,winner,entrants:[winner],prize:{title:'Eerder definitief toegekend'},consolations:[]};h.game.results=[result];const before=structuredClone(h.game);assert.equal(playerGame(h.game,h.accountId).results[0].winner.bookId,h.book.id);assert.deepEqual(h.game,before);
});
test('presentation recovery admits only the scoped V5 show and preserves all official guards and paused state',async t=>{
 const h=await api(t,'vlampie'),config={version:1,enabled:true,environment:origin,ownerId:h.owner,gameId:h.game.id,profile:'duindorp-v22'},env={VLAMPIE_V5_REHEARSAL:JSON.stringify(config)};await h.store.mutate(h.game.id,{},g=>{g.state.paused=true;});let current=await h.read();const body={confirmed:true,reason:'connection-lost',expectedEpoch:current.state.epoch,expectedBlockIndex:current.state.blockIndex};
 assert.equal((await h.call('presentation-recover',body)).status,409);assert.equal((await h.call('presentation-recover',body,undefined,env)).status,200);const restored=(await h.read()).state;assert.deepEqual({...restored,control:null},{...current.state,control:null});assert.equal(restored.control.id,h.regieId);assert(restored.control.until>Date.now());
 for(const patch of [{pending:{token:'private',number:25}},{window:{status:'open',endsAt:Date.now()+30000}},{resultId:'private-result'},{phase:'minigame'},{drawHold:{id:'another-hold'}},{callId:'private-call'}]){await h.store.mutate(h.game.id,{},g=>Object.assign(g.state,patch));assert.equal((await h.call('presentation-recover',body,undefined,env)).status,409);await h.store.mutate(h.game.id,{},g=>{g.state=structuredClone(current.state);});}
 assert.equal((await h.call('presentation-recover',{...body,expectedEpoch:'stale'},undefined,env)).status,409);assert.equal((await h.call('presentation-recover',{...body,regieId:crypto.randomUUID()},undefined,env)).status,409);
});
