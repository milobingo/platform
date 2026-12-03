import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame} from '../server/bingo-model.js';
import {BingoStore} from '../server/bingo-store.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {handleBingo} from '../server/bingo.js';
import {normalizePlan} from '../server/plan-model.js';
import {publicOutputState} from '../server/output.js';

async function fixture(t){
 const db=createSqliteDatabase(':memory:');t.after(()=>db.close());const store=new BingoStore(db);
 const game=makeGame({brandId:'milo',date:'2027-12-05T19:00Z'},'host','https://studio.example');
 game.status='running';Object.assign(game.state,{control:{id:'old-tab',until:Date.now()+15000},epoch:'round-1',drawn:[1,15],pending:{number:27,token:'reserved-private'},drawHold:{id:'call-hold'},callId:'private-call',window:{id:'window',status:'open',endsAt:Date.now()+30000},resultId:'result',paused:false});
 await store.create(game);
 const body={regieId:'new-tab',confirm:true,expectedControlId:game.state.control.id,expectedControlUntil:game.state.control.until,expectedEpoch:game.state.epoch,requestId:'takeover-fixture-001'};
 const call=async(action,patch={},identity={user:'host',admin:true})=>{
  const response=await handleBingo(new Request(`https://studio.example/api/bingo/games/${game.id}/${action}`,{method:'POST',headers:{Origin:'https://studio.example','Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify({...body,...patch})}),{DB:db,AUTH_IDENTITY:identity});
  return {status:response.status,data:await response.json()};
 };
 return {db,store,game,body,call};
}
test('explicit takeover pauses and preserves all independent game/call/result holds, replay is idempotent',async t=>{
 const h=await fixture(t),first=await h.call('control-takeover');assert.equal(first.status,200,JSON.stringify(first));assert.equal(first.data.takenOver,true);
 const saved=(await h.store.game(h.game.id)).data;
 assert.deepEqual(saved.state,{...h.game.state,control:saved.state.control,paused:true});assert.equal(saved.state.control.id,'new-tab');
 const repeated=await h.call('control-takeover');assert.equal(repeated.status,200);assert.equal(repeated.data.game.state.control.until,saved.state.control.until);
 const old=await h.call('heartbeat',{regieId:'old-tab',requestId:'old-tab-heartbeat'});assert.equal(old.status,409);assert.equal(old.data.error.code,'control_busy');
 const draw=await h.call('reserve',{requestId:'new-tab-draw'});assert.equal(draw.status,409);assert.deepEqual((await h.store.game(h.game.id)).data.state,saved.state);
});
test('stale tab, changed payload, missing confirmation, wrong owner and player cannot take control',async t=>{
 const h=await fixture(t),before=(await h.store.game(h.game.id)).document;
 for(const patch of [{confirm:false},{expectedControlId:'other'},{expectedControlUntil:0},{expectedEpoch:'old'}])assert([400,409].includes((await h.call('control-takeover',{...patch,requestId:crypto.randomUUID()})).status));
 assert.equal((await h.call('control-takeover',{}, {user:'family',admin:false})).status,403);
 assert.equal((await h.call('control-takeover',{}, {user:'other',admin:true})).status,403);
 assert.equal((await h.store.game(h.game.id)).document,before);
 await h.call('control-takeover');assert.equal((await h.call('control-takeover',{regieId:'third-tab'})).status,409);
});
test('3D per-cue configuration roundtrips without changing the existing 2D shot and rejects scripts or game commands',()=>{
 const game=makeGame({brandId:'milo',date:'2027-12-05T19:00Z'},'host','https://studio.example'),plan=game.plan,block=plan.blocks[0];
 block.studio3d={camera:'Machine',light:'warm-base',action:'wave',expression:'happy',effect:'stars',transition:'blend',transitionMs:1400};
 const normalized=normalizePlan(plan);assert.deepEqual(normalized.blocks[0].studio3d,block.studio3d);assert.equal(normalized.blocks[0].camera,block.camera);
 for(const value of [{camera:'javascript:alert(1)'},{DrawNumber:1},{transitionMs:5001},{camera:'../../secret'},{transition:'undo'}]){block.studio3d=value;assert.throws(()=>normalizePlan(plan));}
 const vlampie=makeGame({brandId:'vlampie',date:'2027-12-05T19:00Z'},'host','https://studio.example').plan;vlampie.leadId='vlampie';vlampie.blocks[0].studio3d={camera:'wide'};assert.throws(()=>normalizePlan(vlampie));
});
test('OBS output responses never contain machine grant hashes or private 3D configuration',()=>{
 const visible=publicOutputState({studio3d:{shows:{secret:{grants:{engine:{hash:'private-hash'}}}}},obsAccess:{hash:'private-obs'},officialAudioStarted:{secret:true},snapshot:{gameId:'public'},output:{id:'audio-owner',obsAccessId:'private-link'}});
 assert.deepEqual(visible,{snapshot:{gameId:'public'},output:{id:'audio-owner'}});
});
