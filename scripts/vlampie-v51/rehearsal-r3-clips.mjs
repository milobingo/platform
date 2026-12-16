/** R3 source-only variant of rehearsal-clips.mjs; original SHA256 9f2b97015e4e2962bb9bdb456662642d1c31c79f7dd7bbe93c9e70bf02839f8b. No R2 runtime bytes are changed. */
import {v51FullRehearsalTarget as registeredTarget} from './rehearsal-targets.mjs';
const v51FullRehearsalTarget=id=>id==='fe57ac30-6154-4f65-8c5a-59709715438b'?registeredTarget(id):null;
/** Offline exports from a completed, actually received recording. This does
 * not render a minigame, invent media, change its speed or touch the show. */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {open,lstat,realpath,mkdir,rmdir,link,unlink,chmod} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {v51Mp4Arguments} from './rehearsal-mp4.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const execute=promisify(execFile),UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const CODES=new Set(['plingo','race','stack','wheel','case','pusher','midnight']);
export function v51ReceivedClipPlan({gameId,journal,recordings}){
 check(!!v51FullRehearsalTarget(gameId)&&journal?.version===1&&journal.binding?.gameId===gameId&&journal.results&&Array.isArray(recordings),'v51_clip_scope');
 const clips=[],open=[];for(const [resultId,entry]of Object.entries(journal.results)){
  const proof=entry.evidence;if(!proof)continue;
  if(gameId==='fe57ac30-6154-4f65-8c5a-59709715438b'&&journal.expectedInterruption==='eighth-unreal-loss'&&proof.variant==='eighth-unreal-loss'&&proof.fullAnimation===false&&proof.actualFault===true&&proof.normalFallbackAcknowledged===true&&proof.oldCueReplayed===false&&proof.returned2D===true&&proof.passed===true&&proof.simulated===false&&proof.gameCode==='plingo'&&proof.officialResultId===resultId&&proof.interruptionCheckpoint?.profile==='vlampie-v51-r3-eighth-native-fault'&&proof.interruptionCheckpoint.resultId===resultId&&proof.interruptionCheckpoint.firstSeven?.length===7&&proof.fault?.processExited===true&&proof.recovery?.nativeRecovered===true){open.push({resultId,gameCode:proof.gameCode,status:'expected-interruption',reason:'eighth-native-loss-2d-fallback-no-complete-animation-clip'});continue;}
  const clip=proof.clip;check(UUID.test(resultId)&&proof.version===1&&proof.gameId===gameId&&proof.officialResultId===resultId&&proof.passed===true&&proof.simulated===false&&proof.fullAnimation===true&&proof.returned2D===true&&CODES.has(proof.gameCode)&&clip&&['from','animationStartedAt','animationCompletedAt','to'].every(key=>Number.isSafeInteger(clip[key]))&&clip.from<clip.animationStartedAt&&clip.animationStartedAt<clip.animationCompletedAt&&clip.animationCompletedAt<clip.to,'v51_clip_evidence');
  const recording=recordings.find(r=>r.version===1&&r.receiver===true&&r.simulated===false&&r.complete===true&&!r.error&&r.startedAt<=clip.from&&r.endedAt>=clip.to&&/^[a-f0-9]{64}$/.test(r.sha256||''));
  if(!recording){open.push({resultId,gameCode:proof.gameCode,status:'open',reason:'complete-received-recording-does-not-cover-clip'});continue;}
  check(typeof recording.file==='string'&&recording.file.endsWith('.webm')&&resolve(recording.file)===recording.file,'v51_clip_input');
  clips.push({version:1,gameId,resultId,gameCode:proof.gameCode,input:recording.file,inputSha256:recording.sha256,output:join(dirname(recording.file),'Vlampie-V51-'+proof.gameCode+'-'+resultId+'.mp4'),fromSeconds:(clip.from-recording.startedAt)/1000,seconds:(clip.to-clip.from)/1000,clip,simulated:false,receiver:true,physicalOBS:false});
 }
 return {version:1,gameId,clips,open,uniqueGames:[...new Set(clips.map(c=>c.gameCode))],allSevenGames: new Set(clips.map(c=>c.gameCode)).size===7};
}
export function v51ClipArguments(plan,temporary){const args=v51Mp4Arguments(plan.input,temporary),at=args.indexOf('-map');args.splice(at,0,'-ss',String(plan.fromSeconds),'-t',String(plan.seconds));return args;}
async function privatePath(file,directory=false){check(typeof file==='string'&&file.startsWith('/')&&resolve(file)===file,'v51_clip_path');const st=await lstat(file);check((directory?st.isDirectory():st.isFile()&&st.nlink===1)&&!st.isSymbolicLink()&&st.uid===process.getuid()&&!(st.mode&0o077)&&await realpath(file)===file,'v51_clip_private_file');return st;}
async function digest(file){const sha=createHash('sha256');for await(const chunk of createReadStream(file))sha.update(chunk);return sha.digest('hex');}
export async function exportV51ReceivedClip(plan,{ffmpeg='ffmpeg',ffprobe='ffprobe',timeoutMs=1200000}={}){
 check(plan?.version===1&&!!v51FullRehearsalTarget(plan.gameId)&&UUID.test(plan.resultId||'')&&CODES.has(plan.gameCode)&&plan.input?.endsWith('.webm')&&plan.output?.endsWith('.mp4')&&dirname(plan.input)===dirname(plan.output)&&Number.isFinite(plan.fromSeconds)&&plan.fromSeconds>=0&&Number.isFinite(plan.seconds)&&plan.seconds>1&&plan.seconds<600&&/^[a-f0-9]{64}$/.test(plan.inputSha256||'')&&Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=3600000,'v51_clip_export_scope');
 await privatePath(plan.input);await privatePath(dirname(plan.input),true);check(await digest(plan.input)===plan.inputSha256,'v51_clip_input_hash');try{await lstat(plan.output);check(false,'v51_clip_exists');}catch(error){if(error.code!=='ENOENT')throw error;}
 const lock=plan.output+'.conversion.lock',temporary=plan.output+'.'+randomUUID()+'.tmp.mp4';await mkdir(lock,{mode:0o700});
 try{
  await execute(ffmpeg,v51ClipArguments(plan,temporary),{timeout:timeoutMs,maxBuffer:65536,windowsHide:true});await chmod(temporary,0o600);
  const {stdout}=await execute(ffprobe,['-v','error','-show_entries','format=duration,size:stream=codec_name,codec_type,width,height,avg_frame_rate','-of','json',temporary],{timeout:15000,maxBuffer:65536}),media=JSON.parse(stdout),video=media.streams?.filter(s=>s.codec_type==='video')||[],audio=media.streams?.filter(s=>s.codec_type==='audio')||[];
  check(video.length===1&&audio.length===1&&video[0].codec_name==='h264'&&audio[0].codec_name==='aac'&&video[0].width===1280&&video[0].height===720&&Math.abs(Number(media.format.duration)-plan.seconds)<.5,'v51_clip_incomplete');const sha256=await digest(temporary),file=await open(temporary,'r');try{await file.sync();}finally{await file.close();}await link(temporary,plan.output);await unlink(temporary);const directory=await open(dirname(plan.output),'r');try{await directory.sync();}finally{await directory.close();}
  return {...plan,sha256,bytes:Number(media.format.size),seconds:Number(media.format.duration),video:video[0],audio:audio[0],offline:true,originalKept:true,frameRateForced:false};
 }finally{await unlink(temporary).catch(()=>{});await rmdir(lock);}
}
