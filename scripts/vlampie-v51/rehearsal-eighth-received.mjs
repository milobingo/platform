import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const uuid=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v||'');
/** Preserve actual bounded receiver observations before the long engine restart.
 * These are incomplete-animation evidence, never continuous recovery footage. */
export function v51EighthReceivedBeforeRecovery(observed,entry,now=Date.now()){
 const from=entry.source3DAt-2000,to=entry.fault?.at;
 check(observed?.version===1&&uuid(observed.id)&&Number.isSafeInteger(observed.startedAt)&&observed.startedAt<=from&&Number.isSafeInteger(observed.at)&&observed.at>now-1500&&observed.at<=now+500&&observed.recordingActive===true&&observed.matchingCurrentTracks===true&&Number.isSafeInteger(from)&&Number.isSafeInteger(to)&&from<entry.releasedAt&&entry.releasedAt<to&&now-from<=240000,'v51_eighth_received_before_recovery');
 const frames=observed.frames?.filter(f=>f.at>=entry.releasedAt&&f.at<=to),audio=observed.audio?.filter(a=>a.at>=entry.releasedAt&&a.at<=to);
 check(frames?.length>100&&frames.every(f=>Number.isSafeInteger(f.at)&&f.source==='3d')&&frames.at(-1).at-frames[0].at>=18000&&frames.at(-1).at>=to-1500&&audio?.some(a=>Number.isSafeInteger(a.at)&&a.contextState==='running'&&a.rms>.0001),'v51_eighth_received_before_recovery_av');
 return {version:1,receiverId:observed.id,recordingStartedAt:observed.startedAt,observedAt:observed.at,from,to,frames:structuredClone(frames),audio:structuredClone(audio),completeAnimation:false,continuousRecoveryFootage:false};
}
/** A new short 2D interval must really arrive after recovery in that recorder. */
export function v51EighthReceivedAfterRecovery(observed,before,{returned2DAt,recoveredAt},now=Date.now()){
 check(before?.version===1&&observed?.version===1&&observed.id===before.receiverId&&observed.startedAt===before.recordingStartedAt&&observed.recordingActive===true&&observed.matchingCurrentTracks===true&&Number.isSafeInteger(observed.at)&&observed.at>now-1500&&observed.at<=now+500&&Number.isSafeInteger(returned2DAt)&&Number.isSafeInteger(recoveredAt)&&recoveredAt>=returned2DAt,'v51_eighth_received_after_recovery');
 const frames=observed.frames?.filter(f=>f.at>=Math.max(returned2DAt,recoveredAt));
 check(frames?.length>1&&frames.every(f=>Number.isSafeInteger(f.at)&&f.source==='2d')&&frames.at(-1).at>now-1500,'v51_eighth_received_after_recovery_2d');
 return {version:1,receiverId:observed.id,recordingStartedAt:observed.startedAt,observedAt:observed.at,firstFrameAt:frames[0].at,lastFrameAt:frames.at(-1).at,receivedFrames:frames.length,source:'2d',continuousRecoveryFootage:false};
}
