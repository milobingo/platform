// Independent QA. Isolated synthetic objects/SQLite only, no staging writes,
// credentials, providers, devices, recordings or audiovisual acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFile,mkdir,mkdtemp,writeFile,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const root=new URL('../',import.meta.url).pathname;
const imp=path=>import(pathToFileURL(join(root,path)).href);
const {makeP6BFixture}=await imp('scripts/vlampie-p6b/fixture.mjs');
const {P6B_GAME,P6B_OWNER,P6B_MARKER,P6B_ORIGIN,P6B_ACCOUNTS,isP6BFixture}=await imp('server/vlampie-p6b-fixture.js');
const {isVlampieV51Fixture}=await imp('server/vlampie-v51-fixture.js');
const {isNativePresentationFixture}=await imp('server/native-presentation-fixture.js');
const {isNativePresentationBroadcast}=await imp('server/native-presentation-policy.js');
const {isOudejaarsShow}=await imp('server/vlampie-v5-minigames.js');
const {v51PresenterConfiguration,v51CallAllowed}=await imp('server/vlampie-v51-presenter-scope.js');
const {assertVlampieV5ExternalRequest}=await imp('server/vlampie-v5.js');
const {activateBlock,activeGoal,completionIndex,reserveBall,commitBall,beginBingo,claimBook,settleWindow,playerGame}=await imp('server/bingo-model.js');
const {BingoStore}=await imp('server/bingo-store.js');
const {createSqliteDatabase}=await imp('server/node-storage.js');
const {handleOpenAI}=await imp('server/openai.js');
const {handleBingo}=await imp('server/bingo.js');
const {startV51NativeResult,completeV51NativeResult,assertV51ResultEnd,assertV51ResultProducer}=await imp('server/vlampie-v51-result.js');
const {v51ActiveResultTimeline,v51ResultTimelineView}=await imp('server/vlampie-v51-result-timeline.js');
const {programMediaClock,syncProgramMediaClock}=await imp('server/vlampie-v5-program-media.js');
const {prepareVlampieV5Result,assertVlampieV5ResultRelease,fallbackVlampieV5Presentation,vlampieV5ProgramProjection}=await imp('server/vlampie-v5-results.js');
const {atomicJson}=await imp('scripts/vlampie-v5/adapter.mjs');
const {makeLiveCall,returnLiveCall,transitionLiveCall}=await imp('server/live-call-model.js');
const {p6bReturnCandidates}=await imp('public/p6b-return-cue.js');
const {showAudioScripts}=await imp('server/show-audio-manifest.js');
const {LiveCallRuntime}=await imp('frontend/live-call-runtime.js');

