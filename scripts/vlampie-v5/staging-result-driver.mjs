import {createHash,randomUUID} from 'node:crypto';
import {PLINGO_REPEAT_PRIVATE_FIXTURE_GAME} from './private-fixture-targets.mjs';

const ORIGIN='https://milo-staging.dgwebservices.nl';
const SEQUENCE=Object.freeze(['plingo','race','stack','wheel','case','pusher','midnight']);
const DURATIONS={plingo:60,race:55,stack:75,wheel:40,case:60,pusher:75,midnight:30};
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const requireValue=(condition,code='driver_binding')=>{if(!condition)throw Object.assign(Error('De besloten uitslagproef is niet bevestigd.'),{safeCode:code});};
const clone=value=>structuredClone(value);
const sleepDefault=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// Testable orchestration only. All game decisions go through the ordinary
// authenticated APIs; this module has no database, clock or winner writes.
export function createV5ResultDriver({manifest,control,probes,read,write,now=Date.now,sleep=sleepDefault,log=()=>{}}){
 requireValue(manifest?.origin===ORIGIN&&manifest.mode==='private-broadcast'&&manifest.status==='ready'&&UUID.test(manifest.gameId)&&UUID.test(manifest.marker)&&manifest.accounts?.length===3);
 requireValue(control?.gameId===manifest.gameId&&UUID.test(control.regieId)&&UUID.test(control.instanceId)&&Number.isSafeInteger(control.generation)&&control.generation>=1&&probes?.length===3);
 const gameId=manifest.gameId,sequence=gameId===PLINGO_REPEAT_PRIVATE_FIXTURE_GAME?['plingo']:SEQUENCE,path='/api/bingo/games/'+gameId,studioPath='/api/studio-3d?game='+gameId,api=probes[0].api,binding={clientId:control.regieId,instanceId:control.instanceId,generation:control.generation};
 let journal;
 const persist=()=>write('result-driver',journal);
 const event=(action,fields={})=>log({version:1,gameId,action,...fields,credentialsPrinted:false,hiddenWinnerPrinted:false});
 async function initialize(){
  if(journal)return;
  try{journal=await read('result-driver');}catch(error){if(error.code!=='ENOENT')throw error;journal={version:1,gameId,marker:manifest.marker,generation:control.generation,regieId:control.regieId,instanceId:control.instanceId,cases:[],createdAt:now()};await persist();}
  requireValue(journal.version===1&&journal.gameId===gameId&&journal.marker===manifest.marker&&journal.generation===control.generation&&journal.regieId===control.regieId&&journal.instanceId===control.instanceId&&Array.isArray(journal.cases)&&journal.cases.length<=sequence.length);
 }
 async function game(){
  const value=(await api(path)).game;
  requireValue(value?.id===gameId&&value.ownerId===manifest.accounts[0].id&&value.testOnly===true&&value.brandId==='vlampie'&&value.technicalFixture?.marker===manifest.marker&&value.technicalFixture?.broadcastTag==='vlampie-v5-private-broadcast-v1');
  requireValue(value.state?.control?.id===control.regieId&&value.state.control.until>now(),'driver_control_expired');
  for(const previous of journal.cases){if(previous.officialResultHash){const result=value.results.find(result=>result.id===previous.resultId);requireValue(result&&hash(result)===previous.officialResultHash,'driver_previous_result_changed');}if(previous.roundCardsHash)requireValue(hash(value.books.map(book=>({id:book.id,card:book.cards[previous.index]})))===previous.roundCardsHash,'driver_previous_card_changed');}
  return value;
 }
 async function studio(){
  const view=await api(studioPath);requireValue(view.gameId===gameId&&view.producer?.id===control.regieId&&view.producer.instanceId===control.instanceId&&view.producer.generation===control.generation&&view.producer.until>now(),'driver_producer_changed');return view;
 }
 async function current(){
  await initialize();const value=await game(),index=value.technicalFixture.resultRehearsalIndex;
  requireValue(Number.isInteger(index)&&index>=0&&index<sequence.length&&value.settings.minigames?.length===1&&value.settings.minigames[0]===sequence[index]&&value.state.roundIndex===index,'driver_wrong_round');
  let entry=journal.cases[index];if(!entry){requireValue(journal.cases.length===index&&journal.cases.every(prior=>prior.returned2DAt),'driver_previous_not_returned');entry={index,gameCode:sequence[index],epoch:value.state.epoch,requests:{},createdAt:now()};journal.cases.push(entry);await persist();}
  requireValue(entry.index===index&&entry.gameCode===sequence[index]&&entry.epoch===value.state.epoch,'driver_epoch_changed');return {value,entry};
 }
 async function request(entry,name,endpoint,body,header='X-Vlampie-Bingo',call=api){
  let record=entry.requests[name];if(!record){record={requestId:randomUUID(),path:endpoint,header,body:clone(body)};entry.requests[name]=record;await persist();}
  requireValue(record.path===endpoint&&record.header===header&&hash(record.body)===hash(body),'driver_request_changed');
  event('api-request',{case:entry.index+1,gameCode:entry.gameCode,operation:name,path:endpoint,requestId:record.requestId});
  const result=await call(endpoint,{...record.body,requestId:record.requestId,regieId:control.regieId},header);record.completedAt??=now();await persist();return result;
 }
 async function poll(label,timeout,check){const start=now();while(now()-start<=timeout){const result=await check();if(result)return result;await sleep(500);}requireValue(false,label);}
 function canonical(value,entry,{released=false}={}){
  const result=value.results.find(result=>result.id===(entry.resultId||value.state.resultId));
  requireValue(result&&result.minigame===entry.gameCode&&result.roundIndex===entry.index&&result.goalIndex===0&&result.epoch===entry.epoch&&result.type==='bingo'&&result.pattern?.variant==='fixed'&&result.pattern.cells?.length===25&&result.pattern.freeCenter===true&&result.entrants?.length===2,'driver_result_invalid');
  requireValue(new Set(result.entrants.map(entrant=>entrant.profileId)).size===2&&new Set(result.entrants.map(entrant=>entrant.accountId)).size===2&&result.entrants.every(entrant=>manifest.accounts.slice(1).some(account=>account.id===entrant.accountId))&&result.entrants.some(entrant=>entrant.bookId===result.winner?.bookId),'driver_result_invalid');
  requireValue(result.acknowledged===released,'driver_release_state');return result;
 }
 async function claims(){
  const {value,entry}=await current();await studio();
  if(entry.resultId){canonical(value,entry,{released:!!entry.releasedAt});event('claims-already-complete',{case:entry.index+1,gameCode:entry.gameCode,resultId:entry.resultId});return;}
  if(value.state.window?.status==='closed'&&value.state.resultId){
   const window=value.state.window;requireValue(['begin-1','claim-1','begin-2','claim-2'].every(key=>entry.requests[key])&&window.endsAt-window.startedAt===30000&&window.closedAt>=window.endsAt&&window.claims?.length===2,'driver_claim_recovery_invalid');
   const result=canonical(value,entry);entry.resultId=result.id;entry.window={id:window.id,startedAt:window.startedAt,endsAt:window.endsAt};entry.closedAt=window.closedAt;entry.claimsCompletedAt=now();await persist();event('claims-recovered',{case:entry.index+1,gameCode:entry.gameCode,resultId:entry.resultId});return;
  }
  requireValue(value.status==='running'&&value.state.paused===true&&value.state.drawn.length===24&&!value.state.pending&&!value.state.callId&&!value.state.drawHold&&!value.state.goalWon,'driver_claim_unsafe');
  for(let index=1;index<=2;index++){
   const playerApi=probes[index].api,player=(await playerApi(path)).game,book=player.books.find(book=>book.profileId&&book.admitted!==false&&!book.revokedAt);
   requireValue(player.id===gameId&&player.state.epoch===entry.epoch&&book&&book.accountId===manifest.accounts[index].id,'driver_player_binding');
   const beginName='begin-'+index,beginBody=entry.requests[beginName]?.body||{claimContext:player.state.claimContext};
   await request(entry,beginName,path+'/begin',beginBody,'X-Vlampie-Bingo',playerApi);
   const after=(await playerApi(path)).game,claimName='claim-'+index,claimBody=entry.requests[claimName]?.body||{bookId:book.id,claimContext:after.state.claimContext};
   const result=await request(entry,claimName,path+'/claim',claimBody,'X-Vlampie-Bingo',playerApi);requireValue(result.claim?.status==='valid','driver_claim_rejected');
  }
  const pending=await game(),window=pending.state.window;requireValue(window?.status==='open'&&window.endsAt-window.startedAt===30000,'driver_window_duration');
  entry.window={id:window.id,startedAt:window.startedAt,endsAt:window.endsAt};await persist();event('window-open',{case:entry.index+1,gameCode:entry.gameCode,windowId:window.id,startedAt:window.startedAt,endsAt:window.endsAt,clockManipulated:false});
  const finished=await poll('driver_window_timeout',45000,async()=>{const value=await game();return value.state.window?.status==='closed'?value:null;});
  requireValue(finished.state.window.id===entry.window.id&&finished.state.window.closedAt>=entry.window.endsAt,'driver_window_early');
  const result=canonical(finished,entry);entry.resultId=result.id;entry.claimsCompletedAt=now();entry.closedAt=finished.state.window.closedAt;await persist();event('server-result-created',{case:entry.index+1,gameCode:entry.gameCode,resultId:entry.resultId,entrantCount:2,actualWindowMs:entry.closedAt-entry.window.startedAt,winnerChosenByServer:true});
 }
 async function prepare(){
  const {value,entry}=await current();canonical(value,entry);await studio();
  const prepared=await request(entry,'prepare',studioPath,{...binding,action:'prepare-result',resultId:entry.resultId},'X-Milo-Studio-3D'),p=prepared.state?.resultPresentation;
  requireValue(p?.resultId===entry.resultId&&p.mode==='native'&&p.gameCode===entry.gameCode&&p.rehearsalOnly===true,'driver_native_unavailable');entry.presentationId=p.id;await persist();
  await poll('driver_native_prepare_timeout',120000,async()=>{const current=(await studio()).resultPresentation;requireValue(current?.id===entry.presentationId&&current.resultId===entry.resultId&&current.nativeStatus!=='failed','driver_native_prepare_failed');return current.nativeStatus==='applied'?current:null;});
  entry.nativePreparedAt=now();await persist();event('native-prepared',{case:entry.index+1,gameCode:entry.gameCode,resultId:entry.resultId,presentationId:entry.presentationId,programmeReceived:false});
 }
 async function source(target,entry){
  let view=await studio();if(view.programme?.source!==target){
   requireValue(view.compositor?.connected&&view.engine?.connected,'driver_source_not_connected');
   await request(entry,'take-'+target,studioPath,{...binding,action:'source-take',source:target,...(target==='3d'?{camera:'game'}:{}),transition:'cut',durationMs:0},'X-Milo-Studio-3D');
  }
  view=await poll('driver_source_timeout',25000,async()=>{const view=await studio();requireValue(view.programme?.transition?.status!=='failed','driver_source_failed');return view.programme?.source===target&&view.programme.outputStatus==='verified'&&view.compositor?.outputProof?.kind==='private-whip-rehearsal'?view:null;});
  requireValue(view.compositor.outputProof.videoActive===true&&view.compositor.outputProof.audioOwner==='existing-output'&&view.compositor.outputProof.at>now()-5000,'driver_source_proof_stale');
  event('programme-received',{case:entry.index+1,gameCode:entry.gameCode,source:target,evidence:'private-whip-rehearsal',obsHardwareTested:false});return view;
 }
 async function source3d(){const {value,entry}=await current();canonical(value,entry);requireValue(entry.nativePreparedAt,'driver_prepare_first');await source('3d',entry);entry.source3DAt=now();await persist();}
 async function release(){
  const {value,entry}=await current();requireValue(entry.presentationId&&entry.nativePreparedAt&&entry.source3DAt,'driver_prepare_first');
  const result=value.results.find(result=>result.id===entry.resultId);canonical(value,entry,{released:result?.acknowledged===true});
  const view=await studio();requireValue(view.resultPresentation?.id===entry.presentationId&&view.resultPresentation.nativeStatus==='applied'&&view.programme.source==='3d'&&view.programme.outputStatus==='verified','driver_release_not_ready');
  await request(entry,'release',path+'/finish-result',{resultId:entry.resultId,v5PresentationId:entry.presentationId,revealConfirmed:true});
  const released=await game(),official=canonical(released,entry,{released:true});requireValue(released.state.goalWon===true&&!released.state.resultId&&!released.state.pending&&!released.state.callId&&!released.state.drawHold&&released.state.phase==='running','driver_resume_unsafe');
  entry.releasedAt=official.acknowledgedAt;entry.officialResultHash=hash(official);entry.roundCardsHash=hash(released.books.map(book=>({id:book.id,card:book.cards[entry.index]})));entry.publicWinner={name:official.winner.name,ticket:official.winner.ticket,bookId:official.winner.bookId};await persist();
  if(!entry.unpausedAt){await request(entry,'unpause-result',path+'/pause',{paused:false});entry.unpausedAt=now();await persist();}
  const after=await game();requireValue(after.state.goalWon===true&&after.state.drawn.length===24&&!after.state.pending,'driver_unexpected_draw');
  event('officially-released',{case:entry.index+1,gameCode:entry.gameCode,resultId:entry.resultId,presentationId:entry.presentationId,winner:entry.publicWinner,drawBlockedByGoalWon:true});
 }
 async function observe(){
  const {value,entry}=await current();canonical(value,entry,{released:true});requireValue(entry.unpausedAt&&!value.state.paused,'driver_result_paused');
  const expected=await read('engine-session');requireValue(expected.gameId===gameId&&expected.generation===control.generation,'driver_engine_binding');
  const envelope=await poll('driver_native_final_frame_open',DURATIONS[entry.gameCode]*1000+30000,async()=>{
   let envelope;try{envelope=await read('result-native-receipt-'+entry.gameCode);}catch(error){if(error.code==='ENOENT')return null;throw error;}
   const r=envelope?.receipt,s=r?.resultState;
   requireValue(envelope.version===1&&Number.isSafeInteger(envelope.capturedAt)&&envelope.capturedAt<=now()+2000&&r?.version===1&&r.gameId===gameId&&r.engineId===expected.engineId&&r.generation===control.generation&&UUID.test(r.sessionId)&&r.status==='applied'&&r.profile==='duindorp-v22'&&r.environment===ORIGIN&&/^[a-f0-9]{64}$/.test(r.nativeBuildSha256)&&r.localAudio===false&&r.audioOwner==='existing-output'&&r.programmeSource==='3d'&&r.programmeConfirmed===false,'driver_native_receipt_binding');
   if(envelope.capturedAt<entry.unpausedAt||now()-envelope.capturedAt>10000||!s?.released||s.presentationId!==entry.presentationId||s.resultId!==entry.resultId||s.gameCode!==entry.gameCode||!s.visible||!s.loaded)return null;
   if(!entry.nativeAnimatedFrame&&Number.isInteger(s.frame)&&s.frame<s.frameCount-1&&s.visibleMeshes>0){entry.nativeAnimatedFrame={capturedAt:envelope.capturedAt,frame:s.frame,visibleMeshes:s.visibleMeshes};await persist();}
   if(s.frame!==s.frameCount-1)return null;
   // V22 intentionally removes transient meshes at the final frame while the
   // official winner HUD remains. A positive final mesh count is not required.
   requireValue(s.localAudio===false&&Number.isInteger(s.visibleMeshes)&&s.visibleMeshes>=0&&s.objectCount>0&&s.visibleMeshes<=s.objectCount&&Number.isSafeInteger(s.frameCount)&&s.frameCount>1&&/^[a-f0-9]{64}$/.test(s.geometrySha256)&&/^[a-f0-9]{64}$/.test(s.preparationHash),'driver_native_final_invalid');return envelope;
  });
  await source('3d',entry);const r=envelope.receipt;entry.nativeFinal={capturedAt:envelope.capturedAt,receiptSha256:hash(r),nativeBuildSha256:r.nativeBuildSha256,sessionId:r.sessionId,sequence:r.sequence,frame:r.resultState.frame,frameCount:r.resultState.frameCount,geometrySha256:r.resultState.geometrySha256,preparationHash:r.resultState.preparationHash,visibleMeshes:r.resultState.visibleMeshes};entry.nativeFinalAt=now();await persist();
  event('native-final-frame-observed',{case:entry.index+1,gameCode:entry.gameCode,resultId:entry.resultId,...entry.nativeFinal,nativeAnimatedFrameObserved:!!entry.nativeAnimatedFrame,visualWinnerReviewStillRequired:true,actualProgrammeImageReviewStillRequired:true});
 }
 async function return2d(){
  const {value,entry}=await current();canonical(value,entry,{released:true});requireValue(entry.nativeFinalAt,'driver_observe_first');
  await request(entry,'pause-result',path+'/pause',{paused:true});await source('2d',entry);const after=await game();requireValue(after.state.paused===true&&after.state.goalWon===true&&after.state.drawn.length===24&&!after.state.pending&&!after.state.callId&&!after.state.drawHold,'driver_return_unsafe');
  entry.returned2DAt=now();await persist();event('returned-2d',{case:entry.index+1,gameCode:entry.gameCode,resultId:entry.resultId,paused:true,nextAction:entry.index<sequence.length-1?'seed-next':sequence.length===1?'single-plingo-completed':'all-seven-completed'});
 }
 async function inspect(){const {value,entry}=await current(),view=await studio();const report={case:entry.index+1,gameCode:entry.gameCode,resultId:entry.resultId||null,presentationId:entry.presentationId||null,paused:value.state.paused,goalWon:value.state.goalWon===true,phase:value.state.phase,programme:view.programme.source,outputStatus:view.programme.outputStatus,nativeStatus:view.resultPresentation?.nativeStatus||null,checkpoints:Object.fromEntries(['claimsCompletedAt','nativePreparedAt','source3DAt','releasedAt','nativeFinalAt','returned2DAt'].map(key=>[key,entry[key]||null]))};event('inspect',report);return report;}
 return {run:async action=>{requireValue(['inspect','claims','prepare','source3d','release','observe','return2d'].includes(action),'driver_action');return ({inspect,claims,prepare,source3d,release,observe,return2d})[action]();}};
}

export async function resultDriverMain(argv=process.argv.slice(2),{targetGameId}={}){
 requireValue(argv.length===1&&['inspect','claims','prepare','source3d','release','observe','return2d'].includes(argv[0]),'driver_action');
 // Set before the dynamic import: in a bundle the old CLI shares our URL.
 globalThis[Symbol.for('vlampie.v5.private-broadcast-helper-entry')]=true;
 const {openV5BroadcastFixtureTools}=await import('./staging-fixture.mjs'),tools=await openV5BroadcastFixtureTools({...(targetGameId?{targetGameId}:{})}),{mkdir,rmdir}=await import('node:fs/promises'),lock=tools.root+'/result-driver.lock';
 await mkdir(lock,{mode:0o700});
 try{return await createV5ResultDriver({...tools,log:value=>console.log(JSON.stringify(value))}).run(argv[0]);}finally{await rmdir(lock);}
}
