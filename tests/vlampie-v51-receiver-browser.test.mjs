// Actual Chromium MediaRecorder/PCM/decoded video, using a local synthetic
// programme. This is not a staging, WebRTC, HLS or physical-device rehearsal.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,chmod,rm,stat,readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {v51OwnedBrowserMetadata} from '../scripts/vlampie-v51/rehearsal-clients.mjs';
import {crashV51OwnedFamilyNetwork} from '../scripts/vlampie-v51/rehearsal-network-process.mjs';
import {syntheticCallWav} from '../scripts/vlampie-v5/private-call-probe.mjs';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {startRehearsalRecording} from '../scripts/vlampie-v51/rehearsal-receiver.mjs';
import {convertV51Recording} from '../scripts/vlampie-v51/rehearsal-mp4.mjs';
import {exportV51ReceivedClip} from '../scripts/vlampie-v51/rehearsal-clips.mjs';
import {inspectV51ReceivedMedia} from '../scripts/vlampie-v51/rehearsal-media-inspect.mjs';

test('real private receiver browser module loads from the fulfilled SDK bundle and installs without auth, publisher or network work',async t=>{
 const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage']});t.after(()=>browser.close());const context=await browser.newContext(),page=await context.newPage(),bundle=await build({entryPoints:['scripts/vlampie-v51/rehearsal-local-receiver-browser.mjs'],bundle:true,format:'iife',globalName:'V51Receiver',write:false,logLevel:'silent'});let requests=0;
 await context.route('**/*',route=>{requests++;if(route.request().url()==='https://milo-staging.dgwebservices.nl/private-receiver-smoke')return route.fulfill({contentType:'text/html',body:'<script src="/private-receiver-smoke.js"></script>'});if(route.request().url()==='https://milo-staging.dgwebservices.nl/private-receiver-smoke.js')return route.fulfill({contentType:'text/javascript',body:Buffer.from(bundle.outputFiles[0].contents)});return route.abort();});
 await page.goto('https://milo-staging.dgwebservices.nl/private-receiver-smoke');await page.waitForFunction(()=>!!window.V51Receiver,null,{timeout:5000});await page.evaluate(()=>window.V51Receiver.installV51LocalReceiver());const state=await page.evaluate(()=>window.vlampieV51LocalReceiver.sample());assert.equal(state.connected,false);assert.equal(state.frames,0);assert.equal(state.publication,false);assert.equal(state.cookies,0);assert.equal(requests,2);await page.evaluate(()=>window.vlampieV51LocalReceiver.stop());
});

