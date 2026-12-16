/** Passive admission before the two additional fault calls. This never starts
 * a timer-derived successful window, media, call, cue, API write or grant. */
import {v51R4RuntimeScope} from './rehearsal-r4-binding.mjs';
import {rehearsalHash,rehearsalRequire as check} from './rehearsal-journal.mjs';
const wait=ms=>new Promise(r=>setTimeout(r,ms)),fresh=(at,now)=>Number.isSafeInteger(at)&&at>now-1500&&at<=now+500;
function safeCheckpoint(value,b,now){
 const g=value?.game,s=g?.state,p=value?.studio?.producer,view=value?.studio?.programme;
 check(fresh(value?.at,now)&&value.voiceIdle===true&&g?.id===b.gameId&&g.ownerId===b.ownerId&&g.technicalFixture?.marker===b.marker&&g.status==='running'&&!g.cancelledAt&&s?.paused===true&&!s.pending&&!s.callId&&!s.drawHold&&!s.resultId&&s.window?.status!=='open'&&s.control?.id===b.clientId&&s.control.until>now&&p?.id===b.clientId&&p.instanceId===b.instanceId&&p.generation===b.generation&&p.until>now&&view?.source==='2d'&&view.outputStatus==='verified','v51_r4_fault_soak_unsafe_checkpoint');
 check([9,10].includes(g.results?.length)&&g.results.every(r=>r.acknowledged===true),'v51_r4_fault_soak_results');
 return rehearsalHash({epoch:s.epoch,roundIndex:s.roundIndex,goalIndex:s.goalIndex,blockIndex:s.blockIndex,drawn:s.drawn,lastCommit:s.lastCommit,results:g.results.map(r=>r.id),callHistory:(g.callHistory||[]).map(c=>c.callId)});
}
function receiver(value,b,now){
 const {current:c,soak:s,programme:p}=value||{},r=c?.activeRecording,m=c?.lastSample,v=p?.video?.[0];
 check(c?.version===1&&c.gameId===b.gameId&&c.generation===b.generation&&fresh(c.at,now)&&['recording-and-soak','recording-after-soak'].includes(c.stage)&&c.failures===0&&r?.id&&typeof r.file==='string'&&Number.isSafeInteger(r.startedAt)&&m?.recordingId===r.id&&m.recordingActive===true&&m.matchingCurrentTracks===true&&fresh(m.at,now)&&fresh(m.lastFrameAt,now),'v51_r4_fault_soak_recording');
 check(p?.version===1&&p.gameId===b.gameId&&fresh(p.at,now)&&v?.width===1280&&v.height===720&&v.playing===true&&v.source==='2d'&&fresh(v.lastFrameAt,now)&&Number.isSafeInteger(v.frames)&&v.frames>0&&p.tracks?.some(t=>t.readyState==='live'&&t.elementPlaying===true&&Number.isFinite(t.rms)&&t.rms>=0),'v51_r4_fault_soak_received_av');
 check(s?.version===1&&s.gameId===b.gameId&&s.generation===b.generation&&s.executed===true&&s.requiredSeconds===7200&&Number.isSafeInteger(s.startedAt)&&Math.abs(s.startedAt-r.startedAt)<=1000&&s.startedAt<=now&&Array.isArray(s.failures)&&s.failures.length===0&&s.status!=='mislukt','v51_r4_fault_soak_window');
 return {recordingId:r.id,recordingFile:r.file,recordingStartedAt:r.startedAt,startedAt:s.startedAt};
}
export async function waitV51R4SoakBeforeFault({binding,readReceiver,inspectCheckpoint,save=async()=>{},signal,now=Date.now,sleep=wait}={}){
 check(v51R4RuntimeScope(binding,{now:now(),minimumRemainingMs:240000})&&typeof readReceiver==='function'&&typeof inspectCheckpoint==='function'&&typeof save==='function','v51_r4_fault_soak_scope');
 const enteredAt=now(),seal=safeCheckpoint(await inspectCheckpoint(),binding,now()),first=await readReceiver(),identity=receiver(first,binding,now()),deadline=Math.min(binding.expiresAt-240000,Number.isSafeInteger(first.soak.finishedAt)?binding.expiresAt-240000:identity.startedAt+7200000+15000);
 check(deadline>now(),'v51_r4_fault_soak_cleanup_budget');
 const journal={version:1,gameId:binding.gameId,generation:binding.generation,expiresAt:binding.expiresAt,enteredAt,deadline,requiredSeconds:7200,...identity,canonicalSha256:seal,readOnly:true,showActions:0,providerRequests:0,scopeExtended:false};await save({...journal,status:'waiting-for-actual-completed-window'});
 let value=first;
 while(now()<deadline){
  check(!signal?.aborted&&v51R4RuntimeScope(binding,{now:now(),minimumRemainingMs:240000}),'v51_r4_fault_soak_interrupted');
  check(safeCheckpoint(await inspectCheckpoint(),binding,now())===seal,'v51_r4_fault_soak_game_changed');const id=receiver(value,binding,now());check(rehearsalHash(id)===rehearsalHash(identity),'v51_r4_fault_soak_recording_changed');
  const s=value.soak;
  if(Number.isSafeInteger(s.finishedAt)){
   check(s.status==='geslaagd'&&value.current.stage==='recording-after-soak'&&s.finishedAt>=s.startedAt+7200000&&s.finishedAt<=now()&&s.finishedAt<binding.expiresAt&&s.observedSeconds===(s.finishedAt-s.startedAt)/1000&&s.observedSeconds>=7200&&s.durationPassed===true&&s.receiverContinuityPassed===true&&s.positiveAudioSamples>0,'v51_r4_fault_soak_not_passed');
   const proof={...journal,completedAt:now(),observedAt:value.current.at,waitedMs:now()-enteredAt,actualWindowFinishedAt:s.finishedAt,observedSeconds:s.observedSeconds,positiveAudioSamples:s.positiveAudioSamples,status:'passed-actual-completed-window',timerUsedAsEvidence:false,physicalDevices:false};await save(proof);return proof;
  }
  await sleep(Math.min(1000,deadline-now()));value=await readReceiver();
 }
 check(false,'v51_r4_fault_soak_timeout');
}
