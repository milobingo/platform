import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './live-calls-fixture.mjs'
import {productionAction} from '../server/production.js'
import {playerProduction} from '../server/production-model.js'
import {saveFamilyCallConsent,normalizeCallConsent} from '../server/family-call-consent.js'
import {callConsentDecision} from '../public/family-call-consent.js'
for(const variant of ['cancel','decline','finish','expired']){
 test('Vlampie ordinary call through the actual SQLite handlers '+variant,async t=>{
  const h=await fixture(t)
  await h.bingo.mutate(h.game.id,{},game=>{game.brandId='vlampie';game.participation[0].callConsentChoice='yes'})
  const start=()=>h.invoke('host',{action:'prepare',entryId:h.entryId,characterId:'vlampie',context:{callName:'Sam'}})
  const read=async()=> (await h.bingo.game(h.game.id)).data
  await start()
  const call=await h.current()
  assert.equal(call.phase,'preparing')
  if(variant==='expired'){
   await h.calls.mutate('host',c=>{c.createdAt=Date.now()-620000;return c})
   await h.invoke('host')
  }else if(variant==='cancel')await h.step('host','cancel')
  else {
   await h.step('host','ring')
   if(variant==='decline')await h.step('player','decline')
   else{
    await h.step('player','answer',{checkpointId:call.checkpoint.id,heardLastNumber:27,cardsUpdated:true,youtubeMuted:true})
    await h.step('host','finish')
   }
  }
  assert.equal((await h.current()).phase,'returning')
  assert.equal((await read()).state.drawHold.callId,call.id)
  await h.step('host','confirm-return',{manual:true,note:'Testfamilie controleerde de kaart.',confirmed:true})
  await h.step('host','resume-draw')
  const g=await read()
  assert.deepEqual(g.state.drawn,[7,13,27])
  assert.equal(g.state.drawHold,null)
  assert.equal((await h.current()).phase,'completed')
  const p=g.participation[0]
  assert.equal(p.callStatus,variant==='decline'?'declined':'accepted')
  if(['cancel','expired'].includes(variant))assert.equal(p.callId,undefined)
  else assert.equal(p.callId,call.id)
  if(variant!=='decline'){
    await start()
    assert.notEqual((await h.current()).id,call.id)
    assert.equal((await h.current()).phase,'preparing')
  }
 })
}

async function ordinary(t){
 const h=await fixture(t)
 await h.bingo.mutate(h.game.id,{},game=>{
  game.brandId='vlampie'
  Object.assign(game.participation[0],{callConsentChoice:'yes',callConsentChoiceAt:Date.now()-4000})
  game.callConsentRevisions={family:4}
 })
 const read=async()=> (await h.bingo.game(h.game.id)).data
 const start=()=>h.invoke('host',{action:'prepare',entryId:h.entryId,characterId:'vlampie',context:{callName:'Sam'}})
 async function post(action,role,body,status=200){
  const req=h.req(role,body,{path:'/api/bingo/games/'+h.game.id+'/'+action})
  const user=role==='player'?'family':'host',email=user+'@example.test',id=h.game.id
  const options={requestId:crypto.randomUUID()},ownOptions={...options,accountId:user,email}
  try{
   const data=await productionAction({action,request:req,body,row:await h.bingo.game(id),store:h.bingo,id,user,email,
    admin:role==='host',env:h.env,options,ownOptions,hostGame:game=>game,
    playerGame:(game,account)=>({production:playerProduction(game,account)}),json:data=>data})
   assert.equal(status,200)
   return data
  }catch(error){
   if(status===200)throw error
   assert.equal(error.status,status,error.message)
   return {error}
  }
 }
 const signup=(revision,status=200)=>post('participation','player',{
  kind:'call',profileId:'sophie',enabled:true,consent:true,parentConsent:true,
  micChecked:true,headphones:true,connectionChecked:true,expectedConsentRevision:revision
 },status)
 const resume=async()=>{
  await h.step('host','confirm-return',{manual:true,note:'Testfamilie controleerde de kaart.',confirmed:true})
  await h.step('host','resume-draw')
 }
 return {h,read,start,post,signup,resume}
}

test('Decline invalidates outstanding device checks immediately, without withdrawing family permission',async t=>{
 const {h,read,start,post,signup,resume}=await ordinary(t)
 await start()
 await h.step('host','ring')
 const before=(await read()).participation[0],requestId=crypto.randomUUID()
 await h.step('player','decline',{requestId})
 await h.step('player','decline',{requestId})
 const g=await read(),p=g.participation[0]
 assert.equal(g.callConsentRevisions.family,5)
 assert.equal(p.callStatus,'declined')
 assert.equal(callConsentDecision(p),'yes')
 for(const key of ['callConsentChoice','callConsentChoiceAt','callConsentAt','parentConsent','callConsentEnabled'])assert.equal(p[key],before[key])
 assert.equal(g.state.drawHold.callId,(await h.current()).id)
 assert.equal((await signup(4,409)).error.code,'call_consent_conflict')
 assert.equal((await signup(undefined,409)).error.code,'call_consent_conflict')
 const stale=normalizeCallConsent({choice:'all',profileIds:['sophie','sam'],selectedProfileIds:['sophie','sam'],parentConsent:true,expectedRevision:4})
 await assert.rejects(h.bingo.mutate(g.id,{accountId:'family',email:'family@example.test'},
  (game,family,at)=>saveFamilyCallConsent(game,family,'family',stale,at)),{code:'call_consent_conflict'})
 await resume()
 assert.equal((await signup(4,409)).error.code,'call_consent_conflict')
 assert.equal((await read()).participation[0].callStatus,'declined')
 assert.equal((await read()).callConsentRevisions.family,5)
})

test('A later explicit signup survives the pending return, replay and resuming the old call',async t=>{
 const {h,read,start,signup,resume}=await ordinary(t)
 await start()
 const old=await h.current(),requestId=crypto.randomUUID()
 await h.step('host','ring')
 await h.step('player','decline',{requestId})
 const fresh=await signup(5)
 assert.equal(fresh.game.production.callConsentRevision,6)
 const p=(await read()).participation[0]
 assert.equal(p.callStatus,'accepted')
 await h.step('player','decline',{requestId})
 assert.equal((await read()).state.drawHold.callId,old.id)
 await resume()
 const g=await read()
 assert.deepEqual(g.participation[0],p)
 assert.equal(g.callConsentRevisions.family,6)
 assert.equal(g.state.drawHold,null)
 assert.deepEqual(g.state.drawn,[7,13,27])
 await start()
 assert.notEqual((await h.current()).id,old.id)
})

for(const role of ['player','host'])test('Ordinary '+role+' rejection blocks a delayed positive participation request',async t=>{
 const {h,read,post,signup}=await ordinary(t)
 if(role==='player')await post('participation',role,{kind:'accept',profileId:'sophie',accept:false})
 else await post('call-status',role,{entryId:h.entryId,status:'declined'})
 assert.equal((await read()).callConsentRevisions.family,5)
 assert.equal((await signup(4,409)).error.code,'call_consent_conflict')
 assert.equal((await read()).participation[0].callStatus,'declined')
 assert.equal(callConsentDecision((await read()).participation[0]),'yes')
})
