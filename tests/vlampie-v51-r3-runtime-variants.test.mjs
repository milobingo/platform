import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {V51_R3} from '../scripts/vlampie-v51/rehearsal-r3-binding.mjs';
import {v51AuthorityConfig} from '../scripts/vlampie-v51/rehearsal-r3-authority.mjs';
import {rehearsalBinding} from '../scripts/vlampie-v51/rehearsal-r3-show.mjs';
import {v51ExpectedInterruption} from '../scripts/vlampie-v51/rehearsal-r3-eighth-interruption.mjs';
import {v51ExpectedInterruption as oldInterruption} from '../scripts/vlampie-v51/rehearsal-eighth-interruption.mjs';
import {v51BrowserRequestAllowed} from '../scripts/vlampie-v51/rehearsal-r3-browser-api.mjs';
import {localV51ReceiverConfig} from '../scripts/vlampie-v51/rehearsal-r3-local-receiver.mjs';
const old='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6',oldMarker='b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0',now=Date.now();
const config=()=>({version:1,...V51_R3,realParticipants:0,syntheticFamilies:true,testOnly:true,environment:'staging',confirmOrdinaryUiTest:true,generation:83,clientId:'33333333-3333-4333-8333-333333333333',instanceId:'44444444-4444-4444-8444-444444444444',expiresAt:now+2*3600000,ownerBrowserFile:'/private/full-runtime-r3/clients/owner-browser.json',familyBrowserFiles:['/private/full-runtime-r3/clients/family-0-browser.json','/private/full-runtime-r3/clients/family-1-browser.json'],workDirectory:'/private/full-runtime-r3/authority',expectedInterruption:'eighth-unreal-loss'});
test('new ordinary R3 prepair config accepts only exact R3 before any runtime grant exists',()=>{assert.equal(v51AuthorityConfig(config(),{now}).gameId,V51_R3.gameId);assert.throws(()=>v51AuthorityConfig({...config(),gameId:old,marker:oldMarker},{now}));});
test('R3 runtime and independent receiver cannot start from a guessed unissued generation',()=>{assert.throws(()=>rehearsalBinding(config(),{now}),e=>e.safeCode==='v51_r3_scope_not_pinned');assert.throws(()=>localV51ReceiverConfig({...config(),seconds:3600,viewerSessionFile:'/private/full-runtime-r3/viewer-session.json'},{now}),e=>e.safeCode==='v51_r3_scope_not_pinned');});
test('eighth-fault local planning is a distinct identity and preserves the old implementation',()=>{assert.equal(v51ExpectedInterruption(config()),true);assert.throws(()=>v51ExpectedInterruption({...config(),gameId:old,marker:oldMarker}));assert.equal(oldInterruption({...config(),gameId:old,marker:oldMarker}),true);assert.throws(()=>oldInterruption(config()));});
test('normal R3 fallback transport admits only the new exact show; old R2 special route stays out',()=>{assert.equal(v51BrowserRequestAllowed(V51_R3.gameId,'regie','/api/studio-3d?game='+V51_R3.gameId,{action:'fallback-result'},'X-Milo-Studio-3D'),true);assert.equal(v51BrowserRequestAllowed(old,'regie','/api/studio-3d?game='+old,{action:'fallback-result'},'X-Milo-Studio-3D'),false);});
test('prepared R3 core retains all original R2 hashes and binds explicit later R3 amendments to the unchanged baseline',async()=>{
 const digest=raw=>createHash('sha256').update(raw).digest('hex'),baseline=await readFile(new URL('../scripts/vlampie-v51/rehearsal-r3-core-variants.json',import.meta.url)),manifest=JSON.parse(baseline),amendments=JSON.parse(await readFile(new URL('../scripts/vlampie-v51/rehearsal-r3-core-amendments.json',import.meta.url)));
 assert.equal(manifest.scopeIssued,false);assert.equal(amendments.version,1);assert.equal(amendments.gameId,manifest.gameId);assert.equal(amendments.scopeIssued,false);assert.equal(amendments.originalR2SourcesChanged,false);assert.equal(amendments.baselineManifestSha256,digest(baseline));assert.deepEqual(Object.keys(amendments.variants),['rehearsal-r3-full.mjs']);
 for(const [original,value]of Object.entries(manifest.variants)){
  const a=await readFile(new URL('../scripts/vlampie-v51/'+original,import.meta.url)),b=await readFile(new URL('../scripts/vlampie-v51/'+value.variant,import.meta.url)),amendment=amendments.variants[value.variant];
  assert.equal(digest(a),value.sourceSha256,original);
  if(amendment){assert.equal(amendment.baselineVariantSha256,value.variantSha256);assert.match(amendment.sourceCommit,/^[a-f0-9]{40}$/);assert.equal(typeof amendment.reason,'string');assert(amendment.reason.length>20);}
  assert.equal(digest(b),amendment?.variantSha256||value.variantSha256,value.variant);
 }
});
