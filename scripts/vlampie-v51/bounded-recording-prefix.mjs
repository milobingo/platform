/** Offline input for an actually received, append-only recording. No browser,
 * network listener, renderer or whole-recording copy is created here.
 * The caller may publish its temporary export only AFTER this function returns.
 */
import {open,lstat,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';

const MAX=6*1024**3,HASH=/^[a-f0-9]{64}$/;
const check=(value,code)=>{if(!value)throw Object.assign(Error(code),{safeCode:code});};
const owned=st=>st.isFile()&&st.nlink===1&&st.uid===process.getuid()&&(st.mode&0o777)===0o600;
async function digest(fd,bytes){
 const hash=createHash('sha256'),buffer=Buffer.alloc(1024*1024);let at=0;
 while(at<bytes){const {bytesRead}=await fd.read(buffer,0,Math.min(buffer.length,bytes-at),at);check(bytesRead>0,'v51_bounded_prefix_truncated');hash.update(buffer.subarray(0,bytesRead));at+=bytesRead;}
 return hash.digest('hex');
}
export function v51BoundedPrefixUrl(bytes){
 check(Number.isSafeInteger(bytes)&&bytes>=100000&&bytes<=MAX,'v51_bounded_prefix_size');
 // FFmpeg subfile has a fixed virtual EOF and retains random access. The
 // inherited descriptor pins the inode even if its pathname is replaced.
 return 'subfile,,start,0,end,'+bytes+',,:/proc/self/fd/3';
}
export async function withV51BoundedRecordingPrefix({file,bytes,sha256},operation){
 check(process.platform==='linux'&&typeof operation==='function'&&typeof file==='string'&&resolve(file)===file&&file.endsWith('.webm')&&HASH.test(sha256||''),'v51_bounded_prefix_scope');
 const inputUrl=v51BoundedPrefixUrl(bytes),parent=dirname(file),directory=await lstat(parent);
 check(directory.isDirectory()&&!directory.isSymbolicLink()&&directory.uid===process.getuid()&&(directory.mode&0o777)===0o700&&await realpath(parent)===parent,'v51_bounded_prefix_directory');
 const fd=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const before=await fd.stat();check(owned(before)&&before.size>=bytes&&before.size<=MAX&&await realpath(file)===file,'v51_bounded_prefix_file');
  check(await digest(fd,bytes)===sha256,'v51_bounded_prefix_hash');
  const result=await operation({inputUrl,descriptor:fd.fd,bytes,sha256});
  const after=await fd.stat(),path=await lstat(file);
  check(owned(after)&&owned(path)&&after.dev===before.dev&&after.ino===before.ino&&path.dev===before.dev&&path.ino===before.ino&&after.size>=bytes&&after.size>=before.size&&after.size<=MAX,'v51_bounded_prefix_identity_or_size_changed');
  check(await digest(fd,bytes)===sha256,'v51_bounded_prefix_rewritten');
  return {result,prefix:{version:1,file,bytes,sha256,device:before.dev,inode:before.ino,sourceBytesBefore:before.size,sourceBytesAfter:after.size,bounded:true,seekable:true,receivedPrefixRechecked:true,originalKept:true,wholeRecordingCopied:false,frameRateForced:false}};
 }finally{await fd.close();}
}

/** Execute an offline tool with only the pinned read-only input at child fd3.
 * No shell, protocol expansion or background retry. Output is bounded.
 */
export async function runV51BoundedPrefixTool(input,executable,args,{timeoutMs=1200000,signal,maxBytes=65536}={}){
 check(input&&Number.isInteger(input.descriptor)&&input.descriptor>=0&&input.inputUrl===v51BoundedPrefixUrl(input.bytes)&&typeof executable==='string'&&resolve(executable)===executable&&Array.isArray(args)&&args.every(v=>typeof v==='string')&&Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=3600000&&Number.isSafeInteger(maxBytes)&&maxBytes>0&&maxBytes<=1024*1024,'v51_bounded_prefix_tool');
 return new Promise((ok,bad)=>{
  const child=spawn(executable,args,{stdio:['ignore','pipe','pipe',input.descriptor],shell:false,signal,timeout:timeoutMs,killSignal:'SIGTERM'});let out=Buffer.alloc(0),err=Buffer.alloc(0),failure;
  const add=kind=>chunk=>{if(failure)return;const value=kind==='out'?out:err;if(value.length+chunk.length>maxBytes){failure=Object.assign(Error('v51_bounded_tool_output_limit'),{safeCode:'v51_bounded_tool_output_limit'});child.kill('SIGTERM');return;}if(kind==='out')out=Buffer.concat([out,chunk]);else err=Buffer.concat([err,chunk]);};
  child.stdout.on('data',add('out'));child.stderr.on('data',add('err'));
  child.once('error',bad);child.once('close',(code,termination)=>{if(failure)return bad(failure);if(code!==0)return bad(Object.assign(Error('v51_bounded_tool_failed'),{safeCode:'v51_bounded_tool_failed',exitCode:code,termination,stderr:err.toString()}));ok({stdout:out,stderr:err});});
 });
}
