import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {createCanvas} from '@napi-rs/canvas';
import {HARNESS_BROWSER_SIGNAL_OPTIONS} from '../scripts/load/browser-runtime.mjs';
import {privateReceiveModuleResponse} from '../scripts/vlampie-v5/private-receive-probe.mjs';

test('executed Chromium decodes bounded prefetched JPEGs and improves the serialized latency fixture without publishing',async t=>{
 const canvas=createCanvas(1280,720),ctx=canvas.getContext('2d');ctx.fillStyle='#192d43';ctx.fillRect(0,0,1280,720);ctx.fillStyle='#ffe199';ctx.font='64px sans-serif';ctx.fillText('SYNTHETIC PIPELINE TEST · 75',70,240);const jpeg=canvas.toBuffer('image/jpeg',65);
 const built=await build({entryPoints:[new URL('../scripts/vlampie-v5/private-native-prefetch.mjs',import.meta.url).pathname],bundle:true,format:'esm',write:false,logLevel:'silent'});
 const browser=await chromium.launch({headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS,args:['--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});t.after(()=>browser.close());const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();let writes=0,unexpected=0;
 await context.route('**/*',async route=>{const r=route.request(),u=new URL(r.url());if(r.method()!=='GET'){writes++;return route.abort();}if(u.origin!=='https://native-prefetch-fixture.invalid'){unexpected++;return route.abort();}if(u.pathname==='/module.js')return route.fulfill(privateReceiveModuleResponse(built.outputFiles[0].contents));if(u.pathname==='/frame.jpg'){await new Promise(r=>setTimeout(r,40));return route.fulfill({contentType:'image/jpeg',body:jpeg});}if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<script type="module">import {runNativeFramePrefetch} from "/module.js"; window.runNativeFramePrefetch=runNativeFramePrefetch;</script>'});unexpected++;return route.abort();});
 await page.goto('https://native-prefetch-fixture.invalid/');await page.waitForFunction(()=>!!window.runNativeFramePrefetch);
 const result=await page.evaluate(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms)),measure=async parallel=>{
   let active=true,frames=0,reading=0,maxReads=0,decoding=0,maxDecodes=0,lateCommits=0;const controller=new AbortController(),started=performance.now();
   const read=async()=>{maxReads=Math.max(maxReads,++reading);try{return await(await fetch('/frame.jpg',{signal:controller.signal})).blob();}finally{reading--;}};
   const apply=async blob=>{maxDecodes=Math.max(maxDecodes,++decoding);try{const bitmap=await createImageBitmap(blob);await sleep(35);if(bitmap.width!==1280||bitmap.height!==720)throw Error('wrong decoded fixture');bitmap.close();if(!active){lateCommits++;return;}frames++;if(frames===16)active=false;}finally{decoding--;}};
   if(parallel)await window.runNativeFramePrefetch({read,apply,current:()=>active,intervalMs:1,cancel:()=>controller.abort(),dispose:()=>{}});else{while(active)await apply(await read());controller.abort();}
   await sleep(50);return {syntheticLatencyFixture:true,frames,elapsedMs:performance.now()-started,maxReads,maxDecodes,lateCommits};
  };return {serial:await measure(false),prefetched:await measure(true),publisherCreated:!!window.RTCPeerConnection&&performance.getEntriesByType('resource').some(x=>x.name.includes('/whip'))};
 });
 assert.equal(result.serial.frames,16);assert.equal(result.prefetched.frames,16);assert.equal(result.prefetched.maxReads,1);assert.equal(result.prefetched.maxDecodes,1);assert.equal(result.prefetched.lateCommits,0);assert.ok(result.prefetched.elapsedMs<result.serial.elapsedMs*.85,JSON.stringify(result));assert.equal(result.publisherCreated,false);assert.equal(writes,0);assert.equal(unexpected,0);
 t.diagnostic(JSON.stringify({...result,actualNativeFeed:false,actualBroadcastFpsProven:false}));
});
test('actual receiver SDK bundle served as Buffer starts in Chromium without a media connection',async t=>{
 const built=await build({entryPoints:[new URL('../scripts/load/browser-probe.mjs',import.meta.url).pathname],bundle:true,format:'esm',write:false,logLevel:'silent'}),browser=await chromium.launch({headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS,args:['--disable-dev-shm-usage']});t.after(()=>browser.close());const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();let extraRequests=0,sockets=0;page.on('websocket',()=>sockets++);
 await context.route('**/*',route=>{const p=new URL(route.request().url()).pathname;if(p==='/module.js')return route.fulfill(privateReceiveModuleResponse(built.outputFiles[0].contents));if(p==='/')return route.fulfill({contentType:'text/html',body:'<script type="module" src="/module.js"></script>'});extraRequests++;return route.abort();});
 await page.goto('https://receiver-buffer-fixture.invalid/');await page.waitForFunction(()=>!!window.miloMediaProbe,null,{timeout:5000});assert.equal(await page.evaluate(()=>typeof window.miloMediaProbe.connect),'function');assert.equal(extraRequests,0);assert.equal(sockets,0);
});
test('executed publisher browser module discards an in-flight decoded frame after stop, without a real peer connection',async t=>{
 const canvas=createCanvas(1280,720),jpeg=canvas.toBuffer('image/jpeg',65),built=await build({entryPoints:[new URL('../scripts/vlampie-v5/private-programme-browser.mjs',import.meta.url).pathname],bundle:true,format:'esm',write:false,logLevel:'silent'}),browser=await chromium.launch({headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS,args:['--disable-dev-shm-usage']});t.after(()=>browser.close());const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();let sequence=0,unexpected=0,fixtureWhipPosts=0;
 await context.route('**/*',route=>{const r=route.request(),u=new URL(r.url());if(u.origin!=='https://publisher-lifecycle-fixture.invalid'){unexpected++;return route.abort();}if(u.pathname==='/module.js')return route.fulfill(privateReceiveModuleResponse(built.outputFiles[0].contents));if(u.pathname==='/whip'&&r.method()==='POST'){fixtureWhipPosts++;return route.fulfill({status:201,contentType:'application/sdp',body:'synthetic SDP accepted only by the stub peer'});}if(u.pathname==='/__vlampie_private_capture__/latest')return route.fulfill({contentType:'image/jpeg',headers:{'X-Frame-Sequence':String(++sequence),'X-Frame-At':String(Date.now()),'X-Frame-Format':'BGRA8','X-Frame-Encoding':'jpeg','X-Frame-Capture':'10000000-0000-4000-8000-000000000005','X-Frame-Epoch':'10000000-0000-4000-8000-000000000004','X-Frame-Game-Version':'1','X-Frame-Studio-Version':'1'},body:jpeg});if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><script type="module" src="/module.js"></script>'});unexpected++;return route.abort();});
 await page.goto('https://publisher-lifecycle-fixture.invalid/');await page.waitForFunction(()=>!!window.vlampiePrivatePublisher);
 const result=await page.evaluate(async()=>{
  // Deliberately local protocol stub: no network peer, microphone, audio
  // context, LiveKit/WHIP provider or real publication is constructed.
  const realMediaStream=window.MediaStream;window.MediaStream=class{constructor(tracks){this.tracks=tracks;}getTracks(){return this.tracks;}getAudioTracks(){return this.tracks.filter(x=>x.kind==='audio');}getVideoTracks(){return this.tracks.filter(x=>x.kind==='video');}};
  window.RTCPeerConnection=class{connectionState='connected';iceGatheringState='complete';addTransceiver(){return {setCodecPreferences(){},sender:{getParameters:()=>({}),setParameters:async()=>{}}};}async createOffer(){return {type:'offer',sdp:'fixture'};}async setLocalDescription(v){this.localDescription=v;}async setRemoteDescription(){}async getStats(){return new Map();}close(){}};
  const originalBitmap=window.createImageBitmap.bind(window);let release,decodeStarted=false,closedBitmaps=0;window.__releaseFixtureBitmap=()=>release();window.createImageBitmap=async blob=>{const bitmap=await originalBitmap(blob);decodeStarted=true;await new Promise(r=>release=r);return {width:bitmap.width,height:bitmap.height,close(){bitmap.close();closedBitmaps++;}};};
  window.addEventListener('milo-private-programme-capture',event=>{const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const audio={kind:'audio',readyState:'live',stop(){this.readyState='ended';}};event.detail.resolve({canvas,stream:new window.MediaStream([audio]),gameId:'10000000-0000-4000-8000-000000000001',generation:1,expiresAt:Date.now()+10000});});
  await window.vlampiePrivatePublisher.start({whipUrl:'/whip',expectedGameId:'10000000-0000-4000-8000-000000000001',expectedGeneration:1});
  const until=Date.now()+3000;while(!decodeStarted&&Date.now()<until)await new Promise(r=>setTimeout(r,10));if(!decodeStarted)throw Error('fixture never decoded');
  const before=await window.vlampiePrivatePublisher.sample();await window.vlampiePrivatePublisher.stop();release();await new Promise(r=>setTimeout(r,100));const after=await window.vlampiePrivatePublisher.sample();window.MediaStream=realMediaStream;
  return {before,after,closedBitmaps,canvasCount:document.querySelectorAll('canvas[data-vlampie-private-programme]').length,stubbedPeer:true};
 });
 assert.equal(result.before.nativeFrames,0);assert.equal(result.after.nativeFrames,0);assert.equal(result.closedBitmaps,1);assert.equal(result.canvasCount,0);assert.equal(fixtureWhipPosts,1);assert.equal(unexpected,0);
});