test('receiver records actual decoded A/V twice, keeps the original playback alive and measures source timecodes',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'v51-real-recorder-'));await chmod(directory,0o700);t.after(()=>rm(directory,{recursive:true,force:true}));
 const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage']});t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:1280,height:720}});
 await page.setContent('<video autoplay muted playsinline></video><audio autoplay></audio>');
 const clock=await build({entryPoints:['scripts/load/timecode.mjs'],bundle:true,format:'iife',globalName:'Clock',write:false,logLevel:'silent'});await page.evaluate(clock.outputFiles[0].text+'\nwindow.drawV51Time=Clock.drawFrameTime;');
 await page.evaluate(async()=>{
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const context=canvas.getContext('2d'),audio=new AudioContext(),oscillator=audio.createOscillator(),gain=audio.createGain(),destination=audio.createMediaStreamDestination();gain.gain.value=.05;oscillator.frequency.value=523;oscillator.connect(gain);gain.connect(destination);oscillator.start();await audio.resume();
  const render=()=>{context.fillStyle='#452849';context.fillRect(0,0,1280,720);context.fillStyle='#d99a22';context.fillRect(0,610,100,28);window.drawV51Time(context,Date.now());};render();const timer=setInterval(render,1000/30),stream=canvas.captureStream(30);for(const track of destination.stream.getAudioTracks())stream.addTrack(track);
  document.querySelector('video').srcObject=stream;const element=document.querySelector('audio');element.srcObject=destination.stream;element.volume=0;await Promise.all([document.querySelector('video').play(),element.play()]);window.__syntheticOriginal={stream,audio,oscillator,timer};
 });
 await page.waitForFunction(()=>document.querySelector('video').videoWidth===1280);
 for(let index=0;index<2;index++){
  const file=join(directory,'received-'+index+'.webm'),recorder=await startRehearsalRecording(page,{file,expiresAt:Date.now()+10000});await new Promise(resolve=>setTimeout(resolve,1300));const sample=await recorder.sample();assert(sample.frames>10);const report=await recorder.stop();assert(report.bytes>1000);assert.equal(report.complete,true);assert(report.summary.displayedFrames>10);assert(report.summary.uniqueSourceFrames>10);assert(report.summary.positiveAudioSamples>1);assert.equal(report.summary.audioContextFailures,0);assert(report.frames.every(frame=>frame.source==='2d'));assert.equal(report.sha256.length,64);assert.equal((await stat(file)).mode&0o777,0o600);
  assert.deepEqual(await page.evaluate(()=>window.__syntheticOriginal.stream.getTracks().map(track=>track.readyState)),['live','live']);
  if(index===0&&process.env.V51_FFMPEG_BINARY&&process.env.V51_FFPROBE_BINARY){
   const converted=await convertV51Recording({input:file,output:join(directory,'received-0.mp4'),ffmpeg:process.env.V51_FFMPEG_BINARY,ffprobe:process.env.V51_FFPROBE_BINARY,minimumSeconds:1,timeoutMs:60000});assert.equal(converted.video.width,1280);assert.equal(converted.video.height,720);assert.equal(converted.audio.codec_name,'aac');assert.equal(converted.originalKept,true);assert(converted.seconds>=1);assert.equal((await stat(converted.output)).mode&0o777,0o600);
   const decoded=await inspectV51ReceivedMedia({file:converted.output,ffmpeg:process.env.V51_FFMPEG_BINARY,ffprobe:process.env.V51_FFPROBE_BINARY,timeoutMs:60000});assert(decoded.decodedFrames>10);assert(decoded.positiveAudioBins>1);assert.equal(decoded.invalidTimecodes,0);assert(decoded.sourceSegments.every(segment=>segment.source==='2d'));assert.equal(decoded.interpolatedFrames,0);assert.equal(decoded.clockSynchronizationVerified,false);
   const clip=await exportV51ReceivedClip({version:1,gameId:'25adab81-caf4-4f25-b6c0-2cc3a30ba93a',resultId:crypto.randomUUID(),gameCode:'plingo',input:file,inputSha256:report.sha256,output:join(directory,'synthetic-clip.mp4'),fromSeconds:.1,seconds:1.05,simulated:true,receiver:true},{ffmpeg:process.env.V51_FFMPEG_BINARY,ffprobe:process.env.V51_FFPROBE_BINARY,timeoutMs:60000});assert.equal(clip.originalKept,true);assert.equal(clip.frameRateForced,false);assert.equal(clip.simulated,true);assert.equal(clip.audio.codec_name,'aac');assert(Math.abs(clip.seconds-1.05)<.5);assert.equal((await stat(clip.output)).mode&0o777,0o600);
  }
 }
 await assert.rejects(startRehearsalRecording(page,{file:join(directory,'refused.webm'),expiresAt:Date.now()-1}),{safeCode:'v51_recording_scope'});
});

