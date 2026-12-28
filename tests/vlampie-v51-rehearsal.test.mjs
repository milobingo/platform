import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,chmod,rm,writeFile,symlink,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {makeV51RehearsalFixture,V51_REHEARSAL_TARGETS} from '../scripts/vlampie-v51/rehearsal-fixture.mjs';
import {PRIVATE_FIXTURE_ACCOUNTS,PRIVATE_FIXTURE_TARGETS,privateFixtureTarget} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
import {vlampieV22Eligible,vlampieV51PlannedMinigame} from '../server/vlampie-v5-minigames.js';
import {completionIndex,activateBlock,settleWindow,beginBingo,claimBook,reserveBall,commitBall,familyDefault} from '../server/bingo-model.js';
import {openRehearsalJournal,rehearsalHash} from '../scripts/vlampie-v51/rehearsal-journal.mjs';
import {createV51ShowRehearsal,rehearsalBinding,v51RehearsalHooks} from '../scripts/vlampie-v51/rehearsal-show.mjs';
import {plingo82RecordingVerdict} from '../scripts/vlampie-v51/rehearsal-receiver.mjs';
import {v51BrowserRequestAllowed} from '../scripts/vlampie-v51/rehearsal-browser-api.mjs';
import {localV51ReceiverConfig,localV51ViewerSession,v51ReceiverNetworkAllowed,v51ReceivedTrackSignature} from '../scripts/vlampie-v51/rehearsal-local-receiver.mjs';
import {v51RecordedPixels} from '../scripts/vlampie-v51/rehearsal-media-inspect.mjs';
import {encodeFrameTime} from '../scripts/load/timecode.mjs';
import {v51FullRuntimeConfig,v51CallNativeObservation} from '../scripts/vlampie-v51/rehearsal-full.mjs';
import {hashV51ReceivedPrefix,createV51ShowPorts} from '../scripts/vlampie-v51/rehearsal-show-ports.mjs';
import {installV51ShowBrowser} from '../scripts/vlampie-v51/rehearsal-show-browser.mjs';

