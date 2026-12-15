import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame} from '../server/bingo-model.js';
import {handleBingo} from '../server/bingo.js';
import {handleLiveFeed} from '../server/live-feed.js';
import {handleChat} from '../server/chat.js';
import {isVlampieV5Fixture,canAccessVlampieV5Fixture,assertVlampieV5FixtureAccess} from '../server/vlampie-v5-fixture.js';
import {provisionV5Fixture,maintainV5FixtureSession,ensureV5FixtureRoles,bindLegacyV5FixtureAuth} from '../scripts/vlampie-v5/staging-fixture.mjs';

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

test('lost Auth response recovers the journaled fictitious account without creating a duplicate or sending mail',async t=>{
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const manifest={version:1,origin,gameId:crypto.randomUUID(),marker:crypto.randomUUID(),accounts:[],status:'pending'},saved=[];let created=0,first=true,user;
 const env={SUPABASE_URL:'https://lfsdgxcpdyghidzkzzvn.supabase.co',SUPABASE_SECRET_KEY:'test-private',SUPABASE_PUBLISHABLE_KEY:'test-public'};
 const fetcher=async(url,request)=>{
  const body=JSON.parse(request.body);
  if(url.endsWith('/token?grant_type=password')){assert.equal(body.password,manifest.pendingAccount.password);return Response.json({user});}
  assert(url.endsWith('/admin/users'));assert(saved.at(-1).pendingAccount);created++;
  user={id:crypto.randomUUID(),email:body.email,user_metadata:body.user_metadata};
  if(first){first=false;throw Error('Simulated lost response after Auth committed.');}
  return Response.json(user);
 };
 const options={DB,manifest,save:async value=>saved.push(structuredClone(value)),fetcher,createGame:false};
 await assert.rejects(provisionV5Fixture(env,options));assert.equal(manifest.accounts.length,0);assert(manifest.pendingAccount);
 const expectedId=user.id,password=manifest.pendingAccount.password;await provisionV5Fixture(env,options);
 assert.equal(created,3);assert.equal(manifest.accounts.length,3);assert.equal(manifest.accounts[0].id,expectedId);assert.equal(manifest.accounts[0].password,password);assert.equal(manifest.pendingAccount,undefined);assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM bingo_games').first()).count,0);
});

test('empty transaction receipt cannot mark fixture ready; a retry creates one complete set and rejects damaged account mappings',async t=>{
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());
 const manifest={gameId:crypto.randomUUID(),marker:crypto.randomUUID(),accounts:[0,1,2].map((n)=>({id:crypto.randomUUID(),email:'fictief-'+n+'@example.invalid',role:n===0?'regie':'player',password:'test-only-not-used'}))};
 const options={DB,manifest,save:async()=>{},fetcher:()=>{throw Error('No Auth needed.');}},batch=DB.batch;
 DB.batch=async statements=>statements.map(()=>({success:true,results:[],meta:{changes:0}}));
 await assert.rejects(provisionV5Fixture({},options));assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM bingo_games').first()).count,0);assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM bingo_families').first()).count,0);
 DB.batch=batch;await provisionV5Fixture({},options);assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM bingo_games').first()).count,1);
 await DB.prepare('UPDATE bingo_families SET document = ? WHERE account_id = ?').bind(JSON.stringify({profiles:[]}),manifest.accounts[1].id).run();
 await assert.rejects(provisionV5Fixture({},options));assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM bingo_codes').first()).count,4);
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


test('bounded staging keeper renews only the same unexpired paused fixture control and never takes over or publishes',async()=>{
 let clock=1000;const control={gameId:crypto.randomUUID(),regieId:crypto.randomUUID(),instanceId:crypto.randomUUID(),generation:3},writes=[];
 const game={id:control.gameId,status:'running',state:{paused:true,control:{id:control.regieId,until:100000}}},producer={id:control.regieId,instanceId:control.instanceId,generation:3,gameId:control.gameId,until:100000};
 const api=async(path,body)=>{if(body){writes.push({path,body});assert(!body.takeover);return {state:{producer}};}return path==='/api/output'?{state:{producer}}:{game};};
 const result=await maintainV5FixtureSession(api,control,{durationMs:8000,now:()=>clock,sleep:async ms=>{clock+=ms;}});assert.equal(result.renewals,2);assert.equal(writes.length,4);assert(writes.every(x=>x.path.endsWith('/heartbeat')||x.body.action==='producer-claim'));
 for(const field of ['expired','generation','other-producer','unpaused']){writes.length=0;clock=1000;producer.until=100000;producer.generation=3;producer.id=control.regieId;game.state.paused=true;if(field==='expired')producer.until=999;if(field==='generation')producer.generation=4;if(field==='other-producer')producer.id=crypto.randomUUID();if(field==='unpaused')game.state.paused=false;await assert.rejects(maintainV5FixtureSession(api,control,{durationMs:4000,now:()=>clock,sleep:async ms=>{clock+=ms;}}));assert.equal(writes.length,0);}
});


