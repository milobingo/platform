import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {createPostgresDatabase,createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {BingoError,assertDrawAvailable,makeGame,activateBlock,reserveBall,commitBall} from '../server/bingo-model.js';
import {handleOutput} from '../server/output.js';
import {officialBallBinding,officialBallKey} from '../public/official-audio.js';
import {bingoNumberText} from '../public/bingo-speech.js';
import {loadManifest} from '../scripts/deploy/database.mjs';
import {handleProgramBroadcast,PROGRAM_TRACK_NAMES} from '../server/program-broadcast.js';
import {handleVlampieV5Operations} from '../server/vlampie-v5-operations.js';
import {handleBingo} from '../server/bingo.js';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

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

async function waitForOutputRowLock(){
 for(let n=0;n<200;n++){
  const {rows}=await fixture.source.query("SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query='SELECT owner_id FROM studio_outputs WHERE owner_id = $1 FOR UPDATE'");
  if(rows.length)return;
  await wait(5);
 }
 assert.fail('the real guarded connection must be waiting for the output row');
}

async function outputUpdateDuringLockAdmission(g,operation){
 const client=await fixture.source.connect();await client.query('BEGIN');
 await client.query('UPDATE studio_outputs SET revision=revision+1 WHERE owner_id=$1',[g.ownerId]);
 const pending=operation();
 // Attach rejection handling before releasing the real PostgreSQL writer.
 const outcome=Promise.resolve(pending).then(value=>({value}),error=>({error}));
 try{await waitForOutputRowLock();}finally{await client.query('COMMIT');client.release();}
 const result=await outcome;if(result.error)throw result.error;return result.value;
}

test('default SERIALIZABLE retains its snapshot conflict; explicit locked state reads the newest output after the same wait',pg,async()=>{
 const {db}=fixture,{store,g}=await show();let calls=0;
 await assert.rejects(outputUpdateDuringLockAdmission(g,()=>db.withGameOutputGuard(g.id,()=>{calls++;})),e=>e.code==='40001');
 assert.equal(calls,0,'default scope has not been silently weakened');
 const result=await outputUpdateDuringLockAdmission(g,()=>db.withGameOutputGuard(g.id,async()=>{
  calls++;assert.equal((await db.prepare("SELECT current_setting('transaction_isolation') AS isolation").first()).isolation,'read committed');
  return db.prepare('SELECT revision FROM studio_outputs WHERE owner_id=?').bind(g.ownerId).first();
 },{lockedState:true}));
 assert.equal(result.revision,2);assert.equal(calls,1);assert.equal((await store.game(g.id)).data.counter,0);
});

test('every guarded game commit survives an actual heartbeat committed after its game lock and before its output lock',pg,async()=>{
 const {db}=fixture,{store,g,guard}=await show(),original=db.withGameOutputGuard.bind(db);let admissions=0,callbacks=0;
 db.withGameOutputGuard=(id,fn,options)=>{assert.equal(id,g.id);assert.equal(options.lockedState,true);admissions++;return outputUpdateDuringLockAdmission(g,()=>original(id,fn,options));};
 try{for(let n=0;n<20;n++)await store.mutate(g.id,{requestId:'forced-admission-'+n,lockedOutputState:true,outputGuard:guard},game=>{callbacks++;game.counter++;});}
 finally{db.withGameOutputGuard=original;}
 assert.equal(admissions,20);assert.equal(callbacks,20);assert.equal((await store.game(g.id)).data.counter,20);
});

test('the real private V5 reserve handler explicitly selects fresh locked output state',pg,async()=>{
 const {db}=fixture,store=new BingoStore(db),owner=randomUUID(),clientId=randomUUID(),instanceId=randomUUID(),origin='https://milo-staging.dgwebservices.nl',g=makeGame({title:'Besloten trekguardproef',brandId:'vlampie',date:'2027-12-16T18:00:00Z'},owner,origin),marker=randomUUID();
 g.testOnly=true;g.technicalFixture={tag:'vlampie-v5-rehearsal-v1',broadcastTag:'vlampie-v5-private-broadcast-v1',hidden:true,gameId:g.id,ownerId:owner,marker};g.vlampieV5={version:1,rehearsal:true,profile:'duindorp-v22',gameId:g.id,ownerId:owner};g.rehearsalAccounts=[];g.status='running';activateBlock(g,g.plan.blocks.findIndex(b=>b.type==='round'),0,Date.now()-40000);g.state.control={id:clientId,until:Date.now()+120000};await store.create(g);
 const state={producer:{id:clientId,instanceId,generation:1,gameId:g.id,until:Date.now()+120000},studio3d:{version:1,shows:{[g.id]:{programme:{source:'2d'}}}}};await db.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,0,?)').bind(owner,JSON.stringify(state)).run();
 const env={DB:db,APP_URL:origin,AUTH_IDENTITY:{user:owner,admin:true},VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:owner,gameId:g.id,profile:'duindorp-v22',marker,expiresAt:Date.now()+120000})},original=db.withGameOutputGuard.bind(db);let admissions=0;
 db.withGameOutputGuard=(id,fn,options)=>{assert.equal(id,g.id);assert.equal(options.lockedState,true);admissions++;return outputUpdateDuringLockAdmission(g,()=>original(id,fn,options));};
 try{const response=await handleBingo(new Request(origin+'/api/bingo/games/'+g.id+'/reserve',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify({regieId:clientId,requestId:randomUUID()})}),env);assert.equal(response.status,200,JSON.stringify(await response.json()));}
 finally{db.withGameOutputGuard=original;}
 assert.equal(admissions,1);const saved=(await store.game(g.id)).data;assert(saved.state.pending?.token);assert.equal(saved.state.drawn.length,0);
});

