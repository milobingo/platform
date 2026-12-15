import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStorageEnvironment} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {playerGame} from '../server/bingo-model.js';
import {handleBingo} from '../server/bingo.js';
import {handleVlampieV5Prizes} from '../server/vlampie-v5-prizes.js';
import {setPrizeDelivery} from '../server/prize-delivery.js';
import {dispatchNodeRequest} from '../server/node-runtime.js';
import {makeV5Fixture} from '../scripts/vlampie-v5/staging-fixture.mjs';
const origin='https://milo-staging.dgwebservices.nl';
async function fixture(t){
 const directory=await mkdtemp(join(tmpdir(),'vlampie-v5-prizes-')),storage=await createStorageEnvironment({SQLITE_PATH:join(directory,'db.sqlite'),OBJECT_STORAGE_PATH:join(directory,'objects')});t.after(async()=>{await storage.close();await rm(directory,{recursive:true,force:true});});
 const accounts=['regie','player','player'].map(role=>({id:crypto.randomUUID(),role,email:'prize@example.invalid'})),{game}=makeV5Fixture({gameId:crypto.randomUUID(),marker:crypto.randomUUID(),accounts}),store=new BingoStore(storage.DB),winner=game.books[0],other=game.books[2];
 winner.name=other.name='Sam';const entrant=book=>Object.fromEntries(['id','accountId','profileId','name','ticket'].map(key=>[key==='id'?'bookId':key,book[key]]));
 const result={id:crypto.randomUUID(),type:'bingo',acknowledged:true,acknowledgedAt:Date.now(),createdAt:Date.now(),winner:entrant(winner),entrants:[entrant(winner)],prize:{title:'Hoofdprijs',description:'Officiële hoofdprijs'},consolations:[{id:crypto.randomUUID(),...entrant(other),prize:{title:'Troostprijs',description:'Officiële troostprijs'},delivered:false}]};game.results=[result];await store.create(game);
 for(const account of accounts)await storage.DB.prepare('INSERT INTO app_user_roles(user_id,role) VALUES(?,?)').bind(account.id,account.role).run();
 const env={...storage,APP_URL:origin,MAIL_ENVIRONMENT:'staging',VLAMPIE_SETTINGS_KEY:'a1'.repeat(32),AUTH_IDENTITY:{user:accounts[0].id,admin:true},VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:game.ownerId,gameId:game.id,profile:'duindorp-v22'})};
 const request=body=>new Request(origin+'/api/vlampie-v5/prizes?game='+game.id,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-V5':'1'},...(body?{body:JSON.stringify({requestId:crypto.randomUUID(),...body})}:{})});
 const invoke=async(body=null,environment=env)=>{const response=await handleVlampieV5Prizes(request(body),environment);return {status:response.status,data:await response.json()};},issue=(awardId=null,environment=env)=>invoke({action:'issue',resultId:result.id,...(awardId?{awardId}:{})},environment),read=async()=>(await store.game(game.id)).data;
 return {storage,accounts,game,result,store,env,request,invoke,issue,read,family:index=>({...env,AUTH_IDENTITY:{user:accounts[index].id,admin:false}})};
}
test('only canonical announced main/consolation prizes issue stable private receipts, even with identical child names',async t=>{
 const h=await fixture(t);assert.equal((await h.invoke(null,h.family(1))).data.awards.length,1);const own=(await h.invoke(null,h.family(2))).data.awards;assert.equal(own.length,1);assert.equal(own[0].kind,'consolation');assert.equal(own[0].name,'Sam');
 const issued=await h.issue(null,h.family(1));assert.equal(issued.status,200);assert.match(issued.data.token,/^VP1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/);assert.equal((await h.issue(null,h.family(1))).data.token,issued.data.token);assert.equal((await h.issue(null,h.family(2))).status,404);assert.equal((await h.issue(h.result.consolations[0].id,h.family(1))).status,404);
 const raw=JSON.stringify(await h.read());assert(!raw.includes(issued.data.token));assert(!raw.includes(issued.data.token.split('.')[2]));const projected=JSON.stringify(playerGame(await h.read(),h.accounts[1].id));assert(!projected.includes('pickup'));assert(!projected.includes('fingerprint'));
 await h.store.mutate(h.game.id,{},game=>{game.results[0].acknowledged=false;});assert.deepEqual((await h.invoke()).data.awards,[]);assert.equal((await h.issue()).status,409);assert.equal((await h.invoke({action:'scan',token:issued.data.token})).status,404);
});
test('owner scanning is read-only and requires a separate confirmation; repeat scans and confirmations never reissue a prize',async t=>{
 const h=await fixture(t),{token}=((await h.issue()).data),before=(await h.store.game(h.game.id)).document,scan=await h.invoke({action:'scan',token});assert.equal(scan.status,200);assert.equal(scan.data.confirmationRequired,true);assert.equal((await h.store.game(h.game.id)).document,before);assert.equal((await h.invoke({action:'confirm',token,deliveryRevision:0})).status,400);
 const requestId=crypto.randomUUID(),first=await h.invoke({action:'confirm',token,confirm:true,deliveryRevision:0,requestId});assert.equal(first.data.applied,true);const deliveredAt=first.data.award.deliveredAt;assert(deliveredAt);assert.equal((await h.invoke({action:'confirm',token,confirm:true,deliveryRevision:0,requestId})).data.applied,false);assert.equal((await h.invoke({action:'confirm',token,confirm:true,deliveryRevision:0})).data.applied,false);const after=await h.read();assert.equal(after.results[0].deliveredAt,deliveredAt);assert.equal(after.events.filter(event=>event.type==='prize-delivery').length,1);assert.equal((await h.invoke({action:'scan',token})).data.confirmationRequired,false);
 assert.equal((await h.invoke({action:'scan',token},h.family(1))).status,403);assert.equal((await h.invoke({action:'confirm',token,confirm:true,deliveryRevision:1},h.family(1))).status,403);
});
test('consolation handover is independent, stale scans after reversal cannot confirm, and the old delivery handler shares the guard',async t=>{
 const h=await fixture(t),token=(await h.issue(h.result.consolations[0].id)).data.token;const confirmed=await h.invoke({action:'confirm',token,confirm:true,deliveryRevision:0});assert.equal(confirmed.data.award.kind,'consolation');assert.equal((await h.read()).results[0].delivered,undefined);
 await h.store.mutate(h.game.id,{},(game,_family,now)=>setPrizeDelivery(game,{resultId:h.result.id,awardId:h.result.consolations[0].id,delivered:false},now));assert.equal((await h.invoke({action:'confirm',token,confirm:true,deliveryRevision:0})).status,409);const scanned=await h.invoke({action:'scan',token});assert.equal((await h.invoke({action:'confirm',token,confirm:true,deliveryRevision:scanned.data.award.deliveryRevision})).status,200);
 const deliver=async body=>{const response=await handleBingo(new Request(origin+'/api/bingo/games/'+h.game.id+'/delivery',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify({resultId:h.result.id,delivered:true,requestId:crypto.randomUUID(),...body})}),h.env);return {status:response.status,data:await response.json()};};
 await h.store.mutate(h.game.id,{},game=>{game.results[0].acknowledged=false;});assert.equal((await deliver()).status,409);await h.store.mutate(h.game.id,{},game=>{game.results[0].acknowledged=true;});assert.equal((await deliver({delivered:'yes'})).status,400);assert.equal((await deliver()).data.applied,true);const at=(await h.read()).results[0].deliveredAt;assert.equal((await deliver()).data.applied,false);assert.equal((await h.read()).results[0].deliveredAt,at);
});
test('tampering, another show, changed canonical winner, damaged fixture and production all fail closed',async t=>{
 const h=await fixture(t),token=(await h.issue()).data.token;assert.equal((await h.invoke({action:'scan',token:token.slice(0,-1)+(token.at(-1)==='a'?'b':'a')})).status,404);assert.equal((await h.invoke({action:'scan',token:'javascript:alert(1)'})).status,404);
 assert.equal((await h.invoke(null,{...h.env,AUTH_IDENTITY:{user:crypto.randomUUID(),admin:true}})).status,404);assert.equal((await h.invoke(null,{...h.env,MAIL_ENVIRONMENT:'production'})).status,404);assert.equal((await h.invoke(null,{...h.env,VLAMPIE_V5_REHEARSAL:''})).status,404);
 await h.store.mutate(h.game.id,{},game=>{game.results[0].winner.bookId=game.books[2].id;});assert.equal((await h.invoke({action:'scan',token})).status,409);const next=(await h.issue()).data.token;assert.notEqual(next,token);assert.equal((await h.invoke({action:'scan',token})).status,404);
 await h.store.mutate(h.game.id,{},game=>{game.technicalFixture.marker='broken';});assert.equal((await h.invoke()).status,404);
});
test('two owner confirmations commit one canonical delivery with one timestamp and event',async t=>{
 const h=await fixture(t),token=(await h.issue()).data.token,results=await Promise.all([1,2].map(()=>h.invoke({action:'confirm',token,confirm:true,deliveryRevision:0})));assert(results.every(result=>result.status===200));assert.equal(results.filter(result=>result.data.applied).length,1);const game=await h.read();assert.equal(game.results[0].deliveryRevision,1);assert.equal(game.events.filter(event=>event.type==='prize-delivery').length,1);
});
test('actual Node authentication reaches only the protected local prize adapter without provider side effects',async t=>{
 const h=await fixture(t),authClientFactory=()=>({auth:{getUser:async()=>({data:{user:{id:h.accounts[0].id,email:h.accounts[0].email}},error:null})}});let providers=0;
 const response=await dispatchNodeRequest(h.request({action:'issue',resultId:h.result.id}),{env:{...h.env,SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_PUBLISHABLE_KEY:'fixture'},authClientFactory,providerFetch:()=>{providers++;throw Error('No external side effects');}});assert.equal(response.status,200,await response.clone().text());assert.equal(providers,0);assert((await response.json()).token);
});
