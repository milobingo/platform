// Real local Chromium MediaRecorder + FFmpeg decoder regression. The generated
// A/V is synthetic test media, not a received staging show or latency proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,chmod,rm,writeFile,readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {inspectV51ReceivedMedia} from '../scripts/vlampie-v51/rehearsal-media-inspect.mjs';
import {convertV51Recording} from '../scripts/vlampie-v51/rehearsal-mp4.mjs';
const execute=promisify(execFile),ffmpeg=process.env.V51_FFMPEG_BINARY,ffprobe=process.env.V51_FFPROBE_BINARY;
const enabled=ffmpeg&&ffprobe,hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function recordSyntheticCanvas(page,variable){
 const clock=await build({entryPoints:['scripts/load/timecode.mjs'],bundle:true,format:'iife',globalName:'Clock',write:false,logLevel:'silent'});
 await page.evaluate(clock.outputFiles[0].text+'\nwindow.drawV51Time=Clock.drawFrameTime;');
 return page.evaluate(async variable=>{
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
  const context=canvas.getContext('2d'),audio=new AudioContext(),oscillator=audio.createOscillator(),gain=audio.createGain(),destination=audio.createMediaStreamDestination();gain.gain.value=.05;oscillator.frequency.value=523;oscillator.connect(gain);gain.connect(destination);oscillator.start();await audio.resume();
  // This is a decoder fixture, not a capture-throughput benchmark. Admit each
  // actual captured frame before changing the canvas so a busy CI renderer
  // cannot coalesce several timer-driven paints into a single source frame.
  const video=canvas.captureStream(0),track=video.getVideoTracks()[0],stream=new MediaStream([track,...destination.stream.getAudioTracks()]),chunks=[],painted=[],captured=[],recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:1500000}),base=1797400000000;
  const monitor=document.createElement('video');monitor.muted=true;monitor.playsInline=true;monitor.srcObject=new MediaStream([track]);document.body.append(monitor);
  const nextFrame=()=>new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(new Error('The synthetic capture did not present a requested frame')),5000);
   monitor.requestVideoFrameCallback((_,metadata)=>{clearTimeout(timeout);resolve({presentedFrames:metadata.presentedFrames,width:metadata.width,height:metadata.height});});
  });
  const initialFrame=nextFrame(),playing=monitor.play();context.fillStyle='#452849';context.fillRect(0,0,1280,720);context.fillStyle='#d99a22';context.fillRect(0,610,100,28);window.drawV51Time(context,base);track.requestFrame();await Promise.all([playing,initialFrame]);
  recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};recorder.start(100);
  const paint=async(width,height,source)=>{
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
   for(let index=0;index<24;index++){
    const at=base+painted.length*37;context.fillStyle='#452849';context.fillRect(0,0,width,height);
    if(width===1280){context.fillStyle=source==='2d'?'#d99a22':'#22d99a';context.fillRect(0,610,100,28);window.drawV51Time(context,at);}
    else{context.fillStyle='black';context.fillRect(0,0,width,height);}
    const observed=nextFrame();track.requestFrame();const frame=await observed;
    if(frame.width!==width||frame.height!==height)throw new Error('The captured fixture dimensions did not match the requested source frame');
    if(captured.length&&frame.presentedFrames<=captured.at(-1).presentedFrames)throw new Error('The synthetic capture repeated an observed frame');
    captured.push(frame);painted.push({at,width,height,source});await new Promise(resolve=>setTimeout(resolve,[23,47,71][index%3]));
   }
  };
  try{await paint(1280,720,'2d');if(variable)await paint(2,2,'unknown');await paint(1280,720,'3d');await new Promise(resolve=>setTimeout(resolve,150));const stopped=new Promise(resolve=>{recorder.onstop=resolve;});recorder.stop();await stopped;return {bytes:Array.from(new Uint8Array(await new Blob(chunks,{type:recorder.mimeType}).arrayBuffer())),painted,captured,synthetic:true,staging:false};}
  finally{for(const t of stream.getTracks())t.stop();monitor.remove();oscillator.stop();await audio.close();}
 },variable);
}
for(const variable of [false,true])test('actual MediaRecorder '+(variable?'1280×720 → 2×2 → 1280×720':'unchanged 1280×720')+' preserves every original PTS and diagnoses pixels without frame interpolation',{
 timeout:60000,skip:enabled?false:'Requires explicit V51_FFMPEG_BINARY and V51_FFPROBE_BINARY for the real offline decoder integration',
},async t=>{
 const directory=await mkdtemp(join(tmpdir(),'v51-media-inspect-fixture-'));await chmod(directory,0o700);t.after(()=>process.env.V51_KEEP_MEDIA_FIXTURE?t.diagnostic('Synthetic fixture retained: '+directory):rm(directory,{recursive:true,force:true}));
 const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage']});t.after(()=>browser.close());const context=await browser.newContext();let networkRequests=0;await context.route('**/*',route=>{networkRequests++;return route.abort();});const page=await context.newPage();await page.setContent('<p>Synthetic local decoder regression</p>');
 const recorded=await recordSyntheticCanvas(page,variable),bytes=Buffer.from(recorded.bytes),before=hash(bytes),file=join(directory,'synthetic.webm');await writeFile(file,bytes,{mode:0o600});
 assert.equal(recorded.captured.length,recorded.painted.length);assert.equal(recorded.captured.length,variable?72:48,'each synthetic source paint was actually presented before the next paint');
 const original=JSON.parse((await execute(ffprobe,['-v','error','-select_streams','v:0','-show_frames','-show_entries','frame=best_effort_timestamp_time,width,height','-of','json',file],{timeout:15000,maxBuffer:1024*1024})).stdout).frames;
 assert(original.length>35);assert(original.some(frame=>frame.width===1280&&frame.height===720));if(variable)assert(original.some(frame=>frame.width===2&&frame.height===2),'the actual encoder, not a mock, must have emitted the 2×2 frames');else assert(original.every(frame=>frame.width===1280&&frame.height===720));
 const decoded=await inspectV51ReceivedMedia({file,ffmpeg,ffprobe,timeoutMs:30000});
 assert.equal(decoded.decodedFrames,original.length,'no frame insertion/removal to force 30 fps');assert.deepEqual(decoded.frames.map(frame=>frame.seconds),original.map(frame=>Number(frame.best_effort_timestamp_time)),'preserve the actual source timebase, including variable intervals');
 assert.equal(decoded.interpolatedFrames,0);assert.equal(decoded.clockSynchronizationVerified,false);assert.equal(decoded.latencyMeasurementApproved,false);assert(decoded.positiveAudioBins>10);assert.equal(networkRequests,0);assert.equal(hash(await readFile(file)),before,'inspection must leave the original encoded media unchanged');
 const painted=new Set(recorded.painted.filter(frame=>frame.width===1280).map(frame=>frame.at));
 for(const frame of decoded.frames.filter(frame=>frame.formatCompatible!==false)){assert(painted.has(frame.sourceAt),'normal 720p source CRC remains the value actually painted');assert(['2d','3d'].includes(frame.source));}
 const incompatible=decoded.frames.filter(frame=>frame.formatCompatible===false);assert.equal(incompatible.length,original.filter(frame=>frame.width!==1280||frame.height!==720).length);assert.equal(decoded.incompatibleDimensionFrames,incompatible.length);
 for(const frame of incompatible){assert.equal(frame.originalWidth,2);assert.equal(frame.originalHeight,2);assert.equal(frame.source,'unknown');assert.equal(frame.sourceAt,null);assert.equal(frame.uniqueSourceFrame,false);}
 assert.equal(decoded.invalidTimecodes,incompatible.length,'diagnostic black padding never creates a valid CRC');
 if(!variable){
  const converted=await convertV51Recording({input:file,output:join(directory,'synthetic.mp4'),ffmpeg,ffprobe,minimumSeconds:1,timeoutMs:30000}),exported=JSON.parse((await execute(ffprobe,['-v','error','-select_streams','v:0','-show_frames','-show_entries','frame=best_effort_timestamp_time','-of','json',converted.output],{timeout:15000,maxBuffer:1024*1024})).stdout).frames;
  assert.equal(exported.length,original.length,'MP4 export does not duplicate or discard source frames');const offset=Number(exported[0].best_effort_timestamp_time)-Number(original[0].best_effort_timestamp_time);
  for(const [index,frame]of exported.entries())assert(Math.abs(Number(frame.best_effort_timestamp_time)-Number(original[index].best_effort_timestamp_time)-offset)<.001,'MP4 preserves the irregular input frame PTS to its original millisecond precision');
 }
 const deltas=original.slice(1).map((frame,index)=>Number(frame.best_effort_timestamp_time)-Number(original[index].best_effort_timestamp_time));assert(new Set(deltas.map(value=>value.toFixed(3))).size>2,'the actual recording must contain variable frame timing');
 t.diagnostic(JSON.stringify({syntheticLocalFixture:true,staging:false,frames:decoded.decodedFrames,incompatibleDimensionFrames:incompatible.length,positiveAudioBins:decoded.positiveAudioBins,originalSha256:before,frameRateForced:false,interpolatedFrames:0}));
});