test('locked-state opt-in rejects a missing row, null guard, retargeting and side-table mutations without a partial commit',pg,async()=>{
 const {db}=fixture,{store,g,guard}=await show();
 const absent=randomUUID();await assert.rejects(db.withGameOutputGuard(absent,()=>assert.fail('unlocked missing game'),{lockedState:true}),e=>e.code==='output_guard');
 const other={...g,id:randomUUID(),ownerId:randomUUID()};await store.create(other);
 await assert.rejects(db.withGameOutputGuard(other.id,()=>assert.fail('unlocked missing output'),{lockedState:true}),e=>e.code==='output_guard');
 await assert.rejects(store.mutate(g.id,{lockedOutputState:true,outputGuard:async()=>null},()=>assert.fail('null guard cannot enter callback')),e=>e.code==='output_guard');
 for(const options of [{accountId:randomUUID()},{receiptClaim:()=>assert.fail('receipt side read')}])await assert.rejects(store.mutate(g.id,{lockedOutputState:true,outputGuard:guard,...options},()=>assert.fail('side read callback')),e=>e.code==='output_guard');
 for(const change of [game=>{game.ownerId=randomUUID();},game=>{game.id=randomUUID();},game=>{game.books.push({code:'ABCDEF'});},game=>{game.orders=[{id:randomUUID(),number:'MF-ABC123'}];},game=>{game.orders=[{id:randomUUID()}];}])await assert.rejects(store.mutate(g.id,{lockedOutputState:true,outputGuard:guard},change),e=>e.code==='output_guard');
 let guards=0;await assert.rejects(store.mutate(g.id,{lockedOutputState:true,outputGuard:async game=>++guards===1?guard(game):null},game=>{game.counter++;}),e=>e.code==='output_guard');
 assert.equal((await store.game(g.id)).data.counter,0);assert.equal((await store.game(g.id)).revision,1);
 assert.equal((await db.prepare('SELECT COUNT(*) AS count FROM bingo_families').first()).count,0);
});

test('default guards, chat predicates and unrelated batches retain SERIALIZABLE isolation',pg,async()=>{
 const {db}=fixture,{store,g,guard}=await show(),isolation=async()=>(await db.prepare("SELECT current_setting('transaction_isolation') AS isolation").first()).isolation;
 assert.equal(await db.withGameOutputGuard(g.id,isolation),'serializable');
 assert.equal((await db.batch([db.prepare("SELECT current_setting('transaction_isolation') AS isolation")]))[0].results[0].isolation,'serializable');
 let observed;
 await assert.rejects(store.mutate(g.id,{lockedOutputState:true,outputGuard:guard,chatGuard:{gameId:g.id,id:randomUUID(),body:'approved'},authorize:async()=>{observed=await isolation();}},()=>assert.fail('missing chat cannot execute')),e=>e.code==='chat_changed');
 assert.equal(observed,'serializable');assert.equal((await store.game(g.id)).data.counter,0);
});

test('ordinary nullable output guards keep the original family and missing-output SERIALIZABLE path',pg,async()=>{
 const {db}=fixture,store=new BingoStore(db),g={id:randomUUID(),ownerId:randomUUID(),books:[],ops:[],state:{},counter:0};await store.create(g);
 const accountId=randomUUID();let guards=0;
 await store.mutate(g.id,{accountId,outputGuard:async()=>{guards++;assert.equal((await db.prepare("SELECT current_setting('transaction_isolation') AS isolation").first()).isolation,'serializable');return null;}},(game,family)=>{game.counter++;family.profiles.push({id:randomUUID(),name:'Fictieve gezinscontrole'});});
 assert.equal(guards,2);assert.equal((await store.game(g.id)).data.counter,1);assert.equal((await store.family(accountId)).data.profiles.length,1);
 assert.equal(await db.prepare('SELECT owner_id FROM studio_outputs WHERE owner_id=?').bind(g.ownerId).first(),null);
});

