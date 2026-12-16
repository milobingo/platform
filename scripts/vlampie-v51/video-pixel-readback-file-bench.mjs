/** Postshow DEV-only CPU-browser file benchmark. Never connects to a show. */
import {createServer} from 'node:http';
import {readFile,stat,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

export const OFFLINE_FIXTURE_SHA256='628c5cf966281400f8a0537cbfe30d87d8ea0e59451a087b52a72000a1b310e1';
export function validateOfflineFixture(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<1024||bytes.length>256*1024*1024||createHash('sha256').update(bytes).digest('hex')!==OFFLINE_FIXTURE_SHA256)throw Error('Only the preserved fictitious native component MP4 is permitted.');
 return bytes;
}
export function fileByteRange(value,length){
 if(value===undefined)return {start:0,end:length-1,partial:false};
 const match=/^bytes=(\d+)-(\d*)$/.exec(value);
 if(!match)throw Error('Single bounded byte range required.');
 const start=Number(match[1]),end=match[2]?Math.min(Number(match[2]),length-1):length-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=length||end<start)throw Error('Byte range outside the preserved file.');
 return {start,end,partial:true};
}

const html=`<!doctype html><meta charset="utf-8"><title>Offline readback component comparison</title><body><p>Fictitious local file; no show, network publisher or official result.</p><script type="module">
import {readFrameTime} from '/timecode.mjs';
import {readCroppedProgrammeTime,readCroppedProgrammeSource} from '/readback.mjs';
const summarise=values=>{const sorted=[...values].sort((a,b)=>a-b),at=p=>sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*p)-1)];return sorted.length?{count:sorted.length,p50Ms:at(.5),p95Ms:at(.95),maxMs:sorted.at(-1),totalMs:sorted.reduce((a,b)=>a+b,0)}:null;};
const scratch=(w,h)=>{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return canvas.getContext('2d',{willReadFrequently:true});};
const marker=(context,video)=>{context.drawImage(video,0,0,1280,720);const p=context.getImageData(96,612,1,1).data;return p[1]>p[0]+35&&p[1]>130?'3d':p[0]>150&&p[1]>70&&p[0]>p[1]+20?'2d':null;};
const quality=video=>{const q=video.getVideoPlaybackQuality?.();return q?{totalVideoFrames:q.totalVideoFrames,droppedVideoFrames:q.droppedVideoFrames,corruptedVideoFrames:q.corruptedVideoFrames}:null;};
window.offlineReadbackRun=async variant=>{
 if(!['A','B'].includes(variant))throw Error('Only A/B component comparison.');
 const video=document.createElement('video');video.width=1280;video.height=720;video.muted=true;video.playsInline=true;video.preload='auto';document.body.append(video);
 await new Promise((ok,no)=>{const timer=setTimeout(()=>no(Error('Local metadata timeout')),15000);video.onloadedmetadata=()=>{clearTimeout(timer);ok();};video.onerror=()=>{clearTimeout(timer);no(Error('Local file decoder failed'));};video.src='/video.mp4';});
 if(video.videoWidth!==1280||video.videoHeight!==720||!Number.isFinite(video.duration)||video.duration<1||video.duration>120)throw Error('Exact bounded1280×720 offline fixture required.');
 video.playbackRate=1;
 const legacy=scratch(1280,720),stripe=scratch(1280,1),point=scratch(1,1),frames=[],crc=[],markers=[],callback=[],times=[],longTasks=[];
 const observer=typeof PerformanceObserver==='function'?new PerformanceObserver(list=>{for(const entry of list.getEntries())longTasks.push({startMs:entry.startTime,durationMs:entry.duration});}):null;
 if(observer&&PerformanceObserver.supportedEntryTypes?.includes('longtask'))observer.observe({type:'longtask',buffered:false});
 const began=performance.now(),before=quality(video);let closed=false,lastCrc=-Infinity,timer;
 const tick=(now,metadata)=>{if(closed)return;const start=performance.now();
  frames.push({mediaTime:metadata.mediaTime,presentedFrames:metadata.presentedFrames,processingDuration:metadata.processingDuration??null,callbackAtMs:now});
  if(now-lastCrc>=1000){lastCrc=now;const t=performance.now(),timecode=variant==='A'?readFrameTime(legacy,video):readCroppedProgrammeTime(stripe,video);crc.push(performance.now()-t);times.push({mediaTime:metadata.mediaTime,timecode});}
  callback.push(performance.now()-start);video.requestVideoFrameCallback(tick);
 };
 video.requestVideoFrameCallback(tick);
 const markerTimer=setInterval(()=>{if(video.readyState<2||closed)return;const t=performance.now();if(variant==='A')marker(scratch(1280,720),video);else readCroppedProgrammeSource(point,video);markers.push(performance.now()-t);},500);
 try{
  const end=new Promise((ok,no)=>{timer=setTimeout(()=>no(Error('Bounded local playback timeout')),150000);video.onended=ok;video.onerror=()=>no(Error('Local playback decode error'));});
  await video.play();await end;
  const elapsedMs=performance.now()-began,after=quality(video);
  closed=true;clearInterval(markerTimer);clearTimeout(timer);observer?.disconnect();
  // Untimed exact same paused decoded frame, not separate playback instants.
  const oldTime=readFrameTime(legacy,video),newTime=readCroppedProgrammeTime(stripe,video),oldSource=marker(scratch(1280,720),video),newSource=readCroppedProgrammeSource(point,video);
  if(oldTime!==newTime||oldSource!==newSource)throw Error('Actual decoded final pixels diverged.');
  return {variant,elapsedMs,mediaDuration:video.duration,playbackRate:video.playbackRate,ended:video.ended,callbackCount:frames.length,firstPresentedFrames:frames[0]?.presentedFrames??null,lastPresentedFrames:frames.at(-1)?.presentedFrames??null,before,after,crc:summarise(crc),marker:summarise(markers),callback:summarise(callback),frames,timecodes:times,longTasks,finalPixelEquality:{equal:true,timecode:oldTime,source:oldSource},rtpFramesDecoded:null,programmeReceived:false,audio:false};
 }finally{closed=true;clearInterval(markerTimer);clearTimeout(timer);observer?.disconnect();video.pause();video.removeAttribute('src');video.load();video.remove();}
};
</script>`;

