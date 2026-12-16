import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {createPostgresDatabase,createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame} from '../server/bingo-model.js';
import {handleStudio3D,handleStudio3DEngine} from '../server/studio-3d.js';
import {handleOutput} from '../server/output.js';
import {STUDIO_3D_COMMANDS} from '../server/studio-3d-model.js';
import {loadManifest} from '../scripts/deploy/database.mjs';

const origin='https://studio-lock.example',wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const capabilities={functions:STUDIO_3D_COMMANDS.map(id=>({id,label:id})),cameras:[{id:'wide',label:'Wide'},{id:'machine',label:'Machine'}],moves:[],lights:[{id:'warm',label:'Warm'}],actors:[{id:'milo',label:'Milo'}],actions:[{id:'wave',label:'Wave'}],expressions:[{id:'happy',label:'Happy'}],decor:[],scenes:[],preview:{kind:'none'},programme:{kind:'none'}};
const testUrl=process.env.MILO_TEST_DATABASE_URL,pg={skip:!testUrl,timeout:30000};
let database;
before(async()=>{
 if(!testUrl)return;
 const url=new URL(testUrl);assert(['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&/test/i.test(url.pathname),'Only an explicitly local disposable test database is permitted.');
 const admin=new Pool({connectionString:testUrl}),name='milo_studio_lock_test_'+randomUUID().replaceAll('-','');
 await admin.query('CREATE DATABASE "'+name+'"');url.pathname='/'+name;
 const source=new Pool({connectionString:url.toString()});
 try{for(const migration of (await loadManifest()).migrations)await source.query(migration.sql);database={admin,name,source,db:await createPostgresDatabase(url.toString(),{allowLoopback:true}),other:await createPostgresDatabase(url.toString(),{allowLoopback:true})};}
 catch(error){await source.end();await admin.query('DROP DATABASE "'+name+'"');await admin.end();throw error;}
});
after(async()=>{if(!database)return;const {db,other,source,admin,name}=database;await db.close();await other.close();await source.end();try{await admin.query('DROP DATABASE "'+name+'"');}finally{await admin.end();}});

async function show(db){
 const owner=randomUUID(),clientId=randomUUID(),instanceId=randomUUID(),outputId=randomUUID(),store=new BingoStore(db),g=makeGame({title:'Fictieve studio-lockproef',brandId:'milo',date:'2027-12-16T18:00:00Z'},owner,origin),now=Date.now();
 g.status='running';Object.assign(g.state,{paused:true,roundIndex:0,goalIndex:0,epoch:randomUUID(),drawn:[3,12],control:{id:clientId,until:now+120000}});await store.create(g);
 const state={generation:1,seq:1,publishedAt:now,producer:{id:clientId,instanceId,generation:1,gameId:g.id,until:now+120000},output:{id:outputId,until:now+120000,generation:1,seq:1,audioReady:true},snapshot:{gameId:g.id},voice:null,routing:true,events:[]};await db.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,0,?)').bind(owner,JSON.stringify(state)).run();
 const env={DB:db,APP_URL:origin,AUTH_IDENTITY:{user:owner,admin:true}},ids={clientId,instanceId,generation:1},engineIds={engine:randomUUID(),compositor:randomUUID()},sequences={engine:0,compositor:0},tokens={};
 const response=async value=>({status:value.status,data:await value.json()});
 const host=async(body)=>response(await handleStudio3D(new Request(origin+'/api/studio-3d?game='+g.id,{method:body?'POST':'GET',headers:{Origin:origin,'X-Milo-Studio-3D':'1'},...(body?{body:JSON.stringify({...ids,requestId:randomUUID(),...body})}:{})}),env));
 const engine=async(role='engine',body={})=>response(await handleStudio3DEngine(new Request(origin+'/api/studio-3d/engine',{method:'POST',headers:{Authorization:'Bearer '+tokens[role]},body:JSON.stringify({action:'heartbeat',engineId:engineIds[role],sequence:++sequences[role],...body})}),env));
 const output=async body=>response(await handleOutput(new Request(origin+'/api/output',{method:'POST',headers:{Origin:origin,'X-Vlampie-Output':'1'},body:JSON.stringify(body)}),env));
 const read=async()=>{const r=await db.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id=?').bind(owner).first();return {...r,state:JSON.parse(r.document)};};
 const ready=async()=>{assert.equal((await host({action:'configure',enabled:true})).status,200);for(const role of ['engine','compositor']){const pair=await host({action:'pair',role});assert.equal(pair.status,200,JSON.stringify(pair.data));tokens[role]=pair.data.token;const connected=await engine(role,{...(role==='engine'?{capabilities}:{})});assert.equal(connected.status,200,JSON.stringify(connected.data));}};
 return{db,g,owner,ids,outputId,store,state,env,host,engine,output,read,ready,sequences,tokens};
}

test('SQLite studio writes do not opt into a PostgreSQL hook',async()=>{
 const db=createSqliteDatabase(':memory:');try{db.withGameOutputGuard=()=>assert.fail('SQLite must retain its existing path');const h=await show(db);await h.ready();assert.equal((await h.engine()).status,200);assert.equal((await h.host()).data.programme.source,'2d');}finally{await db.close();}
});

test('studio opts in before fresh reads; only complete transaction serialization/deadlock failures retry, at most eight times',async()=>{
 const db=createSqliteDatabase(':memory:');try{const h=await show(db);db.kind='postgres';let admissions=0,mode='recover';db.withGameOutputGuard=async(id,operation,options)=>{assert.equal(id,h.g.id);assert.deepEqual(options,{lockedState:true});admissions++;if(mode==='exhaust'||admissions<=2)throw Object.assign(Error('injected transaction rollback'),{code:admissions%2?'40001':'40P01'});return operation();};
  const requestId=randomUUID(),first=await h.host({action:'configure',enabled:true,requestId});assert.equal(first.status,200);assert.equal(admissions,3);assert.equal((await h.read()).state.studio3d.shows[h.g.id].receipts.length,1);
  admissions=0;mode='exhaust';assert.equal((await h.host({action:'configure',enabled:false})).status,409);assert.equal(admissions,8);assert.equal((await h.read()).state.studio3d.shows[h.g.id].enabled,true);
  for(const [status,code] of [[401,'grant_expired'],[409,'producer_required']]){admissions=0;db.withGameOutputGuard=async()=>{admissions++;throw Object.assign(Error('actual authority failure'),{status,code});};assert.equal((await h.host({action:'configure',enabled:true})).status,status);assert.equal(admissions,1);}
 }finally{await db.close();}
});

test('a forged engine locator cannot enter the PostgreSQL game/output row lock',async()=>{
 const db=createSqliteDatabase(':memory:');try{const h=await show(db);await h.ready();db.kind='postgres';let admissions=0;db.withGameOutputGuard=async()=>{admissions++;assert.fail('forged grants must be rejected before row-lock admission');};
  const [locator]=h.tokens.engine.split('.'),forged=locator+'.'+'a'.repeat(43),response=await handleStudio3DEngine(new Request(origin+'/api/studio-3d/engine',{method:'POST',headers:{Authorization:'Bearer '+forged},body:JSON.stringify({action:'heartbeat',engineId:randomUUID(),sequence:1})}),h.env);assert.equal(response.status,401);assert.equal((await response.json()).error.code,'grant_expired');assert.equal(admissions,0);
 }finally{await db.close();}
});

test('real PostgreSQL owner request rechecks producer after waiting, including an otherwise valid receipt replay',pg,async()=>{
 const h=await show(database.db),requestId=randomUUID();assert.equal((await h.host({action:'configure',enabled:true,requestId})).status,200);const client=await database.source.connect();
 await client.query('BEGIN');await client.query('SELECT id FROM bingo_games WHERE id=$1 FOR UPDATE',[h.g.id]);await client.query('SELECT owner_id FROM studio_outputs WHERE owner_id=$1 FOR UPDATE',[h.owner]);const row=await h.read();row.state.producer.generation++;
 await client.query('UPDATE studio_outputs SET revision=revision+1,document=$1 WHERE owner_id=$2',[JSON.stringify(row.state),h.owner]);let done=false;const pending=h.host({action:'configure',enabled:true,requestId}).then(r=>{done=true;return r;});try{await wait(30);assert.equal(done,false);}finally{await client.query('COMMIT');client.release();}
 const result=await pending;assert.equal(result.status,409);assert.equal(result.data.error.code,'producer_required');assert.equal((await h.read()).state.studio3d.shows[h.g.id].receipts.length,1);
});

test('real PostgreSQL engine and compositor recheck revoked grants and changed controls after lock admission',pg,async()=>{
 for(const [role,change] of [['engine','revoke'],['compositor','producer'],['engine','control'],['compositor','expiry']]){
  const h=await show(database.db);await h.ready();const before=await h.read(),client=await database.source.connect();await client.query('BEGIN');await client.query('SELECT id FROM bingo_games WHERE id=$1 FOR UPDATE',[h.g.id]);await client.query('SELECT owner_id FROM studio_outputs WHERE owner_id=$1 FOR UPDATE',[h.owner]);const state=structuredClone(before.state),game=(await h.store.game(h.g.id)).data;
  if(change==='revoke')delete state.studio3d.shows[h.g.id].grants[role];else if(change==='producer')state.producer.generation++;else if(change==='control')game.state.control.id=randomUUID();else state.studio3d.shows[h.g.id].grants[role].expiresAt=Date.now()-1;
  await client.query('UPDATE bingo_games SET revision=revision+1,document=$1 WHERE id=$2',[JSON.stringify(game),h.g.id]);await client.query('UPDATE studio_outputs SET revision=revision+1,document=$1 WHERE owner_id=$2',[JSON.stringify(state),h.owner]);let done=false;const pending=h.engine(role).then(r=>{done=true;return r;});try{await wait(30);assert.equal(done,false);}finally{await client.query('COMMIT');client.release();}
  const result=await pending;assert.equal(result.status,change==='control'?409:401,JSON.stringify(result));assert.equal((await h.read()).state.studio3d.shows[h.g.id][role].lastSequence,1,'denied requests cannot advance the peer sequence');assert.deepEqual((await h.store.game(h.g.id)).data.state.drawn,[3,12]);
 }
});

test('real PostgreSQL duplicate studio request is queued once and stale native sequence is a semantic rejection',pg,async()=>{
 const h=await show(database.db);await h.ready();const body={action:'command',type:'camera.prepare',payload:{camera:'wide'},requestId:randomUUID()},pair=await Promise.all([h.host(body),h.host(body)]);assert(pair.every(r=>r.status===200),JSON.stringify(pair));assert.equal(pair[0].data.result.commandId,pair[1].data.result.commandId);const row=await h.read();assert.equal(row.state.studio3d.shows[h.g.id].commands.length,1);const before=row.document;
 const denied=await h.engine('engine',{sequence:1});assert.equal(denied.status,409);assert.equal(denied.data.error.code,'engine_sequence');assert.equal((await h.read()).document,before);
});

test('real PostgreSQL concurrent owner, engine, compositor, publication and output heartbeats preserve authority and board',pg,async t=>{
 const h=await show(database.db);await h.ready();const otherStore=new BingoStore(database.other),latencies=[],count=16;let writing=true,gameWrites=0,outputWrites=0;
 const gameWriter=(async()=>{while(writing){await otherStore.mutate(h.g.id,{},game=>{game.state.control.until=Date.now()+120000;});gameWrites++;await wait(5);}})(),outputWriter=(async()=>{while(writing){const r=await h.output({action:'output-heartbeat',clientId:h.outputId,generation:1,seq:1,audioReady:true});assert.equal(r.status,200,JSON.stringify(r));outputWrites++;await wait(5);}})();
 const measured=async op=>{const started=performance.now(),r=await op();latencies.push(performance.now()-started);assert.equal(r.status,200,JSON.stringify(r));};
 const started=performance.now();try{await Promise.all([
  (async()=>{for(let n=0;n<count;n++)await measured(()=>h.host({action:'configure',enabled:true}));})(),
  (async()=>{for(let n=0;n<count;n++)await measured(()=>h.engine('engine'));})(),
  (async()=>{for(let n=0;n<count;n++)await measured(()=>h.engine('compositor'));})(),
  (async()=>{for(let n=0;n<count;n++)await measured(()=>h.output({action:'publish',...h.ids,gameId:h.g.id,seq:n+2,snapshot:h.state.snapshot,voice:null,routing:true,events:[]}));})(),
 ]);}finally{writing=false;await Promise.all([gameWriter,outputWriter]);}
 const elapsedMs=performance.now()-started,sorted=latencies.toSorted((a,b)=>a-b),after=await h.read(),game=(await h.store.game(h.g.id)).data;
 t.diagnostic(JSON.stringify({profile:'local-postgresql-concurrent-handler-components',measuredRequests:latencies.length,elapsedMs,p50Ms:sorted[Math.floor(sorted.length*.5)],p95Ms:sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.95))],maxMs:sorted.at(-1),gameWrites,outputWrites,remoteLatencyMeasured:false,mediaMeasured:false}));
 assert(gameWrites>0&&outputWrites>0);assert.equal(after.state.producer.generation,1);assert.equal(after.state.seq,count+1);assert.equal(after.state.studio3d.shows[h.g.id].engine.lastSequence,count+1);assert.equal(after.state.studio3d.shows[h.g.id].compositor.lastSequence,count+1);assert.deepEqual(game.state.drawn,[3,12]);assert.equal(game.state.paused,true);assert.equal(game.results.length,0);assert.equal(after.state.studio3d.shows[h.g.id].programme.source,'2d');
});