test('real PostgreSQL ordinary Milo WHIP/HLS control works before any output row exists',pg,async t=>{
 const {db}=fixture,store=new BingoStore(db),owner=randomUUID(),origin='https://broadcast.example.test',g=makeGame({title:'Gewone Milo-proef',brandId:'milo',date:'2027-12-16T18:00:00Z'},owner,origin);await store.create(g);
 const root=await mkdtemp(join(tmpdir(),'milo-guard-hls-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const env={DB:db,AUTH_IDENTITY:{user:owner,admin:true},PROGRAM_BROADCAST_CONFIGURATION:{version:1,enabled:true,url:'wss://media.example.test',apiKey:'LOCAL_FIXTURE_API_KEY',apiSecret:'local-only-fictitious-programme-secret-123456',hls:{root,egressRoot:'/out',signingSecret:'01'.repeat(32),tokenSeconds:14400}}},methods=[];
 const fetcher=async(url)=>{const method=url.split('/').at(-1);methods.push(method);if(method==='ListIngress'||method==='ListEgress')return Response.json({items:[]});if(method==='CreateIngress')return Response.json({ingress_id:'IN_local_fixture',url:'https://ingress.example.test/whip',stream_key:'fictitious-local-fixture'});if(method==='ListParticipants')return Response.json({participants:[{identity:'programme-'+g.id,tracks:[{sid:'TR_video',type:'VIDEO',name:PROGRAM_TRACK_NAMES.video},{sid:'TR_audio',type:'AUDIO',name:PROGRAM_TRACK_NAMES.audio}]}]});if(method==='StartEgress')return Response.json({egress_id:'EG_local_fixture',status:'EGRESS_ACTIVE'});return Response.json({});};
 for(const action of ['prepare','start-hls']){const response=await handleProgramBroadcast(new Request(origin+'/api/broadcast/'+g.id+'/control',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Milo-Broadcast':'1'},body:JSON.stringify({action,requestId:randomUUID()})}),env,fetcher);assert.equal(response.status,200,JSON.stringify(await response.json()));}
 assert(methods.includes('CreateIngress'));assert(methods.includes('StartEgress'));const saved=(await store.game(g.id)).data;assert.equal(saved.programBroadcast.enabled,true);assert.equal(saved.programBroadcast.egressId,'EG_local_fixture');assert.deepEqual(saved.state,g.state);
 assert.equal(await db.prepare('SELECT owner_id FROM studio_outputs WHERE owner_id=?').bind(owner).first(),null);
});

// These private-broadcast controls mutate only their game/output rows. The
// ordinary Milo test above intentionally has no output row and no opt-in.
async function privateBroadcastShow(t){
 const {db}=fixture,store=new BingoStore(db),owner=randomUUID(),clientId=randomUUID(),instanceId=randomUUID(),outputId=randomUUID(),origin='https://milo-staging.dgwebservices.nl',marker=randomUUID(),g=makeGame({title:'Besloten lokale uitzendcontrole',brandId:'vlampie',date:'2027-12-16T18:00:00Z'},owner,origin),now=Date.now();
 g.testOnly=true;g.technicalFixture={tag:'vlampie-v5-rehearsal-v1',broadcastTag:'vlampie-v5-private-broadcast-v1',hidden:true,gameId:g.id,ownerId:owner,marker};g.vlampieV5={version:1,rehearsal:true,profile:'duindorp-v22',gameId:g.id,ownerId:owner};g.rehearsalAccounts=[];g.status='running';activateBlock(g,g.plan.blocks.findIndex(b=>b.type==='round'),0,now-40000);g.state.paused=true;g.state.control={id:clientId,until:now+120000};await store.create(g);
 const output={generation:1,seq:1,publishedAt:now,producer:{id:clientId,instanceId,generation:1,gameId:g.id,until:now+120000},output:{id:outputId,until:now+120000,generation:1,seq:1,audioReady:true},snapshot:{gameId:g.id},routing:true,events:[]};await db.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,0,?)').bind(owner,JSON.stringify(output)).run();
 const root=await mkdtemp(join(tmpdir(),'private-broadcast-pg-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const env={DB:db,APP_URL:origin,AUTH_IDENTITY:{user:owner,admin:true},VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:owner,gameId:g.id,profile:'duindorp-v22',marker,expiresAt:now+120000}),PROGRAM_BROADCAST_CONFIGURATION:{version:1,enabled:true,url:'wss://isolated-media.example.invalid',apiKey:'LOCAL_BROADCAST_FIXTURE_KEY',apiSecret:'local-only-private-broadcast-fixture-secret-123456',hls:{root,egressRoot:'/out',signingSecret:'02'.repeat(32),tokenSeconds:300}}},methods=[],ingresses=[],egresses=[];let onProvider=async()=>{};
 const fetcher=async(url,options)=>{const method=url.split('/').at(-1),body=JSON.parse(options.body);methods.push(method);let value={};if(method==='ListIngress')value={items:ingresses};if(method==='CreateIngress'){value={ingress_id:'IN_private_local',url:'https://ingress.example.invalid/whip',stream_key:'fictitious-local-only-key',...body};ingresses.push(value);}if(method==='ListParticipants')value={participants:[{identity:'programme-'+g.id,tracks:[{sid:'TR_PRIVATE_LOCAL_VIDEO',type:'VIDEO',name:PROGRAM_TRACK_NAMES.video},{sid:'TR_PRIVATE_LOCAL_AUDIO',type:'AUDIO',name:PROGRAM_TRACK_NAMES.audio}]}]};if(method==='ListEgress')value={items:egresses.filter(e=>e.status==='EGRESS_ACTIVE')};if(method==='StartEgress'){value={egress_id:'EG_private_local_'+egresses.length,status:'EGRESS_ACTIVE',room_name:body.room_name,egress:body};egresses.push(value);}if(method==='StopEgress'){const entry=egresses.find(e=>e.egress_id===body.egress_id);if(entry)entry.status='EGRESS_COMPLETE';}await onProvider(method);return Response.json(value);};
 const control=async(action,extra={})=>{const response=await handleProgramBroadcast(new Request(origin+'/api/broadcast/'+g.id+'/control',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Milo-Broadcast':'1'},body:JSON.stringify({action,requestId:randomUUID(),clientId,instanceId,generation:1,...extra})}),env,fetcher);return{status:response.status,data:await response.json()};};
 return{g,store,owner,clientId,instanceId,outputId,origin,env,output,methods,egresses,control,setProvider:fn=>onProvider=fn};
}

test('real PostgreSQL private broadcast claim/save/revoke survive fresh output admission and concurrent ordinary heartbeats',pg,async t=>{
 const {db,other}=fixture,h=await privateBroadcastShow(t),otherStore=new BingoStore(other),original=db.withGameOutputGuard.bind(db),before=(await h.store.game(h.g.id)).data;let admissions=0,running=true,gameHeartbeats=0,outputHeartbeats=0;
 db.withGameOutputGuard=(id,fn,options)=>{assert.equal(id,h.g.id);assert.equal(options.lockedState,true);admissions++;return outputUpdateDuringLockAdmission(h.g,()=>original(id,fn,options));};
 const gameWriter=(async()=>{while(running){await otherStore.mutate(h.g.id,{},game=>{game.state.control.until=Date.now()+120000;});gameHeartbeats++;await wait(5);}})();
 const obsWriter=(async()=>{while(running){const response=await handleOutput(new Request(h.origin+'/api/output',{method:'POST',headers:{Origin:h.origin,'Content-Type':'application/json','X-Vlampie-Output':'1'},body:JSON.stringify({action:'output-heartbeat',clientId:h.outputId,generation:1,seq:1,audioReady:true})}),{...h.env,DB:other});assert.equal(response.status,200,JSON.stringify(await response.json()));outputHeartbeats++;await wait(5);}})();
 try{
  for(const action of ['prepare','start-hls','stop-hls']){const result=await h.control(action);assert.equal(result.status,200,JSON.stringify(result.data));}
  const receiverId=randomUUID();await otherStore.mutate(h.g.id,{},game=>{game.programBroadcast.receivers=[{id:receiverId,accountId:h.owner,expiresAt:Date.now()+60000}];});const revoke=await h.control('revoke-receiver',{receiverId});assert.equal(revoke.status,200,JSON.stringify(revoke.data));assert.equal(revoke.data.revoked,true);
  assert.equal((await h.control('stop')).status,200);
 }finally{db.withGameOutputGuard=original;running=false;await Promise.all([gameWriter,obsWriter]);}
 assert.equal(admissions,10,'claim/save, HLS namespace reserve and receiver revoke each admit fresh locked rows once');assert(gameHeartbeats>0);assert(outputHeartbeats>0);assert.equal(h.methods.filter(m=>m==='CreateIngress').length,1);assert.equal(h.methods.filter(m=>m==='StartEgress').length,1);assert.equal(h.methods.filter(m=>m==='StopEgress').length,1);
 const after=(await h.store.game(h.g.id)).data;for(const key of ['books','plan','settings','orders','results'])assert.deepEqual(after[key],before[key],key);const normalize=state=>{const copy=structuredClone(state);delete copy.control.until;return copy;};assert.deepEqual(normalize(after.state),normalize(before.state));assert.equal(after.programBroadcast.status,'stopped');assert(after.programBroadcast.receivers[0].revokedAt>0);t.diagnostic(JSON.stringify({profile:'local-private-broadcast-locked-admission',admissions,gameHeartbeats,outputHeartbeats,ingressCreations:h.methods.filter(m=>m==='CreateIngress').length,egressCreations:h.methods.filter(m=>m==='StartEgress').length,stagingTest:false,networkMediaTest:false}));
});

test('real PostgreSQL private broadcast rechecks changed producer/control/fixture after waiting and before any provider action',pg,async t=>{
 for(const change of ['generation','instance','bound-game','control-expiry','cancelled','fixture-revoked']){
  const h=await privateBroadcastShow(t),client=await fixture.source.connect(),game=(await h.store.game(h.g.id)).data,output=structuredClone(h.output);await client.query('BEGIN');await client.query('SELECT id FROM bingo_games WHERE id=$1 FOR UPDATE',[h.g.id]);await client.query('SELECT owner_id FROM studio_outputs WHERE owner_id=$1 FOR UPDATE',[h.owner]);
  if(change==='generation')output.producer.generation=2;else if(change==='instance')output.producer.instanceId=randomUUID();else if(change==='bound-game')output.producer.gameId=randomUUID();else if(change==='control-expiry')game.state.control.until=Date.now()-1;else if(change==='cancelled')game.cancelledAt=Date.now();else game.technicalFixture.hidden=false;
  await client.query('UPDATE bingo_games SET revision=revision+1,document=$1 WHERE id=$2',[JSON.stringify(game),h.g.id]);await client.query('UPDATE studio_outputs SET revision=revision+1,document=$1 WHERE owner_id=$2',[JSON.stringify(output),h.owner]);let done=false;const pending=h.control('prepare').then(v=>{done=true;return v;});try{await wait(30);assert.equal(done,false);}finally{await client.query('COMMIT');client.release();}const result=await pending;assert([404,409].includes(result.status),change+JSON.stringify(result));assert.equal(h.methods.length,0,change+' cannot call provider with stale authority');assert.equal((await h.store.game(h.g.id)).data.programBroadcast,undefined);
 }
});

test('real PostgreSQL private broadcast cannot acknowledge provider completion after authority changes, or revoke with expired control',pg,async t=>{
 const {other}=fixture,h=await privateBroadcastShow(t);assert.equal((await h.control('prepare')).status,200);h.setProvider(async method=>{if(method==='StartEgress'){const output=structuredClone(h.output);output.producer.generation=2;await other.prepare('UPDATE studio_outputs SET revision=revision+1,document=? WHERE owner_id=?').bind(JSON.stringify(output),h.owner).run();}});
 const start=await h.control('start-hls');assert.equal(start.status,409);assert.equal(start.data.error.code,'broadcast_producer');assert.equal(h.egresses.length,1);const after=(await h.store.game(h.g.id)).data;assert(after.programBroadcast.control);assert.equal(after.programBroadcast.egressId,null);assert.equal(after.results.length,0);
 const clean=await privateBroadcastShow(t);assert.equal((await clean.control('prepare')).status,200);const receiverId=randomUUID();await new BingoStore(other).mutate(clean.g.id,{},game=>{game.programBroadcast.receivers=[{id:receiverId,accountId:clean.owner,expiresAt:Date.now()+60000}];});
 const original=fixture.db.withGameOutputGuard.bind(fixture.db);fixture.db.withGameOutputGuard=async(...args)=>{await new BingoStore(other).mutate(clean.g.id,{},game=>{game.state.control.until=Date.now()-1;});return original(...args);};try{const result=await clean.control('revoke-receiver',{receiverId});assert.equal(result.status,409);assert.equal(result.data.error.code,'broadcast_producer');}finally{fixture.db.withGameOutputGuard=original;}
 assert.equal((await clean.store.game(clean.g.id)).data.programBroadcast.receivers[0].revokedAt,undefined);
});

test('real PostgreSQL draft Vlampie operations retain their legal null guard without an output row',pg,async()=>{
 const {db}=fixture,store=new BingoStore(db),owner=randomUUID(),origin='https://milo-staging.dgwebservices.nl',g=makeGame({title:'Besloten conceptcontrole',brandId:'vlampie',date:'2027-12-16T18:00:00Z'},owner,origin);
 g.testOnly=true;g.technicalFixture={tag:'vlampie-v5-rehearsal-v1',hidden:true,gameId:g.id,ownerId:owner,marker:randomUUID()};g.vlampieV5={version:1,rehearsal:true,profile:'duindorp-v22',gameId:g.id,ownerId:owner};g.rehearsalAccounts=[];await store.create(g);
 const env={DB:db,APP_URL:origin,AUTH_IDENTITY:{user:owner,admin:true},VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:owner,gameId:g.id,profile:'duindorp-v22'})},url=origin+'/api/vlampie-v5/operations?game='+g.id,first=await handleVlampieV5Operations(new Request(url),env),view=await first.json();assert.equal(first.status,200);
 const response=await handleVlampieV5Operations(new Request(url,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-V5':'1'},body:JSON.stringify({action:'review',itemId:'camera',status:'open',note:'Fysieke controle blijft open.',requestId:randomUUID(),expectedRevision:view.revision,sourceKey:view.sourceKey})}),env);assert.equal(response.status,200,JSON.stringify(await response.json()));
 const saved=(await store.game(g.id)).data;assert.equal(saved.status,'draft');assert.equal(saved.v5Operations.reviews.camera.status,'open');assert.deepEqual(saved.state,g.state);assert.equal(await db.prepare('SELECT owner_id FROM studio_outputs WHERE owner_id=?').bind(owner).first(),null);
});

test('SQLite and adapters without a guarded-transaction hook retain the existing path',async()=>{
 const db=createSqliteDatabase(':memory:');try{db.withGameOutputGuard=()=>assert.fail('SQLite must not use a PostgreSQL hook');const store=new BingoStore(db),g={id:randomUUID(),ownerId:'host',books:[],ops:[],state:{},counter:0};await store.create(g);await store.mutate(g.id,{lockedOutputState:true,outputGuard:async()=>null},game=>{game.counter++;});assert.equal((await store.game(g.id)).data.counter,1);}finally{await db.close();}
});

test('real PostgreSQL guard, callback, final CAS and batch share one connection; another outputwriter waits',pg,async()=>{
 const {db,other}=fixture,{store,g,guard}=await show(),entered=deferred(),release=deferred(),pids=[];let calls=0,writerDone=false;
 const options={requestId:'same-request',binding:'same-input',lockedOutputState:true,outputGuard:async game=>{pids.push((await db.prepare('SELECT pg_backend_pid() AS pid').first()).pid);return guard(game);}};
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
 try{for(let n=0;n<20;n++)await store.mutate(g.id,{requestId:'continuous-'+n,lockedOutputState:true,outputGuard:guard},async game=>{callbacks++;await wait(3);game.counter++;});}
 finally{writing=false;await writer;}
 assert(writes>0);assert.equal((await store.game(g.id)).data.counter,20);assert(callbacks>=20);
});

test('takeover/revoke committed while a guard waits is reauthorized before callback and replay',pg,async()=>{
 for(const change of [s=>{s.producer.generation=2;},s=>{s.revoked=true;},s=>{s.source='2d';}]){
  const {source}=fixture,{store,g,guard,output}=await show();await store.mutate(g.id,{requestId:'old-completed'},game=>{game.counter++;});
  const client=await source.connect();await client.query('BEGIN');change(output);await client.query('UPDATE studio_outputs SET revision=revision+1,document=$1 WHERE owner_id=$2',[JSON.stringify(output),g.ownerId]);
  let callbacks=0,replays=0;const denied=assert.rejects(store.mutate(g.id,{requestId:'old-completed',lockedOutputState:true,outputGuard:guard,durableReplay:()=>{replays++;return {result:'private-replay'};}},()=>{callbacks++;}),e=>e.code==='output_changed');
  try{await wait(40);assert.equal(callbacks,0);assert.equal(replays,0);}finally{await client.query('COMMIT');client.release();}
  await denied;assert.equal(callbacks,0);assert.equal(replays,0);assert.equal((await store.game(g.id)).data.counter,1);
 }
});

test('server time and call hold are refreshed after waiting for the actual game row',pg,async()=>{
 const {source}=fixture,{store,g,guard}=await show(),client=await source.connect();await client.query('BEGIN');
 const doc={...(await store.game(g.id)).data,state:{drawHold:{id:'active-call'}}};await client.query('UPDATE bingo_games SET revision=revision+1,document=$1 WHERE id=$2',[JSON.stringify(doc),g.id]);
 let at=0;const blocked=assert.rejects(store.mutate(g.id,{lockedOutputState:true,outputGuard:guard},(game,_family,now)=>{at=now;assertDrawAvailable(game);game.counter++;}),e=>e.code==='call_draw_hold');
 await wait(50);const releasedAt=Date.now();await client.query('COMMIT');client.release();await blocked;assert(at>=releasedAt);assert.equal((await store.game(g.id)).data.counter,0);
});

test('lease expiry during the guarded callback still rejects the final mutation and rolls back',pg,async()=>{
 const {db}=fixture,{store,g,guard,output}=await show();output.producer.until=Date.now()+80;
 await db.prepare('UPDATE studio_outputs SET document=? WHERE owner_id=?').bind(JSON.stringify(output),g.ownerId).run();
 await assert.rejects(store.mutate(g.id,{requestId:'expired-callback',lockedOutputState:true,outputGuard:guard},async game=>{await wait(100);game.counter++;}),e=>e.code==='output_changed');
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
  try{await store.mutate(g.id,{requestId:'serialization-stable',binding:'same',authorize:()=>{authorizations++;},lockedOutputState:true,outputGuard:guard},game=>{calls++;game.counter++;});}
  finally{db.batch=original;}
  const saved=await store.game(g.id);assert.equal(calls,2);assert.equal(authorizations,2);assert.equal(saved.data.counter,1);assert.equal(saved.data.ops.filter(x=>x==='serialization-stable').length,1);
 }
});

test('nested guard refuses promptly; local FIFO can wrap a guard; detached work cannot reuse a committed client',pg,async()=>{
 const {db,other}=fixture,{store,g,guard}=await show();
 await assert.rejects(db.withGameOutputGuard(g.id,()=>db.withGameOutputGuard(g.id,()=>assert.fail('nested callback'))),TypeError);
 await assert.rejects(db.withGameOutputGuard(g.id,()=>other.withGameOutputGuard(g.id,()=>assert.fail('cross-adapter nested callback'))),TypeError);
 await store.mutate(g.id,{serializeLocal:true,lockedOutputState:true,outputGuard:guard},game=>{game.counter++;});
 const gate=deferred();let detached;
 await db.withGameOutputGuard(g.id,async()=>{detached=gate.promise.then(()=>db.prepare('SELECT 1').first());});
 const rejected=assert.rejects(detached,/afgesloten uitvoertransactie/);gate.resolve();await rejected;assert.equal((await store.game(g.id)).data.counter,1);
});

test('guarded serialization retries retain the original total budget of eight and no callback effect',pg,async()=>{
 const {db}=fixture,{store,g,guard}=await show(),original=db.withGameOutputGuard.bind(db);let attempts=0;
 db.withGameOutputGuard=async()=>{attempts++;throw Object.assign(Error('injected repeated serialization'),{code:'40001'});};
 try{await assert.rejects(store.mutate(g.id,{lockedOutputState:true,outputGuard:guard},()=>assert.fail('no callback after failed lock acquisition')),e=>e.code==='conflict');}
 finally{db.withGameOutputGuard=original;}
 assert.equal(attempts,8);assert.equal((await store.game(g.id)).data.counter,0);
});

test('a publication batch in game-then-output order completes or safely loses CAS without a deadlock',pg,async()=>{
 const {db,other}=fixture,{store,g,guard,output}=await show(),entered=deferred(),release=deferred();
 const before=await store.game(g.id),out=await db.prepare('SELECT revision FROM studio_outputs WHERE owner_id=?').bind(g.ownerId).first();
 const mutation=store.mutate(g.id,{lockedOutputState:true,outputGuard:guard},async game=>{entered.resolve();await release.promise;game.counter++;});await entered.promise;
 const writing=other.batch([other.prepare('UPDATE bingo_games SET revision=revision WHERE id=? AND revision=? RETURNING revision').bind(g.id,before.revision),other.prepare('UPDATE studio_outputs SET revision=?,document=? WHERE owner_id=? AND revision=? RETURNING revision').bind(out.revision+1,JSON.stringify(output),g.ownerId,out.revision)]);
 await wait(20);release.resolve();await mutation;const result=await writing;assert.equal(result[0].results.length,0);assert.equal((await store.game(g.id)).data.counter,1);
});

// Real public output handler, ordinary fictitious show and disposable localPG.
// These tests authorize no network media or provider operation.
async function publicationShow(){
 const {db}=fixture,owner=randomUUID(),clientId=randomUUID(),instanceId=randomUUID(),outputId=randomUUID(),origin='https://publication.example',store=new BingoStore(db),g=makeGame({title:'Fictieve publicatieproef',brandId:'milo',date:'2027-12-16T18:00:00Z'},owner,origin),now=Date.now();
 g.status='running';activateBlock(g,g.plan.blocks.findIndex(b=>b.type==='round'),0,now-40000);const pending=reserveBall(g,now-20000);commitBall(g,pending.token,now-20000);g.state.control={id:clientId,until:now+120000};const ball=officialBallBinding(g);g.audioCues={[officialBallKey(ball)]:{at:now,commitId:ball.commitId}};await store.create(g);
 const state={generation:1,seq:1,publishedAt:now,producer:{id:clientId,instanceId,generation:1,gameId:g.id,until:now+120000},output:{id:outputId,until:now+120000,generation:1,seq:1,audioReady:true},snapshot:{gameId:g.id,production:'milo',officialBall:ball,lastNumber:ball.number,drawn:[...g.state.drawn]},voice:{id:randomUUID(),phase:'play',preparedOnly:true,officialBall:ball,text:bingoNumberText(ball.number),clip:'a'.repeat(64)},routing:true,events:[]};await db.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,0,?)').bind(owner,JSON.stringify(state)).run();
 const env={DB:db,AUTH_IDENTITY:{user:owner,admin:true}},request=body=>new Request(origin+'/api/output',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Output':'1'},body:JSON.stringify(body)}),publish=(seq=2,extra={})=>({action:'publish',clientId,instanceId,generation:1,gameId:g.id,seq,snapshot:state.snapshot,voice:state.voice,routing:true,events:[],...extra}),start=()=>({action:'output-audio-start',clientId:outputId,voiceId:state.voice.id,commitId:ball.commitId}),invoke=async body=>{const response=await handleOutput(request(body),env);return{status:response.status,data:await response.json()};},readOutput=async()=>JSON.parse((await db.prepare('SELECT document FROM studio_outputs WHERE owner_id=?').bind(owner).first()).document);
 return{g,state,store,env,owner,clientId,instanceId,outputId,origin,publish,start,invoke,readOutput};
}

test('real PostgreSQL publication locks before rereading authority; benign game heartbeats cannot exhaust the six CAS attempts',pg,async()=>{
 const {db,other}=fixture,h=await publicationShow(),otherStore=new BingoStore(other),execute=db.execute,waiting=[];let injected=0,writerCompleted=0,gameDocumentReads=0;
 db.execute=async(sql,args,client)=>{const value=await execute(sql,args,client);if(/^SELECT owner_id,(?:revision,)?document FROM bingo_games WHERE id = \?$/.test(sql)&&args[0]===h.g.id)gameDocumentReads++;if(sql==='SELECT owner_id,revision,document FROM bingo_games WHERE id = ?'&&args[0]===h.g.id){injected++;const writer=otherStore.mutate(h.g.id,{},game=>{game.state.control.until=Date.now()+120000;game.participation=[{id:'fictitious-presence',callPresenceAt:Date.now()}];}).then(()=>writerCompleted++);waiting.push(writer);await wait(15);assert.equal(writerCompleted,0,'game heartbeat waits behind the real game lock, rather than invalidating a read revision');}return value;};
 try{const response=await h.invoke(h.publish());assert.equal(response.status,200,JSON.stringify(response.data));assert.equal(response.data.state.seq,2);assert.equal(response.data.state.producer.generation,1);}finally{db.execute=execute;await Promise.all(waiting);}
 assert.equal(injected,1);assert.equal(gameDocumentReads,1,'one fresh locked game document serves all publish checks and projections');assert.equal(writerCompleted,1);assert.deepEqual((await h.store.game(h.g.id)).data.state.drawn,h.g.state.drawn);
});

test('real PostgreSQL continuous healthy game/output heartbeats do not starve sequential programme publications',pg,async()=>{
 const h=await publicationShow(),otherStore=new BingoStore(fixture.other);let writing=true,writes=0,heartbeats=0;
 const gameWriter=(async()=>{while(writing){await otherStore.mutate(h.g.id,{},g=>{g.state.control.until=Date.now()+120000;});writes++;await wait(5);}})(),outputWriter=(async()=>{while(writing){const r=await h.invoke({action:'output-heartbeat',clientId:h.outputId,generation:1,seq:1,audioReady:true});if(r.status===200)heartbeats++;await wait(5);}})();
 try{for(let seq=2;seq<=16;seq++){const response=await h.invoke(h.publish(seq));assert.equal(response.status,200,JSON.stringify(response.data));assert.equal(response.data.state.seq,seq);}}
 finally{writing=false;await Promise.all([gameWriter,outputWriter]);}
 assert(writes>0);assert(heartbeats>0);assert.equal((await h.readOutput()).seq,16);assert.equal((await h.store.game(h.g.id)).data.results.length,0);
});

test('real PostgreSQL mixed direct writers, OBS heartbeats, guarded game commits, programme packets and audio START all make progress',pg,async t=>{
 const {db,other}=fixture,h=await publicationShow(),startedAt=Date.now(),samples={gameCommit:[],publication:[],audioStart:[]};let writing=true,gameWrites=0,outputWrites=0,heartbeats=0,callbacks=0;
 const measured=async(key,fn)=>{const start=performance.now();try{return await fn();}finally{samples[key].push(performance.now()-start);}};
 const gameWriter=(async()=>{while(writing){await other.prepare('UPDATE bingo_games SET revision=revision+1 WHERE id=? RETURNING revision').bind(h.g.id).first();gameWrites++;await wait(2);}})();
 const outputWriter=(async()=>{while(writing){await other.prepare('UPDATE studio_outputs SET revision=revision+1 WHERE owner_id=? RETURNING revision').bind(h.owner).first();outputWrites++;await wait(1);}})();
 const outputHeartbeat=(async()=>{while(writing){const r=await h.invoke({action:'output-heartbeat',clientId:h.outputId,generation:1,seq:1,audioReady:true});if(r.status===200)heartbeats++;else assert.equal(r.status,409);await wait(2);}})();
 const guard=async game=>{const row=await db.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id=?').bind(game.ownerId).first(),s=JSON.parse(row.document);assert.equal(s.producer.generation,1);assert.equal(s.producer.id,h.clientId);assert(s.producer.until>Date.now());return{ownerId:game.ownerId,revision:row.revision};};
 let starts;
 try{
  await Promise.all([
   (async()=>{for(let n=0;n<40;n++)await measured('gameCommit',()=>h.store.mutate(h.g.id,{requestId:'mixed-game-'+n,lockedOutputState:true,outputGuard:guard},async game=>{callbacks++;await wait(2);game.mixed=(game.mixed||0)+1;}));})(),
   (async()=>{for(let seq=2;seq<=41;seq++){const response=await measured('publication',()=>h.invoke(h.publish(seq)));assert.equal(response.status,200,JSON.stringify(response.data));assert.equal(response.data.state.seq,seq);}})(),
   (async()=>{starts=await Promise.all([measured('audioStart',()=>h.invoke(h.start())),measured('audioStart',()=>h.invoke(h.start()))]);})(),
  ]);
 }finally{writing=false;await Promise.all([gameWriter,outputWriter,outputHeartbeat]);}
 assert(gameWrites>0);assert(outputWrites>0);assert(heartbeats>0);assert.equal(callbacks,40);assert.equal((await h.store.game(h.g.id)).data.mixed,40);assert.equal((await h.readOutput()).seq,41);
 assert(starts.every(r=>r.status===200));assert.equal(starts.filter(r=>r.data.audioStart.allowed).length,1);assert.equal(Object.keys((await h.readOutput()).officialAudioStarted).length,1);
 const durations=Object.fromEntries(Object.entries(samples).map(([key,values])=>{const sorted=[...values].sort((a,b)=>a-b),p=q=>Number(sorted[Math.ceil(sorted.length*q)-1].toFixed(3));return[key,{count:values.length,p50Ms:p(.5),p95Ms:p(.95),maximumMs:p(1)}];}));
 t.diagnostic(JSON.stringify({version:1,profile:'local-fictitious-postgresql-mixed-output',startedAt,finishedAt:Date.now(),gameWrites,outputWrites,heartbeats,durations,networkMediaTest:false,stagingTest:false}));
});

test('real PostgreSQL two official audio starts are reauthorized and record exactly one durable permission',pg,async()=>{
 const h=await publicationShow(),responses=await Promise.all([h.invoke(h.start()),h.invoke(h.start())]);assert(responses.every(r=>r.status===200));assert.equal(responses.filter(r=>r.data.audioStart.allowed).length,1);const output=await h.readOutput();assert.equal(Object.keys(output.officialAudioStarted).length,1);assert.equal(Object.values(output.officialAudioStarted)[0].voiceId,h.state.voice.id);
});

test('real PostgreSQL publication rechecks takeover, controller expiry and cancellation after waiting, without overwriting the changed state',pg,async()=>{
 for(const change of ['producer-generation','producer-instance','controller','controller-expiry','cancelled']){
  const h=await publicationShow(),client=await fixture.source.connect();await client.query('BEGIN');await client.query('SELECT id FROM bingo_games WHERE id=$1 FOR UPDATE',[h.g.id]);await client.query('SELECT owner_id FROM studio_outputs WHERE owner_id=$1 FOR UPDATE',[h.owner]);const game=(await h.store.game(h.g.id)).data,output=structuredClone(h.state);
  if(change==='producer-generation')output.producer.generation=2;else if(change==='producer-instance')output.producer.instanceId=randomUUID();else if(change==='controller')game.state.control.id=randomUUID();else if(change==='controller-expiry')game.state.control.until=Date.now()-1;else game.cancelledAt=Date.now();
  await client.query('UPDATE bingo_games SET revision=revision+1,document=$1 WHERE id=$2',[JSON.stringify(game),h.g.id]);await client.query('UPDATE studio_outputs SET revision=revision+1,document=$1 WHERE owner_id=$2',[JSON.stringify(output),h.owner]);let done=false;const request=h.invoke(h.publish()).then(r=>{done=true;return r;});try{await wait(30);assert.equal(done,false);}finally{await client.query('COMMIT');client.release();}const response=await request;assert.equal(response.status,409,change+JSON.stringify(response.data));assert.equal((await h.readOutput()).seq,1);assert.deepEqual((await h.store.game(h.g.id)).data.state.drawn,game.state.drawn);
 }
});

test('real PostgreSQL official audio rejects new epochs, confirmed draws, holds and expired controllers committed while it waits',pg,async()=>{
 for(const change of ['epoch','draw','hold','controller-expiry','missing-control-until']){
  const h=await publicationShow(),client=await fixture.source.connect(),game=(await h.store.game(h.g.id)).data;await client.query('BEGIN');await client.query('SELECT id FROM bingo_games WHERE id=$1 FOR UPDATE',[h.g.id]);
  if(change==='epoch')game.state.epoch=randomUUID();else if(change==='draw'){const pending=reserveBall(game,Date.now());commitBall(game,pending.token,Date.now());}else if(change==='hold')game.state.drawHold={callId:randomUUID()};else if(change==='missing-control-until')delete game.state.control.until;else game.state.control.until=Date.now()-1;
  await client.query('UPDATE bingo_games SET revision=revision+1,document=$1 WHERE id=$2',[JSON.stringify(game),h.g.id]);const request=h.invoke(h.start());await wait(20);await client.query('COMMIT');client.release();const response=await request;assert.equal(response.status,409,change+JSON.stringify(response.data));assert.equal((await h.readOutput()).officialAudioStarted,undefined);
 }
});

test('real PostgreSQL server time is read only after acquiring both rows; expired producer leases cannot play audio',pg,async()=>{
 const h=await publicationShow(),out={...h.state,producer:{...h.state.producer,until:Date.now()+60}};await fixture.db.prepare('UPDATE studio_outputs SET document=? WHERE owner_id=?').bind(JSON.stringify(out),h.owner).run();const client=await fixture.source.connect();await client.query('BEGIN');await client.query('SELECT owner_id FROM studio_outputs WHERE owner_id=$1 FOR UPDATE',[h.owner]);const request=h.invoke(h.start());await wait(90);await client.query('COMMIT');client.release();const response=await request;assert.equal(response.status,409);assert.equal((await h.readOutput()).officialAudioStarted,undefined);
});

test('real PostgreSQL output serialization retry restarts the full authorization once and retains a bounded six-attempt budget',pg,async()=>{
 const {db}=fixture,h=await publicationShow(),guard=db.withGameOutputGuard.bind(db);let attempts=0;
 db.withGameOutputGuard=async(...args)=>{attempts++;if(attempts===1)throw Object.assign(Error('explicit local serialization fixture'),{code:'40001'});return guard(...args);};try{assert.equal((await h.invoke(h.publish())).status,200);}finally{db.withGameOutputGuard=guard;}assert.equal(attempts,2);
 attempts=0;db.withGameOutputGuard=async()=>{attempts++;throw Object.assign(Error('explicit local repeated deadlock fixture'),{code:'40P01'});};try{assert.equal((await h.invoke(h.publish(3))).status,409);}finally{db.withGameOutputGuard=guard;}assert.equal(attempts,6);assert.equal((await h.readOutput()).seq,2);
});

test('real PostgreSQL a changed bound game is rejected under the originally selected lock, never silently retargeted',pg,async()=>{
 const {db,other}=fixture,h=await publicationShow(),otherGame=makeGame({title:'Andere fictieve show',brandId:'milo',date:'2027-12-17T18:00:00Z'},h.owner,h.origin);await h.store.create(otherGame);const guard=db.withGameOutputGuard.bind(db),body=h.publish();delete body.gameId;let selected;
 db.withGameOutputGuard=async(id,fn)=>{selected=id;const output=structuredClone(h.state);output.producer.gameId=otherGame.id;output.snapshot.gameId=otherGame.id;await other.prepare('UPDATE studio_outputs SET revision=revision+1,document=? WHERE owner_id=?').bind(JSON.stringify(output),h.owner).run();return guard(id,fn);};
 try{const response=await h.invoke(body);assert.equal(response.status,409);assert.match(response.data.error,/uitzending.*gewijzigd/);}finally{db.withGameOutputGuard=guard;}
 assert.equal(selected,h.g.id);assert.equal((await h.readOutput()).seq,1);assert.equal((await h.readOutput()).producer.gameId,otherGame.id);
});

test('OBS heartbeat selects its stored show and rejects a different show committed before lock admission',pg,async()=>{
 const {db,other}=fixture,h=await publicationShow(),otherGame=makeGame({title:'Andere heartbeatshow',brandId:'milo',date:'2027-12-17T18:00:00Z'},h.owner,h.origin);await h.store.create(otherGame);
 const guard=db.withGameOutputGuard.bind(db);let selected;
 db.withGameOutputGuard=async(id,fn,options)=>{selected=id;assert.equal(options.lockedState,true);const output=structuredClone(h.state);output.producer.gameId=otherGame.id;output.snapshot.gameId=otherGame.id;await other.prepare('UPDATE studio_outputs SET revision=revision+1,document=? WHERE owner_id=?').bind(JSON.stringify(output),h.owner).run();return guard(id,fn,options);};
 try{const response=await h.invoke({action:'output-heartbeat',clientId:h.outputId,gameId:otherGame.id,generation:1,seq:1,audioReady:true});assert.equal(response.status,409);assert.match(response.data.error,/uitzending.*gewijzigd/);}finally{db.withGameOutputGuard=guard;}
 assert.equal(selected,h.g.id,'untrusted heartbeat gameId cannot select the transaction target');assert.deepEqual((await h.readOutput()).output,h.state.output,'stale heartbeat cannot extend or overwrite the output lease');
});
