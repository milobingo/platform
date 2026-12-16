#!/usr/bin/env node
/** One independent external receiver per route. Staging-only, no publisher or account cookie. */
import {readFile,writeFile,appendFile,mkdir,lstat,realpath,open,unlink,rename} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {lookup} from 'node:dns/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {parseLivePlaylist,summarize} from '../load/media-profile.mjs';
import {HARNESS_BROWSER_SIGNAL_OPTIONS} from '../load/browser-runtime.mjs';
import {privateFixtureBinding,PRIVATE_FIXTURE_ACCOUNTS} from './private-fixture-targets.mjs';

export const PRIVATE_RECEIVE_ORIGIN='https://milo-staging.dgwebservices.nl';
export const PRIVATE_RECEIVE_GAME='e3a59cb6-f6f5-4a92-aad8-24561316915c';
const FORMAT='vlampie-v5-private-receive-v1',UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const MAX_FILE=32*1024*1024,MAX_CONFIG=32768,MAX_SAMPLE=300;
const fail=code=>{throw Object.assign(Error(code),{safeCode:code});};
const only=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const jsonPart=raw=>{try{return JSON.parse(Buffer.from(raw,'base64url').toString('utf8'));}catch{fail('probe_token_format');}};
const cleanURL=raw=>{let url;try{url=new URL(raw);}catch{fail('probe_url_scope');}if(url.username||url.password||url.hash)fail('probe_url_scope');return url;};