const accounts=[{id:P6B_OWNER,role:'regie',email:'qa-owner@example.invalid'},...P6B_ACCOUNTS.map((id,i)=>({id,role:'player',email:'qa-family-'+i+'@example.invalid'}))];
const fresh=()=>makeP6BFixture({gameId:P6B_GAME,marker:P6B_MARKER,accounts},Date.now()).game;
function scope(game,now=Date.now()) {return {APP_URL:P6B_ORIGIN,MAIL_ENVIRONMENT:'staging',VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:P6B_ORIGIN,ownerId:game.ownerId,gameId:game.id,profile:'duindorp-v22',marker:P6B_MARKER,expiresAt:now+3600000})};}
const req=(path,body={})=>new Request(P6B_ORIGIN+path,{method:'POST',headers:{Origin:P6B_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify(body)});
const clone=structuredClone;
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('QA scope: fresh canonical fixture has no V51 AI rights, outcomes or started show',()=>{
 const g=fresh(),env=scope(g);
 assert.equal(isP6BFixture(g),true);assert.equal(isOudejaarsShow(g),true);assert.equal(isVlampieV51Fixture(g),false);assert.equal(isNativePresentationFixture(g),true);assert.equal(isNativePresentationBroadcast(env,g),true);
 assert.equal(g.status,'draft');assert.equal(g.startedAt,undefined);assert.equal(g.results.length,0);assert.equal(g.state.drawn.length,0);assert.equal(g.state.roundIndex,-1);
 assert.equal(g.plan.blocks.filter(b=>b.type==='round').length,4);assert.equal(g.plan.blocks.filter(b=>/^v31-loting-/.test(b.id)).length,3);
 assert.deepEqual(g.books[0].cards,g.books[2].cards);assert.notEqual(g.books[0].accountId,g.books[2].accountId);
 const p=v51PresenterConfiguration(env,g);assert.equal(p.allowAI,false);assert.equal(p.cacheOnly,true);assert.deepEqual(p.presenters,['vlampie']);
 const c={callProfile:'vlampie-v51-presenter-v1',gameId:g.id,characterId:'vlampie',mode:'prepared'};
 assert.equal(v51CallAllowed(env,g,c),true);assert.equal(v51CallAllowed(env,g,{...c,mode:'ai'}),false);assert.equal(v51CallAllowed(env,g,{...c,characterId:'milo'}),false);
 assert.equal(v51CallAllowed(env,g,{...c,gameId:randomUUID()}),false);
 assert.equal(isNativePresentationBroadcast({...env,MAIL_ENVIRONMENT:'production'},g),false);
 const expired=JSON.parse(env.VLAMPIE_V5_BROADCAST_REHEARSAL);expired.expiresAt=Date.now()-1;
 assert.equal(isNativePresentationBroadcast({...env,VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify(expired)},g),false);
 assert.equal(isOudejaarsShow(g),true,'pure show classification stays stable after a runtime lease expires');
});

test('QA actual model claims: all ten P6B ties use the canonical rotation alias without changing cards or winner eligibility',()=>{
 const fixture=makeP6BFixture({gameId:P6B_GAME,marker:P6B_MARKER,accounts}),game=fixture.game,cardHash=digest(game.books.map(b=>b.cards)),families=new Map(fixture.families.map(f=>[f.accountId,f.family]));game.status='running';let now=Date.now(),commits=0;
 const rounds=game.plan.blocks.map((b,i)=>({b,i})).filter(({b})=>b.type==='round');
 for(const {b,i}of rounds)for(let gi=0;gi<b.goals.length;gi++){
  activateBlock(game,i,gi,now++);const book=game.books[0],pattern=activeGoal(game).pattern;
  while(completionIndex(book.cards[game.state.roundIndex],pattern,game.state.drawn)===null){const pending=reserveBall(game,now++);commitBall(game,pending.token,now++);commits++;}
  for(const candidate of [game.books[0],game.books[2]]){const f=families.get(candidate.accountId);beginBingo(game,f,candidate.accountId,randomUUID(),now++);const claim=claimBook(game,f,candidate.accountId,candidate.id,now++);assert.equal(claim.status,'valid');assert.equal(claimBook(game,f,candidate.accountId,candidate.id,now++).id,claim.id);}
  now=game.state.window.endsAt+1;const result=settleWindow(game,now++);assert.equal(result.entrants.length,2);assert.equal(result.minigame,result.oudejaarsSpel);assert.equal(result.presentationFallback,undefined);assert(result.entrants.some(e=>e.bookId===result.winner.bookId));const count=game.results.length;assert.equal(settleWindow(game,now),null);assert.equal(game.results.length,count);
  // This is a result-selection model test. No native/media release is claimed.
  result.acknowledged=true;game.state.phase='running';game.state.resultId=null;
 }
 assert.equal(game.results.length,10);assert.equal(new Set(game.results.map(r=>r.minigame)).size,7);assert.equal(game.results.at(-1).minigame,'midnight');assert.equal(digest(game.books.map(b=>b.cards)),cardHash);assert(commits>0&&commits<=300);
 const ordinary=fresh();delete ordinary.technicalFixture;delete ordinary.vlampieV5;assert.equal(isOudejaarsShow(ordinary),true);assert.equal(isNativePresentationFixture(ordinary),false);assert.equal(v51PresenterConfiguration(scope(ordinary),ordinary),null);
});

const tamper={
 gameId:g=>g.id=randomUUID(),ownerId:g=>g.ownerId=randomUUID(),origin:g=>g.origin='https://production.invalid',brand:g=>g.brandId='milo',testOnly:g=>g.testOnly=false,repetitie:g=>g.repetitie={version:1},
 tag:g=>g.technicalFixture.tag='ordinary',broadcastTag:g=>g.technicalFixture.broadcastTag='wrong',hidden:g=>g.technicalFixture.hidden=false,marker:g=>g.technicalFixture.marker=randomUUID(),fixtureGame:g=>g.technicalFixture.gameId=randomUUID(),fixtureOwner:g=>g.technicalFixture.ownerId=randomUUID(),
 v51Flag:g=>g.technicalFixture.v51=true,V51Upgrade:g=>g.technicalFixture.broadcastReadyVersion=51,AICapability:g=>g.technicalFixture.capabilities=['gpt-live'],noMarker:g=>delete g.technicalFixture.p6b,
 markerVersion:g=>g.technicalFixture.p6b.version=2,contract:g=>g.technicalFixture.p6b.contractVersion='old',run:g=>g.technicalFixture.p6b.runId='old',timeline:g=>g.technicalFixture.p6b.nativeTimeline=false,preparedOnly:g=>g.technicalFixture.p6b.preparedAudioOnly=false,extraMarker:g=>g.technicalFixture.p6b.allowAI=true,
 profile:g=>g.vlampieV5.profile='other',profileVersion:g=>g.vlampieV5.version=2,profileGame:g=>g.vlampieV5.gameId=randomUUID(),profileOwner:g=>g.vlampieV5.ownerId=randomUUID(),rehearsal:g=>g.vlampieV5.rehearsal=false,otherFamily:g=>g.rehearsalAccounts[0]=randomUUID(),extraFamily:g=>g.rehearsalAccounts.push(randomUUID()),swappedFamilies:g=>g.rehearsalAccounts.reverse(),
 lead:g=>g.plan.leadId='milo',extraBlock:g=>g.plan.blocks.push({id:'extra',type:'story'}),missingBlock:g=>g.plan.blocks.splice(0,1),blockOrder:g=>g.plan.blocks.reverse(),lotteryType:g=>g.plan.blocks.find(b=>b.id==='v31-loting-1').type='story',duplicateLottery:g=>g.plan.blocks.push(clone(g.plan.blocks.find(b=>b.id==='v31-loting-1'))),
 roundId:g=>g.plan.blocks.find(b=>b.type==='round').id='other',newBoard:g=>g.plan.blocks.find(b=>b.type==='round').newBoard=false,goalId:g=>g.plan.blocks.find(b=>b.type==='round').goals[0].id='other',goalPattern:g=>g.plan.blocks.find(b=>b.type==='round').goals[0].patternId='patroon-vol',goalPrize:g=>g.plan.blocks.find(b=>b.type==='round').goals[0].prizeId='prijs-hoofdprijs',goalCount:g=>g.plan.blocks.find(b=>b.type==='round').goals.pop(),
 cornerCells:g=>g.plan.patterns.find(p=>p.id==='patroon-hoeken').cells=[1,4,20,24],patternVariant:g=>g.plan.patterns[0].variant='rows',freeCenter:g=>g.plan.patterns[0].freeCenter=false,duplicatePattern:g=>g.plan.patterns.push(clone(g.plan.patterns[0])),missingPrize:g=>g.plan.prizes.pop(),prizeId:g=>g.plan.prizes[0].id='other',prizeOrder:g=>g.plan.prizes.reverse(),
};
for(const [name,mutate] of Object.entries(tamper))test('QA rejects P6B tamper: '+name,()=>{const g=fresh();mutate(g);assert.equal(isP6BFixture(g),false);assert.equal(isNativePresentationFixture(g),false);assert.equal(isVlampieV51Fixture(g),false);assert.equal(isOudejaarsShow(g),false);assert.equal(v51PresenterConfiguration(scope(g),g),null);});

test('QA cache-only/provider boundary: every P6B generation route denied, read-only verified-cache lookup allowed',async()=>{
 const game=fresh();let reads=0,providerCalls=0;
 const env={...scope(game),DB:{prepare:()=>({bind:()=>({first:async()=>{reads++;return {document:JSON.stringify(game)};}})})}};
 const originalFetch=globalThis.fetch;globalThis.fetch=async()=>{providerCalls++;throw Error('QA forbids all external network');};
 try{
  for(const [path,body] of [['/api/openai/speech',{cacheOnly:false}],['/api/openai/speech',{}],['/api/openai/speech',{cacheOnly:'true'}],['/api/openai/speech',{preparationIntent:'show-audio-button-v1',expectedKey:'a'.repeat(64)}],['/api/openai/settings',{}],['/api/openai/live-preview',{}],['/api/live-calls/realtime',{}],['/api/live-calls/realtime-stop',{}],['/api/live-calls/whisper',{}],['/api/mail/send',{}]]){
   await assert.rejects(assertVlampieV5ExternalRequest(req(path,{gameId:game.id,...body}),env),{code:'vlampie_v5_external_disabled'});
  }
  await assertVlampieV5ExternalRequest(req('/api/openai/speech',{gameId:game.id,cacheOnly:true}),env);
  await assertVlampieV5ExternalRequest(req('/api/openai/show-audio',{gameId:game.id}),env);
  await assert.rejects(assertVlampieV5ExternalRequest(req('/api/bingo/games/'+game.id+'/raffle'),env),{code:'vlampie_v5_external_disabled'});
  assert(reads>0);assert.equal(providerCalls,0);
 }finally{globalThis.fetch=originalFetch;}
});

test('QA actual speech handler: missing prepared clip returns409 before any credential or provider access',async t=>{
 const game=fresh(),DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());await new BingoStore(DB).create(game);let calls=0,secretReads=0;
 const SETTINGS={get:async key=>{if(/(?:openai|api[-_]?key|secret|provider)/i.test(key)){secretReads++;throw Error('Credential access forbidden in QA');}return null;}};
 const response=await handleOpenAI(req('/api/openai/speech',{gameId:game.id,characterId:'vlampie',text:'Neutrale QA testzin.',cacheOnly:true}),{...scope(game),DB,SETTINGS,AUTH_IDENTITY:{user:game.ownerId,admin:true}},async()=>{calls++;throw Error('Provider forbidden');});
 const body=await response.json();assert.equal(response.status,409,JSON.stringify(body));assert.equal(body.error.code,'speech_not_prepared');assert.equal(calls,0);assert.equal(secretReads,0);
});

