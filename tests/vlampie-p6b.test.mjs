// Isolated component proof; no actual Auth, native renderer or AV assertion.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,rename,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {makeP6BFixture} from '../scripts/vlampie-p6b/fixture.mjs';
import * as p from '../server/vlampie-p6b-fixture.js';
import {isVlampieV51Fixture} from '../server/vlampie-v51-fixture.js';
import {isNativePresentationBroadcast} from '../server/native-presentation-policy.js';
import {isOudejaarsShow} from '../server/vlampie-v5-minigames.js';
import {activateBlock,settleWindow} from '../server/bingo-model.js';
import {v51PresenterConfiguration,v51CallAllowed} from '../server/vlampie-v51-presenter-scope.js';
import {assertVlampieV5ExternalRequest} from '../server/vlampie-v5.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeLiveCall,returnLiveCall,transitionLiveCall} from '../server/live-call-model.js';
import {p6bReturnCandidates} from '../public/p6b-return-cue.js';
import {showAudioScripts} from '../server/show-audio-manifest.js';
import {isV51NativeBinding} from '../scripts/vlampie-v51/native-call-projection.mjs';
import {atomicJson} from '../scripts/vlampie-v5/adapter.mjs';
import {PreparedShowAudio} from '../frontend/prepared-show-audio.js';
import {v51CallSpeechView} from '../server/vlampie-v51-call-media.js';
const uuid=()=>crypto.randomUUID();
const manifest={gameId:p.P6B_GAME,marker:p.P6B_MARKER,accounts:[p.P6B_OWNER,...p.P6B_ACCOUNTS].map((id,i)=>({id,role:i?'player':'regie',email:'synthetic-'+i+'@example.invalid'}))};
const fresh=()=>makeP6BFixture(manifest).game;
const environment=(game=fresh())=>({APP_URL:p.P6B_ORIGIN,MAIL_ENVIRONMENT:'staging',VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:p.P6B_ORIGIN,gameId:game.id,ownerId:game.ownerId,profile:'duindorp-v22',marker:p.P6B_MARKER,expiresAt:Date.now()+3600000})});
test('P6B call readiness uses one fresh settings read for all twelve Vlampie-only entries',async t=>{
 const game=fresh(),DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());let reads=0;const execute=DB.execute;DB.execute=(sql,...args)=>{if(sql.includes('FROM show_character_settings'))reads++;return execute(sql,...args);};
 const env={...environment(game),DB,SETTINGS:{get:async()=>null}},view=await v51CallSpeechView(env,game);
 assert.equal(reads,1);assert.equal(view.entries.length,12);assert(view.entries.every(item=>item.characterId==='vlampie'));assert.equal(view.allowAI,false);assert.equal(view.cacheOnly,true);assert.equal(view.ready,0);
 reads=0;assert.equal(await v51CallSpeechView({...env,MAIL_ENVIRONMENT:'production'},game),null);assert.equal(reads,0);
});
test('only the exact new draft has the canonical Oudejaar/native scope, separate from historic V51 and production',()=>{
 const g=fresh();assert(p.isP6BFixture(g));assert(isOudejaarsShow(g));assert(!isVlampieV51Fixture(g));assert(isNativePresentationBroadcast(environment(g),g));assert.equal(g.status,'draft');assert.equal(g.results.length,0);assert.equal(g.state.drawn.length,0);
 for(const mutate of [g=>g.id=uuid(),g=>g.ownerId=uuid(),g=>g.technicalFixture.marker=uuid(),g=>g.testOnly=false,g=>g.technicalFixture.hidden=false,g=>g.origin='https://milo.dgwebservices.nl',g=>g.rehearsalAccounts.reverse(),g=>g.technicalFixture.p6b.preparedAudioOnly=false,g=>g.technicalFixture.capabilities=['gpt-live'],g=>g.plan.blocks.reverse(),g=>g.plan.blocks.find(b=>b.id==='v31-loting-1').type='story',g=>g.plan.blocks.find(b=>b.type==='round').goals[0].patternId='patroon-vol',g=>g.plan.patterns[0].cells.pop()]){const changed=structuredClone(g);mutate(changed);assert(!p.isP6BFixture(changed));assert(!isNativePresentationBroadcast(environment(g),changed));}
 assert(!isNativePresentationBroadcast({...environment(g),MAIL_ENVIRONMENT:'production'},g));
 const expired=environment(g);expired.VLAMPIE_V5_BROADCAST_REHEARSAL=JSON.stringify({...JSON.parse(expired.VLAMPIE_V5_BROADCAST_REHEARSAL),expiresAt:Date.now()-1});assert(!isNativePresentationBroadcast(expired,g));assert(isOudejaarsShow(g));
 assert(isV51NativeBinding({environment:p.P6B_ORIGIN,gameId:g.id}));assert(!isV51NativeBinding({environment:'https://milo.dgwebservices.nl',gameId:g.id}));assert(!isV51NativeBinding({environment:p.P6B_ORIGIN,gameId:uuid()}));
});
test('ten server-settled ties preserve cards/winners and alias the full Oudejaar rotation exactly once',()=>{
 const g=fresh(),cards=JSON.stringify(g.books.map(b=>b.cards)),codes=[];g.status='running';
 for(const [blockIndex,block]of g.plan.blocks.entries())if(block.type==='round')for(let goalIndex=0;goalIndex<block.goals.length;goalIndex++){
  activateBlock(g,blockIndex,goalIndex);const s=g.state,now=Date.now();s.drawn=g.books[0].cards[s.roundIndex].filter(Number.isInteger);
  const claims=[g.books[0],g.books[2]].map(b=>({id:uuid(),bookId:b.id,accountId:b.accountId,profileId:b.profileId,name:b.name,ticket:b.ticket,status:'valid',completeAt:s.drawn.length}));
  s.window={id:uuid(),status:'open',startedAt:now-30000,endsAt:now-1,claims,announcements:claims.map(c=>({id:uuid(),accountId:c.accountId}))};
  const r=settleWindow(g,now);assert.equal(r.minigame,r.oudejaarsSpel);assert(!r.presentationFallback);assert.equal(r.entrants.length,2);assert(claims.some(c=>c.id===r.winner.id));codes.push(r.minigame);
  assert.equal(settleWindow(g,now),null);r.acknowledged=true;g.state.resultId=null;g.state.phase='running';
 }
 assert.deepEqual(codes,['plingo','wheel','race','stack','case','pusher','midnight','plingo','wheel','midnight']);assert.equal(JSON.stringify(g.books.map(b=>b.cards)),cards);assert.equal(g.results.length,10);
});
test('P6B is cache/prepared only; generation, live AI, whispers, mail and legacy raffle stay closed',async t=>{
 const g=fresh(),env=environment(g),DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());env.DB=DB;await new BingoStore(DB).create(g);
 const scope=v51PresenterConfiguration(env,g);assert.equal(scope.allowAI,false);assert.equal(scope.cacheOnly,true);
 const c={callProfile:'vlampie-v51-presenter-v1',gameId:g.id,characterId:'vlampie',mode:'prepared'};assert(v51CallAllowed(env,g,c));assert(!v51CallAllowed(env,g,{...c,mode:'ai'}));
 const request=(path,body={})=>new Request(p.P6B_ORIGIN+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({gameId:g.id,...body})});
 await assertVlampieV5ExternalRequest(request('/api/openai/show-audio'),env);await assertVlampieV5ExternalRequest(request('/api/openai/speech',{cacheOnly:true}),env);
 for(const [path,body]of [['/api/openai/speech',{}],['/api/openai/speech',{preparationIntent:'show-audio-button-v1',expectedKey:'a'.repeat(64)}],['/api/live-calls/realtime',{}],['/api/live-calls/whisper',{}],['/api/openai/reply',{}],['/api/mail',{}],['/api/bingo/games/'+g.id+'/raffle',{}]])await assert.rejects(assertVlampieV5ExternalRequest(request(path,body),env),{code:'vlampie_v5_external_disabled'});
});
test('all P6B return texts are finite prepared scripts; current cue hearing is mandatory after fresh private frames',()=>{
 const g=fresh(),b=g.books[0],now=Date.now(),entry={id:uuid(),accountId:b.accountId,profileId:b.profileId,name:b.name};
 const c=makeLiveCall(g,entry,{clientId:uuid(),outputId:uuid(),character:{id:'vlampie',name:'Teststem'},context:{},maxSeconds:45},now);c.callProfile='vlampie-v51-presenter-v1';c.mode='prepared';c.privateProgramme=true;c.resourcesClosed=true;returnLiveCall(c,'ended','',now);
 const scripts=showAudioScripts(g,{presenterIds:['vlampie']});assert(p6bReturnCandidates().includes(c.returnState.cue.text));assert(scripts.some(s=>s.text===c.returnState.cue.text));
 const info={source:'private-livekit-programme-and-parent-confirmation',normalShowConfirmed:true,ready:true,audible:true,framePresent:true,roomConnected:true,audioPlaying:true,muted:false,volume:100,decodedFrames:2,observedAt:now+1,lastDecodedFrameAt:now+1,simulated:false},body={checkpointId:c.checkpoint.id,confirmed:true,playbackInfo:info};
 assert.throws(()=>transitionLiveCall(c,'player-returned','player',body,now+2));
 c.returnState.cue.publishedAt=now+1;info.heardCurrentCue=true;info.cueId=uuid();info.cueLastNumber=c.returnState.cue.lastNumber;assert.throws(()=>transitionLiveCall(c,'player-returned','player',body,now+2));
 info.cueId=c.returnState.cue.id;transitionLiveCall(c,'player-returned','player',body,now+2);assert.equal(c.returnState.playerConfirmedAt,now+2);
});
test('missing P6B prepared clips never produce a speech generation request',async()=>{
 let fetched=0;const audio=new PreparedShowAudio({read:()=>({enabled:true,cacheOnly:true,identity:'p6b',gameId:p.P6B_GAME}),manifest:async()=>({fingerprint:'test',items:[{key:'a'.repeat(64),text:'Neutrale testcue',characterId:'vlampie',speed:1,ready:false}]}),fetcher:async()=>{fetched++;throw Error('must not fetch');}});
 await assert.rejects(audio.prepare({retry:true}),/ontbreken/);assert.equal(fetched,0);assert.equal(audio.state.complete,false);assert.match(audio.state.error,/voorbereid|ontbre|beschikbaar/i);
});
test('Windows rename retries the same bytes and cleans a failed temporary file without replacing the old packet',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'p6b-atomic-'));t.after(()=>rm(dir,{recursive:true,force:true}));const path=join(dir,'packet.json');await writeFile(path,'old');let attempts=0,bytes;
 await atomicJson(path,{sequence:42},{platform:'win32',replace:async(a,b)=>{const actual=await readFile(a,'utf8');bytes??=actual;assert.equal(actual,bytes);if(++attempts<3)throw Object.assign(Error('busy'),{code:'EACCES'});await rename(a,b);}});assert.equal(attempts,3);assert.equal(JSON.parse(await readFile(path)).sequence,42);
 await assert.rejects(atomicJson(path,{sequence:43},{platform:'win32',replace:async()=>{throw Object.assign(Error('full'),{code:'ENOSPC'});}}),{code:'ENOSPC'});assert.deepEqual(await readdir(dir),['packet.json']);assert.equal(JSON.parse(await readFile(path)).sequence,42);
});
