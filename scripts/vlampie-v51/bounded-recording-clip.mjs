/** Offline, accurate input-seek export. Original fixed byte range is verified
 * again before an atomic no-overwrite publication. Never starts a show cue.
 */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,realpath,mkdir,rmdir,link,unlink,chmod,open} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {v51Mp4Arguments} from './rehearsal-mp4.mjs';
import {v51FullRehearsalTarget} from './rehearsal-targets.mjs';
import {withV51BoundedRecordingPrefix,runV51BoundedPrefixTool,v51BoundedPrefixUrl} from './bounded-recording-prefix.mjs';
const execute=promisify(execFile),UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,CODES=new Set(['plingo','race','stack','wheel','case','pusher','midnight']);
const check=(v,code)=>{if(!v)throw Object.assign(Error(code),{safeCode:code});};
export function v51BoundedClipArguments(plan,temporary){
 check(Number.isFinite(plan.fromSeconds)&&plan.fromSeconds>=0&&Number.isFinite(plan.seconds)&&plan.seconds>1&&plan.seconds<600,'v51_bounded_clip_times');
 const args=v51Mp4Arguments(v51BoundedPrefixUrl(plan.prefixBytes),temporary),protocol=args.indexOf('-protocol_whitelist'),input=args.indexOf('-i');args[protocol+1]='file,subfile';args.splice(input,0,'-ss',String(plan.fromSeconds));args.splice(args.indexOf('-map'),0,'-t',String(plan.seconds));return args;
}
export async function exportV51BoundedReceivedClip(plan,{ffmpeg,ffprobe,timeoutMs=1200000,signal}={}){
 check(plan?.version===1&&v51FullRehearsalTarget(plan.gameId)&&UUID.test(plan.resultId||'')&&CODES.has(plan.gameCode)&&plan.simulated===false&&plan.receiver===true&&typeof plan.output==='string'&&resolve(plan.output)===plan.output&&plan.output.endsWith('.mp4')&&typeof ffprobe==='string'&&resolve(ffprobe)===ffprobe,'v51_bounded_clip_scope');
 const directory=dirname(plan.output),st=await lstat(directory);check(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o777)===0o700&&await realpath(directory)===directory,'v51_bounded_clip_directory');
 try{await lstat(plan.output);check(false,'v51_bounded_clip_exists');}catch(error){if(error.code!=='ENOENT')throw error;}
 const lock=plan.output+'.conversion.lock',temporary=plan.output+'.'+randomUUID()+'.tmp.mp4',args=v51BoundedClipArguments(plan,temporary);await mkdir(lock,{mode:0o700});
 try{
  const {prefix}=await withV51BoundedRecordingPrefix({file:plan.input,bytes:plan.prefixBytes,sha256:plan.inputSha256},input=>runV51BoundedPrefixTool(input,ffmpeg,args,{timeoutMs,signal}));await chmod(temporary,0o600);
  const {stdout}=await execute(ffprobe,['-v','error','-show_entries','format=duration,size:stream=codec_name,codec_type,width,height,avg_frame_rate','-of','json',temporary],{timeout:15000,maxBuffer:65536,signal}),media=JSON.parse(stdout),video=media.streams?.filter(s=>s.codec_type==='video')||[],audio=media.streams?.filter(s=>s.codec_type==='audio')||[],actual=await lstat(temporary);
  check(actual.isFile()&&actual.nlink===1&&actual.uid===process.getuid()&&(actual.mode&0o777)===0o600&&Number(media.format?.size)===actual.size&&video.length===1&&audio.length===1&&video[0].codec_name==='h264'&&audio[0].codec_name==='aac'&&video[0].width===1280&&video[0].height===720&&Math.abs(Number(media.format.duration)-plan.seconds)<.5,'v51_bounded_clip_incomplete');
  const hash=createHash('sha256');for await(const chunk of createReadStream(temporary))hash.update(chunk);const fd=await open(temporary,'r');try{await fd.sync();}finally{await fd.close();}
  await link(temporary,plan.output);await unlink(temporary);const parent=await open(directory,'r');try{await parent.sync();}finally{await parent.close();}
  return {...plan,sha256:hash.digest('hex'),bytes:actual.size,seconds:Number(media.format.duration),video:video[0],audio:audio[0],prefix,offline:true,accurateInputSeek:true,originalKept:true,frameRateForced:false};
 }finally{await unlink(temporary).catch(()=>{});await rmdir(lock);}
}
