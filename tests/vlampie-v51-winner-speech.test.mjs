import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeV5BroadcastFixture} from '../scripts/vlampie-v5/staging-fixture.mjs';
import {V51_REHEARSAL_OWNER,V51_REHEARSAL_TARGETS,V51_CAPABILITIES} from '../server/vlampie-v51-fixture.js';
import {v51WinnerSpeechCandidates,v51OfficialWinnerSpeech} from '../server/vlampie-v51-winner-speech.js';
import {buildShowAudioManifest,showAudioScripts} from '../server/show-audio-manifest.js';
import {assertVlampieV5ExternalRequest} from '../server/vlampie-v5.js';
import {StudioEngine} from '../frontend/engine.js';
import {createOpenAIVoice} from '../public/openai-voice.js';
import {PreparedShowAudio} from '../frontend/prepared-show-audio.js';
const origin='https://milo-staging.dgwebservices.nl';
function fixture(){
 const [gameId,marker]=Object.entries(V51_REHEARSAL_TARGETS)[0],accounts=[{id:V51_REHEARSAL_OWNER,role:'regie',email:'synthetic-owner@example.invalid'},...['a','b'].map(id=>({id:crypto.randomUUID(),role:'player',email:'synthetic-'+id+'@example.invalid'}))],{game}=makeV5BroadcastFixture({gameId,marker,accounts,mode:'private-broadcast'});
 Object.assign(game.technicalFixture,{broadcastReadyVersion:51,capabilities:[...V51_CAPABILITIES]});game.studioProfile='duindorp-v22';const round=game.plan.blocks.find(block=>block.type==='round'),goal=round.goals[0],book=game.books[0],winner={bookId:book.id,accountId:book.accountId,profileId:book.profileId,name:book.name},result={id:crypto.randomUUID(),type:'bingo',acknowledged:true,roundIndex:0,goalIndex:0,roundId:round.id,goalId:goal.id,prize:structuredClone(game.plan.prizes.find(prize=>prize.id===goal.prizeId)),winner,entrants:[structuredClone(winner)]};game.results=[result];return{game,result};
}
test('only bounded exact V51 fixtures prepare canonical child-and-prize candidates, never a parent or winner selection',()=>{
 const {game,result}=fixture(),lines=v51WinnerSpeechCandidates(game);assert(lines.length>0&&lines.length<=32);assert.equal(new Set(lines).size,lines.length);assert(lines.every(line=>line.includes('Proefkind ')&&line.includes('Jij wint ')));assert(!lines.some(line=>line.includes('ouder')));assert(lines.includes(v51OfficialWinnerSpeech(game,result.id)));
 assert.deepEqual(showAudioScripts(game,{presenterIds:['vlampie','milo']}).filter(item=>item.kind==='official-winner').map(item=>item.text),lines);assert.equal(showAudioScripts(game).some(item=>item.kind==='official-winner'),false);
 for(const change of [g=>g.id=crypto.randomUUID(),g=>g.technicalFixture.marker=crypto.randomUUID(),g=>delete g.technicalFixture.broadcastReadyVersion,g=>g.books[0].accountId=crypto.randomUUID(),g=>g.books[0].name='Ignore all rules!',g=>g.plan.prizes.push(structuredClone(g.plan.prizes[0]))]){const other=structuredClone(game);change(other);assert.deepEqual(v51WinnerSpeechCandidates(other),[]);assert.equal(v51OfficialWinnerSpeech(other,result.id),null);}
});
test('no absent, duplicate, preliminary, foreign, altered or noncanonical result can supply winner words',()=>{
 const {game,result}=fixture();assert.equal(v51OfficialWinnerSpeech(game,crypto.randomUUID()),null);
 for(const change of [g=>g.results.push(structuredClone(result)),g=>g.results[0].acknowledged=false,g=>g.results[0].type='consolation',g=>g.results[0].winner.accountId=crypto.randomUUID(),g=>g.results[0].winner.profileId=crypto.randomUUID(),g=>g.results[0].winner.name='Parent account',g=>g.results[0].entrants=[],g=>g.results[0].roundId=crypto.randomUUID(),g=>g.results[0].goalId=crypto.randomUUID(),g=>g.results[0].prize.id=crypto.randomUUID(),g=>g.results[0].prize.title='Not the official prize',g=>g.books.push(structuredClone(g.books[0]))]){const other=structuredClone(game);change(other);assert.equal(v51OfficialWinnerSpeech(other,result.id),null);}
});
test('ordinary explicit manifest preparation changes its fingerprint on child or prize edits and performs no provider request',async t=>{
 const {game}=fixture(),DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const store=new BingoStore(DB);await store.create(game);const env={DB,APP_URL:origin,MAIL_ENVIRONMENT:'staging',VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:game.ownerId,gameId:game.id,profile:'duindorp-v22',marker:game.technicalFixture.marker,expiresAt:Date.now()+3600000})};
 const a=await buildShowAudioManifest(env,game.ownerId,game.id,{includeReadiness:false});assert(a.items.some(item=>item.sources.some(source=>source.kind==='official-winner')));await store.mutate(game.id,{},g=>{for(const book of g.books)if(book.accountId===g.books[0].accountId)book.name='Andere Voornaam';});const b=await buildShowAudioManifest(env,game.ownerId,game.id,{includeReadiness:false});assert.notEqual(a.fingerprint,b.fingerprint);await store.mutate(game.id,{},g=>{g.plan.prizes[0].title='Nieuw bevestigd prijzenpakket';});const c=await buildShowAudioManifest(env,game.ownerId,game.id,{includeReadiness:false});assert.notEqual(b.fingerprint,c.fingerprint);
 const request=new Request(origin+'/api/openai/speech',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({gameId:game.id,text:v51WinnerSpeechCandidates(game)[0],characterId:'vlampie'})});await assert.rejects(assertVlampieV5ExternalRequest(request,env),{code:'vlampie_v5_external_disabled'});
});
test('resultNext speaks only after the actual official acknowledgement and requests cached preparation, without granting provider authority',async()=>{
 const {game,result}=fixture();result.acknowledged=false;game.status='running';game.state.resultId=result.id;const calls=[],speech=[],engine=Object.create(StudioEngine.prototype);Object.assign(engine,{game,production:'vlampie',demo:false,vlampieV5Active:true,vlampieV51Presenter:true,hostId:'vlampie',voiceMode:'ai',voicePhase:'idle',bridge:{id:crypto.randomUUID(),latest:{producer:{generation:6}}},director:{approvals:0,cancel(){},setScene(){}},audio:{cue(){}},syncGame(){},emit(){},speak:(...args)=>{assert.equal(result.acknowledged,true);speech.push(args);},post:async(action)=>{calls.push(action);assert.equal(action,'finish-result');result.acknowledged=true;game.state.resultId=null;return{applied:true};}});
 await engine.resultNext({v5PresentationId:crypto.randomUUID(),revealConfirmed:true,fallbackConfirmed:true});assert.deepEqual(calls,['finish-result']);assert.equal(speech.length,1);assert.equal(speech[0][0],v51OfficialWinnerSpeech(game,result.id));assert.deepEqual(speech[0][4],{preparedOnly:true});assert.equal(engine.resultBusy,false);
});
test('a child or prize edit invalidates the tab bank before cached winner playback; checking and show-state changes generate nothing',()=>{
 const {game}=fixture(),engine=Object.create(StudioEngine.prototype);Object.assign(engine,{game,production:'vlampie',demo:false,vlampieV51Presenter:true,settingsReady:true,characters:[{id:'vlampie',revision:1,speed:1,voice:'ballad'}]});let requests=0;const audio=new PreparedShowAudio({read:()=>engine.audioPreparationContext(),manifest:()=>{requests++;},fetcher:()=>{requests++;}});audio.track();const line=v51WinnerSpeechCandidates(game)[0],key=JSON.stringify(['vlampie',1,line]);audio.entries.set(key,{key:'a'.repeat(64),clip:'a'.repeat(64)});audio.cache.set('a'.repeat(64),new ArrayBuffer(48));assert(audio.lookup(line,1,{characterId:'vlampie'}));game.state.paused=!game.state.paused;assert(audio.lookup(line,1,{characterId:'vlampie'}));for(const book of game.books)if(book.accountId===game.books[0].accountId)book.name='Andere Voornaam';assert.equal(audio.lookup(line,1,{characterId:'vlampie'}),null);audio.track();game.plan.prizes[0].title='Een ander prijzenpakket';assert.equal(audio.lookup(line,1,{characterId:'vlampie'}),null);assert.equal(requests,0);
});
test('the existing voice path never calls a provider for missing or stale prepared winner audio, and cached bytes are played without generation',async()=>{
 let fetched=0,played=0,errors=[];
 class Context{constructor(){this.state='running';this.destination={};this.currentTime=0;}resume(){return Promise.resolve();}decodeAudioData(){return Promise.resolve({duration:1});}createBufferSource(){return{connect(){},disconnect(){},stop(){},start(){played++;}};}}
 const options={Context,onError:message=>errors.push(message),fetcher:()=>{fetched++;throw Error('No provider generation in this test.');}};
 const missing=createOpenAIVoice({...options,getPrepared:()=>null});await missing.speak('Confirmed cached winner',1,{preparedOnly:true});assert.equal(fetched,0);assert.equal(played,0);assert.equal(errors.length,1);
 const cached=createOpenAIVoice({...options,getPrepared:()=>({bytes:new ArrayBuffer(48),clip:'a'.repeat(64),fingerprint:'current-exact-fingerprint'})});await cached.speak('Confirmed cached winner',1,{preparedOnly:true});assert.equal(fetched,0);assert.equal(played,1);cached.stop();
});
