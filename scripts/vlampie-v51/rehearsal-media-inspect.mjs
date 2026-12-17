/** Offline inspection of the received recording. This does not repair,
 * interpolate or replace frames/audio and makes no synchronized-latency claim. */
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {lstat,realpath} from 'node:fs/promises';
import {resolve} from 'node:path';
import {decodeFrameTime} from '../load/timecode.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const execute=promisify(execFile),ROW_BYTES=1280*2*3;
async function privateMedia(file){const st=await lstat(file);check(typeof file==='string'&&resolve(file)===file&&file.startsWith('/')&&/\.(?:webm|mp4)$/.test(file)&&st.isFile()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&!(st.mode&0o077)&&await realpath(file)===file,'v51_media_private_file');}
function streamed(executable,args,consume,timeout){return new Promise((resolve,reject)=>{
 const child=spawn(executable,args,{stdio:['ignore','pipe','pipe']}),timer=setTimeout(()=>{child.kill('SIGTERM');reject(Object.assign(Error('Offline decoder timeout.'),{safeCode:'v51_media_decode_timeout'}));},timeout);let error=null;
 child.stderr.on('data',()=>{});child.stdout.on('data',data=>{if(error)return;try{consume(data);}catch(cause){error=cause;child.kill('SIGTERM');}});child.once('error',cause=>{clearTimeout(timer);reject(cause);});child.once('close',code=>{clearTimeout(timer);if(error)reject(error);else if(code===0)resolve();else reject(Object.assign(Error('Offline decoder failed.'),{safeCode:'v51_media_decode_failed'}));});
});}
export function v51RecordedPixels(pixels){
 check(Buffer.isBuffer(pixels)&&pixels.length===ROW_BYTES,'v51_media_pixels');
 const bits=Array.from({length:64},(_,i)=>{const x=(16+i*19+9)*3;return (pixels[x]+pixels[x+1]+pixels[x+2])/3>128?1:0;}),offset=(1280+10)*3;
 return {sourceAt:decodeFrameTime(bits),source:pixels[offset+1]>pixels[offset]*1.4?'3d':pixels[offset]>pixels[offset+1]*1.1?'2d':'unknown'};
}
export async function inspectV51ReceivedMedia({file,ffmpeg='ffmpeg',ffprobe='ffprobe',timeoutMs=1200000}){
 await privateMedia(file);check(Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=4*3600000,'v51_media_timeout');
 const {stdout}=await execute(ffprobe,['-v','error','-show_entries','format=duration:stream=codec_type,width,height','-of','json',file],{timeout:15000,maxBuffer:65536}),media=JSON.parse(stdout);check(media.streams?.filter(stream=>stream.codec_type==='video').length===1&&media.streams?.some(stream=>stream.codec_type==='audio')&&media.streams.find(stream=>stream.codec_type==='video').width===1280&&media.streams.find(stream=>stream.codec_type==='video').height===720,'v51_media_streams');
 const timestamps=await execute(ffprobe,['-v','error','-select_streams','v:0','-show_frames','-show_entries','frame=best_effort_timestamp_time,width,height','-of','json',file],{timeout:timeoutMs,maxBuffer:32*1024*1024}),metadata=JSON.parse(timestamps.stdout).frames,times=metadata?.map(frame=>Number(frame.best_effort_timestamp_time));check(times?.length>10&&times.length<500000&&times.every(Number.isFinite)&&metadata.every(frame=>Number.isSafeInteger(frame.width)&&frame.width>0&&frame.width<=4096&&Number.isSafeInteger(frame.height)&&frame.height>0&&frame.height<=4096),'v51_media_timestamps');
 const frames=[],seen=new Set();let pending=Buffer.alloc(0);
 // A lost track may append a smaller black frame. Pad only this diagnostic
 // pixel buffer, retain original dimensions and reject its timecode/source.
 // No recording, timestamp, frame count or exported picture is repaired.
 const filter="[0:v]format=rgb24,pad=w='max(iw,1280)':h='max(ih,720)':x=0:y=0:color=black,split=2[a][b];[a]crop=w=1280:h=1:x=0:y=680:exact=1[c];[b]crop=w=1280:h=1:x=0:y=615:exact=1[d];[c][d]vstack=inputs=2";
 await streamed(ffmpeg,['-nostdin','-v','error','-protocol_whitelist','file,pipe','-i',file,'-filter_complex',filter,'-an','-fps_mode','passthrough','-enc_time_base','filter','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],chunk=>{
  pending=Buffer.concat([pending,chunk]);while(pending.length>=ROW_BYTES){check(frames.length<times.length,'v51_media_extra_frame');const original=metadata[frames.length],compatible=original.width===1280&&original.height===720,pixels=compatible?v51RecordedPixels(pending.subarray(0,ROW_BYTES)):{sourceAt:null,source:'unknown'},key=pixels.source+':'+pixels.sourceAt,uniqueSourceFrame=pixels.sourceAt!==null&&!seen.has(key);if(pixels.sourceAt!==null)seen.add(key);frames.push({seconds:times[frames.length],...pixels,uniqueSourceFrame,...(!compatible?{originalWidth:original.width,originalHeight:original.height,formatCompatible:false}:{})});pending=pending.subarray(ROW_BYTES);}
 },timeoutMs);check(pending.length===0&&frames.length===times.length,'v51_media_missing_frame');
 const segments=[];for(const frame of frames){let segment=segments.at(-1);if(segment?.source!==frame.source){segment={source:frame.source,firstSeconds:frame.seconds,lastSeconds:frame.seconds,frames:0,uniqueSourceFrames:0,invalidTimecodes:0};segments.push(segment);}segment.frames++;segment.uniqueSourceFrames+=Number(frame.uniqueSourceFrame);segment.invalidTimecodes+=Number(frame.sourceAt===null);segment.lastSeconds=frame.seconds;}
 for(const segment of segments){segment.seconds=segment.lastSeconds-segment.firstSeconds;segment.uniqueSourceFps=segment.seconds>0?Math.max(0,segment.uniqueSourceFrames-1)/segment.seconds:null;}
 const audio=[];let audioPending=Buffer.alloc(0),sum=0,count=0,samples=0;
 await streamed(ffmpeg,['-nostdin','-v','error','-protocol_whitelist','file,pipe','-i',file,'-map','0:a:0','-vn','-ac','1','-ar','48000','-f','f32le','pipe:1'],chunk=>{
  audioPending=Buffer.concat([audioPending,chunk]);const length=audioPending.length-audioPending.length%4;for(let offset=0;offset<length;offset+=4){const value=audioPending.readFloatLE(offset);check(Number.isFinite(value),'v51_media_audio_sample');sum+=value*value;count++;samples++;if(count===4800){audio.push({seconds:(samples-count)/48000,rms:Math.sqrt(sum/count)});sum=count=0;}}audioPending=audioPending.subarray(length);
 },timeoutMs);check(audioPending.length===0,'v51_media_audio_bytes');if(count)audio.push({seconds:(samples-count)/48000,rms:Math.sqrt(sum/count)});
 const positiveAudioIntervals=[];for(const sample of audio.filter(sample=>sample.rms>.0001)){let interval=positiveAudioIntervals.at(-1);if(!interval||sample.seconds>interval.lastSeconds+.15){interval={firstSeconds:sample.seconds,lastSeconds:sample.seconds,positiveBins:0,maxRms:0};positiveAudioIntervals.push(interval);}interval.lastSeconds=sample.seconds;interval.positiveBins++;interval.maxRms=Math.max(interval.maxRms,sample.rms);}
 return {version:1,file,offline:true,simulated:false,receivedRecording:true,decodedFrames:frames.length,incompatibleDimensionFrames:frames.filter(frame=>frame.formatCompatible===false).length,diagnosticPixelPaddingOnly:true,sourceTimestampPrecisionPreserved:true,durationSeconds:Number(media.format?.duration)||frames.at(-1).seconds,invalidTimecodes:frames.filter(frame=>frame.sourceAt===null).length,sourceSegments:segments,positiveAudioIntervals,positiveAudioBins:audio.filter(sample=>sample.rms>.0001).length,audioDurationSeconds:samples/48000,frames,audio,clockSynchronizationVerified:false,latencyMeasurementApproved:false,interpolatedFrames:0,physicalOBS:false,physicalCast:false};
}
