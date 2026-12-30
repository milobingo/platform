import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {handleOutput,currentOutputState} from '../server/output.js';
import {fixture} from './helpers/v51-result-recovery.mjs';

async function setup(t){
 const now=Date.now();t.mock.method(Date,'now',()=>now);
 const h=fixture(),db=createSqliteDatabase(':memory:'),store=new BingoStore(db);
 t.after(()=>db.close());await store.create(h.game);
 const state={...h.state,generation:6,seq:1,publishedAt:now,snapshot:{gameId:h.game.id},events:[]};
 await db.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,0,?)').bind(h.game.ownerId,JSON.stringify(state)).run();
 const execute=db.execute,queries=[];let inside=false,admissions=0,beforeAdmission=async()=>{};
 db.execute=async(sql,args,client)=>{queries.push({sql,args,inside});return execute(sql,args,client);};
 // This callback double proves query placement/authorization behavior only.
 // Real PostgreSQL row-lock behavior stays covered by check-node-output-guard.
 db.withGameOutputGuard=async(id,fn,options)=>{assert.equal(id,h.game.id);assert.deepEqual(options,{lockedState:true});await beforeAdmission();admissions++;inside=true;try{return await fn();}finally{inside=false;}};
 const env={...h.env,DB:db,AUTH_IDENTITY:{user:h.game.ownerId,admin:true}},body={action:'publish',clientId:h.body.clientId,instanceId:h.body.instanceId,generation:6,gameId:h.game.id,seq:2,snapshot:{gameId:h.game.id,caption:'not-authoritative'},show:{scene:'checking',winner:'unreleased name'},voice:{id:'unreleased-voice'},events:[],routing:true};
 const readOutput=async()=>JSON.parse((await execute('SELECT document FROM studio_outputs WHERE owner_id = ?',[h.game.ownerId])).results[0].document);
 const reset=()=>execute('UPDATE studio_outputs SET revision=0,document=? WHERE owner_id=?',[JSON.stringify(state),h.game.ownerId]);
 const invoke=async(value=body)=>{const response=await handleOutput(new Request(h.game.origin+'/api/output',{method:'POST',headers:{Origin:h.game.origin,'X-Vlampie-Output':'1'},body:JSON.stringify(value)}),env);return{status:response.status,data:await response.json()};};
 const gameReads=()=>queries.filter(q=>/^SELECT owner_id,(?:revision,)?document FROM bingo_games WHERE id = \?$/.test(q.sql));
 return{...h,db,store,queries,state,body,readOutput,reset,invoke,gameReads,admissions:()=>admissions,before:fn=>{beforeAdmission=fn;},guarded:()=>{db.kind='postgres';}};
}

test('one actual locked game document read replaces three reads while preserving the complete sanitized V51 response',async t=>{
 const h=await setup(t);const originalGame=(await h.store.game(h.game.id)).data;h.queries.length=0;
 const normal=await h.invoke();assert.equal(normal.status,200);assert.equal(h.gameReads().length,3);assert.equal(h.admissions(),0);
 await h.reset();h.guarded();h.queries.length=0;const guarded=await h.invoke();
 assert.equal(guarded.status,200);assert.deepEqual(guarded.data,normal.data);assert.equal(h.gameReads().length,1);assert(h.gameReads().every(q=>q.inside));assert.equal(h.admissions(),1);
 assert.equal(guarded.data.state.voice,null);assert.equal(guarded.data.state.show.winner,'');assert.deepEqual((await h.store.game(h.game.id)).data,originalGame,'publication must not mutate the canonical result/board/hold');
});

test('authorization, cancellation and producer bindings are read after each admission, never retained from discovery',async t=>{
 for(const change of ['controller','cancelled','generation','instance','producer-expired']){
  await t.test(change,async t=>{const h=await setup(t);h.guarded();h.before(async()=>{
   if(['controller','cancelled'].includes(change))await h.store.mutate(h.game.id,{},game=>{if(change==='controller')game.state.control.id=crypto.randomUUID();else game.cancelledAt=Date.now();});
   else{const state=structuredClone(h.state);if(change==='generation')state.producer.generation++;if(change==='instance')state.producer.instanceId=crypto.randomUUID();if(change==='producer-expired')state.producer.until=Date.now()-1;await h.db.prepare('UPDATE studio_outputs SET document=? WHERE owner_id=?').bind(JSON.stringify(state),h.game.ownerId).run();}
  });const response=await h.invoke();assert.equal(response.status,409,JSON.stringify(response.data));assert.equal((await h.readOutput()).seq,1);});
 }
});

