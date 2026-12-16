import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {createPostgresDatabase,createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {BingoError,assertDrawAvailable} from '../server/bingo-model.js';
import {loadManifest} from '../scripts/deploy/database.mjs';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const testUrl=process.env.MILO_TEST_DATABASE_URL;
let fixture;
before(async()=>{
 if(!testUrl)return;
 const url=new URL(testUrl);assert(['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&/test/i.test(url.pathname),'Only an explicitly local disposable test database is permitted.');
 const admin=new Pool({connectionString:testUrl}),name='milo_output_guard_test_'+randomUUID().replaceAll('-','');
 await admin.query('CREATE DATABASE "'+name+'"');url.pathname='/'+name;
 const source=new Pool({connectionString:url.toString()});
 try{
  for(const migration of (await loadManifest()).migrations)await source.query(migration.sql);
  const db=await createPostgresDatabase(url.toString(),{allowLoopback:true}),other=await createPostgresDatabase(url.toString(),{allowLoopback:true});
  fixture={admin,name,source,db,other};
 }catch(error){await source.end();await admin.query('DROP DATABASE "'+name+'"');await admin.end();throw error;}
});
after(async()=>{if(!fixture)return;const {db,other,source,admin,name}=fixture;await db.close();await other.close();await source.end();try{await admin.query('DROP DATABASE "'+name+'"');}finally{await admin.end();}});

async function show(){
 const {db}=fixture,store=new BingoStore(db),g={id:randomUUID(),ownerId:randomUUID(),brandId:'vlampie',books:[],ops:[],events:[],state:{},status:'draft',counter:0};
 await store.create(g);const output={producer:{id:'director',generation:1,gameId:g.id,until:Date.now()+60000},source:'3d',revoked:false};
 await db.prepare('INSERT INTO studio_outputs (owner_id,revision,document) VALUES (?,0,?)').bind(g.ownerId,JSON.stringify(output)).run();
 const guard=async game=>{const row=await db.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(game.ownerId).first(),s=JSON.parse(row.document);if(s.revoked||s.source!=='3d'||s.producer.id!=='director'||s.producer.generation!==1||s.producer.until<=Date.now())throw new BingoError('Authority changed.',409,'output_changed');return {ownerId:game.ownerId,revision:row.revision};};
 return {store,g,output,guard};
}
const pg={skip:!testUrl,timeout:15000};

test('SQLite and adapters without a guarded-transaction hook retain the existing path',async()=>{
 const db=createSqliteDatabase(':memory:');try{db.withGameOutputGuard=()=>assert.fail('SQLite must not use a PostgreSQL hook');const store=new BingoStore(db),g={id:randomUUID(),ownerId:'host',books:[],ops:[],state:{},counter:0};await store.create(g);await store.mutate(g.id,{outputGuard:async()=>null},game=>{game.counter++;});assert.equal((await store.game(g.id)).data.counter,1);}finally{await db.close();}
});

test('real PostgreSQL guard, callback, final CAS and batch share one connection; another outputwriter waits',pg,async()=>{
 const {db,other}=fixture,{store,g,guard}=await show(),entered=deferred(),release=deferred(),pids=[];let calls=0,writerDone=false;
 const options={requestId:'same-request',binding:'same-input',outputGuard:async game=>{pids.push((await db.prepare('SELECT pg_backend_pid() AS pid').first()).pid);return guard(game);}};
 const mutating=store.mutate(g.id,options,async(game,_family,now)=>{calls++;pids.push((await db.prepare('SELECT pg_backend_pid() AS pid').first()).pid);assert(Number.isSafeInteger(now));entered.resolve();await release.promise;game.counter++;return {confirmed:true};});
 await entered.promise;
 const writer=other.prepare('UPDATE studio_outputs SET revision = revision + 1 WHERE owner_id = ? RETURNING revision').bind(g.ownerId).first().then(value=>{writerDone=true;return value;});
 try{await wait(40);assert.equal(writerDone,false,'ordinary writer cannot invalidate the guarded output revision');}finally{release.resolve();}
 await mutating;await writer;assert.equal(new Set(pids).size,1);assert.equal((await store.game(g.id)).data.counter,1);
 const replay=await store.mutate(g.id,options,()=>assert.fail('same request cannot execute twice'));assert.equal(replay.replayed,true);assert.equal(calls,1);
});

test('real PostgreSQL repeated healthy outputwrites cannot starve guarded game commits',pg,async()=>{
 const {other}=fixture,{store,g,guard}=await show();let writing=true,writes=0,callbacks=0;
 const writer=(async()=>{while(writing){await other.prepare('UPDATE studio_outputs SET revision = revision + 1 WHERE owner_id = ? RETURNING revision').bind(g.ownerId).first();writes++;await wait(2);}})();
 try{for(let n=0;n<20;n++)await store.mutate(g.id,{requestId:'continuous-'+n,outputGuard:guard},async game=>{callbacks++;await wait(3);game.counter++;});}
 finally{writing=false;await writer;}
 assert(writes>0);assert.equal((await store.game(g.id)).data.counter,20);assert(callbacks>=20);
});

test('takeover/revoke committed while a guard waits is reauthorized before callback and replay',pg,async()=>{
 for(const change of [s=>{s.producer.generation=2;},s=>{s.revoked=true;},s=>{s.source='2d';}]){
  const {source}=fixture,{store,g,guard,output}=await show();await store.mutate(g.id,{requestId:'old-completed'},game=>{game.counter++;});
  const client=await source.connect();await client.query('BEGIN');change(output);await client.query('UPDATE studio_outputs SET revision=revision+1,document=$1 WHERE owner_id=$2',[JSON.stringify(output),g.ownerId]);
  let callbacks=0,replays=0;const denied=assert.rejects(store.mutate(g.id,{requestId:'old-completed',outputGuard:guard,durableReplay:()=>{replays++;return {result:'private-replay'};}},()=>{callbacks++;}),e=>e.code==='output_changed');
  try{await wait(40);assert.equal(callbacks,0);assert.equal(replays,0);}finally{await client.query('COMMIT');client.release();}
  await denied;assert.equal(callbacks,0);assert.equal(replays,0);assert.equal((await store.game(g.id)).data.counter,1);
 }
});

test('server time and call hold are refreshed after waiting for the actual game row',pg,async()=>{
 const {source}=fixture,{store,g,guard}=await show(),client=await source.connect();await client.query('BEGIN');
 const doc={...(await store.game(g.id)).data,state:{drawHold:{id:'active-call'}}};await client.query('UPDATE bingo_games SET revision=revision+1,document=$1 WHERE id=$2',[JSON.stringify(doc),g.id]);
 let at=0;const blocked=assert.rejects(store.mutate(g.id,{outputGuard:guard},(game,_family,now)=>{at=now;assertDrawAvailable(game);game.counter++;}),e=>e.code==='call_draw_hold');
 await wait(50);const releasedAt=Date.now();await client.query('COMMIT');client.release();await blocked;assert(at>=releasedAt);assert.equal((await store.game(g.id)).data.counter,0);
});

test('lease expiry during the guarded callback still rejects the final mutation and rolls back',pg,async()=>{
 const {db}=fixture,{store,g,guard,output}=await show();output.producer.until=Date.now()+80;
 await db.prepare('UPDATE studio_outputs SET document=? WHERE owner_id=?').bind(JSON.stringify(output),g.ownerId).run();
 await assert.rejects(store.mutate(g.id,{requestId:'expired-callback',outputGuard:guard},async game=>{await wait(100);game.counter++;}),e=>e.code==='output_changed');
 const saved=await store.game(g.id);assert.equal(saved.data.counter,0);assert(!saved.data.ops.includes('expired-callback'));
});

test('savepoint failure rolls back the first game write and preserves the enclosing guarded transaction',pg,async()=>{
 const {db}=fixture,{store,g}=await show();
 await db.withGameOutputGuard(g.id,async()=>{
  const results=await db.batch([db.prepare('UPDATE bingo_games SET revision=2,document=? WHERE id=? AND revision=1 RETURNING revision').bind(JSON.stringify({...g,counter:99}),g.id),db.prepare('UPDATE studio_outputs SET revision=revision WHERE owner_id=? AND revision=999 RETURNING revision').bind(g.ownerId)]);
  assert.equal(results[0].results.length,0);assert.equal((await store.game(g.id)).data.counter,0);
  await db.prepare('UPDATE bingo_games SET revision=2,document=? WHERE id=? RETURNING revision').bind(JSON.stringify({...g,counter:1}),g.id).first();
 });assert.equal((await store.game(g.id)).data.counter,1);
 await assert.rejects(db.withGameOutputGuard(g.id,async()=>{await db.prepare('UPDATE bingo_games SET document=? WHERE id=?').bind(JSON.stringify({...g,counter:55}),g.id).run();throw Error('injected rollback');}),/injected rollback/);
 assert.equal((await store.game(g.id)).data.counter,1);
});

test('PostgreSQL-injected serialization/deadlock SQLSTATE after guarded CAS restarts the whole transaction once',pg,async()=>{
 for(const code of ['40001','40P01']){
  const {db}=fixture,{store,g,guard}=await show(),original=db.batch.bind(db);let fail=true,calls=0,authorizations=0;
  // PostgreSQL raises the real error after both original CAS statements. This
  // tests adapter savepoint handling and a complete outer transaction retry.
  db.batch=statements=>{if(!fail)return original(statements);fail=false;return original([...statements,db.prepare("DO $$ BEGIN RAISE EXCEPTION 'injected local storage fault' USING ERRCODE = '"+code+"'; END $$")]);};
  try{await store.mutate(g.id,{requestId:'serialization-stable',binding:'same',authorize:()=>{authorizations++;},outputGuard:guard},game=>{calls++;game.counter++;});}
  finally{db.batch=original;}
  const saved=await store.game(g.id);assert.equal(calls,2);assert.equal(authorizations,2);assert.equal(saved.data.counter,1);assert.equal(saved.data.ops.filter(x=>x==='serialization-stable').length,1);
 }
});

test('nested guard refuses promptly; local FIFO can wrap a guard; detached work cannot reuse a committed client',pg,async()=>{
 const {db,other}=fixture,{store,g,guard}=await show();
 await assert.rejects(db.withGameOutputGuard(g.id,()=>db.withGameOutputGuard(g.id,()=>assert.fail('nested callback'))),TypeError);
 await assert.rejects(db.withGameOutputGuard(g.id,()=>other.withGameOutputGuard(g.id,()=>assert.fail('cross-adapter nested callback'))),TypeError);
 await store.mutate(g.id,{serializeLocal:true,outputGuard:guard},game=>{game.counter++;});
 const gate=deferred();let detached;
 await db.withGameOutputGuard(g.id,async()=>{detached=gate.promise.then(()=>db.prepare('SELECT 1').first());});
 const rejected=assert.rejects(detached,/afgesloten uitvoertransactie/);gate.resolve();await rejected;assert.equal((await store.game(g.id)).data.counter,1);
});

test('guarded serialization retries retain the original total budget of eight and no callback effect',pg,async()=>{
 const {db}=fixture,{store,g,guard}=await show(),original=db.withGameOutputGuard.bind(db);let attempts=0;
 db.withGameOutputGuard=async()=>{attempts++;throw Object.assign(Error('injected repeated serialization'),{code:'40001'});};
 try{await assert.rejects(store.mutate(g.id,{outputGuard:guard},()=>assert.fail('no callback after failed lock acquisition')),e=>e.code==='conflict');}
 finally{db.withGameOutputGuard=original;}
 assert.equal(attempts,8);assert.equal((await store.game(g.id)).data.counter,0);
});

test('a publication batch in game-then-output order completes or safely loses CAS without a deadlock',pg,async()=>{
 const {db,other}=fixture,{store,g,guard,output}=await show(),entered=deferred(),release=deferred();
 const before=await store.game(g.id),out=await db.prepare('SELECT revision FROM studio_outputs WHERE owner_id=?').bind(g.ownerId).first();
 const mutation=store.mutate(g.id,{outputGuard:guard},async game=>{entered.resolve();await release.promise;game.counter++;});await entered.promise;
 const writing=other.batch([other.prepare('UPDATE bingo_games SET revision=revision WHERE id=? AND revision=? RETURNING revision').bind(g.id,before.revision),other.prepare('UPDATE studio_outputs SET revision=?,document=? WHERE owner_id=? AND revision=? RETURNING revision').bind(out.revision+1,JSON.stringify(output),g.ownerId,out.revision)]);
 await wait(20);release.resolve();await mutation;const result=await writing;assert.equal(result[0].results.length,0);assert.equal((await store.game(g.id)).data.counter,1);
});
