import test from 'node:test';
import assert from 'node:assert/strict';
import {V51_REHEARSAL_TARGETS,isVlampieV51Fixture} from '../server/vlampie-v51-fixture.js';
import * as browser from '../public/vlampie-v51-fixture.js';
import {isVlampieV51BroadcastShow} from '../server/vlampie-v51-policy.js';
import {makeV5Fixture} from '../scripts/vlampie-v5/staging-fixture.mjs';
import {BROADCAST_READY_FULL_R5_GAME,privateFixtureTarget,PRIVATE_FIXTURE_ACCOUNTS} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
const target=privateFixtureTarget(BROADCAST_READY_FULL_R5_GAME);
function fixture(){const {game}=makeV5Fixture({...target,accounts:PRIVATE_FIXTURE_ACCOUNTS,roundCount:4});Object.assign(game.technicalFixture,{broadcastTag:'vlampie-v5-private-broadcast-v1',broadcastReadyVersion:51,capabilities:['presenter','gpt-live','rehearsal']});return game;}
function environment(){return {APP_URL:target.origin,MAIL_ENVIRONMENT:'staging',VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:target.origin,ownerId:target.ownerId,gameId:target.gameId,marker:target.marker,profile:'duindorp-v22',expiresAt:Date.now()+60000})};}
test('new R5 registration binds the exact independent target without changing older fixture markers',()=>{
 assert.deepEqual(browser.V51_REHEARSAL_TARGETS,V51_REHEARSAL_TARGETS);assert.equal(browser.isVlampieV51Fixture(fixture()),true);
 assert.equal(target.gameId,'c058d3c9-20ed-4746-80c7-8094a3187733');assert.equal(target.marker,'9fe7da6c-adfd-48bc-81f7-ff1064065631');assert.equal(target.root,'/var/lib/milobingo-v51-full-show-r5-20261217');assert.equal(V51_REHEARSAL_TARGETS[target.gameId],target.marker);
 for(const [id,marker] of Object.entries({'d4d434d0-1339-475c-b207-36c41fbbb735':'1a01ef1f-20c2-4bab-bcdb-744dde6cd6c2','25adab81-caf4-4f25-b6c0-2cc3a30ba93a':'c5b67543-005d-42cc-9b80-1c0c36305683','ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6':'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0','fe57ac30-6154-4f65-8c5a-59709715438b':'b2a9ee00-4733-4992-b3c3-497dc70d7112','6927c706-5b2c-4170-8499-9d9a90af449e':'c8d8db91-117d-4ff4-89f0-7531a088f4e2'})){assert.equal(V51_REHEARSAL_TARGETS[id],marker);assert.equal(privateFixtureTarget(id).marker,marker);}
});
test('registration does not issue access; only an exact unexpired staging configuration admits the hidden fixture',()=>{
 const game=fixture(),env=environment();assert.equal(isVlampieV51Fixture(game),true);assert.equal(isVlampieV51BroadcastShow({},game),false);assert.equal(isVlampieV51BroadcastShow(env,game),true);
 for(const change of [{MAIL_ENVIRONMENT:'production'},{APP_URL:'https://milo.dgwebservices.nl'},{VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({...JSON.parse(env.VLAMPIE_V5_BROADCAST_REHEARSAL),expiresAt:Date.now()-1})},{VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({...JSON.parse(env.VLAMPIE_V5_BROADCAST_REHEARSAL),marker:crypto.randomUUID()})}])assert.equal(isVlampieV51BroadcastShow({...env,...change},game),false);
 for(const mutate of [g=>g.ownerId=crypto.randomUUID(),g=>g.technicalFixture.hidden=false,g=>g.technicalFixture.marker=crypto.randomUUID(),g=>g.technicalFixture.capabilities.pop(),g=>g.testOnly=false]){const other=structuredClone(game);mutate(other);assert.equal(isVlampieV51Fixture(other),false);assert.equal(browser.isVlampieV51Fixture(other),false);assert.equal(isVlampieV51BroadcastShow(env,other),false);}
});
test('the new isolated fixture starts without results, draws or inherited real purchases',()=>{const game=fixture();assert.equal(game.status,'draft');assert.equal(game.results.length,0);assert.equal(game.state.drawn.length,0);assert.equal(game.state.roundIndex,-1);assert.equal(game.orders?.length||0,0);assert.equal(game.books.length,4);assert.deepEqual([...new Set(game.books.map(b=>b.accountId))].sort(),PRIVATE_FIXTURE_ACCOUNTS.filter(a=>a.role==='player').map(a=>a.id).sort());});
