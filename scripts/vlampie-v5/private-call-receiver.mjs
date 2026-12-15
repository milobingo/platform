import {readFile,writeFile,mkdir,lstat,realpath,rename,unlink,open} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,dirname,join} from 'node:path';
import {privateBrowserCdpEndpoint} from './private-browser-endpoint.mjs';
import {HARNESS_BROWSER_SIGNAL_OPTIONS} from '../load/browser-runtime.mjs';
import {createHash} from 'node:crypto';
import {PRIVATE_FIXTURE_ORIGIN as ORIGIN,privateFixtureBinding,privateFixtureTarget} from './private-fixture-targets.mjs';

const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const TRACKS={video:'synthesized-camera',audio:'synthesized-microphone'},FORMAT='vlampie-v5-call-receiver-v1';
const MAX_RECORDING=20*1024*1024;
const PURPOSES=['call-a','call-b',...'plingo race stack wheel case pusher midnight'.split(' ').map(code=>'result-'+code)];
const fail=code=>{throw Object.assign(Error(code),{safeCode:code});};
const only=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key));
const validPath=value=>typeof value==='string'&&value.startsWith('/')&&resolve(value)===value&&!value.includes('\0');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const part=value=>{try{return JSON.parse(Buffer.from(value,'base64url').toString('utf8'));}catch{fail('call_receiver_token');}};

/** A server signature is verified by LiveKit itself, never invented locally.
 * These checks additionally reject a broader token before it reaches a browser. */
export function privateCallReceiverConfig(raw,{now=Date.now()}={}){
 if(!only(raw,['format','origin','ready','testOnly','realParticipants','gameId','generation','fixtureMarker','viewerAccountId','expiresAt','workDirectory','metricsFile','viewer','purpose'])||raw.format!==FORMAT||raw.origin!==ORIGIN||raw.ready!==true||raw.testOnly!==true||raw.realParticipants!==0||!privateFixtureBinding(raw.gameId,raw.fixtureMarker)||!Number.isSafeInteger(raw.generation)||raw.generation<1||!UUID.test(raw.fixtureMarker||'')||!privateFixtureTarget(raw.gameId)?.accounts.slice(1).some(account=>account.id===raw.viewerAccountId)||!Number.isSafeInteger(raw.expiresAt)||raw.expiresAt<=now+10000||raw.expiresAt>now+110000||!validPath(raw.workDirectory)||!validPath(raw.metricsFile)||dirname(raw.metricsFile)!==raw.workDirectory||raw.purpose!==undefined&&!PURPOSES.includes(raw.purpose))fail('call_receiver_scope');
 const room='programme-'+raw.gameId,viewer=raw.viewer;if(!only(viewer,['url','token','room','identity','expiresAt','publisherIdentity','programTrackNames'])||viewer.url!==ORIGIN.replace('https:','wss:')||viewer.room!==room||viewer.publisherIdentity!==room||!only(viewer.programTrackNames,['video','audio'])||viewer.programTrackNames.video!==TRACKS.video||viewer.programTrackNames.audio!==TRACKS.audio||typeof viewer.token!=='string'||viewer.token.length>6000||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(viewer.token))fail('call_receiver_credential_scope');
 const [head,payload]=viewer.token.split('.'),header=part(head),claims=part(payload),video=claims.video;
 if(!only(header,['alg','typ'])||header.alg!=='HS256'||header.typ!=='JWT'||!only(claims,['iss','iat','nbf','exp','sub','video'])||typeof claims.iss!=='string'||!claims.iss||!/^viewer-[a-f0-9]{32}$/.test(claims.sub||'')||viewer.identity!==claims.sub||!Number.isSafeInteger(claims.exp)||!Number.isSafeInteger(claims.nbf)||claims.nbf*1000>now+1000||claims.exp*1000<=now+10000||claims.exp*1000>now+125000||raw.expiresAt>claims.exp*1000||!Number.isSafeInteger(viewer.expiresAt)||viewer.expiresAt<raw.expiresAt||viewer.expiresAt>now+125000||!only(video,['room','roomJoin','canSubscribe','canPublish','canPublishData','canPublishSources','canUpdateOwnMetadata'])||video.room!==room||video.roomJoin!==true||video.canSubscribe!==true||video.canPublish!==false||video.canPublishData!==false||video.canUpdateOwnMetadata!==false||!Array.isArray(video.canPublishSources)||video.canPublishSources.length)fail('call_receiver_read_only_grants');
 return {...raw,viewerExpiresAt:claims.exp*1000};
}
export function privateCallReceiverURLAllowed(raw,config,{websocket=false,method='GET',cookie,authorization}={}){
 let url;try{url=new URL(raw);}catch{return false;}
 if(cookie||url.username||url.password||url.hash||url.searchParams.get('access_token')!==config.viewer.token)return false;
 if(websocket)return url.origin===ORIGIN.replace('https:','wss:')&&['/rtc','/rtc/v1'].includes(url.pathname);
 return ['GET','HEAD'].includes(method)&&url.origin===ORIGIN&&['/rtc/validate','/rtc/v1/validate'].includes(url.pathname)&&(!authorization||authorization==='Bearer '+config.viewer.token);
}
async function privateFile(path){const st=await lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.uid!==process.getuid()||(st.mode&0o777)!==0o600||st.size>65536||await realpath(path)!==path)fail('call_receiver_private_file');return JSON.parse(await readFile(path,'utf8'));}
async function privateDirectory(path){try{await mkdir(path,{mode:0o700});}catch(error){if(error.code!=='EEXIST')throw error;}const st=await lstat(path);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o777)!==0o700||await realpath(path)!==path)fail('call_receiver_private_directory');}
async function save(path,value){try{await privateFile(path);}catch(error){if(error.code!=='ENOENT')throw error;}const tmp=path+'.'+process.pid+'.tmp';await writeFile(tmp,JSON.stringify(value)+'\n',{mode:0o600,flag:'wx'});await rename(tmp,path);}

