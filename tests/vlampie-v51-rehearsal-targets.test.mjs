import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {V51_FULL_REHEARSAL_IDS,v51FullRehearsalTarget,v51FullTarget,v51FullRuntimeScope} from '../scripts/vlampie-v51/rehearsal-targets.mjs';
import {PRIVATE_FIXTURE_OWNER,PRIVATE_FIXTURE_TARGETS,PRIVATE_FIXTURE_ORIGIN} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
import {v51RehearsalClientsConfig} from '../scripts/vlampie-v51/rehearsal-clients.mjs';
import {v51FullRuntimeConfig} from '../scripts/vlampie-v51/rehearsal-full.mjs';
import {localV51ReceiverConfig} from '../scripts/vlampie-v51/rehearsal-local-receiver.mjs';
import {installV51ShowBrowser} from '../scripts/vlampie-v51/rehearsal-show-browser.mjs';

test('only four exact separately provisioned full identities can match both canonical registries',()=>{
 assert.deepEqual(V51_FULL_REHEARSAL_IDS,['25adab81-caf4-4f25-b6c0-2cc3a30ba93a','ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6','fe57ac30-6154-4f65-8c5a-59709715438b','6927c706-5b2c-4170-8499-9d9a90af449e']);
 for(const gameId of V51_FULL_REHEARSAL_IDS){const canonical=PRIVATE_FIXTURE_TARGETS[gameId];assert(canonical,'each full identity must already be separately registered by root');assert.equal(v51FullTarget(canonical),canonical);assert.equal(v51FullTarget({gameId,marker:canonical.marker}),canonical);assert.equal(v51FullTarget({...canonical,marker:crypto.randomUUID()}),null);assert.equal(v51FullTarget({...canonical,ownerId:crypto.randomUUID()}),null);}
 for(const gameId of [...Object.keys(PRIVATE_FIXTURE_TARGETS).filter(id=>!V51_FULL_REHEARSAL_IDS.includes(id)),crypto.randomUUID(),'__proto__'])assert.equal(v51FullRehearsalTarget(gameId),null);
});

test('original issued generation and expiry remain pinned and cannot be transplanted onto the second full show',()=>{
 const first={gameId:V51_FULL_REHEARSAL_IDS[0],marker:'c5b67543-005d-42cc-9b80-1c0c36305683',ownerId:PRIVATE_FIXTURE_OWNER,generation:6,expiresAt:1797433053321};assert.equal(v51FullRuntimeScope(first),true);
 for(const change of [value=>value.generation++,value=>value.expiresAt++,value=>value.marker=crypto.randomUUID(),value=>value.ownerId=crypto.randomUUID()]){const changed={...first};change(changed);assert.equal(v51FullRuntimeScope(changed),false);}
 assert.equal(v51FullRuntimeScope({...first,gameId:V51_FULL_REHEARSAL_IDS[1],marker:'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0'}),false);
});

test('future clients, full runner and receive-only recorder require the matching exact marker on either full show',()=>{
 const now=Date.now();for(const gameId of V51_FULL_REHEARSAL_IDS.filter(id=>id!=='6927c706-5b2c-4170-8499-9d9a90af449e')){const target=PRIVATE_FIXTURE_TARGETS[gameId],base={version:1,gameId,marker:target.marker,ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,generation:7,expiresAt:now+7200000,realParticipants:0,syntheticFamilies:true,testOnly:true,environment:'staging',clientId:crypto.randomUUID(),instanceId:crypto.randomUUID(),workDirectory:'/private/run',receiverWorkDirectory:'/private/receiver',ownerStorageStateFile:'/private/owner-state.json',familyStorageStateFiles:['/private/a-state.json','/private/b-state.json'],ownerBrowserFile:'/private/owner.json',familyBrowserFiles:['/private/a.json','/private/b.json'],receiverBrowserFile:'/private/receiver/browser.json',nativeObservationFile:'/private/native.json',outputObservationFile:'/private/output.json',viewerSessionFile:'/private/viewer.json',seconds:3600};
  for(const validate of [v51RehearsalClientsConfig,v51FullRuntimeConfig,localV51ReceiverConfig]){assert.equal(validate(base,{now}).gameId,gameId);assert.throws(()=>validate({...base,marker:crypto.randomUUID()},{now}));assert.throws(()=>validate({...base,gameId:crypto.randomUUID()},{now}));assert.throws(()=>validate({...base,expiresAt:now},{now}));}
  const context={window:{},binding:base},installed=runInNewContext('('+installV51ShowBrowser.toString()+')(binding)',context);assert.equal(installed.gameId,gameId);assert.equal(installed.automaticMutation,false);assert.equal(typeof context.window.vlampieV51ShowRehearsal.read,'function');assert.throws(()=>runInNewContext('('+installV51ShowBrowser.toString()+')(binding)',{window:{},binding:{...base,marker:crypto.randomUUID()}}));
 }
});
