/** R4-only actual native sampler. Registered identity alone grants no runtime access. */
/** Read actual atomic native application and capture metadata. No API/game writes,
 * no result required, no provider/guest data and no claim of received pixels. */
import {open,lstat,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {V51_REHEARSAL_TARGETS} from '../../server/vlampie-v51-fixture.js';
import {V51_R4,v51R4RuntimeScope} from './rehearsal-r4-binding.mjs';
const ORIGIN='https://milo-staging.dgwebservices.nl',UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,HASH=/^[a-f0-9]{64}$/;
const check=(condition)=>{if(!condition)throw Error('The actual V5.1 native observation is unbound or stale.');};
const selected=(value,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(value||{},k)).map(k=>[k,value[k]]));
export function nativeObservationConfig(c,now=Date.now()){
 const full=c?.gameId===V51_R4.gameId?{marker:V51_R4.marker,runtime:V51_R4.runtimeDirectory}:null;
 check(c?.version===1&&v51R4RuntimeScope(c,{now})&&c.origin===ORIGIN&&Object.hasOwn(V51_REHEARSAL_TARGETS,c.gameId||'')&&c.marker===V51_REHEARSAL_TARGETS[c.gameId]&&(!full||c.marker===full.marker)&&UUID.test(c.engineId||'')&&(UUID.test(c.epoch||'')||full&&c.followEpoch===true&&c.epoch==='')&&Number.isSafeInteger(c.generation)&&c.generation>0&&HASH.test(c.nativeBuildSha256||'')&&Number.isSafeInteger(c.expiresAt)&&c.expiresAt>now&&c.expiresAt<=now+4*3600000);
 const runtime=full?.runtime||'/tmp/vlampie-v51-staging-plingo-20261216';
 check(c.nativeDirectory===V51_R4.nativeDirectory&&c.captureDirectory===runtime+'/capture'&&(c.followEpoch===undefined||c.followEpoch===false||full&&c.followEpoch===true));return c;
}
async function privateJson(path){const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const before=await file.stat();check(before.isFile()&&before.nlink===1&&before.uid===process.getuid()&&!(before.mode&0o077)&&before.size>=2&&before.size<=131072);const raw=await file.readFile(),after=await file.stat();check(before.ino===after.ino&&before.mtimeMs===after.mtimeMs&&before.size===after.size);return {value:JSON.parse(raw.toString()),sha256:createHash('sha256').update(raw).digest('hex')};}finally{await file.close();}}
export function normaliseNativeObservation(c,p,r,f,now=Date.now()){
 nativeObservationConfig(c,now);
 for(const x of [p,r,f])check(x.gameId===c.gameId&&x.environment===c.origin&&x.engineId===c.engineId&&x.generation===c.generation);
 const epoch=c.followEpoch?p.snapshot?.epoch:c.epoch;check(UUID.test(epoch||'')&&p.snapshot?.epoch===epoch&&p.sessionId===r.sessionId&&p.sequence===r.sequence&&p.expiresAt>now&&Number.isSafeInteger(p.issuedAt)&&p.issuedAt<=now+200&&p.issuedAt>=now-1500);
 check(r.status==='applied'&&r.profile==='duindorp-v22'&&r.nativeBuildSha256===c.nativeBuildSha256&&r.audioOwner==='existing-output'&&r.localAudio===false&&r.programmeConfirmed===false&&UUID.test(r.captureId||'')&&r.captureId===f.captureId&&Number.isSafeInteger(r.capturedAt)&&r.capturedAt>=now-1500&&r.capturedAt<=now+200&&['game','studio'].every(k=>r.appliedVersion?.[k]===p.snapshot.version?.[k]));
 check(f.role==='programme'&&f.audio===false&&f.width===1280&&f.height===720&&f.nativeBuildSha256===c.nativeBuildSha256&&f.epoch===epoch&&f.capturedAt>=now-500&&f.capturedAt<=now+200&&f.expiresAt>now&&Number.isSafeInteger(f.sequence)&&f.sequence>0);
 const mouth=r.presenterVisualState,magic=r.callVisualState;
 check(mouth&&typeof mouth.actorBound==='boolean'&&Number.isSafeInteger(mouth.appliedComponents)&&mouth.appliedComponents>=0&&mouth.appliedComponents<=2048&&Number.isFinite(mouth.mouthApplied)&&mouth.mouthApplied>=0&&mouth.mouthApplied<=1&&typeof mouth.speakingApplied==='boolean'&&mouth.audioOwner==='existing-output'&&mouth.displayConfirmed===false&&Number.isFinite(mouth.audioEnvelopeAgeMs)&&mouth.audioEnvelopeAgeMs>=0);
 check(magic&&magic.localAudio===false&&Number.isSafeInteger(magic.effectApplications)&&magic.effectApplications>=0&&Number.isSafeInteger(magic.visibleBubbleComponents)&&magic.visibleBubbleComponents>=0&&magic.visibleBubbleComponents<=24);
 check(typeof r.resultState?.loaded==='boolean'&&r.resultState.localAudio===false);
 const resultState=selected(r.resultState,['loaded','visible','released','frame','frameCount','gameCode','presentationId','resultId','geometrySha256','preparationHash','positionMs','finalFrameApplied','externalClockBound','externalClockFresh','visibleMeshes','objectCount','localAudio']);
 return {version:1,gameId:c.gameId,engineId:c.engineId,generation:c.generation,epoch,at:now,nativeObservedAt:r.capturedAt,nativeBuildSha256:c.nativeBuildSha256,receiptSequence:r.sequence,appliedVersion:r.appliedVersion,captureId:r.captureId,sourceSequence:f.sequence,sourceCapturedAt:f.capturedAt,resultState,presenterVisualState:mouth,callVisualState:magic,previewState:r.previewState,cameraState:r.cameraState,projection:{hold:p.snapshot.hold||null,callId:p.snapshot.callMagic?.callId||null,audio:selected(p.snapshot.audio,['owner','speaking','mouth'])},programmeReceived:false,audioOwner:'existing-output',localAudio:false};
}
export async function sampleNativeObservation(c,{now=Date.now}={}){
 nativeObservationConfig(c,now());for(const dir of [c.nativeDirectory,c.captureDirectory]){const st=await lstat(dir);check(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&!(st.mode&0o077)&&await realpath(dir)===dir);}
 const p1=await privateJson(join(c.nativeDirectory,'platform-v5.json')),r=await privateJson(join(c.nativeDirectory,'response-v5.json')),f=await privateJson(join(c.captureDirectory,'frame.json')),p2=await privateJson(join(c.nativeDirectory,'platform-v5.json'));check(p1.sha256===p2.sha256);return normaliseNativeObservation(c,p1.value,r.value,f.value,now());
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{check(process.argv.length===3);const c=(await privateJson(resolve(process.argv[2]))).value;console.log(JSON.stringify(await sampleNativeObservation(c)));}catch{console.error('V5.1 native observation not confirmed; no game or API writes.');process.exitCode=1;}}