export function validatePrivateReceiveConfig(raw,{now=Date.now()}={}){
 const keys=['format','origin','ready','testOnly','realParticipants','gameId','fixtureMarker','generation','broadcastGeneration','viewerAccountId','expiresAt','seconds','workDirectory','viewer','hls','referenceSegmentSeconds','clock'];
 if(!only(raw,keys)||raw.format!==FORMAT||raw.origin!==PRIVATE_RECEIVE_ORIGIN||raw.ready!==true||raw.testOnly!==true||raw.realParticipants!==0||!privateFixtureBinding(raw.gameId,raw.fixtureMarker)||!Number.isSafeInteger(raw.generation)||raw.generation<1||!/^[a-f0-9]{32}$/.test(raw.broadcastGeneration||'')||!PRIVATE_FIXTURE_ACCOUNTS.slice(1).some(account=>account.id===raw.viewerAccountId)||!Number.isInteger(raw.seconds)||raw.seconds<20||raw.seconds>90||!Number.isSafeInteger(raw.expiresAt)||raw.expiresAt<=now+(raw.seconds+10)*1000||raw.expiresAt>now+300000)fail('probe_config_scope');
 if(typeof raw.workDirectory!=='string'||!raw.workDirectory.startsWith('/')||resolve(raw.workDirectory)!==raw.workDirectory||raw.workDirectory.includes('\0'))fail('probe_work_directory');
 if(!only(raw.viewer,['url','token','publisherIdentity'])||!only(raw.hls,['url']))fail('probe_read_only_credentials');
 const ROOM='programme-'+raw.gameId,websocket=cleanURL(raw.viewer.url);if(websocket.origin!==PRIVATE_RECEIVE_ORIGIN.replace('https:','wss:')||websocket.pathname!=='/'||websocket.search||raw.viewer.publisherIdentity!==ROOM)fail('probe_viewer_scope');
 if(typeof raw.viewer.token!=='string'||raw.viewer.token.length>6000||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(raw.viewer.token))fail('probe_viewer_scope');
 const [headerPart,payloadPart]=raw.viewer.token.split('.'),header=jsonPart(headerPart),claims=jsonPart(payloadPart),video=claims.video;
 const grants=['room','roomJoin','canSubscribe','canPublish','canPublishData','canPublishSources','canUpdateOwnMetadata'];
 if(header.alg!=='HS256'||header.typ!=='JWT'||!/^viewer-[a-f0-9]{32}$/.test(claims.sub||'')||!only(video,grants)||video.room!==ROOM||video.roomJoin!==true||video.canSubscribe!==true||video.canPublish!==false||video.canPublishData!==false||video.canUpdateOwnMetadata!==false||!Array.isArray(video.canPublishSources)||video.canPublishSources.length||!Number.isSafeInteger(claims.exp)||claims.exp*1000<=now+(raw.seconds+5)*1000||claims.exp*1000>now+300000||!Number.isSafeInteger(claims.nbf)||claims.nbf*1000>now+1000)fail('probe_viewer_grants');
 if(Object.keys(claims).some(k=>!['iss','iat','nbf','exp','sub','video'].includes(k)))fail('probe_viewer_grants');
 const hls=cleanURL(raw.hls.url);if(hls.origin!==PRIVATE_RECEIVE_ORIGIN||hls.search)fail('probe_hls_scope');
 const match=hls.pathname.match(/^\/api\/broadcast\/hls\/([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})\/live\.m3u8$/);if(!match)fail('probe_hls_scope');
 const cap=jsonPart(match[1]);
 if(!only(cap,['v','g','n','e','a','r'])||cap.v!==2||cap.g!==raw.gameId||cap.n!==raw.broadcastGeneration||cap.a!==raw.viewerAccountId||!UUID.test(cap.r||'')||!Number.isSafeInteger(cap.e)||cap.e<raw.expiresAt||cap.e>now+300000)fail('probe_private_hls_capability');
 if(raw.referenceSegmentSeconds!==undefined&&![1,2].includes(raw.referenceSegmentSeconds))fail('probe_reference_profile');
 if(raw.clock!==undefined&&(!only(raw.clock,['method','measuredAt','sourceOffsetLowerMs','sourceOffsetUpperMs'])||!['bounded-utc-roundtrip','bounded-ntp-common-source'].includes(raw.clock.method)||!Number.isSafeInteger(raw.clock.measuredAt)||raw.clock.measuredAt>now+1000||now-raw.clock.measuredAt>300000||!Number.isFinite(raw.clock.sourceOffsetLowerMs)||!Number.isFinite(raw.clock.sourceOffsetUpperMs)||raw.clock.sourceOffsetLowerMs>raw.clock.sourceOffsetUpperMs||Math.max(Math.abs(raw.clock.sourceOffsetLowerMs),Math.abs(raw.clock.sourceOffsetUpperMs))>10000))fail('probe_clock_evidence');
 return {...raw,hlsPrefix:hls.pathname.slice(0,hls.pathname.lastIndexOf('/')+1),receiverId:cap.r,viewerExpiresAt:claims.exp*1000,referenceSegmentSeconds:raw.referenceSegmentSeconds??1};
}
export function privateReceiveURLAllowed(raw,config,{websocket=false,method='GET',cookie,authorization}={}){
 let url;try{url=new URL(raw);}catch{return false;}
 if(cookie||url.username||url.password||url.hash)return false;
 if(websocket)return url.origin===PRIVATE_RECEIVE_ORIGIN.replace('https:','wss:')&&['/rtc','/rtc/v1'].includes(url.pathname)&&url.searchParams.get('access_token')===config.viewer.token;
 if(!['GET','HEAD'].includes(method)||url.origin!==PRIVATE_RECEIVE_ORIGIN)return false;
 if(['/rtc/validate','/rtc/v1/validate'].includes(url.pathname))return (!authorization||authorization==='Bearer '+config.viewer.token)&&url.searchParams.get('access_token')===config.viewer.token;
 return !authorization&&!url.search&&url.pathname.startsWith(config.hlsPrefix)&&/^(?:live\.m3u8|segment_[A-Za-z0-9_-]+\.ts)$/.test(url.pathname.slice(config.hlsPrefix.length));
}
async function privateFile(path,max=MAX_CONFIG){const st=await lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.uid!==process.getuid()||(st.mode&0o777)!==0o600||st.size>max||await realpath(path)!==path)fail('probe_private_file');return readFile(path);}
async function privateDirectory(path){await mkdir(path,{mode:0o700});const st=await lstat(path);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o777)!==0o700||await realpath(path)!==path)fail('probe_private_directory');}
async function boundedResponse(response,limit){if(Number(response.headers.get('content-length'))>limit){await response.body.cancel();fail('probe_response_size');}const chunks=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>limit)fail('probe_response_size');chunks.push(chunk);}return Buffer.concat(chunks);}
/** Paces one extra HTTP receiver at actual segment duration. Never drains an archive or publishes. */
export async function followPrivateHls(config,{signal,onSample=()=>{},fetchImpl=fetch}={}){
 let sequence=-1,segments=0,bytes=0,errors=0,gaps=0,playlists=0;const durations=[];
 const request=async url=>{if(!privateReceiveURLAllowed(url,config))fail('probe_hls_path_escape');const response=await fetchImpl(url,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])});if(!response.ok){await response.body?.cancel();throw Object.assign(Error('probe_hls_http'),{status:response.status});}return boundedResponse(response,url.endsWith('.m3u8')?131072:8*1024*1024);};
 while(!signal.aborted&&Date.now()<config.expiresAt){const began=Date.now();try{
  const raw=await request(config.hls.url);bytes+=raw.length;playlists++;const playlist=parseLivePlaylist(raw.toString('utf8'),config.hls.url);if(playlist.map||playlist.ended)fail('probe_hls_playlist');
  for(const segment of playlist.segments)if(!privateReceiveURLAllowed(segment.url,config))fail('probe_hls_path_escape');
  if(sequence<0&&playlist.segments.length)sequence=playlist.segments.at(-1).sequence-1;
  const next=playlist.segments.find(s=>s.sequence>sequence);if(!next){await delay(Math.max(250,playlist.targetDuration*500),undefined,{signal});continue;}
  if(next.sequence!==sequence+1)gaps++;const media=await request(next.url);bytes+=media.length;segments++;sequence=next.sequence;durations.push(next.seconds);
  onSample({kind:'hls-http',at:Date.now(),sequence,segments,bytes,segmentSeconds:next.seconds,errors,gaps,decoded:false});
  await delay(Math.max(0,next.seconds*1000-(Date.now()-began)),undefined,{signal});
 }catch(error){if(signal.aborted)break;errors++;onSample({kind:'hls-http-error',at:Date.now(),status:Number.isInteger(error.status)?error.status:null,code:error.safeCode||'probe_hls_http',errors});if(error.safeCode==='probe_hls_path_escape')throw error;await delay(1000,undefined,{signal}).catch(()=>{});}}
 return {playlists,segments,bytes,errors,gaps,segmentSeconds:summarize(durations),decoded:false};
}
export function summarizePrivateDecode(samples,{route,clock,requiredSeconds,frameGaps=[]}={}){
 const first=samples[0],last=samples.at(-1),seconds=first&&last?(last.observedAtMs-first.observedAtMs)/1000:0,timecodes=samples.flatMap(x=>x.timecodeSamples||[]),frames=first&&last?last.frames-first.frames:0;
 const fullResolution=samples.length>=2&&samples.every(x=>x.videoDimensions?.width===1280&&x.videoDimensions?.height===720),pcmSamples=last&&first?last.audioSamples-first.audioSamples:0,positivePcm=samples.filter(x=>x.audioRmsLatest>.0001).length;
 const rtcVideo=last?.tracks?.find(x=>x.kind==='video'),rtcAudio=last?.tracks?.find(x=>x.kind==='audio'),qualityFirst=first?.hlsPlaybackQuality,qualityLast=last?.hlsPlaybackQuality;
 const rawLatency=summarize(timecodes.map(x=>x.latencyMs)),offset=clock?(clock.sourceOffsetLowerMs+clock.sourceOffsetUpperMs)/2:null,adjusted=offset===null?null:summarize(timecodes.map(x=>x.latencyMs+offset));
 const result={route,samples:samples.length,observedSeconds:seconds,frames,decodedFps:seconds>0?frames/seconds:null,fullResolution,pcmSamples,positivePcmSamples:positivePcm,audioRmsMax:samples.length?Math.max(...samples.map(x=>x.audioRmsMax||0)):0,recentPcmAtEnd:last&&Number.isFinite(last.lastAudioAt)?Math.max(0,last.observedAtMs-last.lastAudioAt):null,reconnects:last?.reconnects??null,disconnects:last?.disconnects??null,rtcFreezeCount:rtcVideo?.freezeCount??null,rtcFreezeSeconds:rtcVideo?.totalFreezesDuration??null,rtcPacketsLost:Math.max(rtcVideo?.packetsLost||0,rtcAudio?.packetsLost||0),droppedFrames:qualityLast&&qualityFirst?qualityLast.droppedVideoFrames-qualityFirst.droppedVideoFrames:rtcVideo?.framesDropped??null,frameGaps,frameGapMs:summarize(frameGaps.map(x=>x.gapMs)),rawCrossHostTimecodeMs:rawLatency,clockVerified:!!clock,clockUncertaintyMs:clock?(clock.sourceOffsetUpperMs-clock.sourceOffsetLowerMs)/2:null,latencyMs:adjusted,latencyUpperBoundP95Ms:clock&&rawLatency.p95!==null?rawLatency.p95+clock.sourceOffsetUpperMs:null,hlsEvents:last?.hlsEvents??null,hlsPlayback:last?.hlsPlayback??null,timeToFirstVideoMs:first?.timeToFirstVideoMs??null,timeToFirstAudioMs:first?.timeToFirstAudioMs??null};
 result.playbackPassed=seconds>=requiredSeconds&&frames>0&&fullResolution&&pcmSamples>0&&positivePcm>0&&result.recentPcmAtEnd!==null&&result.recentPcmAtEnd<=20000&&!samples.some(x=>x.error||!x.connected||x.audioContextState!=='running'||!Number.isFinite(x.lastFrameAt)||x.observedAtMs-x.lastFrameAt>3000)&&result.decodedFps>=20;
 result.profile30fpsMeasured=result.decodedFps>=27&&result.decodedFps<=33;
 const firstTracks=first?.tracks?.filter(x=>['video','audio'].includes(x.kind))||[],lastTracks=last?.tracks?.filter(x=>['video','audio'].includes(x.kind))||[],receivedBytes=lastTracks.reduce((n,t)=>n+(t.bytesReceived||0),0)-firstTracks.reduce((n,t)=>n+(t.bytesReceived||0),0);
 result.receivedMediaBps=route==='webrtc'&&seconds>0?Math.max(0,receivedBytes)*8/seconds:null;
 result.latencyTargetPassed=!!clock&&timecodes.length>=10&&result.latencyUpperBoundP95Ms<=(route==='hls'?8000:1000);
 return result;
}
export function sanitizePrivateReceiveReport(value,config){let raw=JSON.stringify(value);for(const secret of [config.viewer.token,config.hls.url,config.hls.url.split('/').at(-2)])raw=raw.replaceAll(secret,'[credential-removed]');raw=raw.replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[token-removed]');return JSON.parse(raw);}

/** Private timing only, so the operator can schedule an ordinary audible cue
 * against the actual measurement window instead of message delivery time. */
export function privateReceiveProgress(report,{now=Date.now()}={}){
 if(!UUID.test(report?.gameId||'')||!Number.isSafeInteger(report.generation)||report.generation<1||!/^[a-z0-9-]{1,40}$/.test(report.stage||'')||!Number.isFinite(Date.parse(report.startedAt)))fail('probe_progress_scope');
 const hold=Number.isFinite(Date.parse(report.holdStartedAt))?report.holdStartedAt:null;
 return {version:1,gameId:report.gameId,generation:report.generation,stage:report.stage,startedAt:report.startedAt,holdStartedAt:hold,observedAt:now,elapsedHoldMs:hold?Math.max(0,now-Date.parse(hold)):null,finishedAt:Number.isFinite(Date.parse(report.finishedAt))?report.finishedAt:null,credentialsIncluded:false};
}
async function installDecodeObserver(page){await page.evaluate(()=>{
 const video=document.querySelector('video'),s=window.__v5DecodedObservation={lastAt:null,frames:0,gaps:[],events:[]};let previous=performance.now();
 for(const type of ['waiting','stalled','playing','seeking','seeked','ended','error'])video.addEventListener(type,()=>{s.events.push({type,at:Date.now(),mediaTime:video.currentTime});if(s.events.length>128)s.events.shift();});
 const observe=(now,meta)=>{const gapMs=now-previous;previous=now;if(s.frames&&gapMs>100){s.gaps.push({at:Date.now(),gapMs,mediaTime:meta.mediaTime});if(s.gaps.length>128)s.gaps.shift();}s.frames++;s.lastAt=Date.now();video.requestVideoFrameCallback(observe);};video.requestVideoFrameCallback(observe);
 });}
export function privateReceiveModuleResponse(contents){return {contentType:'text/javascript',body:Buffer.from(contents)};}
async function startRecording(page,path){
 await writeFile(path,Buffer.alloc(0),{mode:0o600,flag:'wx'});let bytes=0,chain=Promise.resolve();
 await page.exposeBinding('__v5ReceiveChunk',async({page:from},base64)=>{if(from!==page||typeof base64!=='string'||base64.length>4*1024*1024)fail('probe_recording_chunk');const data=Buffer.from(base64,'base64');bytes+=data.length;if(bytes>MAX_FILE)fail('probe_recording_size');chain=chain.then(()=>appendFile(path,data));await chain;});
 await page.evaluate(()=>{
  const video=document.querySelector('video'),audio=[...document.querySelectorAll('audio')].find(x=>x.srcObject?.getAudioTracks?.().length);let stream;
  if(video.srcObject){if(!audio)throw Error('Decoded audio track missing.');stream=new MediaStream([...video.srcObject.getVideoTracks().map(t=>t.clone()),...audio.srcObject.getAudioTracks().map(t=>t.clone())]);}
  else stream=video.captureStream();
  if(!stream.getVideoTracks().length||!stream.getAudioTracks().length)throw Error('Decoded recording requires video and audio.');
  const r=window.__v5ReceiveRecording={recorder:new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:1250000,audioBitsPerSecond:64000}),pending:Promise.resolve(),stream};
  r.recorder.ondataavailable=event=>{if(!event.data.size)return;r.pending=r.pending.then(async()=>{const data=new Uint8Array(await event.data.arrayBuffer());let binary='';for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));await window.__v5ReceiveChunk(btoa(binary));});};r.recorder.start(1000);
 });
 return async()=>{await page.evaluate(async()=>{const r=window.__v5ReceiveRecording;if(r.recorder.state!=='inactive')await new Promise(ok=>{r.recorder.addEventListener('stop',ok,{once:true});r.recorder.stop();});await r.pending;for(const track of r.stream.getTracks())track.stop();});await chain;const fd=await open(path,'r');try{await fd.sync();}finally{await fd.close();}return {bytes,format:'video/webm;codecs=vp8,opus',source:'Decoded received media; recording is separately encoded.',physicalDevice:false};};
}
export async function runPrivateReceiveProbe(raw,{signal}={}){
 const config=validatePrivateReceiveConfig(raw);await privateDirectory(config.workDirectory);const lockPath=join(config.workDirectory,'receive.lock'),lock=await open(lockPath,'wx',0o600);await lock.writeFile(String(process.pid));
 const controller=new AbortController(),abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)controller.abort();const report={format:FORMAT,gameId:config.gameId,generation:config.generation,broadcastGeneration:config.broadcastGeneration,startedAt:new Date().toISOString(),executed:false,capacityTest:false,publisher:false,realParticipants:0,physicalOBS:false,physicalCast:false,physicalAirPlay:false,clock:config.clock||null,profile:{width:1280,height:720,targetFps:30,videoBps:1186000,audioBps:64000,referenceSegmentSeconds:config.referenceSegmentSeconds},reference:{document:'docs/LIVEKIT-FIREWALL-HERTEST-2026-11-22.md',baseline:'mixed-one-second-r4',segmentSeconds:1,reportedNonfatalHitchMs:842,capacityConditionsRepeated:false},network:{blockedRequests:0,writeRequests:0,cookieRequests:0,hlsPlaylists:0,hlsSegments:0,httpErrors:[]},samples:{webrtc:[],hls:[]},hlsHttpSamples:[],cleanup:{}};
 let browser,context,httpTask;const pages=[],recorders=[];const deadline=setTimeout(abort,Math.max(1000,config.expiresAt-Date.now()));
 const assertLive=()=>{if(controller.signal.aborted||Date.now()>=config.expiresAt)fail('probe_expired_or_interrupted');};
 const progress=async()=>{const p=join(config.workDirectory,'progress.json'),temporary=p+'.'+randomUUID()+'.tmp';try{await writeFile(temporary,JSON.stringify(privateReceiveProgress(report))+'\n',{mode:0o600,flag:'wx'});await rename(temporary,p);}finally{await unlink(temporary).catch(()=>{});}};
 try{
  report.stage='dns';await progress();
  const addresses=await lookup('milo-staging.dgwebservices.nl',{all:true});if(!addresses.length||addresses.some(x=>!['128.140.93.95','2a01:4f8:c015:60a6::1'].includes(x.address)))fail('probe_dns_pin');report.dns={verified:true,addresses:addresses.map(x=>x.address)};
  report.stage='bundle';await progress();const [{build},{chromium}]=await Promise.all([import('esbuild'),import('@playwright/test')]);
  const browserSource=fileURLToPath(new URL('../load/browser-probe.mjs',import.meta.url)),bundled=await build({entryPoints:[browserSource],bundle:true,write:false,format:'esm',target:'es2022',logLevel:'silent'});report.browserProbeSha256=createHash('sha256').update(await readFile(browserSource)).digest('hex');
  report.stage='browser';await progress();browser=await chromium.launch({headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS,args:['--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-dev-shm-usage']});report.browserVersion=browser.version();context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block'});
  const documentUrl=PRIVATE_RECEIVE_ORIGIN+'/__vlampie_private_receive__/'+randomUUID(),scriptUrl=documentUrl+'.js';
  await context.route('**/*',async route=>{const request=route.request(),headers=request.headers(),rawUrl=request.url();if(headers.cookie){report.network.cookieRequests++;return route.abort();}if(!['GET','HEAD'].includes(request.method())){report.network.writeRequests++;return route.abort();}if(rawUrl===documentUrl)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0;background:#000;overflow:hidden}video{display:block;width:1280px;height:720px}</style><script type="module" src="'+scriptUrl+'"></script>'});if(rawUrl===scriptUrl)return route.fulfill(privateReceiveModuleResponse(bundled.outputFiles[0].contents));if(!privateReceiveURLAllowed(rawUrl,config,{method:request.method(),cookie:headers.cookie,authorization:headers.authorization})){report.network.blockedRequests++;return route.abort();}return route.continue();});
  await context.routeWebSocket('**/*',socket=>{if(!privateReceiveURLAllowed(socket.url(),config,{websocket:true})){report.network.blockedRequests++;return socket.close({code:1008,reason:'Scoped receiver only'});}socket.connectToServer();});
  context.on('response',response=>{let url;try{url=new URL(response.url());}catch{return;}if(!url.pathname.startsWith(config.hlsPrefix))return;const kind=url.pathname.endsWith('.m3u8')?'playlist':'segment';if(response.status()>=400){if(report.network.httpErrors.length<100)report.network.httpErrors.push({at:Date.now(),status:response.status(),kind});}else if(kind==='playlist')report.network.hlsPlaylists++;else report.network.hlsSegments++;});
  for(const route of ['webrtc','hls']){report.stage='connect-'+route;await progress();assertLive();const page=await context.newPage();pages.push({route,page});await page.goto(documentUrl);await page.waitForFunction(()=>!!window.miloMediaProbe,null,{timeout:15000});await installDecodeObserver(page);await page.evaluate(({route,viewer,hls})=>route==='hls'?window.miloMediaProbe.connectHls({url:hls.url}):window.miloMediaProbe.connect(viewer),{route,viewer:config.viewer,hls:config.hls});}
  report.executed=true;const takeSample=async page=>page.evaluate(async()=>{const sample=await window.miloMediaProbe.sample(),video=document.querySelector('video'),decode=window.__v5DecodedObservation;return {...sample,videoDimensions:{width:video.videoWidth,height:video.videoHeight},decodedObservation:{frames:decode.frames,lastAt:decode.lastAt,gaps:decode.gaps,events:decode.events},tracks:sample.tracks.map(({localAddress:ignoredLocal,localPort:ignoredPort,remoteAddress:ignoredRemote,remotePort:ignoredRemotePort,...track})=>track)};});
  report.stage='decoder-warmup';await progress();const until=Math.min(config.expiresAt-config.seconds*1000-1000,Date.now()+30000);let ready=false;
  do{assertLive();const samples=await Promise.all(pages.map(async({route,page})=>({route,...await takeSample(page)})));report.readiness=samples;await progress();if(samples.every(s=>s.connected&&s.frames>0&&s.videoDimensions.width===1280&&s.videoDimensions.height===720&&s.audioRmsMax>.0001&&Date.now()-s.lastFrameAt<2000)){ready=true;break;}await delay(250,undefined,{signal:controller.signal});}while(Date.now()<until);
  if(!ready)fail('probe_decoders_not_ready');
  report.stage='recording';await progress();for(const {route,page}of pages){await page.locator('video').screenshot({path:join(config.workDirectory,route+'-start.png')});recorders.push({route,stop:await startRecording(page,join(config.workDirectory,route+'.webm'))});}
  httpTask=followPrivateHls(config,{signal:controller.signal,onSample:sample=>{if(report.hlsHttpSamples.length<MAX_SAMPLE)report.hlsHttpSamples.push(sample);}});
  report.stage='measuring';report.holdStartedAt=new Date().toISOString();await progress();
  while(true){assertLive();for(const {route,page}of pages){const sample=await takeSample(page);report.samples[route].push(sample);if(report.samples[route].length>MAX_SAMPLE)fail('probe_sample_bound');}await progress();if(pages.every(({route})=>{const s=report.samples[route];return s.at(-1).observedAtMs-s[0].observedAtMs>=config.seconds*1000;}))break;await delay(500,undefined,{signal:controller.signal});}
  for(const {route,page}of pages){const data=report.samples[route];report[route]=summarizePrivateDecode(data,{route,clock:config.clock,requiredSeconds:config.seconds,frameGaps:data.at(-1).decodedObservation.gaps});await page.locator('video').screenshot({path:join(config.workDirectory,route+'-end.png')});}
  controller.abort();report.hlsHttp=await httpTask;const actualSegments=report.hlsHttpSamples.filter(s=>s.kind==='hls-http').map(s=>s.segmentSeconds);report.referenceSegmentMatched=actualSegments.length>0&&actualSegments.every(s=>s===config.referenceSegmentSeconds);report.cookiesAbsent=(await context.cookies()).length===0;
  report.playbackPassed=report.webrtc.playbackPassed&&report.hls.playbackPassed&&report.referenceSegmentMatched&&report.hlsHttp.errors===0&&report.hlsHttp.gaps===0&&report.cookiesAbsent&&report.network.blockedRequests===0&&report.network.writeRequests===0&&report.network.cookieRequests===0&&report.network.httpErrors.length===0;
  report.latencyTargetsPassed=report.webrtc.latencyTargetPassed&&report.hls.latencyTargetPassed;
  report.profile30fpsPassed=report.webrtc.profile30fpsMeasured&&report.hls.profile30fpsMeasured;report.stage='complete';
 }catch(error){report.error={code:/^probe_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'probe_runtime_failed',credentialsPrinted:false};report.playbackPassed=false;}
 finally{
  controller.abort();clearTimeout(deadline);signal?.removeEventListener('abort',abort);if(httpTask)report.hlsHttp=await httpTask.catch(()=>({failed:true}));
  report.recordings={};for(const item of recorders)try{report.recordings[item.route]=await item.stop();}catch{report.recordings[item.route]={failed:true};report.playbackPassed=false;}
  report.cleanup.receivers=[];for(const {route,page}of pages)try{await page.evaluate(()=>window.miloMediaProbe?.disconnect());report.cleanup.receivers.push({route,disconnected:true});}catch{report.cleanup.receivers.push({route,disconnected:false});report.playbackPassed=false;}
  await context?.close().catch(()=>{});await browser?.close().catch(()=>{});report.cleanup.browserClosed=!!browser;report.cleanup.publisherTouched=false;await lock.close();await unlink(lockPath).catch(()=>{});report.finishedAt=new Date().toISOString();await progress();
  const sanitized=sanitizePrivateReceiveReport(report,config);await writeFile(join(config.workDirectory,'report.json'),JSON.stringify(sanitized,null,2)+'\n',{mode:0o600,flag:'wx'});
 }
 return sanitizePrivateReceiveReport(report,config);
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const abort=new AbortController();for(const s of ['SIGINT','SIGTERM'])process.once(s,()=>abort.abort());
 try{if(process.argv.length!==3)fail('probe_usage');const raw=JSON.parse(await privateFile(resolve(process.argv[2]))),report=await runPrivateReceiveProbe(raw,{signal:abort.signal});process.stdout.write(JSON.stringify({format:FORMAT,executed:report.executed,playbackPassed:report.playbackPassed,latencyTargetsPassed:report.latencyTargetsPassed,webrtc:report.webrtc,hls:report.hls,error:report.error})+'\n');if(!report.playbackPassed)process.exitCode=1;}
 catch(error){process.stderr.write(JSON.stringify({executed:false,code:/^probe_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'probe_private_configuration',credentialsPrinted:false})+'\n');process.exitCode=1;}
}