function nativeFixture(){
 const game=fresh(),now=Date.now();game.status='running';game.studioProfile='duindorp-v22';game.privateBroadcast=true;game.privateBroadcastExpiresAt=now+3600000;
 activateBlock(game,game.plan.blocks.findIndex(b=>b.type==='round'),0,now);
 const entrants=[game.books[0],game.books[2]].map(b=>({bookId:b.id,accountId:b.accountId,profileId:b.profileId,name:b.name,ticket:b.ticket}));
 const result={id:randomUUID(),type:'bingo',epoch:game.state.epoch,roundIndex:0,goalIndex:0,minigame:'plingo',oudejaarsSpel:'plingo',winner:clone(entrants[0]),entrants,prize:{title:'Testprijs 1'},acknowledged:false};game.results.push(result);Object.assign(game.state,{resultId:result.id,phase:'result',goalWon:true,paused:true});
 const show={enabled:true,revision:1,commands:[],resultPresentations:{},engine:{id:randomUUID(),lastSeen:now,capabilities:{minigames:[{id:'plingo'}]}},grants:{engine:{id:randomUUID(),generation:6,expiresAt:now+3600000}},compositor:{id:randomUUID(),lastSeen:now,outputProof:{kind:'private-whip-rehearsal',source:'3d',videoActive:true,audioOwner:'existing-output',at:now,frameCounter:100}},programme:{source:'3d'}};
 const prep=prepareVlampieV5Result(game,show,result.id,now),nativeGeometry={frameCount:2460,frameRate:30,durationMs:82000,geometrySha256:'a'.repeat(64),nativeBuildSha256:'b'.repeat(64)};Object.assign(prep,{nativeStatus:'applied',nativeGeometry});
 const regieId=randomUUID(),state={producer:{id:regieId,gameId:game.id,generation:6,instanceId:randomUUID(),until:now+3600000},routing:true,output:{audioReady:true,generation:6,until:now+3600000},studio3d:{shows:{[game.id]:show}}},body={regieId,instanceId:state.producer.instanceId,generation:6,resultId:result.id,v5PresentationId:prep.id,revealConfirmed:true};game.state.control={id:regieId,until:now+3600000};
 return {game,result,show,prep,nativeGeometry,state,body,now,env:scope(game,now)};
}
function changeClock(h,fn,at){const before=clone(h.game);fn(h.game);syncProgramMediaClock(before,h.game,at);}

