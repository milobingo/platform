import test from 'node:test';
import assert from 'node:assert/strict';
import {v5FixtureExportSeconds,assertV5FixtureControlAge} from '../scripts/vlampie-v5/staging-fixture.mjs';
import {PRIVATE_FIXTURE_ACCOUNTS} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
import {privateRegieSessionConfig} from '../scripts/vlampie-v5/private-regie-session.mjs';
const origin='https://milo-staging.dgwebservices.nl',gameId='e3a59cb6-f6f5-4a92-aad8-24561316915c',owner='23258f80-b4b4-490b-84a3-81cf5ae0416e',now=1800000000000;
const fixture=()=>({version:1,origin,mode:'private-broadcast',gameId,accounts:PRIVATE_FIXTURE_ACCOUNTS.map(({id,email,role})=>({id,email,role}))});
test('only the exact journaled private fixture gets a two-hour local cookie export lifetime; old and ordinary fixtures retain 30 minutes',()=>{
 assert.equal(v5FixtureExportSeconds(fixture()),7200);
 for(const patch of [{mode:undefined},{mode:'other'},{origin:'https://milo.dgwebservices.nl'},{gameId:'a85974aa-534f-4598-9509-1de85e7e272f'},{gameId:crypto.randomUUID()},{version:2},{accounts:[] }])assert.equal(v5FixtureExportSeconds({...fixture(),...patch}),1800);
 for(const index of [0,1,2]){const changed=fixture();changed.accounts[index].email='real@example.com';assert.equal(v5FixtureExportSeconds(changed),1800);}const changed=fixture();changed.accounts[0].id=crypto.randomUUID();assert.equal(v5FixtureExportSeconds(changed),1800);
});
test('cleanup age guard accepts the same private session through two hours and rejects expiry, wrong show and future timestamps',()=>{
 const manifest=fixture(),control={gameId,createdAt:now-7199000};assert.doesNotThrow(()=>assertV5FixtureControlAge(manifest,control,now));
 for(const patch of [{createdAt:now-7200001},{createdAt:now+1},{createdAt:null},{gameId:crypto.randomUUID()}])assert.throws(()=>assertV5FixtureControlAge(manifest,{...control,...patch},now));
 const old={...manifest,mode:undefined,gameId:'a85974aa-534f-4598-9509-1de85e7e272f'};assert.doesNotThrow(()=>assertV5FixtureControlAge(old,{gameId:old.gameId,createdAt:now-1800000},now));assert.throws(()=>assertV5FixtureControlAge(old,{gameId:old.gameId,createdAt:now-1800001},now));
});
test('long browser keeper is limited to the separate staging show, without an automatic lease or takeover',()=>{
 const config={version:1,origin,gameId,seconds:7200,storageStateFile:'/tmp/private/browser-state.json',workDirectory:'/tmp/private/regie'};assert.equal(privateRegieSessionConfig(config),config);
 for(const patch of [{seconds:7201},{seconds:59},{seconds:60.5},{origin:'https://milo.dgwebservices.nl'},{gameId:'a85974aa-534f-4598-9509-1de85e7e272f'},{storageStateFile:'/tmp/../session.json'}])assert.throws(()=>privateRegieSessionConfig({...config,...patch}));
});
test('second fixed owner browser remains show-bound and no other UUID gains a keeper',()=>{const config={version:1,origin,gameId:'c71bcd73-bc2b-4e05-b98a-34fc8b844a40',seconds:7200,storageStateFile:'/tmp/private/browser-state.json',workDirectory:'/tmp/private/regie-r2'};assert.equal(privateRegieSessionConfig(config),config);assert.throws(()=>privateRegieSessionConfig({...config,gameId:crypto.randomUUID()}));});
