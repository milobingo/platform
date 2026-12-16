import {v51ReceiverSoakObservation} from './rehearsal-full.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';

/** Read-only gate. Planned process loss must not invalidate the first real
 * uninterrupted hour. It neither creates a timer proof nor changes a show. */
export async function waitV51FaultSoakGate({binding,readProgress,readSoak,signal,now=Date.now,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
 check(typeof readProgress==='function'&&typeof readSoak==='function'&&Number.isSafeInteger(binding?.expiresAt),'v51_fault_soak_inputs');
 const deadline=binding.expiresAt-60000;
 while(true){
  check(!signal?.aborted&&now()<deadline,'v51_fault_soak_expired_or_stopped');
  const [current,soak]=await Promise.all([readProgress(),readSoak()]);
  const observation=v51ReceiverSoakObservation(current,soak,binding,{now:now()});
  check(soak.status!=='mislukt'&&soak.failures?.length===0,'v51_fault_soak_failed');
  if(observation.passed&&observation.completed&&observation.observedSeconds>=3600){
   check(current.activeRecording?.file&&current.lastSample?.recordingActive===true&&current.lastSample.matchingCurrentTracks===true&&current.lastSample.lastFrameAt>now()-1500,'v51_fault_soak_current_recording');
   return {...observation,gate:'actual-uninterrupted-hour-before-planned-process-fault',recordingContinues:true,showActions:0};
  }
  await sleep(Math.min(500,Math.max(1,deadline-now())));
 }
}