test('real SIGTERM flushes the receiver recording before Playwright closes its own Chromium process',{timeout:20000},async t=>{
 const directory=await mkdtemp(join(tmpdir(),'v51-recorder-signal-'));await chmod(directory,0o700);t.after(()=>rm(directory,{recursive:true,force:true}));
 const moduleUrl=name=>pathToFileURL(join(process.cwd(),'scripts/vlampie-v51',name)).href;
 const child=spawn(process.execPath,['--input-type=module','-e',`
 import {chromium} from '@playwright/test';
 import {writeFile} from 'node:fs/promises';
 import {startRehearsalRecording} from ${JSON.stringify(moduleUrl('rehearsal-receiver.mjs'))};
 import {V51_RECEIVER_BROWSER_SIGNALS} from ${JSON.stringify(moduleUrl('rehearsal-local-receiver.mjs'))};
 const abort=new AbortController();process.once('SIGTERM',()=>abort.abort());
 const server=await chromium.launchServer({headless:true,...V51_RECEIVER_BROWSER_SIGNALS,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage']});
 const browser=await chromium.connect(server.wsEndpoint()),page=await browser.newPage();
 await page.setContent('<video autoplay muted playsinline></video><audio autoplay></audio>');
 await page.evaluate(async()=>{const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const context=canvas.getContext('2d');setInterval(()=>{context.fillStyle='#452849';context.fillRect(0,0,1280,720);context.fillStyle='#fff';context.fillRect(Date.now()%1100,300,100,100);},30);const audio=new AudioContext(),oscillator=audio.createOscillator(),gain=audio.createGain(),destination=audio.createMediaStreamDestination();gain.gain.value=.05;oscillator.connect(gain);gain.connect(destination);oscillator.start();await audio.resume();document.querySelector('video').srcObject=canvas.captureStream(30);const element=document.querySelector('audio');element.srcObject=destination.stream;element.volume=0;await Promise.all([document.querySelector('video').play(),element.play()]);});
 await page.waitForFunction(()=>document.querySelector('video').videoWidth===1280);
 const recorder=await startRehearsalRecording(page,{file:${JSON.stringify(join(directory,'signal.webm'))},expiresAt:Date.now()+15000});
 await new Promise(resolve=>setTimeout(resolve,700));process.send({ready:true});
 if(!abort.signal.aborted)await new Promise(resolve=>abort.signal.addEventListener('abort',resolve,{once:true}));
 const report=await recorder.stop();await writeFile(${JSON.stringify(join(directory,'signal.json'))},JSON.stringify(report),{mode:0o600,flag:'wx'});
 await browser.close();await server.close();process.exit(0);
 `],{cwd:process.cwd(),stdio:['ignore','pipe','pipe','ipc']});
 let stderr='';child.stderr.on('data',data=>{stderr+=data;});t.after(()=>{if(child.exitCode===null)child.kill('SIGKILL');});
 const exited=once(child,'exit');const [ready]=await once(child,'message');assert.equal(ready.ready,true);assert.equal(child.kill('SIGTERM'),true);const [code]=await exited;assert.equal(code,0,stderr);
 const report=JSON.parse(await readFile(join(directory,'signal.json'),'utf8'));assert.equal(report.complete,true);assert.equal(report.simulated,false);assert(report.bytes>1000);assert(report.summary.displayedFrames>5);assert(report.summary.positiveAudioSamples>1);assert.equal((await stat(join(directory,'signal.webm'))).size,report.bytes);
});