const make=kind=>{const target=Object.values(V51_REHEARSAL_TARGETS).find(target=>target.kind===kind);return makeV51RehearsalFixture({...target,accounts:PRIVATE_FIXTURE_ACCOUNTS},1797400000000).game;};
test('new V5.1 factory has exact identities, fresh unpublished game state, canonical patterns and deterministic presentation order only',()=>{
 const first=make('plingo82'),full=make('complete-show');
 for(const game of [first,full]){assert.equal(game.status,'draft');assert.equal(game.orders,undefined);assert.equal(game.results.length,0);assert.equal(game.state.drawn.length,0);assert.equal(game.books.length,4);assert(game.books.every(book=>book.profileId===PRIVATE_FIXTURE_ACCOUNTS.find(account=>account.id===book.accountId).profileId));assert.equal(game.technicalFixture.broadcastReadyVersion,51);assert(game.plan.blocks.filter(block=>block.type==='round').every(round=>round.interval===15));assert.equal(game.rulesPublication.version,1);assert.equal(game.rulesPublication.publishedAt,1797400000000);}
 assert.deepEqual(first.technicalFixture.v51.minigamePlan.map(entry=>entry.gameCode),['plingo']);assert.deepEqual(full.plan.blocks.filter(block=>block.type==='round').map(round=>round.goals.length),[3,3,3,1]);
 assert.deepEqual(full.technicalFixture.v51.minigamePlan.slice(0,7).map(entry=>entry.gameCode),['plingo','race','stack','wheel','case','pusher','midnight']);assert.equal(full.plan.blocks.filter(block=>block.type==='call').length,2);
 const second=make('complete-show');assert.notDeepEqual(full.books.map(book=>book.id),second.books.map(book=>book.id));assert.notDeepEqual(full.books.map(book=>book.code),second.books.map(book=>book.code));
 assert.throws(()=>makeV51RehearsalFixture({gameId:first.id,marker:full.technicalFixture.marker,accounts:PRIVATE_FIXTURE_ACCOUNTS}),{safeCode:'v51_factory_binding'});
});
test('every one of ten ordinary server decisions follows the published game plan and still selects an official tied-book winner',()=>{
 const game=make('complete-show');game.status='running';let index=0,clock=1797400000000;const official=[];
 for(const [blockIndex,round]of game.plan.blocks.entries())if(round.type==='round')for(let goalIndex=0;goalIndex<round.goals.length;goalIndex++){
  activateBlock(game,blockIndex,goalIndex,clock);const pattern=game.plan.patterns.find(pattern=>pattern.id===round.goals[goalIndex].patternId);
  while(completionIndex(game.books[0].cards[game.state.roundIndex],pattern,game.state.drawn)===null){const before=game.state.drawn.length;clock+=15000;const pending=reserveBall(game,clock);commitBall(game,pending.token,clock);assert.equal(game.state.drawn.length,before+1);}
  for(const account of PRIVATE_FIXTURE_ACCOUNTS.slice(1)){const family=familyDefault(account.email),book=game.books.find(book=>book.accountId===account.id);family.profiles=[{id:book.profileId,name:book.name,age:9}];beginBingo(game,family,account.id,crypto.randomUUID(),clock);assert.equal(claimBook(game,family,account.id,book.id,clock).status,'valid');}
  assert.equal(settleWindow(game,clock+29999),null);const result=settleWindow(game,clock+30000);assert.equal(result.minigame,game.technicalFixture.v51.minigamePlan[index++].gameCode);assert.equal(result.entrants.length,2);assert(result.entrants.some(entrant=>entrant.bookId===result.winner.bookId));assert.equal(result.acknowledged,false);result.acknowledged=true;game.state.resultId=null;game.state.phase='running';official.push(result.id);clock+=30000;
 }
 assert.equal(new Set(official).size,10);assert.equal(game.results.length,10);assert.equal(game.state.history.length,3);assert.equal(game.state.roundIndex,3);
});
test('one complete top row cannot satisfy the published top-and-bottom goal',()=>{const game=make('complete-show'),round=game.plan.blocks.find(block=>block.type==='round'),pattern=game.plan.patterns.find(pattern=>pattern.id===round.goals[1].patternId),card=game.books[0].cards[0];assert.equal(completionIndex(card,pattern,card.slice(0,5)),null);assert.notEqual(completionIndex(card,pattern,[...card.slice(0,5),...card.slice(20,25)]),null);});
test('planning is isolated from ordinary shows and old V5 fixtures and fails closed on copied or malformed V5.1 identity/plan',()=>{
 const full=make('complete-show'),index=full.plan.blocks.findIndex(block=>block.type==='round');activateBlock(full,index);assert.equal(vlampieV51PlannedMinigame(full),'plingo');assert.deepEqual(vlampieV22Eligible(full,2).map(entry=>entry.id),['plingo']);
 const old=structuredClone(full);delete old.technicalFixture.v51;assert.equal(vlampieV51PlannedMinigame(old),null);assert.equal(vlampieV22Eligible(old,2).length,7);
 for(const mutate of [game=>game.id=crypto.randomUUID(),game=>game.technicalFixture.marker=crypto.randomUUID(),game=>game.technicalFixture.capabilities.reverse(),game=>game.technicalFixture.v51.minigamePlan[0].gameCode='foreign',game=>game.technicalFixture.v51.minigamePlan.reverse()]){const changed=structuredClone(full);mutate(changed);assert.equal(vlampieV51PlannedMinigame(changed),'');assert.equal(vlampieV22Eligible(changed,2).length,0);}
});
test('journal persists restrictive private intents, never steals a lock and rejects symlinks',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'v51-journal-'));await chmod(directory,0o700);t.after(()=>rm(directory,{recursive:true,force:true}));const journal=await openRehearsalJournal(directory);await journal.write('test-intent',{requestId:crypto.randomUUID(),operation:'ordinary-api'});assert.equal((await journal.read('test-intent')).operation,'ordinary-api');await assert.rejects(openRehearsalJournal(directory),{code:'EEXIST'});await journal.close();
 const reopened=await openRehearsalJournal(directory);assert.equal((await reopened.read('test-intent')).operation,'ordinary-api');await reopened.close();const outside=join(directory,'outside.json');await writeFile(outside,'{}',{mode:0o600});await symlink(outside,join(directory,'unsafe.json'));const again=await openRehearsalJournal(directory);await assert.rejects(again.read('unsafe'));await assert.rejects(again.write('unsafe',{}),{safeCode:'v51_journal_file'});await again.close();
});
test('binding refuses an old fixture, expired grant or foreign family before any API operation',()=>{
 const full=make('complete-show'),now=1797400000000,config={version:1,gameId:full.id,marker:full.technicalFixture.marker,ownerId:full.ownerId,origin:full.origin,testOnly:true,realParticipants:0,environment:'staging',expiresAt:now+3600000,generation:1,clientId:crypto.randomUUID(),instanceId:crypto.randomUUID(),accounts:PRIVATE_FIXTURE_ACCOUNTS};
 assert.equal(rehearsalBinding(config,{now}).gameId,full.id);for(const mutate of [value=>value.expiresAt=now,value=>value.realParticipants=1,value=>value.origin='https://milo.dgwebservices.nl',value=>value.marker=crypto.randomUUID(),value=>value.accounts=[...value.accounts].reverse()]){const altered=structuredClone(config);mutate(altered);assert.throws(()=>rehearsalBinding(altered,{now}),{safeCode:'v51_scope'});}
 assert(privateFixtureTarget(full.id));const old=Object.values(PRIVATE_FIXTURE_TARGETS).find(target=>target.gameId!==full.id&&target.gameId!==make('plingo82').id);assert(old);assert.throws(()=>rehearsalBinding({...config,gameId:old.gameId,marker:old.marker},{now}),{safeCode:'v51_scope'});
});
test('a missing real PDF/media port blocks instead of claiming a complete rehearsal; every retry reuses its ordinary API request IDs',async()=>{
 const value=make('complete-show'),clock=1797400000000,clientId=crypto.randomUUID(),instanceId=crypto.randomUUID();value.state.control={id:clientId,until:clock+3600000};const memory=new Map(),posts=[];
 const probes=PRIVATE_FIXTURE_ACCOUNTS.map(()=>({api:async(path,body)=>{if(body)posts.push(structuredClone(body));return {game:structuredClone(value)};}}));
 const config={version:1,gameId:value.id,marker:value.technicalFixture.marker,ownerId:value.ownerId,origin:value.origin,testOnly:true,realParticipants:0,environment:'staging',expiresAt:clock+3600000,generation:1,clientId,instanceId,accounts:PRIVATE_FIXTURE_ACCOUNTS};
 const driver=()=>createV51ShowRehearsal({config,probes,read:async name=>{if(!memory.has(name))throw Object.assign(Error(),{code:'ENOENT'});return structuredClone(memory.get(name));},write:async(name,value)=>memory.set(name,structuredClone(value)),now:()=>clock});
 await assert.rejects(driver().cards(),{safeCode:'v51_port_pdf_unavailable'});assert.equal(memory.get('rehearsal').steps.cards.status,'geblokkeerd');const first=posts.map(body=>body.requestId);await assert.rejects(driver().cards(),{safeCode:'v51_port_pdf_unavailable'});assert.deepEqual(posts.slice(4).map(body=>body.requestId),first);assert.equal(memory.get('rehearsal').failures.length,2);assert.equal(value.status,'draft');
});
test('complete recording and stable-30fps gates are separate and do not accept a missing lead-in, audio or return',()=>{
 const start=1797400000000,frames=Array.from({length:2520},(_,index)=>({at:start+(index-30)*1000/30,source:index<30||index>=2491?'2d':'3d',sourceAt:start+index*1000/30,uniqueSourceFrame:true,gapMs:1000/30})),audio=Array.from({length:820},(_,index)=>({at:start+index*100,contextState:'running',rms:.04}));
 const report={complete:true,simulated:false,receiver:true,sha256:'a'.repeat(64),frames,audio},config={animationStartedAt:start,animationEndedAt:start+82000},good=plingo82RecordingVerdict(report,config);assert.equal(good.passed,true);assert.equal(good.profile30fpsPassed,true);
 const noAudio=plingo82RecordingVerdict({...report,audio:[]},config);assert.equal(noAudio.passed,false);const noReturn=plingo82RecordingVerdict({...report,frames:frames.filter(frame=>frame.at<=start+82000)},config);assert.equal(noReturn.passed,false);
 const slow=plingo82RecordingVerdict({...report,frames:frames.map(frame=>({...frame,uniqueSourceFrame:frame.sourceAt%5!==0,gapMs:150}))},config);assert.equal(slow.profile30fpsPassed,false);
 assert.equal(rehearsalHash(report),rehearsalHash(structuredClone(report)));
});
test('ordinary browser API adapter exposes only the selected rehearsal, role and narrow existing routes',()=>{
 const gameId=make('complete-show').id,base='/api/bingo/games/'+gameId;
 assert(v51BrowserRequestAllowed(gameId,'regie',base+'/reserve',{},'X-Vlampie-Bingo'));assert(v51BrowserRequestAllowed(gameId,'player',base+'/claim',{},'X-Vlampie-Bingo'));assert(v51BrowserRequestAllowed(gameId,'regie','/api/studio-3d?game='+gameId,{action:'prepare-result'},'X-Milo-Studio-3D'));
 for(const [role,path,body,header]of [['player',base+'/reserve',{},'X-Vlampie-Bingo'],['regie',base+'/orders',{},'X-Vlampie-Bingo'],['regie','/api/openai',{},'X-Milo-AI'],['regie','/api/bingo/games/'+crypto.randomUUID()+'/reserve',{},'X-Vlampie-Bingo'],['regie','/api/studio-3d?game='+gameId,{action:'pair'},'X-Milo-Studio-3D'],['regie',base+'/reserve?game=foreign',{},'X-Vlampie-Bingo']])assert.equal(v51BrowserRequestAllowed(gameId,role,path,body,header),false);
});
test('independent long receiver requires a new V5.1 target, enough immutable time and strictly receive-only short credentials',()=>{
 const now=1797400000000,game=make('plingo82'),config={version:1,gameId:game.id,marker:game.technicalFixture.marker,origin:game.origin,generation:7,expiresAt:now+7200000,viewerSessionFile:'/private/viewer.json',workDirectory:'/private/receiver',seconds:3600};assert.equal(localV51ReceiverConfig(config,{now}).gameId,game.id);
 const video={room:'programme-'+game.id,roomJoin:true,canSubscribe:true,canPublish:false,canPublishData:false,canUpdateOwnMetadata:false,canPublishSources:[]},header={alg:'HS256',typ:'JWT'},claims={iss:'nonsecret-test-key-name',sub:'viewer-'+'1'.repeat(32),nbf:Math.floor(now/1000)-10,exp:Math.floor(now/1000)+120,video},encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url'),tokenFor=value=>encode(header)+'.'+encode(value)+'.'+'a'.repeat(43),session={origin:game.origin,gameId:game.id,url:game.origin.replace('https:','wss:'),room:video.room,publisherIdentity:video.room,token:tokenFor(claims),programTrackNames:{video:'synthesized-camera',audio:'synthesized-microphone'}};const accepted=localV51ViewerSession(session,config,{now});assert.equal(accepted.room,video.room);
 for(const change of [value=>value.video.canPublish=true,value=>value.video.canPublishData=true,value=>value.video.canPublishSources=['camera'],value=>value.video.room='programme-'+crypto.randomUUID(),value=>value.exp+=1000]){const changed=structuredClone(claims);change(changed);assert.throws(()=>localV51ViewerSession({...session,token:tokenFor(changed)},config,{now}),{safeCode:'v51_viewer_grants'});}
 assert.throws(()=>localV51ReceiverConfig({...config,seconds:60},{now}),{safeCode:'v51_receiver_config'});assert.throws(()=>localV51ReceiverConfig({...config,expiresAt:now+3599000},{now}),{safeCode:'v51_receiver_config'});
 assert.equal(localV51ReceiverConfig({...config,continueAfterSoak:true},{now}).expiresAt,config.expiresAt);assert.throws(()=>localV51ReceiverConfig({...config,continueAfterSoak:'true'},{now}),{safeCode:'v51_receiver_config'});assert.throws(()=>localV51ReceiverConfig({...config,seconds:60,continueAfterSoak:true},{now}),{safeCode:'v51_receiver_config'});
 assert(v51ReceiverNetworkAllowed('wss://milo-staging.dgwebservices.nl/rtc?access_token='+session.token,{config,token:session.token,websocket:true}));assert(!v51ReceiverNetworkAllowed('wss://example.invalid/rtc?access_token='+session.token,{config,token:session.token,websocket:true}));assert(!v51ReceiverNetworkAllowed(game.origin+'/api/openai',{config,token:session.token}));
});
test('receiver recognizes new decoder tracks after rejoin even if LiveKit publication IDs are unchanged',()=>{
 const tracks=[{kind:'video',sid:'same-video-publication',mediaTrackId:'original-video'},{kind:'audio',sid:'same-audio-publication',mediaTrackId:'original-audio'}];
 assert.equal(v51ReceivedTrackSignature(tracks),v51ReceivedTrackSignature([...tracks].reverse()));
 assert.notEqual(v51ReceivedTrackSignature(tracks),v51ReceivedTrackSignature(tracks.map(track=>({...track,mediaTrackId:'new-'+track.mediaTrackId}))));
});
test('offline media inspection decodes the actual timing stripe and source marker and rejects corrupt CRC',()=>{
 const at=1797400000123,pixels=Buffer.alloc(1280*2*3),bits=encodeFrameTime(at);for(const [index,bit]of bits.entries())if(bit)pixels.fill(255,(16+index*19)*3,(16+(index+1)*19)*3);pixels[(1280+10)*3+1]=230;
 assert.deepEqual(v51RecordedPixels(pixels),{sourceAt:at,source:'3d'});const x=(16+9)*3;for(let channel=0;channel<3;channel++)pixels[x+channel]=bits[0]?0:255;assert.equal(v51RecordedPixels(pixels).sourceAt,null);
 pixels[(1280+10)*3]=240;pixels[(1280+10)*3+1]=150;assert.equal(v51RecordedPixels(pixels).source,'2d');
});
test('full runtime and browser entry cannot attach to first-Plingo, production, another owner or an expired scope',()=>{
 const game=make('complete-show'),now=1797400000000,config={version:1,gameId:game.id,marker:game.technicalFixture.marker,ownerId:game.ownerId,origin:game.origin,testOnly:true,realParticipants:0,syntheticFamilies:true,environment:'staging',expiresAt:now+7200000,generation:6,clientId:crypto.randomUUID(),instanceId:crypto.randomUUID(),workDirectory:'/private/run',receiverWorkDirectory:'/private/receiver',ownerBrowserFile:'/private/owner.json',familyBrowserFiles:['/private/a.json','/private/b.json'],receiverBrowserFile:'/private/receiver/browser.json',nativeObservationFile:'/private/native.json',outputObservationFile:'/private/output.json'};
 assert.equal(v51FullRuntimeConfig(config,{now}).gameId,game.id);const remote={...config,telemetryFile:'/private/telemetry.json'};delete remote.nativeObservationFile;delete remote.outputObservationFile;assert.equal(v51FullRuntimeConfig(remote,{now}).telemetryFile,'/private/telemetry.json');for(const mutate of [value=>value.origin='https://milo.dgwebservices.nl',value=>value.ownerId=crypto.randomUUID(),value=>value.expiresAt=now,value=>value.familyBrowserFiles=[],value=>value.receiverBrowserFile='/private/../receiver.json']){const changed=structuredClone(config);mutate(changed);assert.throws(()=>v51FullRuntimeConfig(changed,{now}));}
 assert.throws(()=>installV51ShowBrowser({...config,gameId:make('plingo82').id}));
});
test('received recording prefix is fsynced and hashed from actual private bytes, never copied from a media claim',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'v51-real-prefix-'));await chmod(directory,0o700);t.after(()=>rm(directory,{recursive:true,force:true}));const bytes=Buffer.alloc(200000,73),file=join(directory,'received.webm');await writeFile(file,bytes,{mode:0o600});const result=await hashV51ReceivedPrefix(file,{directory});assert.equal(result.bytes,bytes.length);assert.equal(result.sha256,createHash('sha256').update(bytes).digest('hex'));assert.equal(result.finalMoviePending,true);assert.equal(result.simulated,false);assert.deepEqual(await readFile(file),bytes);await symlink(file,join(directory,'link.webm'));await assert.rejects(hashV51ReceivedPrefix(join(directory,'link.webm'),{directory}));await chmod(file,0o644);await assert.rejects(hashV51ReceivedPrefix(file,{directory}),{safeCode:'v51_prefix_file'});
});
test('full result port stops before release when the real native observer is missing',async()=>{
 const game=make('complete-show'),now=1797400000000,config={version:1,gameId:game.id,marker:game.technicalFixture.marker,ownerId:game.ownerId,origin:game.origin,testOnly:true,realParticipants:0,environment:'staging',expiresAt:now+7200000,generation:6,clientId:crypto.randomUUID(),instanceId:crypto.randomUUID(),accounts:PRIVATE_FIXTURE_ACCOUNTS,workDirectory:'/private/run',receiverWorkDirectory:'/private/receiver'},memory=new Map();let calls=0;
 const ports=createV51ShowPorts({config,probes:Array.from({length:3},()=>({api:async()=>{calls++;return{};}})),ownerPage:{evaluate:async()=>({installed:true})},receiverPage:{},read:async name=>{if(!memory.has(name))throw Object.assign(Error(),{code:'ENOENT'});return memory.get(name);},write:async(name,value)=>memory.set(name,structuredClone(value)),now:()=>now});
 await assert.rejects(ports.result({resultId:crypto.randomUUID(),notBefore:now}),{safeCode:'v51_port_native_unavailable'});assert.equal(calls,0);
});

