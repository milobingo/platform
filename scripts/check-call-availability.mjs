import test from 'node:test';
import assert from 'node:assert/strict';
import {finishCallAvailability as finish} from '../server/call-availability.js';
const game={id:'g',brandId:'vlampie'};
const call={gameId:'g',id:'this',accountId:'a',profileId:'p',entryId:'e',source:'manual',outcome:'ended',ringUntil:50,heardCheckpointAt:22};
const original={id:'e',callId:'this',profileId:'p',accountId:'a',callConsentAt:10,child:true,parentConsent:true,
 callStatus:'checked',callConsentEnabled:true,callConsentChoice:'yes',micChecked:true,headphones:true,connectionChecked:true};
function result(c={},e={},g={},modern=false){
 const row={...original,...e};
 finish({...game,...g},{...call,...c},row,modern);
 return row;
}
test('availability survives ordinary calls, including a missed or failed call, with checks and invitation history unchanged',()=>{
 for(const outcome of ['ended','missed','failed','cancelled'])for(const callStatus of ['accepted','checked','released','available']){
  assert.deepEqual(result({outcome},{callStatus}),{...original,callStatus});
 }
});
test('unrung preparations do not exclude the player or clear an older lottery invitation',()=>{
 const expired={outcome:'failed',ringUntil:null,heardCheckpointAt:null,previousInvitationId:null};
 assert.equal(result(expired).callId,undefined);
 assert.equal(result(expired).callStatus,'checked');
 assert.equal(result({...expired,previousInvitationId:'older'}).callId,'older');
 assert.equal(result({...expired,ringUntil:55}).callId,'this');
 assert.equal(result(expired,{callId:'different'}).callId,'different');
});
test('declining, withdrawal and blocks are respected without auto-enrolment',()=>{
 assert.equal(result({outcome:'declined'}).callStatus,'declined');
 for(const status of ['withdrawn','declined','none','done'])assert.equal(result({},{callStatus:status}).callStatus,status);
 for(const entry of [{callConsentAt:null},{callConsentEnabled:false},{parentConsent:false},{callConsentChoice:'no'},{blocked:true},{revokedAt:12},{callPermission:false}]){
  assert.equal(result({},entry).callStatus,'done');
 }
 assert.equal(result({},{},{blockedAccounts:['a']}).callStatus,'done');
 assert.equal(result({},{micChecked:false}).micChecked,false);
});
test('no change to Milo, V5 or automated call cues',()=>{
 assert.equal(result({}, {},{brandId:'milo'},true).callStatus,'done');
 assert.equal(result({callProfile:'vlampie-v5-prepared-v1'}, {},{},true).callStatus,'done');
 assert.equal(result({source:'random'}).callStatus,'done');
});