test('actual own NetworkService crash stops flowing WebRTC RTP; CDP acknowledgements alone remain diagnostic',{timeout:30000},async t=>{
 const directory=await mkdtemp(join(tmpdir(),'v51-real-own-network-'));await chmod(directory,0o700);t.after(()=>rm(directory,{recursive:true,force:true}));const audioFile=join(directory,'synthetic.wav');await writeFile(audioFile,syntheticCallWav(1877),{mode:0o600});const http=createServer((request,response)=>response.end('<audio autoplay muted></audio>'));http.listen(0,'127.0.0.1');await once(http,'listening');t.after(()=>http.close());
 const server=await chromium.launchServer({headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage','--use-file-for-fake-audio-capture='+audioFile]}),browser=await chromium.connect(server.wsEndpoint());t.after(async()=>{await browser.close();await server.close();});const context=await browser.newContext(),page=await context.newPage();await page.goto('http://127.0.0.1:'+http.address().port);
 await page.evaluate(async()=>{const a=new RTCPeerConnection({iceServers:[]}),b=new RTCPeerConnection({iceServers:[]}),audio=new AudioContext(),oscillator=audio.createOscillator(),gain=audio.createGain(),destination=audio.createMediaStreamDestination();gain.gain.value=.05;oscillator.connect(gain);gain.connect(destination);oscillator.start();await audio.resume();a.onicecandidate=e=>{if(e.candidate)void b.addIceCandidate(e.candidate);};b.onicecandidate=e=>{if(e.candidate)void a.addIceCandidate(e.candidate);};b.ontrack=e=>{document.querySelector('audio').srcObject=e.streams[0];void document.querySelector('audio').play();};a.addTrack(destination.stream.getAudioTracks()[0],destination.stream);await a.setLocalDescription(await a.createOffer());await b.setRemoteDescription(a.localDescription);await b.setLocalDescription(await b.createAnswer());await a.setRemoteDescription(b.localDescription);window.__actualPacketTest={a,b,audio,oscillator};});
 await page.waitForFunction(()=>window.__actualPacketTest.b.connectionState==='connected');const packets=()=>page.evaluate(async()=>{const p=window.__actualPacketTest.b,stats=await p.getStats();return [...stats.values()].filter(r=>r.type==='inbound-rtp'&&r.kind==='audio').reduce((n,r)=>n+r.packetsReceived,0);});const initial=await packets();await new Promise(r=>setTimeout(r,700));assert(await packets()>initial,'the real local RTP receiver was flowing before loss');const cdp=await context.newCDPSession(page);await cdp.send('Network.enable');
 try{await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,packetLoss:100,packetQueueLength:0,packetReordering:false});await new Promise(r=>setTimeout(r,700));const stopped=await packets();await new Promise(r=>setTimeout(r,2300));const after=await packets();t.diagnostic('legacy packetLoss100: actual received RTP '+stopped+'→'+after+'; lossProven='+(after===stopped));}
 finally{await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,packetLoss:0,packetQueueLength:0,packetReordering:false});await cdp.detach();}
 const legacyRestored=await packets();await new Promise(r=>setTimeout(r,700));assert(await packets()>legacyRestored,'actual RTP reception after legacy restore');const ruleCdp=await context.newCDPSession(page);await ruleCdp.send('Network.enable');try{const applied=await ruleCdp.send('Network.emulateNetworkConditionsByRule',{matchedNetworkConditions:[{urlPattern:'',latency:0,downloadThroughput:-1,uploadThroughput:-1,packetLoss:100,packetQueueLength:0,packetReordering:false}],blockP2P:true});t.diagnostic('actual byRule ruleIds='+applied.ruleIds.length);await new Promise(r=>setTimeout(r,700));const stopped=await packets();await new Promise(r=>setTimeout(r,2300));t.diagnostic('ByRule/blockP2P: actual received RTP '+stopped+'→'+await packets()+'; lossProven='+((await packets())===stopped));}finally{await ruleCdp.send('Network.emulateNetworkConditionsByRule',{matchedNetworkConditions:[],blockP2P:false});await ruleCdp.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,packetLoss:0,packetQueueLength:0,packetReordering:false});await ruleCdp.detach();}const restored=await packets();await new Promise(r=>setTimeout(r,700));assert(await packets()>restored,'actual RTP reception resumes after ByRule/blockP2P restore');
 const meta={origin:'https://milo-staging.dgwebservices.nl',marker:'c5b67543-005d-42cc-9b80-1c0c36305683',accountId:'882b84ae-7025-4f2f-b1ec-5bed94c551c6',gameId:'25adab81-caf4-4f25-b6c0-2cc3a30ba93a',generation:6,expiresAt:1797433053321,ownedBrowser:await v51OwnedBrowserMetadata(server,{audio:audioFile,index:2})},flowing=await packets();await new Promise(r=>setTimeout(r,800));assert(await packets()>flowing);const crash=await crashV51OwnedFamilyNetwork(meta,{now:()=>1797430000000});assert.equal(crash.setupOnly,true);assert.equal(crash.mediaLossProven,false);assert.equal(crash.nicDisconnect,false);assert.notEqual(crash.pid,meta.ownedBrowser.pid);await new Promise(r=>setTimeout(r,700));const stopped=await packets();await new Promise(r=>setTimeout(r,2300));assert.equal(await packets(),stopped,'actual received RTP must stop after the own NetworkService crash');assert.equal(browser.isConnected(),true);assert.equal(await page.evaluate(()=>2+2),4);assert((await page.request.get('http://127.0.0.1:'+http.address().port)).ok(),'own browser HTTP recovers after NetworkService restart; this is not proof of call media return');t.diagnostic('own child crash actual RTP stalled at '+stopped+' for ≥2300ms; browser remained alive');await page.evaluate(()=>{window.__actualPacketTest.a.close();window.__actualPacketTest.b.close();return window.__actualPacketTest.audio.close();});
});
