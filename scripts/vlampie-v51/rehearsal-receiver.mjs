import {createHash,randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {open,lstat,realpath} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const receiverBindings=new WeakMap();

/** Attach to one already-authorised private receiver page. The caller retains
 * ownership of its page/browser; stop only clones created by this recorder. */
export async function startRehearsalRecording(page,{file,expiresAt,maxBytes=6*1024*1024*1024}={}){
 check(typeof file==='string'&&file.startsWith('/')&&resolve(file)===file&&file.endsWith('.webm')&&Number.isSafeInteger(expiresAt)&&expiresAt>Date.now()+1000&&expiresAt<=Date.now()+4*3600000&&Number.isSafeInteger(maxBytes)&&maxBytes>100000&&maxBytes<=6*1024*1024*1024,'v51_recording_scope');
 const parent=await lstat(dirname(file));check(parent.isDirectory()&&!parent.isSymbolicLink()&&parent.uid===process.getuid()&&!(parent.mode&0o077)&&await realpath(dirname(file))===dirname(file),'v51_recording_directory');
 const destination=await open(file,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600),id=randomUUID();let bytes=0,chain=Promise.resolve(),stopped=false;
 try{
  const {build}=await import('esbuild'),entry=fileURLToPath(new URL('./rehearsal-receiver-browser.mjs',import.meta.url));
  const source=await build({entryPoints:[entry],bundle:true,format:'iife',globalName:'VlampieV51RecorderModule',write:false,target:'es2022',logLevel:'silent'});
  await page.evaluate(source.outputFiles[0].text+'\nif (!window.vlampieV51ReceiverRecorder) VlampieV51RecorderModule.installRehearsalReceiverRecorder();');
  let writers=receiverBindings.get(page);if(!writers){writers=new Map();receiverBindings.set(page,writers);await page.exposeBinding('__vlampieV51RecordingChunk',async({page:from},recordingId,base64)=>{check(from===page&&writers.has(recordingId),'v51_recording_chunk_owner');await writers.get(recordingId)(base64);});}
  writers.set(id,async base64=>{check(typeof base64==='string'&&base64.length<=8*1024*1024,'v51_recording_chunk');const raw=Buffer.from(base64,'base64');bytes+=raw.length;check(bytes<=maxBytes,'v51_recording_budget');chain=chain.then(()=>destination.write(raw));await chain;});
  const start=await page.evaluate(config=>window.vlampieV51ReceiverRecorder.start(config),{id,expiresAt,maxBytes});
  return {id,file,start,sample:()=>page.evaluate(()=>window.vlampieV51ReceiverRecorder.sample()),stop:async()=>{
   check(!stopped,'v51_recording_already_stopped');stopped=true;let report;
   try{report=await page.evaluate(id=>window.vlampieV51ReceiverRecorder.stop(id),id);await chain;await destination.sync();}finally{writers.delete(id);await destination.close();}
   const sha=createHash('sha256');for await(const chunk of createReadStream(file))sha.update(chunk);
   return {...report,file,bytes,sha256:sha.digest('hex'),reencodedFromReceivedTracks:true};
  }};
 }catch(error){receiverBindings.get(page)?.delete(id);await destination.close();throw error;}
}

export function plingo82RecordingVerdict(report,{animationStartedAt,animationEndedAt}={}){
 const frames=(report?.frames||[]).filter(frame=>frame.at>=animationStartedAt&&frame.at<=animationEndedAt),before=(report?.frames||[]).filter(frame=>frame.at<animationStartedAt),after=(report?.frames||[]).filter(frame=>frame.at>animationEndedAt),duration=animationEndedAt-animationStartedAt;
 const gaps=frames.map(frame=>frame.gapMs).filter(Number.isFinite),lastBefore=before.at(-1),firstAfter=after[0],audio=(report?.audio||[]).filter(sample=>sample.at>=animationStartedAt&&sample.at<=animationEndedAt);
 const result={version:1,recordingSha256:report?.sha256||null,animationDurationMs:duration,animationFrames:frames.length,uniqueSourceFrames:frames.filter(frame=>frame.uniqueSourceFrame).length,largestFrameGapMs:gaps.length?Math.max(...gaps):null,leading2D:before.some(frame=>frame.source==='2d'),complete3DInterval:frames.length>0&&frames.every(frame=>frame.source==='3d'),trailing2D:after.some(frame=>frame.source==='2d'),audioPositiveSamples:audio.filter(sample=>sample.rms>.0001).length,audioContextsRunning:audio.length>0&&audio.every(sample=>sample.contextState==='running'),sourceBoundaryGapMs:Math.max(lastBefore&&frames[0]?frames[0].at-lastBefore.at:Infinity,firstAfter&&frames.at(-1)?firstAfter.at-frames.at(-1).at:Infinity),physicalOBS:false};
 result.passed=report?.complete===true&&report?.simulated===false&&report?.receiver===true&&duration>=82000&&duration<=85000&&result.leading2D&&result.complete3DInterval&&result.trailing2D&&result.uniqueSourceFrames>0&&result.largestFrameGapMs<=1000&&result.audioPositiveSamples>0&&result.audioContextsRunning&&result.sourceBoundaryGapMs<=500;
 result.uniqueSourceFps=duration>0?result.uniqueSourceFrames*1000/duration:null;
 result.profile30fpsPassed=result.passed&&result.uniqueSourceFps>=29.7&&result.uniqueSourceFps<=30.3&&result.largestFrameGapMs<=100;
 result.completeRecordingIsNotBroadcastApproval=true;
 return result;
}