test('QA native P6B start is idempotent and keeps canonical result/cards/seed/mapping unpublished',()=>{
 const h=nativeFixture(),before=digest([h.result,h.game.books,h.prep.entrants,h.prep.winnerId,h.prep.seed]);
 const a=startV51NativeResult(h.game,h.state,h.body,h.env,h.now),b=startV51NativeResult(h.game,h.state,h.body,h.env,h.now);
 assert.equal(a.timeline.clockId,b.timeline.clockId);assert.equal(a.timeline.durationMs,82000);assert.equal(digest([h.result,h.game.books,h.prep.entrants,h.prep.winnerId,h.prep.seed]),before);
 assert.throws(()=>assertVlampieV5ResultRelease(h.game,h.show,h.body),{code:'v51_result_end_unconfirmed'});assert.equal(playerGame(h.game,P6B_ACCOUNTS[0]).results.length,0);
 const projected=vlampieV5ProgramProjection({gameId:h.game.id,caption:'PRIVATE-UNRELEASED-WINNER',speaking:true},{scene:'winner',gameStage:{result:h.result},winner:h.result.winner.name},h.game,h.env);
 assert.equal(projected.snapshot.vlampieV5.resultTimeline.durationMs,82000);assert.equal(projected.snapshot.show.gameStage,null);assert(!JSON.stringify(projected).includes('PRIVATE-UNRELEASED-WINNER'));
});

