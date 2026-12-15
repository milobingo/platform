/** Shared local video boundary. Does not connect, publish or alter programme. */
const uuid=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value||'');
export function privatePublisherRun(){let generation=0;return {begin:()=>++generation,invalidate:()=>++generation,current:id=>id===generation};}
export function nativeFrameMeetsRequirement(frame,requirement,{now=Date.now(),maxAgeMs=1000}={}){
 return !!frame&&!!requirement&&uuid(requirement.epoch)&&frame.epoch===requirement.epoch&&
  Number.isSafeInteger(frame.capturedAt)&&frame.capturedAt<=now+200&&frame.capturedAt>=now-maxAgeMs&&
  Number.isSafeInteger(requirement.notBefore)&&frame.capturedAt>=requirement.notBefore&&
  ['game','studio'].every(key=>Number.isSafeInteger(frame.appliedVersion?.[key])&&Number.isSafeInteger(requirement.version?.[key])&&frame.appliedVersion[key]>=requirement.version[key]);
}
export function receivedProgrammeProof(observation,{now=Date.now(),notBefore=0,source=null,latestSourceAt=0}={}){
 const s=observation?.sample;
 const sourceAt=Math.max(latestSourceAt,...(s?.timecodeSamples||[]).map(sample=>Number.isSafeInteger(sample.sourceAtMs)?sample.sourceAtMs:0));
 if(!s||!Number.isSafeInteger(notBefore)||sourceAt<notBefore||now-sourceAt>2000||sourceAt>now+200||observation.width!==1280||observation.height!==720||!['2d','3d'].includes(observation.source)||source&&observation.source!==source||!s.connected||s.frames<1||!Number.isSafeInteger(s.lastFrameAt)||s.lastFrameAt<notBefore||now-s.lastFrameAt>1500||!observation.videoTrackId||!observation.audioTrackId)return {proof:null,latestSourceAt:sourceAt};
 return {proof:{kind:'private-whip-rehearsal',source:observation.source,scene:'Besloten programma · '+observation.source,videoActive:true,audioOwner:'existing-output',width:1280,height:720,fps:30,frameCounter:s.frames,receivedAt:s.lastFrameAt,videoTrackId:observation.videoTrackId,audioTrackId:observation.audioTrackId},latestSourceAt:sourceAt};
}