test('full-only incident hooks run each incident at most once and reject an impossible final price step',()=>{
 const gameId=make('complete-show').id;assert.deepEqual(v51RehearsalHooks({gameId}),{afterGoal:[],afterRound:[]});
 const config={gameId,afterGoal:[{roundIndex:0,goalIndex:0,incidents:['duplicate-command','pause-resume']}],afterRound:[{roundIndex:1,incidents:['second-tab','reload']}]};
 assert.deepEqual(v51RehearsalHooks(config),{afterGoal:config.afterGoal,afterRound:config.afterRound});assert.equal(v51RehearsalHooks({gameId,afterGoal:[{roundIndex:3,goalIndex:0,incidents:['call-live-network-loss','call-backstage-network-loss']}]}).afterGoal.length,1);
 for(const changed of [{...config,gameId:make('plingo82').id},{gameId,afterGoal:[{roundIndex:3,goalIndex:1,incidents:['reload']}]},{gameId,afterGoal:[{roundIndex:0,goalIndex:0,incidents:['reload']}],afterRound:[{roundIndex:2,incidents:['reload']}]},{gameId,afterRound:[{roundIndex:4,incidents:['reload']}]},{gameId,afterRound:[{roundIndex:1,incidents:['external-host']}]},{gameId,afterRound:[{roundIndex:0,incidents:['reload'],automaticTakeover:true}]},{gameId,afterGoal:[{roundIndex:0,goalIndex:0,incidents:['call-live-network-loss']}]}])assert.throws(()=>v51RehearsalHooks(changed));
});
test('call observations require an actual fresh applied mouth receipt bound to this live call and preserve the native effect status',()=>{
 const now=1797400000000,gameId=make('complete-show').id,epoch=crypto.randomUUID(),callId=crypto.randomUUID(),native={version:1,gameId,generation:6,epoch,nativeObservedAt:now-50,sourceCapturedAt:now-30,audioOwner:'existing-output',programmeReceived:false,projection:{hold:'call'},presenterVisualState:{actorBound:true,appliedComponents:1,audioOwner:'existing-output',mouthApplied:.4,speakingApplied:true,audioEnvelopeAgeMs:30},callVisualState:{status:'native-bubbles',visibleBubbleComponents:12}},host={gameId,generation:6,epoch,call:{id:callId}},actual=v51CallNativeObservation(native,host,{now});
 assert.equal(actual.callId,callId);assert.equal(actual.mouthApplied,.4);assert.equal(actual.callVisualState.status,'native-bubbles');assert.equal(actual.programmeReceived,false);
 for(const mutate of [value=>value.generation++,value=>value.epoch=crypto.randomUUID(),value=>value.nativeObservedAt=now-2000,value=>value.sourceCapturedAt=now-2000,value=>value.projection.callId=crypto.randomUUID(),value=>value.presenterVisualState.actorBound=false,value=>value.audioOwner='native',value=>value.programmeReceived=true]){const changed=structuredClone(native);mutate(changed);assert.throws(()=>v51CallNativeObservation(changed,host,{now}),{safeCode:'v51_full_call_native_binding'});}
});