test('producer claims stay fresh and a matching locked output heartbeat shares one game read',async t=>{
 const h=await setup(t);h.guarded();for(const action of ['producer-claim','output-heartbeat']){
  await h.reset();h.queries.length=0;const response=await h.invoke({...h.body,action,expectedGeneration:6,audioReady:true});
  assert.equal(response.status,200,JSON.stringify(response.data));assert.equal(h.gameReads().length,action==='producer-claim'?3:1);
 }
});

test('locked heartbeat preserves the complete response, and mismatched snapshots cannot use its shared read',async t=>{
 const h=await setup(t),body={...h.body,action:'output-heartbeat',audioReady:true};h.queries.length=0;
 const normal=await h.invoke(body);assert.equal(normal.status,200);assert.equal(h.gameReads().length,2);
 await h.reset();h.guarded();h.queries.length=0;const guarded=await h.invoke(body);
 assert.deepEqual(guarded,normal);assert.equal(h.gameReads().length,1);assert(h.gameReads().every(q=>q.inside));
 h.state.snapshot.gameId=crypto.randomUUID();await h.reset();h.queries.length=0;
 assert.equal((await h.invoke(body)).status,200);assert.equal(h.gameReads().length,2,'a foreign snapshot keeps both ordinary fresh reads');
});

test('heartbeat observes cancellation or producer retargeting committed before row-lock admission',async t=>{
 for(const change of ['cancelled','retargeted'])await t.test(change,async t=>{
  const h=await setup(t);h.guarded();h.before(async()=>{
   if(change==='cancelled')await h.store.mutate(h.game.id,{},game=>{game.cancelledAt=Date.now();});
   else{const state=structuredClone(h.state);state.producer.gameId=crypto.randomUUID();await h.db.prepare('UPDATE studio_outputs SET document=? WHERE owner_id=?').bind(JSON.stringify(state),h.game.ownerId).run();}
  });
  const response=await h.invoke({...h.body,action:'output-heartbeat',audioReady:true});
  if(change==='cancelled'){assert.equal(response.status,200);assert.equal(response.data.state.cancelledAt,Date.now());assert.equal(response.data.state.routing,false);assert.equal(response.data.state.output,null);}
  else assert.equal(response.status,409);
 });
});

test('ordinary reads remain fresh outside the transaction and observe cancellation committed between reads',async t=>{
 const h=await setup(t),env={...h.env,DB:h.db};const first=await currentOutputState(env,h.game.ownerId,h.state);assert.equal(first.cancelledAt,undefined);
 await h.store.mutate(h.game.id,{},game=>{game.cancelledAt=Date.now();});const second=await currentOutputState(env,h.game.ownerId,h.state);
 assert.equal(second.cancelledAt,Date.now());assert.equal(second.routing,false);assert.equal(second.voice,null);
});

test('unguarded adapters still re-read cancellation committed after the publication CAS batch',async t=>{
 const h=await setup(t),batch=h.db.batch.bind(h.db);h.db.batch=async statements=>{const result=await batch(statements);await h.store.mutate(h.game.id,{},game=>{game.cancelledAt=Date.now();});return result;};
 const response=await h.invoke();assert.equal(response.status,200);assert.equal(response.data.state.cancelledAt,Date.now());assert.equal(response.data.state.routing,false);assert.equal(response.data.state.voice,null);
});

test('a later publication reauthorizes against a new transaction and rejects stale sequence numbers',async t=>{
 const h=await setup(t);h.guarded();assert.equal((await h.invoke()).status,200);h.queries.length=0;
 const duplicate=await h.invoke();assert.equal(duplicate.status,409);assert.match(duplicate.data.error,/achterhaald/);assert.equal(h.gameReads().length,1);assert.equal(h.admissions(),2);assert.equal((await h.readOutput()).seq,2);
});