export function privateCallRecordingChunkSize(base64,previousBytes){
 if(typeof base64!=='string'||base64.length<4||base64.length>4*1024*1024||base64.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)||!Number.isSafeInteger(previousBytes)||previousBytes<0)fail('call_receiver_recording_chunk');
 const bytes=Buffer.from(base64,'base64');if(previousBytes+bytes.length>MAX_RECORDING)fail('call_receiver_recording_bound');return bytes;
}
async function startRecording(page,path){
 const file=await open(path,'wx',0o600),hash=createHash('sha256');let bytes=0,chain=Promise.resolve(),failure=null;
 await page.exposeBinding('__v5CallReceiverChunk',async({page:from},base64)=>{
  if(from!==page)fail('call_receiver_recording_page');
  const task=chain.then(async()=>{const chunk=privateCallRecordingChunkSize(base64,bytes);await file.writeFile(chunk);bytes+=chunk.length;hash.update(chunk);});chain=task.catch(error=>{failure=error;});return task;
 });
 try{await page.evaluate(()=>{
  const receiver=window.privateCallReceiver,info=receiver.getInfo(),entries=[...receiver.tracks.values()];
  if(!info.roomConnected||!info.audioPlaying||!info.decodedFrames)throw Error('Decoded programme not playing.');
  const source=kind=>entries.find(entry=>entry.track.kind===kind)?.track.mediaStreamTrack;
  if(!source('video')||!source('audio')||source('video').readyState!=='live'||source('audio').readyState!=='live')throw Error('Received programme tracks missing.');
  const mimeType='video/webm;codecs=vp8,opus';if(!MediaRecorder.isTypeSupported(mimeType))throw Error('Received programme encoder missing.');
  const stream=new MediaStream([source('video').clone(),source('audio').clone()]);
  const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:1000000,audioBitsPerSecond:64000}),state=window.__privateCallRecording={stream,recorder,pending:Promise.resolve(),failure:false,startedAt:Date.now()};
  recorder.addEventListener('error',()=>{state.failure=true;});
  recorder.ondataavailable=event=>{if(!event.data.size)return;state.pending=state.pending.then(async()=>{const data=new Uint8Array(await event.data.arrayBuffer());let binary='';for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));await window.__v5CallReceiverChunk(btoa(binary));}).catch(()=>{state.failure=true;if(recorder.state!=='inactive')recorder.stop();});};recorder.start(1000);
 });}catch(error){await file.close();throw error;}
 return async()=>{
  let state;try{state=await page.evaluate(async()=>{const state=window.__privateCallRecording;if(state.recorder.state!=='inactive')await new Promise(resolve=>{state.recorder.addEventListener('stop',resolve,{once:true});state.recorder.stop();});await state.pending;for(const track of state.stream.getTracks())track.stop();return {startedAt:state.startedAt,finishedAt:Date.now(),failed:state.failure};});await chain;await file.sync();}finally{await file.close();}
  if(failure||state.failed)fail('call_receiver_recording_failed');return {...state,path,bytes,sha256:hash.digest('hex'),format:'video/webm;codecs=vp8,opus',source:'Decoded received named programme tracks; separately encoded recording',physicalDevice:false};
 };
}

