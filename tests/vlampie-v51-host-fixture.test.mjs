import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {makeGame,familyDefault} from '../server/bingo-model.js';
import {BingoStore} from '../server/bingo-store.js';
import {fixedV51Target,collectV51Baseline,insertV51Fixture,initialiseFirstPlingo} from '../scripts/vlampie-v51/fixture-host.mjs';
import {makeV51RehearsalFixture} from '../scripts/vlampie-v51/rehearsal-fixture.mjs';
import {BROADCAST_READY_PLINGO_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME,PRIVATE_FIXTURE_ACCOUNTS} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
const origin='https://milo-staging.dgwebservices.nl';
async function setup(t){
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const store=new BingoStore(DB),target=fixedV51Target(BROADCAST_READY_PLINGO_GAME);
 for(let i=0;i<16;i++){const old=makeGame({title:'Synthetic baseline '+i,date:'2027-01-01T12:00:00Z'},target.ownerId,origin);old.state.paused=true;await store.create(old);}
 for(const a of PRIVATE_FIXTURE_ACCOUNTS){await DB.prepare('INSERT INTO app_user_roles(user_id,role) VALUES(?,?)').bind(a.id,a.role).run();if(a.role==='player'){const f=familyDefault(a.email);f.profiles=[{id:a.profileId,name:a.name,age:9}];f.onboardingComplete=true;await store.editFamily(a.id,a.email,x=>Object.assign(x,f));}}
 await DB.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,1,?)').bind(target.ownerId,JSON.stringify({studio3d:{shows:{}}})).run();
 const baseline=await collectV51Baseline(DB,target),{game}=makeV51RehearsalFixture({...target,accounts:PRIVATE_FIXTURE_ACCOUNTS});game.lastOp=crypto.randomUUID();game.revision=1;
 return {DB,store,target,baseline,game};
}
test('V5.1 root target refuses old trials and unknown IDs',()=>{assert.throws(()=>fixedV51Target(CALL_AUDIO_PRIVATE_FIXTURE_GAME));assert.throws(()=>fixedV51Target(crypto.randomUUID()));});
test('optional first visual setup is explicitly synthetic and never creates an official result',async t=>{
 const h=await setup(t),result=initialiseFirstPlingo(h.game);assert.equal(result.syntheticBalls,24);assert.equal(result.pacedDrawMeasurement,false);assert.equal(h.game.results.length,0);assert.equal(h.game.state.paused,true);assert.equal(h.game.state.drawn.length,24);assert.throws(()=>initialiseFirstPlingo(h.game));
 const {game}=makeV51RehearsalFixture({gameId:'25adab81-caf4-4f25-b6c0-2cc3a30ba93a',marker:'c5b67543-005d-42cc-9b80-1c0c36305683',accounts:PRIVATE_FIXTURE_ACCOUNTS});assert.throws(()=>initialiseFirstPlingo(game));assert.equal(game.state.drawn.length,0);
});
test('root inserts only the new game/four codes and preserves all sixteen old documents',async t=>{
 const h=await setup(t),before=await h.DB.prepare('SELECT * FROM bingo_families ORDER BY account_id').all();
 const receipt=await insertV51Fixture(h.DB,h);assert.equal(receipt.created,true);assert.equal(receipt.officialResultsCreated,0);assert.equal(receipt.ballsDrawn,0);
 assert.equal((await h.DB.prepare('SELECT COUNT(*) AS n FROM bingo_games').first()).n,17);assert.equal((await h.DB.prepare('SELECT COUNT(*) AS n FROM bingo_codes').first()).n,4);
 for(const old of h.baseline.games)assert.equal((await h.DB.prepare('SELECT document FROM bingo_games WHERE id=?').bind(old.id).first()).document,old.document);
 assert.deepEqual(await h.DB.prepare('SELECT * FROM bingo_families ORDER BY account_id').all(),before);
 assert.equal((await insertV51Fixture(h.DB,h)).created,false);
});
test('concurrent old-show revision or family changes deny every insert',async t=>{
 for(const mutate of [async h=>h.DB.prepare('UPDATE bingo_games SET revision=revision+1 WHERE id=?').bind(h.baseline.games[0].id).run(),async h=>h.DB.prepare('UPDATE bingo_families SET revision=revision+1 WHERE account_id=?').bind(h.baseline.families[0].account_id).run()]){
  const h=await setup(t),batch=h.DB.batch.bind(h.DB);h.DB.batch=async s=>{await mutate(h);return batch(s);};await assert.rejects(insertV51Fixture(h.DB,h),{safeCode:'atomic_insert'});assert.equal(await h.store.game(h.game.id),null);assert.equal((await h.DB.prepare('SELECT COUNT(*) AS n FROM bingo_codes').first()).n,0);
 }
});
test('book-code collision rolls back the game and all other new codes',async t=>{
 const h=await setup(t);await h.DB.prepare('INSERT INTO bingo_codes(code,game_id) VALUES(?,?)').bind(h.game.books[2].code,h.baseline.games[0].id).run();await assert.rejects(insertV51Fixture(h.DB,h));assert.equal(await h.store.game(h.game.id),null);assert.equal((await h.DB.prepare('SELECT COUNT(*) AS n FROM bingo_codes').first()).n,1);
});
test('forged owner or a prepared winner cannot reach database insertion',async t=>{
 for(const mutate of [g=>g.ownerId=crypto.randomUUID(),g=>g.results.push({id:'fabricated'}),g=>g.state.drawn.push(1),g=>g.books[0].profileId=crypto.randomUUID()]){const h=await setup(t);mutate(h.game);await assert.rejects(insertV51Fixture(h.DB,h));assert.equal(await h.store.game(h.target.gameId),null);}
});
