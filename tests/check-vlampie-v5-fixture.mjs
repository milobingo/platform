import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame} from '../server/bingo-model.js';
import {handleBingo} from '../server/bingo.js';
import {handleLiveFeed} from '../server/live-feed.js';
import {handleChat} from '../server/chat.js';
import {isVlampieV5Fixture,canAccessVlampieV5Fixture,assertVlampieV5FixtureAccess} from '../server/vlampie-v5-fixture.js';
import {provisionV5Fixture} from '../scripts/vlampie-v5/staging-fixture.mjs';

const origin='https://milo-staging.dgwebservices.nl';
async function fixture(t){
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());
 const manifest={version:1,origin,gameId:crypto.randomUUID(),marker:crypto.randomUUID(),accounts:[],status:'pending'},requests=[];
 const env={DB,APP_URL:origin,SUPABASE_URL:'https://lfsdgxcpdyghidzkzzvn.supabase.co',SUPABASE_SECRET_KEY:'test-only-not-a-real-key'};
 const options={DB,manifest,save:async()=>{},fetcher:async(url,request)=>{requests.push({url,request});return Response.json({id:crypto.randomUUID()});}};
 const legacy=makeGame({title:'Bestaande echte show',brandId:'milo',date:'2027-01-01T10:00:00Z'},crypto.randomUUID(),origin);await new BingoStore(DB).create(legacy);
 const before=(await new BingoStore(DB).game(legacy.id)).document;
 await provisionV5Fixture(env,options);const game=(await new BingoStore(DB).game(manifest.gameId)).data;
 env.VLAMPIE_V5_REHEARSAL=JSON.stringify({version:1,enabled:true,environment:origin,ownerId:game.ownerId,gameId:game.id,profile:'duindorp-v22'});
 return {DB,env,manifest,game,legacy,before,requests,options};
}
const request=path=>new Request(origin+path,{headers:{Origin:origin}});

test('root fixture creates only fictitious confirmed staging accounts, no mail or broadcast; retry preserves cards and existing show bytes',async t=>{
 const h=await fixture(t);assert(isVlampieV5Fixture(h.game));assert.equal(h.requests.length,3);
 for(const {url,request:r} of h.requests){assert.equal(url,h.env.SUPABASE_URL+'/auth/v1/admin/users');const body=JSON.parse(r.body);assert(body.email.endsWith('@example.invalid'));assert.equal(body.email_confirm,true);assert(!body.app_metadata);}
 assert.equal(h.game.brandId,'vlampie');assert.equal(h.game.status,'draft');assert.equal(h.game.books.length,4);assert.equal(new Set(h.game.books.map(x=>x.id)).size,4);assert.equal(new Set(h.game.books.map(x=>x.profileId)).size,2);assert.equal(h.game.ordering.enabled,false);assert.equal(h.game.programBroadcast,undefined);
 const row=await new BingoStore(h.DB).game(h.game.id);await provisionV5Fixture(h.env,h.options);assert.equal(h.requests.length,3);assert.equal((await new BingoStore(h.DB).game(h.game.id)).document,row.document);assert.equal((await new BingoStore(h.DB).game(h.legacy.id)).document,h.before);
 const codes=await h.DB.prepare('SELECT code FROM bingo_codes WHERE game_id = ?').bind(h.game.id).all();assert.equal(codes.results.length,4);
});

test('fixture access requires exact environment gate and operator or explicit fictitious family; disabled or damaged fixture never opens',async t=>{
 const h=await fixture(t),host={user:h.game.ownerId,admin:true},family={user:h.game.rehearsalAccounts[0],admin:false};
 assert(canAccessVlampieV5Fixture(h.env,h.game,host));assert(canAccessVlampieV5Fixture(h.env,h.game,family));
 for(const identity of [{user:crypto.randomUUID(),admin:true},{user:crypto.randomUUID(),admin:false},{...host,admin:false},{...family,admin:true}])assert.throws(()=>assertVlampieV5FixtureAccess(h.env,h.game,identity),{status:404});
 assert.throws(()=>assertVlampieV5FixtureAccess({...h.env,VLAMPIE_V5_REHEARSAL:''},h.game,host),{status:404});
 assert.throws(()=>assertVlampieV5FixtureAccess(h.env,{...h.game,technicalFixture:{...h.game.technicalFixture,ownerId:crypto.randomUUID()}},host),{status:404});
});

test('family feed, cached unchanged response, direct game, chat and lists do not reveal or mutate private fixture to ordinary users',async t=>{
 const h=await fixture(t),store=new BingoStore(h.DB),familyId=h.game.rehearsalAccounts[0],familyEnv={...h.env,AUTH_IDENTITY:{user:familyId,admin:false}},alien={...h.env,AUTH_IDENTITY:{user:crypto.randomUUID(),admin:false}};
 const feed='/api/bingo/games/'+h.game.id+'/live?brand=vlampie';
 const allowed=await handleLiveFeed(request(feed),familyEnv);assert.equal(allowed.status,200);const data=await allowed.json();assert.equal(data.game.id,h.game.id);
 const before=(await store.game(h.game.id)).document;
 for(const env of [alien,{...familyEnv,VLAMPIE_V5_REHEARSAL:''}]){
  assert.equal((await handleLiveFeed(request(feed),env)).status,404);
  assert.equal((await handleLiveFeed(request(feed+'&scope='+data.scope+'&since='+data.game.revision+'&familySince='+data.familyRevision),env)).status,404);
  assert.equal((await handleBingo(request('/api/bingo/games/'+h.game.id),env)).status,404);
  assert.equal((await handleChat(request('/api/bingo/games/'+h.game.id+'/chat'),env)).status,404);
  const list=await (await handleBingo(request('/api/bingo/games'),env)).json();assert(!list.games.some(x=>x.id===h.game.id));
 }
 assert.equal((await store.game(h.game.id)).document,before);assert.equal((await h.DB.prepare('SELECT COUNT(*) AS count FROM bingo_chat_rooms WHERE game_id = ?').bind(h.game.id).first()).count,0);
});