export async function runOfflineFileBench({input,output,afterShowReleased=false}={}){
 if(afterShowReleased!==true||!process.cwd().startsWith('/home/codex/'))throw Error('Only an explicitly released postshow DEV CPU-browser benchmark is permitted.');
 const info=await stat(input);if(!info.isFile()||info.size>256*1024*1024)throw Error('Bounded regular local source required.');
 const bytes=validateOfflineFixture(await readFile(input));
 const modules=new Map([
  ['/timecode.mjs',await readFile(new URL('../load/timecode.mjs',import.meta.url))],
  ['/readback.mjs',Buffer.from((await readFile(new URL('./programme-pixel-readback.mjs',import.meta.url),'utf8')).replace("'../load/timecode.mjs'","'/timecode.mjs'"))],
  ['/full-native-targets.mjs',await readFile(new URL('./full-native-targets.mjs',import.meta.url))]
 ]);
 const server=createServer((request,response)=>{
  try{
   if(request.method!=='GET'&&request.method!=='HEAD'){response.writeHead(405);response.end();return;}
   if(request.url==='/'){response.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});response.end(request.method==='HEAD'?undefined:html);return;}
   if(modules.has(request.url)){response.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});response.end(request.method==='HEAD'?undefined:modules.get(request.url));return;}
   if(request.url!=='/video.mp4'){response.writeHead(404);response.end();return;}
   const range=fileByteRange(request.headers.range,bytes.length),headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':range.end-range.start+1,'Cache-Control':'no-store'};
   if(range.partial)headers['Content-Range']='bytes '+range.start+'-'+range.end+'/'+bytes.length;
   response.writeHead(range.partial?206:200,headers);response.end(request.method==='HEAD'?undefined:bytes.subarray(range.start,range.end+1));
  }catch{response.writeHead(416);response.end();}
 });
 let browser;
 try{
  await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});const origin='http://127.0.0.1:'+server.address().port;
  const {chromium}=await import('playwright-core').catch(()=>import('@playwright/test'));
  browser=await chromium.launch({headless:true,args:['--disable-gpu','--disable-accelerated-video-decode','--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage']});
  const began=Date.now(),runs=[];
  for(const [index,variant] of ['A','B','B','A'].entries()){
   const context=await browser.newContext({viewport:{width:1280,height:720}});
   try{await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());const page=await context.newPage();await page.goto(origin);await page.waitForFunction(()=>!!window.offlineReadbackRun);runs.push({index:index+1,...await page.evaluate(variant=>window.offlineReadbackRun(variant),variant)});}
   finally{await context.close();}
  }
  const result={version:1,profile:'offline-file-cpu-browser-readback-abba',startedAt:began,finishedAt:Date.now(),browserVersion:browser.version(),fixtureSha256:OFFLINE_FIXTURE_SHA256,fixtureBytes:bytes.length,runs,gpu:false,acceleratedVideoDecode:false,network:'loopback-only',livePublisher:false,programmeReceived:false,officialResult:false,audio:false,notes:'Native fictitious component MP4 has no programme CRC/marker. Unknown values are expected, not a received-TAKE proof. Browser counters remain distinct; no30fps claim.'};
  validateOfflineFixture(await readFile(input));
  await writeFile(output,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});return result;
 }finally{await browser?.close();await new Promise(ok=>server.close(ok));}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{if(process.argv.length!==5||process.argv[2]!=='--after-show-cpu-browser')throw Error('Explicit postshow CPU-browser mode, preserved fictitious input and new output required.');const result=await runOfflineFileBench({input:resolve(process.argv[3]),output:resolve(process.argv[4]),afterShowReleased:true});process.stdout.write(JSON.stringify({profile:result.profile,runs:result.runs.length,fixtureSha256:result.fixtureSha256,programmeReceived:false,gpu:false})+'\n');}
 catch(error){process.stderr.write(error.message+'\n');process.exitCode=1;}
}