test('least-privilege fixture bootstrap verifies exact fictional Auth metadata and never widens app role grants',async t=>{
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const gameId=crypto.randomUUID(),manifest={gameId,marker:crypto.randomUUID(),accounts:['regie','gezin-a','gezin-b'].map((name,index)=>({id:crypto.randomUUID(),email:'vlampie-v5-'+name+'-'+gameId.slice(0,8)+'@example.invalid',role:index===0?'regie':'player'}))};
 let requests=0,damaged=false;const env={SUPABASE_URL:'https://test.invalid',SUPABASE_SECRET_KEY:'test-private'};
 const fetcher=async(url,request)=>{requests++;if(request.method==='POST'){for(const account of JSON.parse(request.body))await DB.prepare('INSERT INTO app_user_roles (user_id,role) VALUES (?,?)').bind(account.user_id,account.role).run();return new Response(null,{status:201});}const account=manifest.accounts.find(a=>url.endsWith('/'+a.id));return Response.json({id:account.id,email:account.email,user_metadata:{testOnly:!damaged,rehearsal:'vlampie-v5-rehearsal-v1',fixtureId:gameId}});};
 damaged=true;await assert.rejects(ensureV5FixtureRoles(env,{DB,manifest,fetcher}));assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM app_user_roles').first()).count,0);
 damaged=false;assert.deepEqual(await ensureV5FixtureRoles(env,{DB,manifest,fetcher}),{verified:3,created:3});const before=requests;assert.deepEqual(await ensureV5FixtureRoles(env,{DB,manifest,fetcher}),{verified:3,created:0});assert.equal(requests,before);
 const batch=DB.batch;DB.batch=async statements=>{assert.equal(statements.length,7);return batch(statements);};await provisionV5Fixture(env,{DB,manifest,save:async()=>{},fetcher:()=>{throw Error('Auth creation forbidden.');}});assert.equal((await new BingoStore(DB).game(gameId)).data.ownerId,manifest.accounts[0].id);
});

function legacyAuthFixture(){
 const gameId=crypto.randomUUID(),manifest={version:1,origin,gameId,marker:crypto.randomUUID(),status:'prepared',accounts:['regie','gezin-a','gezin-b'].map((name,index)=>({id:crypto.randomUUID(),email:'vlampie-v5-'+name+'-'+gameId.slice(0,8)+'@example.invalid',role:index===0?'regie':'player',password:crypto.randomUUID()+crypto.randomUUID()}))};
 const users=new Map(manifest.accounts.map(account=>[account.id,{id:account.id,email:account.email,user_metadata:{email_verified:true,testOnly:true,rehearsal:'vlampie-v5-rehearsal-v1',retained:{nested:'existing metadata'}}}]));
 const requests=[],env={SUPABASE_URL:'https://test.invalid',SUPABASE_SECRET_KEY:'test-private',SUPABASE_PUBLISHABLE_KEY:'test-public'},state={failPasswordAt:-1,tokenIdMismatch:false,losePutAt:-1,putCount:0,passwordCount:0};
 const fetcher=async(url,request)=>{
  requests.push({url,method:request.method||'GET'});
  if(url.endsWith('/token?grant_type=password')){
   const body=JSON.parse(request.body),index=manifest.accounts.findIndex(account=>account.email===body.email),account=manifest.accounts[index];
   assert.equal(body.password,account.password);assert.equal(request.headers.apikey,env.SUPABASE_PUBLISHABLE_KEY);state.passwordCount++;
   if(index===state.failPasswordAt)return Response.json({error:'invalid_grant'},{status:400});
   const user=structuredClone(users.get(account.id));if(state.tokenIdMismatch)user.id=crypto.randomUUID();return Response.json({user,access_token:'test-token-never-logged'});
  }
  assert(url.startsWith(env.SUPABASE_URL+'/auth/v1/admin/users/'));
  const id=url.split('/').at(-1),user=users.get(id);assert(user);assert.equal(request.headers.apikey,env.SUPABASE_SECRET_KEY);
  if(request.method==='PUT'){
   assert.equal(state.passwordCount%3,0,'all three journaled credentials are checked before admin writes');
   const body=JSON.parse(request.body);assert.deepEqual(Object.keys(body),['user_metadata']);user.user_metadata=body.user_metadata;
   const putIndex=state.putCount++;if(putIndex===state.losePutAt)throw Error('Simulated lost metadata update response.');
  }else assert(!request.method);
  return Response.json(structuredClone(user));
 };
 return {manifest,users,requests,env,state,fetcher};
}

