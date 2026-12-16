import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const sleepDefault=ms=>new Promise(resolve=>setTimeout(resolve,ms));
/** Wall-clock soak of the actual receiver; it cannot start/stop/renew a show,
 * grant, room or publisher. A missing metric stays missing in the report. */
export async function runV51RehearsalSoak({gameId,generation,seconds=3600,expiresAt,sample,save,signal,now=Date.now,sleep=sleepDefault,onProgress=()=>{}}){
 check(typeof sample==='function'&&typeof save==='function'&&Number.isInteger(seconds)&&seconds>=3600&&seconds<=4*3600&&Number.isSafeInteger(expiresAt)&&expiresAt>now()+(seconds+10)*1000,'v51_soak_scope');
 const startedAt=now(),deadline=startedAt+seconds*1000,report={version:1,gameId,generation,startedAt,requiredSeconds:seconds,executed:false,status:'niet uitgevoerd',samples:[],failures:[],metricsMissing:['GPU/CPU/network require independent host sampler','audio/video synchronization requires a known source stimulus'],physicalOBS:false,operatorRehearsal:false};
 const persist=()=>save(report);
 try{
  report.executed=true;report.status='geblokkeerd';await persist();
  while(now()<=deadline){
   check(!signal?.aborted&&now()<expiresAt,'v51_soak_interrupted_or_expired');const value=await sample();
   check(value?.version===1&&Number.isSafeInteger(value.at)&&value.at<=now()+500&&value.at>now()-2000&&value.width===1280&&value.height===720&&value.paused===false&&value.audioContextState==='running'&&Number.isSafeInteger(value.frames)&&value.frames>=0,'v51_soak_receiver_missing');
   const previous=report.samples.at(-1);if(value.error||!Number.isFinite(value.lastFrameAt)||now()-value.lastFrameAt>1500||previous&&value.frames<=previous.frames)report.failures.push({at:now(),code:'receiver-stalled',source:value.source||null});
   report.samples.push({at:now(),receiverAt:value.at,frames:value.frames,uniqueSourceFrames:value.uniqueSourceFrames??null,audioRms:value.audioRmsLatest,source:value.source,width:value.width,height:value.height,lastFrameAt:value.lastFrameAt,heapUsedBytes:value.heapUsedBytes??null,recordingBytes:value.bytes??null});
   await persist();onProgress({version:1,gameId,generation,elapsedSeconds:(now()-startedAt)/1000,requiredSeconds:seconds,failures:report.failures.length,credentialsPrinted:false});if(now()>=deadline)break;
   await sleep(Math.min(1000,deadline-now()));
  }
  report.finishedAt=now();report.observedSeconds=(report.finishedAt-startedAt)/1000;
  report.durationPassed=report.observedSeconds>=seconds;report.receiverContinuityPassed=report.failures.length===0;report.positiveAudioSamples=report.samples.filter(sample=>sample.audioRms>.0001).length;
  report.status=report.durationPassed&&report.receiverContinuityPassed&&report.positiveAudioSamples>0?'geslaagd':'mislukt';
 }catch(error){report.finishedAt=now();report.observedSeconds=(report.finishedAt-startedAt)/1000;report.status='mislukt';report.failures.push({at:now(),code:/^v51_[a-z0-9_]+$/.test(error.safeCode||'')?error.safeCode:'v51_soak_sampling_failed'});}
 await persist();return report;
}
