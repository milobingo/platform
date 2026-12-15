#!/usr/bin/env node
/** Pure selection of historical native observer facts. No runtime or approval writes. */
import {readFile,lstat,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {privateNativeTarget,PRIVATE_NATIVE_BUILD} from '../../../scripts/vlampie-v5/private-native-targets.mjs';

const ORIGIN='https://milo-staging.dgwebservices.nl';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SHA=/^[a-f0-9]{64}$/;
const GAMES=['plingo','race','stack','wheel','case','pusher','midnight'];
// studio3dProjection produces only these non-blocking result holds. Native
// TickPlatformResultV5 separately freezes pause/call/window/cancel/end.
const advancingHold=value=>value===null||value==='result'||value==='minigame';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const integer=(value,min=0)=>Number.isSafeInteger(value)&&value>=min;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail=code=>{throw Object.assign(Error(code),{safeCode:code});};
const ensure=(value,code)=>{if(!value)fail(code);};

export function nativeObserverExpected(raw){
 const allowed=['version','gameId','environment','engineId','generation','epoch','nativeBuildSha256','sessionId','captureId','presentationId','resultId','gameCode','geometrySha256','preparationHash','drawn','lastNumber','frameCount','expectedFinalVisibleMeshes'];
 ensure(raw&&Object.keys(raw).every(key=>allowed.includes(key))&&raw.version===1&&privateNativeTarget(raw.gameId)&&raw.environment===ORIGIN&&raw.nativeBuildSha256===PRIVATE_NATIVE_BUILD&&integer(raw.generation,1),'native_observer_expected_binding');
 for(const key of ['engineId','epoch','sessionId','captureId','presentationId','resultId'])ensure(UUID.test(raw[key]||''),'native_observer_expected_identity');
 ensure(GAMES.includes(raw.gameCode)&&SHA.test(raw.geometrySha256||'')&&SHA.test(raw.preparationHash||'')&&integer(raw.frameCount,3)&&raw.frameCount<=10000&&integer(raw.expectedFinalVisibleMeshes)&&raw.expectedFinalVisibleMeshes<=100000,'native_observer_expected_result');
 ensure(Array.isArray(raw.drawn)&&raw.drawn.length===24&&new Set(raw.drawn).size===24&&raw.drawn.every(n=>integer(n,1)&&n<=75)&&raw.lastNumber===raw.drawn.at(-1),'native_observer_expected_numbers');
 return raw;
}

function validateEvent(event,expected,index){
 const p=event?.projection,s=p?.snapshot,r=event?.receipt,c=event?.nativeCapture,rs=r?.resultState;
 ensure(event?.version===1&&integer(event.capturedAt,1)&&event.network===false&&event.ipcWrites===false&&event.programmeReceived===false&&SHA.test(event.receiptFileSha256||''),'native_observer_event_shape');
 ensure(p&&s&&r&&c&&rs&&r.status==='applied'&&r.environment===ORIGIN&&r.nativeBuildSha256===PRIVATE_NATIVE_BUILD&&c.nativeBuildSha256===PRIVATE_NATIVE_BUILD,'native_observer_actor_binding');
 ensure(r.gameId===expected.gameId&&c.gameId===expected.gameId&&r.engineId===expected.engineId&&c.engineId===expected.engineId&&r.generation===expected.generation&&c.generation===expected.generation&&r.sessionId===expected.sessionId&&p.sessionId===expected.sessionId&&r.captureId===expected.captureId&&c.captureId===expected.captureId&&event.epoch===expected.epoch&&s.epoch===expected.epoch&&c.epoch===expected.epoch,'native_observer_session_binding');
 ensure(integer(p.sequence,1)&&p.sequence===r.sequence&&integer(c.sequence,1)&&s.version&&integer(s.version.game,1)&&integer(s.version.studio)&&same(s.version,r.appliedVersion)&&same(s.version,c.appliedVersion),'native_observer_applied_version');
 ensure(r.audioOwner==='existing-output'&&r.localAudio===false&&r.programmeConfirmed===false&&rs.localAudio===false&&p.programmeSource===r.programmeSource&&['2d','3d'].includes(p.programmeSource),'native_observer_audio_source');
 ensure(same(s.drawn,expected.drawn)&&same(r.drawn,expected.drawn)&&s.lastNumber===expected.lastNumber&&r.lastNumber===expected.lastNumber,'native_observer_numbers_changed');
 ensure(rs.loaded===true&&rs.presentationId===expected.presentationId&&rs.resultId===expected.resultId&&rs.gameCode===expected.gameCode&&rs.geometrySha256===expected.geometrySha256&&rs.preparationHash===expected.preparationHash&&rs.frameCount===expected.frameCount&&integer(rs.frame)&&rs.frame<rs.frameCount&&integer(rs.visibleMeshes)&&integer(rs.objectCount)&&rs.visibleMeshes<=rs.objectCount,'native_observer_result_changed');
 ensure(integer(event.sourceModifiedAt,1)&&event.sourceModifiedAt<=event.capturedAt&&event.capturedAt-event.sourceModifiedAt<=2000&&integer(event.projectionIssuedAt,1)&&event.projectionIssuedAt===p.issuedAt&&p.issuedAt<=event.capturedAt&&event.capturedAt-p.issuedAt<=2000&&integer(c.capturedAt,1)&&c.capturedAt<=event.capturedAt&&event.capturedAt-c.capturedAt<=250&&c.width===1280&&c.height===720&&['BGRA8','RGBA8'].includes(c.pixelFormat)&&SHA.test(c.metadataSha256||''),'native_observer_stale_native_capture');
 if(rs.released){
  ensure(rs.visible===true&&s.result?.id===expected.resultId&&s.result.acknowledged===true&&s.result.presenting===true&&p.resultPresentation?.id===expected.presentationId&&p.resultPresentation.resultId===expected.resultId&&['start','continue','restore'].includes(p.resultPresentation.mode),'native_observer_release_binding');
 }else ensure(rs.visible===false&&rs.visibleMeshes===0&&!s.result&&!p.resultPresentation,'native_observer_hidden_result');
 if(s.hold==='pause')ensure(s.audio?.speaking===false&&s.audio.mouth===0,'native_observer_pause_audio');
 return {index,event,at:event.capturedAt,frame:rs.frame,captureSequence:c.sequence,captureAt:c.capturedAt,hold:s.hold,mode:p.resultPresentation?.mode||null,visibleMeshes:rs.visibleMeshes,released:rs.released===true};
}

/** Versions are compared within events, not across ordinary pause mutations.
 * Fresh advancing GPU captures distinguish a frozen result from a dead process.
 * Other results/epochs in the observer file are ignored; a corrupt event that
 * names this result or presentation fails instead of being silently skipped. */
export function verifyNativeResultObserver(events,raw){
 const expected=nativeObserverExpected(raw);
 ensure(Array.isArray(events)&&events.length>0&&events.length<=20000,'native_observer_event_bound');
 const relevant=[];
 for(let index=0;index<events.length;index++){
  const e=events[index],r=e?.receipt?.resultState,p=e?.projection?.resultPresentation;
  if(r?.presentationId!==expected.presentationId&&r?.resultId!==expected.resultId&&p?.id!==expected.presentationId&&p?.resultId!==expected.resultId)continue;
  relevant.push(validateEvent(e,expected,index));
 }
 ensure(relevant.length>=7,'native_observer_insufficient_events');
 for(let i=1;i<relevant.length;i++)ensure(relevant[i].at>relevant[i-1].at&&relevant[i].captureSequence>relevant[i-1].captureSequence&&relevant[i].captureAt>relevant[i-1].captureAt&&relevant[i].event.projection.sequence>=relevant[i-1].event.projection.sequence,'native_observer_order_or_capture_stopped');
 const last=expected.frameCount-1;
 const hidden=relevant.find(e=>!e.released);
 ensure(hidden,'native_observer_hidden_missing');
 const originalStart=relevant.find(e=>e.at>hidden.at&&e.released&&e.mode==='start'&&e.frame<last&&e.event.projection.recovery!==true);
 ensure(originalStart,'native_observer_original_start_missing');
 // V22 starts with hidden geometry. A start cue on frame zero is distinct
 // from later visible movement; the durable adapter ACK is separate evidence.
 const visible=e=>e.released&&e.event.receipt.resultState.visible===true&&e.frame<last&&advancingHold(e.hold)&&e.visibleMeshes>0&&e.mode!=='restore'&&e.event.projection.recovery!==true;
 const moving=relevant.find(e=>e.at>=originalStart.at&&visible(e));
 ensure(moving,'native_observer_motion_missing');
 let selection;
 for(let pauseIndex=0;pauseIndex<relevant.length&&!selection;pauseIndex++){
  const pause=relevant[pauseIndex];if(!pause.released||pause.hold!=='pause'||pause.frame<=0||pause.frame>=last||pause.mode==='restore'||pause.event.projection.recovery===true)continue;
  const before=relevant.findLast(e=>e.at>moving.at&&e.at<pause.at&&visible(e)&&e.frame>moving.frame&&e.frame<=pause.frame);if(!before)continue;
  for(let second=pauseIndex+1;second<relevant.length;second++){
   const held=relevant[second];if(held.hold!=='pause'||held.frame!==pause.frame||!held.released||held.mode==='restore'||held.event.projection.recovery===true)break;
   if(held.at-pause.at<1000||held.captureAt-pause.captureAt<900)continue;
   const resumed=relevant.find(e=>e.at>held.at&&visible(e)&&e.frame>held.frame);if(!resumed)continue;
   const end=relevant.find(e=>e.at>resumed.at&&e.released&&e.frame===last&&e.event.receipt.resultState.visible===true&&e.visibleMeshes===expected.expectedFinalVisibleMeshes&&e.mode!=='restore'&&e.event.projection.recovery!==true);if(!end)continue;
   selection={hidden,originalStart,moving,beforePause:before,pauseStart:pause,pauseStable:held,resumed,end};break;
  }
 }
 ensure(selection,'native_observer_pause_resume_end_not_proven');
 const points=Object.fromEntries(Object.entries(selection).map(([name,value])=>[name,{index:value.index,capturedAt:value.at,frame:value.frame,hold:value.hold,captureSequence:value.captureSequence,nativeCapturedAt:value.captureAt,visibleMeshes:value.visibleMeshes,eventSha256:hash(value.event),receiptFileSha256:value.event.receiptFileSha256,nativeMetadataSha256:value.event.nativeCapture.metadataSha256}]));
 return {version:1,scope:'native-observer-result-freeze-only',passed:true,gameId:expected.gameId,engineId:expected.engineId,generation:expected.generation,epoch:expected.epoch,sessionId:expected.sessionId,captureId:expected.captureId,nativeBuildSha256:PRIVATE_NATIVE_BUILD,presentationId:expected.presentationId,resultId:expected.resultId,gameCode:expected.gameCode,geometrySha256:expected.geometrySha256,preparationHash:expected.preparationHash,drawn:[...expected.drawn],lastNumber:expected.lastNumber,frameCount:expected.frameCount,relevantEvents:relevant.length,ignoredEvents:events.length-relevant.length,pauseObservedMs:selection.pauseStable.at-selection.pauseStart.at,points,originalStartAckValidated:false,officialWinnerValidated:false,programmeReceived:false,duplicateValidated:false,restartValidated:false,approvalGranted:false,physicalDevices:false,network:false,ipcWrites:false};
}

async function privateInput(path,maximum){const info=await lstat(path);ensure(info.isFile()&&!info.isSymbolicLink()&&info.nlink===1&&info.uid===process.getuid()&&(info.mode&0o777)===0o600&&info.size>0&&info.size<=maximum&&await realpath(path)===path,'native_observer_private_input');return readFile(path,'utf8');}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  ensure(process.argv.length===4,'native_observer_usage');
  const text=await privateInput(resolve(process.argv[2]),16*1024*1024),expected=JSON.parse(await privateInput(resolve(process.argv[3]),65536));
  const events=text.trimStart().startsWith('[')?JSON.parse(text):text.trim().split('\n').map(line=>JSON.parse(line));
  process.stdout.write(JSON.stringify(verifyNativeResultObserver(events,expected))+'\n');
 }catch(error){process.stderr.write(JSON.stringify({passed:false,code:/^native_observer_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'native_observer_private_read_failed',approvalGranted:false,credentialsPrinted:false})+'\n');process.exitCode=1;}
}