test('QA authenticated handler and SQLite CAS: two starts share one timeline, stale generation and premature release reject',async t=>{
 const h=nativeFixture(),DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());h.show.grants.compositor={id:randomUUID(),generation:6,expiresAt:h.now+3600000};
 const store=new BingoStore(DB);await store.create(h.game);await DB.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,1,?)').bind(h.game.ownerId,JSON.stringify(h.state)).run();
 const env={...h.env,DB,AUTH_IDENTITY:{user:h.game.ownerId,admin:true}},request=async(action,body={})=>{const r=req('/api/bingo/games/'+h.game.id+'/'+action,{requestId:randomUUID(),...h.body,...body}),headers=new Headers(r.headers);headers.set('X-Vlampie-Bingo','1');return handleBingo(new Request(r,{headers}),env);};
 assert.equal((await request('native-result-start',{generation:5})).status,409);
 const [a,b]=await Promise.all([request('native-result-start'),request('native-result-start')]);assert.equal(a.status,200,JSON.stringify(await a.clone().json()));assert.equal(b.status,200,JSON.stringify(await b.clone().json()));assert.equal((await a.json()).timeline.clockId,(await b.json()).timeline.clockId);
 assert.equal((await request('finish-result')).status,409);const saved=(await store.game(h.game.id)).data;assert.equal(saved.results[0].acknowledged,false);assert.equal(saved.events.filter(e=>e.type==='result-announced').length,0);
});

const badStart={
 wrongGeneration:h=>h.body.generation=5,wrongInstance:h=>h.body.instanceId=randomUUID(),wrongProducer:h=>h.body.regieId=randomUUID(),expiredProducer:h=>h.state.producer.until=h.now,wrongOutputGeneration:h=>h.state.output.generation=5,audioNotReady:h=>h.state.output.audioReady=false,expiredOutput:h=>h.state.output.until=h.now,wrongSource:h=>h.show.programme.source='2d',staleEngine:h=>h.show.engine.lastSeen=h.now-10000,expiredGrant:h=>h.show.grants.engine.expiresAt=h.now,staleProof:h=>h.show.compositor.outputProof.at=h.now-5000,wrongMix:h=>h.show.compositor.outputProof.audioOwner='other',noVideo:h=>h.show.compositor.outputProof.videoActive=false,hold:h=>h.game.state.drawHold={callId:randomUUID()},pending:h=>h.game.state.pending={},window:h=>h.game.state.window={status:'open'},missingConfirmation:h=>h.body.revealConfirmed=false,
 missingEngineTimestamp:h=>delete h.show.engine.lastSeen,futureEngineTimestamp:h=>h.show.engine.lastSeen=h.now+60000,missingProofTimestamp:h=>delete h.show.compositor.outputProof.at,futureProofTimestamp:h=>h.show.compositor.outputProof.at=h.now+60000,missingProducerDeadline:h=>delete h.state.producer.until,missingOutputDeadline:h=>delete h.state.output.until,missingGrantDeadline:h=>delete h.show.grants.engine.expiresAt,
};
for(const [name,mutate]of Object.entries(badStart))test('QA native start rejects '+name,()=>{const h=nativeFixture();mutate(h);assert.throws(()=>startV51NativeResult(h.game,h.state,h.body,h.env,h.now));assert.equal(h.game.v51ResultTimeline,undefined);});