/** One extra, ordinary subscribe-only browser on the dev VPS. There is no
 * tunnel, account session, provider API, token renewal, or compositor ACK. */
export async function keepPrivateCallReceiver(raw,{signal}={}){
 const config=privateCallReceiverConfig(raw);await privateDirectory(config.workDirectory);const lockPath=join(config.workDirectory,'receiver.lock'),lock=await open(lockPath,'wx',0o600);let server,browser,context,page,stopRecording,step='initial';
 const report={version:1,gameId:config.gameId,generation:config.generation,purpose:config.purpose||'unspecified-receiver',purposeIsOperatorLabel:true,startedAt:Date.now(),publisher:false,ownerSession:false,tokenRenewal:false,compositorAcks:false,physicalOBS:false,realParticipants:0,samples:0,network:{blocked:0,writes:0,cookies:0},cleanup:{}};
 try{
  step='load-browser-dependencies';const [{build},{chromium}]=await Promise.all([import('esbuild'),import('playwright-core').catch(()=>import('@playwright/test'))]);
  const source=fileURLToPath(new URL('./private-call-receiver-browser.mjs',import.meta.url)),bundled=await build({entryPoints:[source],bundle:true,write:false,format:'esm',platform:'browser',target:'chrome156',logLevel:'silent'});
  step='launch-browser';server=await chromium.launchServer({host:'127.0.0.1',headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0']});browser=await chromium.connect(server.wsEndpoint());context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block'});
  const documentUrl=ORIGIN+'/__vlampie_private_receiver__',scriptUrl=documentUrl+'.js';
  await context.route('**/*',async route=>{const request=route.request(),headers=request.headers(),url=request.url();if(headers.cookie){report.network.cookies++;return route.abort();}if(!['GET','HEAD'].includes(request.method())){report.network.writes++;return route.abort();}if(url===documentUrl)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0;background:#000}main>video:first-child{width:1280px;height:720px}audio,main>video:not(:first-child){display:none}</style><main></main><script type="module" src="'+scriptUrl+'"></script>'});if(url===scriptUrl)return route.fulfill({contentType:'text/javascript',body:Buffer.from(bundled.outputFiles[0].contents)});if(!privateCallReceiverURLAllowed(url,config,{method:request.method(),cookie:headers.cookie,authorization:headers.authorization})){report.network.blocked++;return route.abort();}return route.continue();});
  await context.routeWebSocket('**/*',socket=>{if(!privateCallReceiverURLAllowed(socket.url(),config,{websocket:true})){report.network.blocked++;return socket.close({code:1008,reason:'Scoped receive only'});}socket.connectToServer();});
  step='open-receiver-document';page=await context.newPage();await page.goto(documentUrl);step='load-receiver-module';await page.waitForFunction(()=>typeof window.startPrivateCallReceiver==='function',null,{timeout:15000});step='mount-normal-player';await page.evaluate(config=>window.startPrivateCallReceiver(config),config);
  step='resolve-own-browser-endpoint';const cdpEndpoint=await privateBrowserCdpEndpoint(server);await save(join(config.workDirectory,'browser.json'),{version:1,origin:ORIGIN,gameId:config.gameId,generation:config.generation,expiresAt:config.expiresAt,cdpEndpoint});
  process.stdout.write(JSON.stringify({version:1,started:true,gameId:config.gameId,localReceiver:true,receiveOnly:true,credentialsPrinted:false,expiresAt:config.expiresAt})+'\n');
  step='measure-received-tracks';while(!signal?.aborted&&Date.now()<config.expiresAt){
   if(!browser.isConnected()||page.isClosed())fail('call_receiver_browser_lost');
   const value=await page.evaluate(async()=>{const receiver=window.privateCallReceiver;if(receiver.getInfo().roomConnected&&!receiver.getInfo().audioPlaying)await receiver.activateAudio().catch(()=>{});return {sample:await window.vlampiePrivateCallProbe.sample(),player:receiver.getInfo()};});
   if(value.sample.role!=='receiver'||value.sample.gameId!==config.gameId)fail('call_receiver_binding');
   await save(config.metricsFile,{version:1,gameId:config.gameId,generation:config.generation,capturedAt:Date.now(),sample:value.sample,player:value.player,source:'external-livekit-receiver',obsHardware:false});report.samples++;report.lastPlayer={phase:value.player.phase,roomConnected:value.player.roomConnected,audioPlaying:value.player.audioPlaying,decodedFrames:value.player.decodedFrames,lastDecodedFrameAt:value.player.lastDecodedFrameAt};
   if(!stopRecording&&value.player.roomConnected&&value.player.audioPlaying&&value.player.decodedFrames>0)stopRecording=await startRecording(page,join(config.workDirectory,'received-programme-'+report.startedAt+'.webm'));
   await delay(200);
  }
  report.stoppedBecause=signal?.aborted?'operator-stop':'limited-token-expiry';
 }catch(error){report.failureStep=step;report.failureClass=error?.name==='TimeoutError'?'timeout':'runtime';report.error={code:/^call_receiver_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'call_receiver_runtime_failed',credentialsPrinted:false};throw Object.assign(Error(report.error.code),{safeCode:report.error.code});}
 finally{
  if(stopRecording)try{report.recording=await stopRecording();}catch{report.recording={failed:true,source:'received-programme',physicalDevice:false};}else report.recording={started:false,reason:'named-tracks-not-decoded'};
  if(page)await page.evaluate(async()=>{await window.vlampiePrivateCallProbe?.dispose();window.privateCallReceiver?.dispose();}).catch(()=>{});report.cleanup.receiverDisconnected=!!page;report.cleanup.cookiesAbsent=context?(await context.cookies().catch(()=>[])).length===0:true;
  await context?.close().catch(()=>{});await browser?.close().catch(()=>{});await server?.close().catch(()=>{});report.cleanup.ownBrowserClosed=!!server;await unlink(join(config.workDirectory,'browser.json')).catch(()=>{});await unlink(config.metricsFile).catch(()=>{});report.finishedAt=Date.now();await save(join(config.workDirectory,'report.json'),report);await lock.close();await unlink(lockPath).catch(()=>{});
 }
 return report;
}
export async function privateCallReceiverMain(argv,{signal}={}){if(argv.length!==1)fail('call_receiver_usage');return keepPrivateCallReceiver(await privateFile(resolve(argv[0])),{signal});}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{await privateCallReceiverMain(process.argv.slice(2),{signal:abort.signal});}catch(error){process.stderr.write(JSON.stringify({started:false,code:/^call_receiver_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'call_receiver_configuration',credentialsPrinted:false})+'\n');process.exitCode=1;}}
