// Isolated in-memory handler integration. Identities and provider responses
// are explicitly test fixtures; this is not a real staging media acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './live-calls-fixture.mjs';
import {handleLiveCalls} from '../server/live-calls.js';
import {verifiedTestEnvironment} from './verified-test-identity.mjs';
const origin='https://milo-staging.dgwebservices.nl';
const production='https://milo.dgwebservices.nl';
async function setup(t){
 const h=await fixture(t);h.env.APP_URL=origin;
 await h.bingo.mutate(h.game.id,{},g=>{
  g.brandId='vlampie';
  Object.assign(g.participation[0],{callConsentChoice:'yes',greeting:true,greetingApproved:true,greetingConsentAt:Date.now()-1000});
 });
 await h.invoke('host',{action:'prepare',entryId:h.entryId,characterId:'vlampie',context:{callName:'Sophie'}});
 await h.step('host','ring');
 const c=await h.current();
 await h.step('player','answer',{checkpointId:c.checkpoint.id,heardLastNumber:c.checkpoint.lastNumber,cardsUpdated:true,youtubeMuted:true});
 await h.step('host',undefined,{target:'backstage'},200,{path:'/api/live-calls/token'});
 await h.step('player',undefined,{target:'backstage'},200,{path:'/api/live-calls/token'});
 await h.step('host','heartbeat',{target:'backstage',connected:true,micReady:true,playerTrackReceived:true});
 await h.step('player','heartbeat',{target:'backstage',connected:true,micReady:true});
 await h.step('host','backstage-ready',{soundChecked:true,explanationGiven:true});
 await h.step('host','stage');await h.step('host','go-live',{contextConfirmed:true});
 const current=await h.current();assert.equal(current.callProfile,undefined);assert.equal(current.source,'manual');
 const poll=async({role='output',clientId=h.ids[role],user=role==='player'?'family':'host',site=origin,env={}}={})=>{
  const original=h.req(role,undefined,{clientId,user}),r=new Request(original.url.replace('https://studio.example',site),{method:'GET',headers:original.headers});
  r.headers.set('Origin',site);
  const response=await handleLiveCalls(r,verifiedTestEnvironment(r,{...h.env,...env}),async url=>{
   assert(url.includes('/twirp/'),'No actual AI/HTTP call is permitted');return Response.json(url.endsWith('/ListRooms')?{rooms:[]}:{});
  });
  return {status:response.status,data:await response.json()};
 };
 const changeOutput=async fn=>{const row=await h.env.DB.prepare('SELECT document FROM studio_outputs WHERE owner_id = ?').bind('host').first(),v=JSON.parse(row.document);fn(v);await h.env.DB.prepare('UPDATE studio_outputs SET document = ? WHERE owner_id = ?').bind(JSON.stringify(v),'host').run();};
 return {...h,poll,changeOutput};
}
test('ordinary handler poll supplies separate current consent flags only to its authorised output',async t=>{
 const h=await setup(t),before=await h.current(),result=await h.poll();
 assert.equal(result.status,200);assert.equal(result.data.windowsCallChecked,true);assert.equal(result.data.windowsNameChecked,true);assert.equal(result.data.call.callProfile,undefined);
 assert.equal((await h.current()).version,before.version,'read-only flag must not mutate call');
 for(const role of ['host','player']){const r=await h.poll({role});assert.equal(r.status,200);assert(!r.data.windowsCallChecked&&!r.data.windowsNameChecked);}
 assert.equal((await h.poll({user:'another-owner'})).status,403);
 assert.equal((await h.poll({clientId:crypto.randomUUID()})).status,403);
 for(const options of [{site:'https://milo.dgwebservices.nl'},{env:{MAIL_ENVIRONMENT:'production'}}]){
  const r=await h.poll(options);assert.equal(r.status,200);assert(!r.data.windowsCallChecked&&!r.data.windowsNameChecked);
 }
});
test('ordinary production handler requires the matching production origin and environment',async t=>{
 const h=await setup(t),env={APP_URL:production,MAIL_ENVIRONMENT:'production'};
 const result=await h.poll({site:production,env});
 assert.equal(result.status,200);assert.equal(result.data.windowsCallChecked,true);assert.equal(result.data.windowsNameChecked,true);
 for(const options of [
  {site:production,env:{APP_URL:production}},
  {site:production,env:{APP_URL:production,MAIL_ENVIRONMENT:'staging'}},
  {site:origin,env},
  {site:'https://example.invalid',env:{APP_URL:'https://example.invalid',MAIL_ENVIRONMENT:'production'}},
 ]){
  const r=await h.poll(options);assert.equal(r.status,200);assert(!r.data.windowsCallChecked&&!r.data.windowsNameChecked);
 }
 await h.bingo.mutate(h.game.id,{},g=>{g.participation[0].callConsentChoice='no';});
 const revoked=await h.poll({site:production,env});assert(!revoked.data.windowsCallChecked&&!revoked.data.windowsNameChecked);
});
test('current handler removes name flag without removing consent when only name approval is withdrawn',async t=>{
 const h=await setup(t);await h.bingo.mutate(h.game.id,{},g=>{g.participation[0].greetingApproved=false;});
 const r=await h.poll();assert.equal(r.status,200);assert.equal(r.data.windowsCallChecked,true);assert(!r.data.windowsNameChecked);
});
test('current ordinary handler never approves revoked parental permission or changed current book',async t=>{
 for(const mutate of [
  g=>g.participation[0].parentConsent=false,
  g=>g.participation[0].callConsentChoice='no',
  g=>g.participation[0].callConsentEnabled=false,
  g=>g.books.forEach(b=>b.accountId='another-family'),
 ]){
  await t.test(String(mutate),async s=>{
   const h=await setup(s);await h.bingo.mutate(h.game.id,{},mutate);const r=await h.poll();
   assert.equal(r.status,200);assert(!r.data.windowsCallChecked&&!r.data.windowsNameChecked);
  });
 }
});
test('current ordinary handler never approves wrong or expired producer/output lease',async t=>{
 for(const mutate of [
  o=>o.output.until=0,o=>o.producer.until=0,o=>o.output.audioReady=false,o=>o.routing=false,
  o=>o.snapshot.gameId=crypto.randomUUID(),o=>o.producer.id=crypto.randomUUID()
 ]){
  await t.test(String(mutate),async s=>{
   const h=await setup(s);await h.changeOutput(mutate);const r=await h.poll();assert.equal(r.status,200);assert(!r.data.windowsCallChecked&&!r.data.windowsNameChecked);
  });
 }
});