test('seven-game clip plan requires complete actual received chapters covering both source changes; export never forces frame rate',async()=>{
 const {v51ReceivedClipPlan,v51ClipArguments}=await import('../scripts/vlampie-v51/rehearsal-clips.mjs'),gameId=make('complete-show').id,resultId=crypto.randomUUID(),start=1797400000000,recording={version:1,receiver:true,simulated:false,complete:true,file:'/private/received.webm',sha256:'a'.repeat(64),startedAt:start,endedAt:start+100000},proof={version:1,gameId,officialResultId:resultId,passed:true,simulated:false,fullAnimation:true,returned2D:true,gameCode:'plingo',clip:{from:start+1000,animationStartedAt:start+3000,animationCompletedAt:start+85000,to:start+88000}},journal={version:1,binding:{gameId},results:{[resultId]:{evidence:proof}}},plan=v51ReceivedClipPlan({gameId,journal,recordings:[recording]});
 assert.equal(plan.clips.length,1);assert.equal(plan.allSevenGames,false);assert.equal(plan.clips[0].fromSeconds,1);assert.equal(plan.clips[0].seconds,87);const args=v51ClipArguments(plan.clips[0],'/private/export.tmp.mp4');assert(!args.includes('-r'));assert(args.includes('passthrough'));assert.equal(args[args.indexOf('-t')+1],'87');
 assert.equal(v51ReceivedClipPlan({gameId,journal,recordings:[{...recording,complete:false}]}).open.length,1);assert.equal(v51ReceivedClipPlan({gameId,journal,recordings:[{...recording,endedAt:start+86000}]}).open.length,1);assert.throws(()=>v51ReceivedClipPlan({gameId:make('plingo82').id,journal,recordings:[recording]}));
 const changed=structuredClone(journal);changed.results[resultId].evidence.simulated=true;assert.throws(()=>v51ReceivedClipPlan({gameId,journal:changed,recordings:[recording]}));
});
