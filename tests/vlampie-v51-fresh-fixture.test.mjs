import test from 'node:test';
import assert from 'node:assert/strict';
import {isVlampieV51Fixture,isVlampieV51BroadcastShow,V51_REHEARSAL_OWNER,V51_REHEARSAL_TARGETS,V51_CAPABILITIES} from '../server/vlampie-v51-policy.js';
import * as browser from '../public/vlampie-v51-fixture.js';

const origin='https://milo-staging.dgwebservices.nl';
const first='25adab81-caf4-4f25-b6c0-2cc3a30ba93a';
const second='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6';
function fixture(id=second){return {id,ownerId:V51_REHEARSAL_OWNER,brandId:'vlampie',testOnly:true,
 technicalFixture:{tag:'vlampie-v5-rehearsal-v1',broadcastTag:'vlampie-v5-private-broadcast-v1',hidden:true,gameId:id,ownerId:V51_REHEARSAL_OWNER,marker:V51_REHEARSAL_TARGETS[id],broadcastReadyVersion:51,capabilities:[...V51_CAPABILITIES]},
 vlampieV5:{profile:'duindorp-v22',gameId:id,ownerId:V51_REHEARSAL_OWNER,rehearsal:true}};}
function environment(game,expiresAt=Date.now()+3600000){return {APP_URL:origin,MAIL_ENVIRONMENT:'staging',VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:game.ownerId,gameId:game.id,profile:'duindorp-v22',marker:game.technicalFixture.marker,expiresAt})};}

test('fresh complete-show fixture has an independent exact identity in server and browser',()=>{
 const game=fixture();assert(isVlampieV51Fixture(game));assert(browser.isVlampieV51Fixture(game));assert.equal(game.technicalFixture.marker,'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0');
 assert.deepEqual(browser.V51_REHEARSAL_TARGETS,V51_REHEARSAL_TARGETS);
 assert.equal(V51_REHEARSAL_TARGETS[first],'c5b67543-005d-42cc-9b80-1c0c36305683');
 for(const change of [g=>g.id=first,g=>g.technicalFixture.marker=V51_REHEARSAL_TARGETS[first],g=>g.ownerId=crypto.randomUUID(),g=>g.technicalFixture.gameId=first,g=>g.testOnly=false,g=>g.technicalFixture.hidden=false,g=>g.technicalFixture.capabilities.reverse()]){const changed=structuredClone(game);change(changed);assert.equal(isVlampieV51Fixture(changed),false);assert.equal(browser.isVlampieV51Fixture(changed),false);}
});
test('an allowlisted ID grants no access without its own matching fresh staging configuration',()=>{
 const old=fixture(first),fresh=fixture();assert.equal(isVlampieV51BroadcastShow({},fresh),false);
 assert.equal(isVlampieV51BroadcastShow(environment(old),fresh),false);assert.equal(isVlampieV51BroadcastShow(environment(fresh),old),false);
 assert(isVlampieV51BroadcastShow(environment(fresh),fresh));
 for(const env of [environment(fresh,Date.now()-1),{...environment(fresh),APP_URL:'https://milo.dgwebservices.nl'},{...environment(fresh),MAIL_ENVIRONMENT:'production'}])assert.equal(isVlampieV51BroadcastShow(env,fresh),false);
 assert.equal(isVlampieV51BroadcastShow(environment(fresh),fixture('e3a59cb6-f6f5-4a92-aad8-24561316915c')),false);
});
test('issuing a new fixture scope does not mutate or renew the previous scope or show',()=>{
 const old=fixture(first),env=environment(old,Date.now()+2000),before=JSON.stringify({old,env});
 const fresh=fixture(),newEnv=environment(fresh);assert(isVlampieV51BroadcastShow(newEnv,fresh));
 assert.equal(JSON.stringify({old,env}),before);assert.equal(JSON.parse(env.VLAMPIE_V5_BROADCAST_REHEARSAL).gameId,first);
 assert.notEqual(JSON.parse(newEnv.VLAMPIE_V5_BROADCAST_REHEARSAL).marker,JSON.parse(env.VLAMPIE_V5_BROADCAST_REHEARSAL).marker);
});
