/** Exact R3 variant, prepared offline. Original R2 implementation remains unchanged. */
import {rehearsalHash,rehearsalRequire as check} from './rehearsal-journal.mjs';

export const V51_EIGHTH_GAME='fe57ac30-6154-4f65-8c5a-59709715438b';
export const V51_EIGHTH_FAULT='eighth-unreal-loss';
const marker='b2a9ee00-4733-4992-b3c3-497dc70d7112',games=['plingo','race','stack','wheel','case','pusher','midnight'];
const uuid=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v||''),hash=v=>/^[a-f0-9]{64}$/.test(v||''),fresh=(at,now,age=1500)=>Number.isSafeInteger(at)&&at>now-age&&at<=now+500;
export function v51ExpectedInterruption(config){
 if(config.expectedInterruption===undefined)return false;
 check(config.gameId===V51_EIGHTH_GAME&&config.marker===marker&&config.origin==='https://milo-staging.dgwebservices.nl'&&config.expectedInterruption===V51_EIGHTH_FAULT,'v51_eighth_scope');return true;
}
export const v51OfficialResultSeal=r=>rehearsalHash(Object.fromEntries(['id','type','epoch','roundIndex','goalIndex','minigame','winner','entrants','prize'].map(k=>[k,r?.[k]])));
export function v51FirstSevenEvidence(game,entries){
 check(game.id===V51_EIGHTH_GAME&&game.results.length>=7,'v51_eighth_prior_results');
 return games.map((gameCode,index)=>{
  const r=game.results[index],e=entries[r?.id]?.evidence,p=e?.recordingEvidence;
  check(uuid(r?.id)&&r.acknowledged===true&&r.minigame===gameCode&&e?.version===1&&e.gameId===game.id&&e.officialResultId===r.id&&e.winnerBookId===r.winner?.bookId&&e.gameCode===gameCode&&e.fullAnimation===true&&e.returned2D===true&&e.passed===true&&e.simulated===false&&hash(e.recordingSha256)&&p?.kind==='received-webm-prefix'&&p.sha256===e.recordingSha256&&p.durable===true&&p.simulated===false&&Number.isSafeInteger(p.bytes)&&p.bytes>=100000&&typeof p.file==='string'&&p.file.endsWith('.webm'),'v51_eighth_prior_received_films');
  return {ordinal:index+1,resultId:r.id,gameCode,generation:e.generation,recordingSha256:p.sha256,bytes:p.bytes,file:p.file};
 });
}
export function v51EighthIdentity(game,result){
 check(game.id===V51_EIGHTH_GAME&&game.results.length===8&&game.results[7]?.id===result?.id&&result.type==='bingo'&&result.minigame==='plingo'&&result.roundIndex===2&&result.goalIndex===1&&game.state.epoch===result.epoch,'v51_eighth_result_binding');return v51OfficialResultSeal(result);
}
/** Local fault admission only; it grants no server permission and sends no signal. */
export function v51EighthFaultReady({binding,game,studio,native,receiver,firstSeven},now=Date.now()){
 const r=game.results?.[7],seal=v51EighthIdentity(game,r),s=game.state,p=studio.resultPresentation,t=p?.timeline,n=native?.resultState;
 check(binding.gameId===game.id&&binding.marker===marker&&now<binding.expiresAt&&game.status==='running'&&!game.cancelledAt&&!r.acknowledged&&s.resultId===r.id&&s.roundIndex===2&&s.goalIndex===1&&s.paused===false&&!s.pending&&!s.callId&&!s.drawHold&&s.window?.status!=='open','v51_eighth_fault_game');
 check(Array.isArray(firstSeven)&&firstSeven.length===7&&firstSeven.every((f,i)=>game.results[i].acknowledged===true&&game.results[i].minigame===games[i]&&f.resultId===game.results[i].id&&f.gameCode===games[i]&&Number.isSafeInteger(f.generation)&&f.generation>0&&f.generation<=binding.generation&&f.recordingSha256===f.verifiedPrefixSha256&&fresh(f.verifiedAt,now,300000)),'v51_eighth_prefix_not_verified');
 check(s.control?.id===binding.clientId&&s.control.until>now&&studio.producer?.id===binding.clientId&&studio.producer.instanceId===binding.instanceId&&studio.producer.generation===binding.generation&&studio.producer.until>now&&studio.programme?.source==='3d'&&studio.programme.outputStatus==='verified'&&studio.compositor?.outputProof?.audioOwner==='existing-output','v51_eighth_fault_authority');
 check(p?.id&&p.resultId===r.id&&p.mode==='native'&&p.nativeStatus==='applied'&&!p.nativeComplete&&t?.presentationId===p.id&&t.resultId===r.id&&t.epoch===r.epoch&&t.playing===true&&t.gameCode==='plingo'&&t.positionMs>=20000&&t.positionMs<t.durationMs-5000&&fresh(t.sampledAt,now),'v51_eighth_fault_timeline');
 check(native?.version===1&&native.gameId===game.id&&native.generation===binding.generation&&uuid(native.engineId)&&native.epoch===r.epoch&&native.nativeBuildSha256==='08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'&&fresh(native.at,now)&&fresh(native.nativeObservedAt,now)&&fresh(native.sourceCapturedAt,now)&&uuid(native.captureId)&&native.localAudio===false&&native.audioOwner==='existing-output'&&n?.loaded&&n.released&&n.resultId===r.id&&n.presentationId===p.id&&n.gameCode==='plingo'&&n.frameCount===2460&&n.geometrySha256===p.nativeGeometry?.geometrySha256&&p.nativeGeometry.frameCount===2460&&n.frame>=600&&n.frame<n.frameCount-150&&n.finalFrameApplied===false&&n.externalClockBound===true&&n.externalClockFresh===true,'v51_eighth_fault_native');
 check(receiver?.version===1&&receiver.source==='3d'&&receiver.width===1280&&receiver.height===720&&receiver.paused===false&&receiver.audioContextState==='running'&&receiver.error===null&&fresh(receiver.lastFrameAt,now)&&receiver.frames>1,'v51_eighth_fault_receiver');
 return {version:1,profile:'vlampie-v51-r3-eighth-native-fault',gameId:game.id,marker,origin:'https://milo-staging.dgwebservices.nl',ownerId:binding.ownerId,engineId:native.engineId,generation:binding.generation,expiresAt:binding.expiresAt,at:now,epoch:r.epoch,resultId:r.id,presentationId:p.id,clockId:t.clockId,positionMs:Math.floor(t.positionMs),nativeCaptureId:native.captureId,nativeFrame:n.frame,nativeFrameCount:n.frameCount,nativeSourceSequence:native.sourceSequence,nativeReceiptSequence:native.receiptSequence,nativeBuildSha256:native.nativeBuildSha256,geometrySha256:n.geometrySha256,drawnSha256:rehearsalHash(s.drawn),resultsSha256:rehearsalHash(game.results),officialResultSeal:seal,firstSeven:structuredClone(firstSeven),source:'3d',programmeReceived:true,simulated:false};
}
export function v51EighthFaultReceipt(value,binding,checkpoint,now=Date.now()){
 const identity=value?.identity;
 check(value?.version===1&&value.gameId===binding.gameId&&value.generation===binding.generation&&value.phase==='stop'&&value.actualFault===true&&value.signalled===true&&value.processExited===true&&value.forced===false&&value.oldCueReplayed===false&&fresh(value.at,now,10000)&&value.resultId===checkpoint.resultId&&value.presentationId===checkpoint.presentationId&&value.checkpointSha256===rehearsalHash(checkpoint)&&identity?.role==='native'&&Number.isSafeInteger(identity.pid)&&identity.pid>1&&/^[0-9]+$/.test(identity.startTicks||'')&&hash(identity.cmdSha256)&&hash(value.identitySha256),'v51_eighth_fault_unconfirmed');return value;
}
export function assertV51InterruptedEighth({config,game,result,evidence,priorPresentations}){
 check(v51ExpectedInterruption(config),'v51_eighth_optin_required');v51EighthIdentity(game,result);const prior=v51FirstSevenEvidence(game,priorPresentations),e=evidence,c=e?.interruptionCheckpoint,f=e?.fault;
 check(e?.variant===V51_EIGHTH_FAULT&&e.fullAnimation===false&&e.actualFault===true&&e.returned2D===true&&e.normalFallbackAcknowledged===true&&e.oldCueReplayed===false&&e.officialResultSeal===v51OfficialResultSeal(result)&&e.winnerBookId===result.winner.bookId&&result.acknowledged===true&&e.firstSevenSha256===rehearsalHash(prior)&&c?.officialResultSeal===e.officialResultSeal&&c.resultId===result.id&&c.nativeFrame>=600&&c.nativeFrame<2310&&f?.actualFault===true&&f.signalled===true&&f.processExited===true&&f.forced===false&&f.oldCueReplayed===false&&f.checkpointSha256===rehearsalHash(c)&&e.pauseConfirmedAt>=f.at&&e.returned2DAt>=e.pauseConfirmedAt&&e.acknowledgedAt>=e.returned2DAt&&e.receivedFrames>10&&e.positiveAudioSamples>0&&e.winnerAnnouncement?.positiveAudioSamples>0&&e.recordingEvidence?.durable===true&&e.recordingEvidence.sha256===e.recordingSha256&&hash(e.recordingSha256)&&e.recovery?.nativeRecovered===true&&e.recovery.oldCueReplayed===false&&uuid(e.recovery.captureId)&&e.recovery.captureId!==c.nativeCaptureId&&e.recovery.native?.projection?.hold==='pause'&&e.recovery.native?.resultState?.released===false,'v51_eighth_recovery_evidence');
 v51EighthFaultReceipt(f,{gameId:config.gameId,generation:config.generation},c,f.at);check(f.at>=c.at,'v51_eighth_fault_time');return true;
}
