import {CALL_AUDIO_PRIVATE_FIXTURE_GAME,BROADCAST_READY_FULL_GAME,BROADCAST_READY_FULL_R2_GAME,PRIVATE_FIXTURE_OWNER,privateFixtureBinding} from './private-fixture-targets.mjs';

/** Shared local video boundary. Does not connect, publish or alter programme. */
const uuid=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value||'');
export const PRIVATE_2D_CALL_PROFILE='private-2d-call-retest';
export function private2dCallScope(value){return value?.profile===PRIVATE_2D_CALL_PROFILE&&value.gameId===CALL_AUDIO_PRIVATE_FIXTURE_GAME&&value.ownerId===PRIVATE_FIXTURE_OWNER&&privateFixtureBinding(value.gameId,value.fixtureMarker,value.ownerId);}
export function privateProgrammeSourceAllowed(value,source){return value?.gameId===CALL_AUDIO_PRIVATE_FIXTURE_GAME||value?.profile===PRIVATE_2D_CALL_PROFILE?private2dCallScope(value)&&source==='2d':value?.profile===undefined&&['2d','3d'].includes(source);}
/** The full show starts before its first round creates an epoch. This is a
 * 2D lobby only; it grants no native-frame or source-switch evidence. */
export function privateProgrammeEpochAllowed(config,snapshot,{previousEpoch=null}={}){
 if(uuid(snapshot?.epoch))return true;
 return config?.origin==='https://milo-staging.dgwebservices.nl'&&[BROADCAST_READY_FULL_GAME,BROADCAST_READY_FULL_R2_GAME].includes(config.gameId)&&snapshot?.gameId===config.gameId&&snapshot.environment===config.origin&&snapshot.generation===config.generation&&snapshot.profile==='duindorp-v22'&&snapshot.scope==='private-rehearsal'&&snapshot.epoch===''&&!uuid(previousEpoch)&&snapshot.roundIndex===-1&&['lobby','interlude'].includes(snapshot.phase)&&Array.isArray(snapshot.drawn)&&snapshot.drawn.length===0&&snapshot.lastNumber===null&&snapshot.commitId===null&&snapshot.result===null&&!snapshot.resultTimeline&&!snapshot.pending&&snapshot.scene!=='spin'&&snapshot.programme?.source==='2d';
}
/** Local publisher diagnostics select booleans/enums only. They are never a
 * permission, source or epoch fallback and contain no URL, token or SDP. */
export function privateProgrammeEpochDiagnostic({stopped,source,currentEpoch,requestedEpoch,capture,sessionBinding,snapshot,lastStopReason,tracks=[]}={}){
 const reasons=['requested','scope-expired','audio-track-ended','video-track-ended','capture-track-ended','start-failed'];
 return {version:1,stopped:stopped===true,source:['2d','3d'].includes(source)?source:null,currentEpoch:currentEpoch===''?'':uuid(currentEpoch)?currentEpoch:null,requestedEpoch:requestedEpoch===''?'':uuid(requestedEpoch)?requestedEpoch:null,captureActive:!!capture,captureGameMatches:!!capture&&capture.gameId===snapshot?.gameId,captureGenerationMatches:!!capture&&capture.generation===snapshot?.generation,sessionGameMatches:!!sessionBinding&&sessionBinding.gameId===snapshot?.gameId,sessionGenerationMatches:!!sessionBinding&&sessionBinding.generation===snapshot?.generation,lastStopReason:reasons.includes(lastStopReason)?lastStopReason:null,tracks:tracks.slice(0,4).map(track=>({kind:['audio','video'].includes(track?.kind)?track.kind:null,readyState:['live','ended'].includes(track?.readyState)?track.readyState:null}))};
}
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