test('QA native timeline clock freezes through pause, all holds and serialized reload without catch-up',()=>{
 const h=nativeFixture();startV51NativeResult(h.game,h.state,h.body,h.env,h.now);changeClock(h,g=>g.state.paused=false,h.now);changeClock(h,g=>g.state.paused=true,h.now+10000);
 assert.equal(v51ResultTimelineView(h.game,programMediaClock(h.game,h.now+60000),h.now+60000).positionMs,10000);
 const restored=JSON.parse(JSON.stringify(h.game));assert.equal(v51ResultTimelineView(restored,programMediaClock(restored,h.now+60000),h.now+60000).positionMs,10000);
 changeClock(h,g=>g.state.paused=false,h.now+60000);assert.equal(v51ResultTimelineView(h.game,programMediaClock(h.game,h.now+65000),h.now+65000).positionMs,15000);
 for(const mutate of [g=>g.state.callId=randomUUID(),g=>g.state.drawHold={},g=>g.state.pending={},g=>g.state.window={status:'open'},g=>g.status='finished',g=>g.cancelledAt=h.now]){const g=clone(h.game);mutate(g);assert.equal(programMediaClock(g,h.now+65000).running,false);}
});

function completed(){
 const h=nativeFixture();startV51NativeResult(h.game,h.state,h.body,h.env,h.now);changeClock(h,g=>g.state.paused=false,h.now);const at=h.now+82000,captureId=randomUUID(),observed={presentationId:h.prep.id,resultId:h.result.id,captureId,frame:2459,frameCount:2460,geometrySha256:h.nativeGeometry.geometrySha256,nativeBuildSha256:h.nativeGeometry.nativeBuildSha256,capturedAt:at};
 completeV51NativeResult(h.game,h.show,{presentationId:h.prep.id,resultId:h.result.id,observed},at);
 h.show.compositor.outputProof={...h.show.compositor.outputProof,at:at+200,frameCounter:2400};
 const evidence={version:1,method:'receiver-measurement',presentationId:h.prep.id,resultId:h.result.id,confirmed:true,receivedAt:at+250,captureId,sourceAt:at+100,frameCounter:2200,width:1280,height:720,audioRms:.02,audioMeasuredAt:at-1500,videoTrackId:'synthetic-video',audioTrackId:'synthetic-audio'};
 return {...h,at,evidence};
}
test('QA synthetic bound native final and receiver fields permit guard completion without changing official outcome',()=>{const h=completed(),before=digest(h.result);assert.equal(assertV51ResultEnd(h.game,h.show,{...h.body,nativeEndEvidence:h.evidence},h.at+250).method,'receiver-measurement');assert.equal(digest(h.result),before);});
for(const [name,delta]of Object.entries({silent:{audioRms:0},staleAudio:{audioMeasuredAt:0},wrongCapture:{captureId:randomUUID()},wrongSize:{width:640},unconfirmed:{confirmed:false},wrongResult:{resultId:randomUUID()},staleReceived:{receivedAt:0}}))test('QA native end rejects '+name,()=>{const h=completed();assert.throws(()=>assertV51ResultEnd(h.game,h.show,{...h.body,nativeEndEvidence:{...h.evidence,...delta}},h.at+250));});
for(const [name,mutate]of Object.entries({missingProofTime:h=>delete h.show.compositor.outputProof.at,futureProofTime:h=>h.show.compositor.outputProof.at=h.at+60000,missingProgress:h=>delete h.show.compositor.outputProof.frameCounter,nonNumericProgress:h=>h.show.compositor.outputProof.frameCounter='garbage'}))test('QA native end rejects '+name,()=>{const h=completed();mutate(h);assert.throws(()=>assertV51ResultEnd(h.game,h.show,{...h.body,nativeEndEvidence:h.evidence},h.at+250));});

test('QA conscious 2D fallback keeps the same result/seed/mapping across producer takeover',()=>{
 const h=nativeFixture();startV51NativeResult(h.game,h.state,h.body,h.env,h.now);const before=digest([h.result,h.prep.seed,h.prep.entrants,h.prep.winnerId]);
 h.state.producer={...h.state.producer,id:randomUUID(),instanceId:randomUUID(),generation:7};const current={...h.body,regieId:h.state.producer.id,instanceId:h.state.producer.instanceId,generation:7,fallbackConfirmed:true};
 assert.throws(()=>assertV51ResultProducer(h.game,h.state,h.body,h.now));assert.throws(()=>assertV51ResultProducer(h.game,h.state,current,h.now));
 fallbackVlampieV5Presentation(h.game,h.show,h.result.id,h.prep.id);h.show.programme.source='2d';assert.doesNotThrow(()=>assertV51ResultProducer(h.game,h.state,current,h.now));assert.doesNotThrow(()=>assertVlampieV5ResultRelease(h.game,h.show,current));assert.equal(digest([h.result,h.prep.seed,h.prep.entrants,h.prep.winnerId]),before);
});

