import test from 'node:test';
import assert from 'node:assert/strict';
import {isVlampieV51Fixture,V51_REHEARSAL_TARGETS} from '../server/vlampie-v51-fixture.js';
import {V51_REHEARSAL_TARGETS as browserTargets} from '../public/vlampie-v51-fixture.js';
import {assertVlampieV5FixtureAccess} from '../server/vlampie-v5-fixture.js';
const gameId='6927c706-5b2c-4170-8499-9d9a90af449e',ownerId='23258f80-b4b4-490b-84a3-81cf5ae0416e';
const fixture=()=>({id:gameId,ownerId,brandId:'vlampie',testOnly:true,rehearsalAccounts:[],technicalFixture:{tag:'vlampie-v5-rehearsal-v1',broadcastTag:'vlampie-v5-private-broadcast-v1',hidden:true,gameId,ownerId,marker:'c8d8db91-117d-4ff4-89f0-7531a088f4e2',broadcastReadyVersion:51,capabilities:['presenter','gpt-live','rehearsal']}});
test('new private feature identity agrees in browser and server without issuing access',()=>{
 assert.deepEqual(browserTargets,V51_REHEARSAL_TARGETS);
 const g=fixture();assert.equal(isVlampieV51Fixture(g),true);
 assert.throws(()=>assertVlampieV5FixtureAccess({},g,{user:ownerId,admin:true}),{status:404,code:'not_found'});
});
test('ordinary records, a copied marker and a foreign owner do not acquire V5.1 capabilities',()=>{
 for(const change of [g=>delete g.testOnly,g=>delete g.technicalFixture,g=>g.technicalFixture.hidden=false,g=>g.technicalFixture.marker='b2a9ee00-4733-4992-b3c3-497dc70d7112',g=>g.ownerId=crypto.randomUUID(),g=>g.technicalFixture.capabilities.push('extra')]){
  const g=fixture();change(g);assert.equal(isVlampieV51Fixture(g),false);
 }
});
