/** Offline conversion only. It never downloads media or calls an external
 * service. Input, partial output and final MP4 remain in a private directory. */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,realpath,mkdir,rmdir,link,chmod,unlink,open} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const execute=promisify(execFile);
export function v51Mp4Arguments(input,output){return ['-nostdin','-hide_banner','-loglevel','error','-n','-protocol_whitelist','file,pipe','-i',input,'-map','0:v:0','-map','0:a:0','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-fps_mode','passthrough','-c:a','aac','-b:a','160k','-movflags','+faststart',output];}
async function privatePath(file,{directory=false}={}){check(typeof file==='string'&&file.startsWith('/')&&resolve(file)===file,'v51_mp4_path');const st=await lstat(file);check((directory?st.isDirectory():st.isFile()&&st.nlink===1)&&!st.isSymbolicLink()&&st.uid===process.getuid()&&!(st.mode&0o077)&&await realpath(file)===file,'v51_mp4_private_file');return st;}
export async function convertV51Recording({input,output,ffmpeg='ffmpeg',ffprobe='ffprobe',minimumSeconds,timeoutMs=1200000}){
 check(input?.endsWith('.webm')&&output?.endsWith('.mp4')&&dirname(input)===dirname(output)&&Number.isFinite(minimumSeconds)&&minimumSeconds>0&&minimumSeconds<=4*3600&&Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=4*3600000,'v51_mp4_scope');
 await privatePath(input);await privatePath(dirname(output),{directory:true});try{await lstat(output);check(false,'v51_mp4_exists');}catch(error){if(error.code!=='ENOENT')throw error;}
 const lock=output+'.conversion.lock',temporary=output+'.'+randomUUID()+'.tmp.mp4';await mkdir(lock,{mode:0o700});
 try{
  await execute(ffmpeg,v51Mp4Arguments(input,temporary),{timeout:timeoutMs,maxBuffer:65536,windowsHide:true});await chmod(temporary,0o600);
  const {stdout}=await execute(ffprobe,['-v','error','-show_entries','format=duration,size:stream=codec_name,codec_type,width,height,avg_frame_rate','-of','json',temporary],{timeout:15000,maxBuffer:65536,windowsHide:true}),media=JSON.parse(stdout),video=media.streams?.filter(stream=>stream.codec_type==='video')||[],audio=media.streams?.filter(stream=>stream.codec_type==='audio')||[];
  check(video.length===1&&audio.length===1&&video[0].codec_name==='h264'&&audio[0].codec_name==='aac'&&video[0].width===1280&&video[0].height===720&&Number(media.format.duration)>=minimumSeconds,'v51_mp4_media_incomplete');
  const sha=createHash('sha256');for await(const chunk of createReadStream(temporary))sha.update(chunk);
  const mediaFile=await open(temporary,'r');try{await mediaFile.sync();}finally{await mediaFile.close();}
  // link() is an atomic no-overwrite publication; rename() could overwrite an
  // output created by another process during the transcode.
  await link(temporary,output);await unlink(temporary);const directory=await open(dirname(output),'r');try{await directory.sync();}finally{await directory.close();}
  return {version:1,input,output,sha256:sha.digest('hex'),bytes:Number(media.format.size),seconds:Number(media.format.duration),video:video[0],audio:audio[0],offline:true,originalKept:true,simulated:false};
 }finally{await unlink(temporary).catch(()=>{});await rmdir(lock);}
}
