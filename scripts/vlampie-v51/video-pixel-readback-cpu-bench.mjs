/** Isolated DEV CPU microbenchmark. No browser, decoder, network or GPU. */
import {createCanvas} from '@napi-rs/canvas';
import {createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {drawFrameTime,readFrameTime} from '../load/timecode.mjs';
import {readCroppedProgrammeTime,readCroppedProgrammeSource} from './programme-pixel-readback.mjs';

const sleep=ms=>new Promise(accept=>setTimeout(accept,ms));
const sha=canvas=>createHash('sha256').update(canvas.getContext('2d').getImageData(0,0,1280,720).data).digest('hex');
export function summariseDurations(values){
 const sorted=[...values].sort((a,b)=>a-b),at=p=>sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*p)-1)];
 if(!sorted.length||sorted.some(x=>!Number.isFinite(x)||x<0))throw Error('Actual nonnegative duration samples required.');
 return {count:sorted.length,p50Ms:at(.5),p95Ms:at(.95),maxMs:sorted.at(-1),totalMs:sorted.reduce((a,b)=>a+b,0)};
}
function legacyMarker(context,source){
 context.drawImage(source,0,0,1280,720);const p=context.getImageData(96,612,1,1).data;
 if(p[1]>p[0]+35&&p[1]>130)return '3d';
 if(p[0]>150&&p[1]>70&&p[0]>p[1]+20)return '2d';
 return null;
}
function fixture(){
 return ['#d99a22','#18d5b8'].map((colour,index)=>{
  const image=createCanvas(1280,720),context=image.getContext('2d'),at=1797425106913+index;
  context.fillStyle='#452849';context.fillRect(0,0,1280,720);
  for(let n=0;n<128;n++){context.fillStyle=`rgb(${n*31%255},${n*57%255},${n*73%255})`;context.fillRect(n*83%1250,n*47%600,30,30);}
  context.fillStyle=colour;context.fillRect(0,610,100,28);drawFrameTime(context,at);
  return {image,at,source:index?'3d':'2d',sha256:sha(image)};
 });
}
export async function runCpuReadbackBench({iterations=32,yieldMs=50,warmup=2}={}){
 if(!Number.isInteger(iterations)||iterations<4||iterations>64||!Number.isInteger(yieldMs)||yieldMs<25||yieldMs>250||!Number.isInteger(warmup)||warmup<0||warmup>4)throw Error('Bounded low-duty CPU settings required.');
 const sources=fixture(),stripe=createCanvas(1280,1).getContext('2d'),marker=createCanvas(1,1).getContext('2d'),legacyStripe=createCanvas(1280,720).getContext('2d');
 const read=(variant,source)=>{
  const start=performance.now();
  const at=variant==='A'?readFrameTime(legacyStripe,source.image):readCroppedProgrammeTime(stripe,source.image);
  const crcMs=performance.now()-start,markStart=performance.now();
  // The actual old observer creates a fresh full-size marker canvas per call.
  const detected=variant==='A'?legacyMarker(createCanvas(1280,720).getContext('2d'),source.image):readCroppedProgrammeSource(marker,source.image);
  const markerMs=performance.now()-markStart;
  if(at!==source.at||detected!==source.source)throw Error('Pixel output diverged; benchmark rejected.');
  return {crcMs,markerMs,pairMs:performance.now()-start};
 };
 const began=Date.now(),cpuStart=process.cpuUsage(),runs=[];
 for(const [index,variant] of ['A','B','B','A'].entries()){
  for(let n=0;n<warmup;n++){read(variant,sources[n%2]);await sleep(yieldMs);}
  const samples=[];
  for(let n=0;n<iterations;n++){samples.push(read(variant,sources[n%2]));await sleep(yieldMs);}
  runs.push({index:index+1,variant,observations:iterations,crc:summariseDurations(samples.map(s=>s.crcMs)),marker:summariseDurations(samples.map(s=>s.markerMs)),pair:summariseDurations(samples.map(s=>s.pairMs))});
 }
 for(const source of sources)if(sha(source.image)!==source.sha256)throw Error('Source pixels changed; benchmark rejected.');
 const cpu=process.cpuUsage(cpuStart),ended=Date.now();
 return {version:1,profile:'dev-cpu-canvas-readback-abba',startedAt:began,finishedAt:ended,elapsedMs:ended-began,node:process.version,platform:process.platform,arch:process.arch,settings:{iterations,yieldMs,warmup},sources:sources.map(({image,...rest})=>rest),runs,cpuMs:{user:cpu.user/1000,system:cpu.system/1000},outputsEqual:true,sourcePixelsUnchanged:true,browser:false,videoDecoded:false,programmeReceived:false,gpu:false,network:false,audio:false,officialResult:false,scope:'Component pairs only: one canonical CRC read and one source-marker read; no end-to-end or 30fps claim.'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  if(process.argv.length!==4||process.argv[2]!=='--execute-dev-cpu-only'||!process.cwd().startsWith('/home/codex/'))throw Error('Explicit DEV CPU execution and new output path required.');
  const result=await runCpuReadbackBench();
  await writeFile(resolve(process.argv[3]),JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify({profile:result.profile,elapsedMs:result.elapsedMs,cpuMs:result.cpuMs,runs:result.runs,outputsEqual:true,sourcePixelsUnchanged:true,browser:false,gpu:false,network:false})+'\n');
 }catch(error){process.stderr.write(error.message+'\n');process.exitCode=1;}
}