function returnedCall(){const game=fresh(),b=game.books[0],now=Date.now(),entry={id:randomUUID(),accountId:b.accountId,profileId:b.profileId,name:b.name};const call=makeLiveCall(game,entry,{clientId:randomUUID(),outputId:randomUUID(),character:{id:'vlampie',name:'QA'},context:{},maxSeconds:45},now);Object.assign(call,{callProfile:'vlampie-v51-presenter-v1',mode:'prepared',privateProgramme:true,resourcesClosed:true});returnLiveCall(call,'ended','',now);return {game,call,now};}
test('QA finite return bank includes the current cue and has unique bounded candidates below manifest limit',()=>{
 const h=returnedCall(),bank=p6bReturnCandidates();assert.equal(bank.length,new Set(bank).size);assert(bank.length<3000);assert(bank.includes(h.call.returnState.cue.text));assert(showAudioScripts(h.game,{presenterIds:['vlampie']}).some(s=>s.text===h.call.returnState.cue.text));assert.equal(h.call.returnState.cue.requiresCurrentCue,true);
});
const badReturn={notPublished:h=>{},wrongCallCue:h=>{h.call.returnState.cue.publishedAt=h.now+1;h.info.heardCurrentCue=true;h.info.cueId=randomUUID();},notHeard:h=>{h.call.returnState.cue.publishedAt=h.now+1;h.info.cueId=h.call.returnState.cue.id;},wrongBall:h=>{h.call.returnState.cue.publishedAt=h.now+1;h.info.heardCurrentCue=true;h.info.cueId=h.call.returnState.cue.id;h.info.cueLastNumber=99;}};
for(const [name,mutate]of Object.entries(badReturn))test('QA private return rejects '+name,()=>{
 const h=returnedCall();h.info={source:'private-livekit-programme-and-parent-confirmation',normalShowConfirmed:true,ready:true,audible:true,framePresent:true,roomConnected:true,audioPlaying:true,muted:false,volume:100,decodedFrames:2,observedAt:h.now+2,lastDecodedFrameAt:h.now+2,simulated:false,cueLastNumber:h.call.returnState.cue.lastNumber};mutate(h);assert.throws(()=>transitionLiveCall(h.call,'player-returned','player',{checkpointId:h.call.checkpoint.id,confirmed:true,playbackInfo:h.info},h.now+3));assert.equal(h.call.drawHeld,true);assert.equal(h.call.returnState.playerConfirmedAt,null);
});
test('QA host manual note cannot bypass an unpublished P6B current return cue',()=>{
 const h=returnedCall();assert.throws(()=>transitionLiveCall(h.call,'confirm-return','host',{confirmed:true,manual:true,note:'Ik heb het gezin gecontroleerd.'},h.now+1));assert.equal(h.call.phase,'returning');assert.equal(h.call.drawHeld,true);
});
for(const [name,extra]of Object.entries({notHeard:{heardCurrentCue:false},wrongCue:{heardCurrentCue:true,cueId:randomUUID()}}))test('QA P6B manual published cue rejects '+name,()=>{const h=returnedCall();h.call.returnState.cue.publishedAt=h.now+1;assert.throws(()=>transitionLiveCall(h.call,'confirm-return','host',{confirmed:true,manual:true,note:'Actuele cue door ouder en regie gecontroleerd.',cueId:h.call.returnState.cue.id,...extra},h.now+2));assert.equal(h.call.drawHeld,true);});
test('QA P6B conscious manual return requires the matching published and heard cue before model resume',()=>{const h=returnedCall();h.call.returnState.cue.publishedAt=h.now+1;transitionLiveCall(h.call,'confirm-return','host',{confirmed:true,manual:true,note:'Actuele cue door ouder en regie gecontroleerd.',cueId:h.call.returnState.cue.id,heardCurrentCue:true},h.now+2);assert.equal(h.call.phase,'returned');assert.equal(h.call.drawHeld,true);transitionLiveCall(h.call,'resume-draw','host',{},h.now+3);assert.equal(h.call.phase,'completed');assert.equal(h.call.drawHeld,false);});
test('QA real return publisher waits for the fresh matching voice ended ACK before its publication request',async()=>{
 const h=returnedCall(),voiceId=randomUUID(),events=[],bridge={command:{id:randomUUID(),text:'previous',phase:'stop'},ack:null,latest:{output:{voiceAck:null}}};let voicePhase='idle';
 const engine={game:h.game,demo:false,isOutput:false,hostId:'vlampie',bridge,speechToken:0,disposed:false,voicePhase,outputRouting:true,speak(text){events.push('speak');this.speechToken++;this.voicePhase='loading';this.currentSpeech={text};setTimeout(()=>{bridge.command={id:voiceId,text,phase:'play'};this.voicePhase='playing';},20);setTimeout(()=>{bridge.ack={id:voiceId,status:'ended'};bridge.latest.output.voiceAck=bridge.ack;this.voicePhase='idle';this.currentSpeech=null;events.push('ended');},40);}};
 const runtime=Object.create(LiveCallRuntime.prototype);Object.assign(runtime,{engine,connection:{call:h.call},disposed:false,generation:0,action:async(action,args)=>{assert(events.includes('ended'),'publication preceded actual ended ACK');assert.equal(action,'return-cue-published');assert.equal(args.cueId,h.call.returnState.cue.id);assert.equal(args.voiceId,voiceId);events.push('published');return {published:true};}});
 const result=await runtime.publishReturnCue();assert.equal(result.published,true);assert.deepEqual(events,['speak','ended','published']);
});
function publisherHarness(){
 const h=returnedCall(),voiceId=randomUUID(),bridge={generation:6,command:{id:randomUUID(),text:'previous',phase:'stop'},latest:{output:{voiceAck:null}}},timers=[];let speaks=0,published=0;
 const engine={game:h.game,demo:false,isOutput:false,hostId:'vlampie',bridge,speechToken:0,disposed:false,voicePhase:'idle',outputRouting:true,speak(text){speaks++;this.speechToken++;bridge.command={id:voiceId,text,phase:'play'};}};
 const runtime=Object.create(LiveCallRuntime.prototype);Object.assign(runtime,{engine,connection:{call:h.call},disposed:false,generation:0,action:async(action,args)=>{published++;assert.equal(action,'return-cue-published');assert.equal(args.voiceId,voiceId);assert.equal(bridge.latest.output.voiceAck.status,'ended');return {published:true};}});
 return {...h,engine,bridge,runtime,voiceId,counts:()=>({speaks,published}),later:(fn,delay=30)=>timers.push(setTimeout(fn,delay)),cleanup:()=>timers.forEach(clearTimeout)};
}
test('QA simultaneous return publisher calls emit one voice and one publication',async()=>{const h=publisherHarness();try{h.later(()=>h.bridge.latest.output.voiceAck={id:h.voiceId,status:'ended'});const [a,b]=await Promise.all([h.runtime.publishReturnCue(),h.runtime.publishReturnCue()]);assert.equal(a.published,true);assert.equal(b.published,true);assert.deepEqual(h.counts(),{speaks:1,published:1});assert.equal(h.runtime.returnCuePublishing,null);}finally{h.cleanup();}});
for(const [name,change]of Object.entries({changedCall:h=>h.runtime.connection.call={...h.call,id:randomUUID()},changedCue:h=>h.runtime.connection.call={...h.call,returnState:{...h.call.returnState,cue:{...h.call.returnState.cue,id:randomUUID()}}},changedGeneration:h=>h.bridge.generation++,stoppedVoice:h=>h.bridge.latest.output.voiceAck={id:h.voiceId,status:'stopped'},failedVoice:h=>h.bridge.latest.output.voiceAck={id:h.voiceId,status:'error'}}))test('QA return publisher aborts '+name+' and retains hold',async()=>{const h=publisherHarness();try{h.later(()=>change(h));await assert.rejects(h.runtime.publishReturnCue());assert.equal(h.counts().published,0);assert.equal(h.call.drawHeld,true);assert.equal(h.runtime.returnCuePublishing,null);}finally{h.cleanup();}});

test('QA bounded Windows rename simulation preserves exact payload and old packet on permanent sharing failure',async()=>{
 const dir=await mkdtemp(join(import.meta.dirname,'atomic-'));try{
  const path=join(dir,'packet.json'),value={sequence:3,commandId:randomUUID(),ball:31};await writeFile(path,'OLD',{mode:0o600});let attempts=0,bytes;
  await assert.rejects(atomicJson(path,value,{platform:'win32',replace:async temp=>{attempts++;const read=await readFile(temp,'utf8');bytes??=read;assert.equal(read,bytes);throw Object.assign(Error('sharing'),{code:'EBUSY'});}}),{code:'EBUSY'});
  assert.equal(attempts,6);assert.equal(await readFile(path,'utf8'),'OLD');assert.deepEqual(await readdir(dir),['packet.json']);assert.equal(JSON.parse(bytes).sequence,3);
 }finally{await rm(dir,{recursive:true,force:true});}
});