test('explicit legacy Auth binding verifies all journaled accounts, preserves metadata and is idempotent without role or database writes',async()=>{
 const h=legacyAuthFixture(),original=structuredClone(h.manifest);
 assert.deepEqual(await bindLegacyV5FixtureAuth(h.env,h),{verified:3,bound:3,roleWrites:0,databaseWrites:0});
 for(const user of h.users.values()){assert.equal(user.user_metadata.fixtureId,h.manifest.gameId);assert.deepEqual(user.user_metadata.retained,{nested:'existing metadata'});assert.equal(user.user_metadata.email_verified,true);}
 assert.deepEqual(h.manifest,original);assert.equal(h.state.putCount,3);assert.equal(h.state.passwordCount,3);
 assert.deepEqual(await bindLegacyV5FixtureAuth(h.env,h),{verified:3,bound:0,roleWrites:0,databaseWrites:0});
 assert.equal(h.state.putCount,3);assert.equal(h.state.passwordCount,6);assert(h.requests.every(request=>request.url.includes('/auth/v1/')));
});

test('legacy migration rejects wrong identity, metadata, fixture binding or the last password before any admin write',async()=>{
 for(const damage of ['id','email','testOnly','rehearsal','fixtureId','password','tokenId']){
  const h=legacyAuthFixture(),user=h.users.get(h.manifest.accounts[2].id);
  if(damage==='id')user.id=crypto.randomUUID();
  if(damage==='email')user.email='another@example.invalid';
  if(damage==='testOnly')user.user_metadata.testOnly=false;
  if(damage==='rehearsal')user.user_metadata.rehearsal='different';
  if(damage==='fixtureId')user.user_metadata.fixtureId=crypto.randomUUID();
  if(damage==='password')h.state.failPasswordAt=2;
  if(damage==='tokenId')h.state.tokenIdMismatch=true;
  await assert.rejects(bindLegacyV5FixtureAuth(h.env,h));assert.equal(h.state.putCount,0,damage);
  assert(h.requests.every(request=>request.url.includes('/auth/v1/')));
 }
});

test('legacy binding recovers a lost update response without duplicate accounts, role grants or changing already bound metadata',async()=>{
 const h=legacyAuthFixture();h.state.losePutAt=0;
 await assert.rejects(bindLegacyV5FixtureAuth(h.env,h));assert.equal(h.state.putCount,1);
 const firstMetadata=structuredClone(h.users.get(h.manifest.accounts[0].id).user_metadata);
 assert.deepEqual(await bindLegacyV5FixtureAuth(h.env,h),{verified:3,bound:2,roleWrites:0,databaseWrites:0});
 assert.equal(h.state.putCount,3);assert.deepEqual(h.users.get(h.manifest.accounts[0].id).user_metadata,firstMetadata);assert.equal(h.users.size,3);
 assert(h.requests.every(request=>request.method!=='POST'||request.url.endsWith('/token?grant_type=password')));
});

test('legacy migration requires the original completed private journal and cannot loosen the ordinary role bootstrap',async t=>{
 for(const damage of ['origin','status','pending','password','account','marker']){
  const h=legacyAuthFixture();
  if(damage==='origin')h.manifest.origin='https://production.example';
  if(damage==='status')h.manifest.status='pending';
  if(damage==='pending')h.manifest.pendingAccount={index:2};
  if(damage==='password')delete h.manifest.accounts[2].password;
  if(damage==='account')h.manifest.accounts[2].id=h.manifest.accounts[0].id;
  if(damage==='marker')h.manifest.marker='bad';
  await assert.rejects(bindLegacyV5FixtureAuth(h.env,h));assert.equal(h.requests.length,0,damage);
 }
 const h=legacyAuthFixture(),DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());
 await assert.rejects(ensureV5FixtureRoles(h.env,{...h,DB}));assert.equal(h.state.putCount,0);assert.equal(h.state.passwordCount,0);
 assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM app_user_roles').first()).count,0);
});
