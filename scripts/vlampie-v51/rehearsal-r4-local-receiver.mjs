/** Exact R4 variant, prepared offline. Original R2 implementation remains unchanged. */
import {v51R4RuntimeScope} from './rehearsal-r4-binding.mjs';
import {open,lstat,realpath,mkdir,rename,unlink,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {lookup} from 'node:dns/promises';
import {privateFixtureTarget,PRIVATE_FIXTURE_ORIGIN} from '../vlampie-v5/private-fixture-targets.mjs';
import {V51_REHEARSAL_TARGETS} from '../../server/vlampie-v51-policy.js';
import {privateBrowserCdpEndpoint} from '../vlampie-v5/private-browser-endpoint.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
import {startRehearsalRecording} from './rehearsal-receiver.mjs';
import {runV51RehearsalSoak} from './rehearsal-soak.mjs';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export const V51_RECEIVER_BROWSER_SIGNALS=Object.freeze({handleSIGINT:false,handleSIGTERM:false,handleSIGHUP:false});
export function localV51ReceiverConfig(raw,{now=Date.now()}={}){
 check(v51R4RuntimeScope(raw,{now}),'v51_r4_scope_not_pinned');const target=privateFixtureTarget(raw?.gameId);check(raw?.version===1&&raw.origin===PRIVATE_FIXTURE_ORIGIN&&Object.hasOwn(V51_REHEARSAL_TARGETS,raw.gameId||'')&&target&&raw.marker===target.marker&&Number.isSafeInteger(raw.generation)&&raw.generation>0&&Number.isSafeInteger(raw.expiresAt)&&raw.expiresAt>now+30000&&raw.expiresAt<=now+4*3600000&&Number.isInteger(raw.seconds)&&raw.seconds>=7200&&raw.seconds<=4*3600&&raw.expiresAt>now+(raw.seconds+20)*1000,'v51_receiver_config');
 check(raw.continueAfterSoak===undefined||typeof raw.continueAfterSoak==='boolean','v51_receiver_config');for(const key of ['viewerSessionFile','workDirectory'])check(typeof raw[key]==='string'&&raw[key].startsWith('/')&&resolve(raw[key])===raw[key],'v51_receiver_path');return raw;
}
export function localV51ViewerSession(raw,config,{now=Date.now()}={}){
 check(raw?.origin===config.origin&&raw.gameId===config.gameId&&raw.url==='wss://milo-staging.dgwebservices.nl'&&raw.room==='programme-'+config.gameId&&raw.publisherIdentity===raw.room&&raw.programTrackNames?.video==='synthesized-camera'&&raw.programTrackNames?.audio==='synthesized-microphone'&&typeof raw.token==='string'&&raw.token.length<6000,'v51_viewer_session');
 let claims,header;try{const parts=raw.token.split('.');check(parts.length===3&&/^[A-Za-z0-9_-]{43}$/.test(parts[2]),'v51_viewer_token');header=JSON.parse(Buffer.from(parts[0],'base64url'));claims=JSON.parse(Buffer.from(parts[1],'base64url'));}catch{check(false,'v51_viewer_token');}
 const video=claims.video;check(header.alg==='HS256'&&header.typ==='JWT'&&/^viewer-[a-f0-9]{32}$/.test(claims.sub||'')&&video?.room===raw.room&&video.roomJoin===true&&video.canSubscribe===true&&video.canPublish===false&&video.canPublishData===false&&video.canUpdateOwnMetadata===false&&Array.isArray(video.canPublishSources)&&video.canPublishSources.length===0&&Number.isSafeInteger(claims.exp)&&claims.exp*1000>now+10000&&claims.exp*1000<=now+125000&&Number.isSafeInteger(claims.nbf)&&claims.nbf*1000<=now+1000,'v51_viewer_grants');
 check(!Object.keys(video).some(key=>!['room','roomJoin','canSubscribe','canPublish','canPublishData','canUpdateOwnMetadata','canPublishSources'].includes(key)),'v51_viewer_grants');
 check(!Object.keys(claims).some(key=>!['iss','iat','nbf','exp','sub','video'].includes(key)),'v51_viewer_grants');
 return {url:raw.url,token:raw.token,room:raw.room,publisherIdentity:raw.publisherIdentity,programTrackNames:raw.programTrackNames,expiresAt:claims.exp*1000};
}
async function privateJson(path){const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const st=await file.stat();check(st.isFile()&&st.nlink===1&&st.uid===process.getuid()&&!(st.mode&0o077)&&st.size<=262144,'v51_receiver_private_file');return JSON.parse(await file.readFile('utf8'));}finally{await file.close();}}
async function save(path,value){const temporary=path+'.'+randomUUID()+'.tmp',file=await open(temporary,constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW|constants.O_WRONLY,0o600);try{await file.writeFile(JSON.stringify(value)+'\n');await file.sync();}finally{await file.close();}try{await rename(temporary,path);}finally{await unlink(temporary).catch(()=>{});}}
export function v51ReceiverNetworkAllowed(raw,{config,token,websocket=false}={}){let url;try{url=new URL(raw);}catch{return false;}if(url.username||url.password||url.hash)return false;if(websocket)return url.origin===config.origin.replace('https:','wss:')&&['/rtc','/rtc/v1'].includes(url.pathname)&&url.searchParams.get('access_token')===token;return url.origin===config.origin&&['/rtc/validate','/rtc/v1/validate'].includes(url.pathname)&&url.searchParams.get('access_token')===token;}
// Rejoining may retain the publication SID while replacing the actual decoded
// MediaStreamTrack. A recorder owns clones of those actual tracks, so such a
// replacement requires a new recording chapter even with an unchanged SID.
export function v51ReceivedTrackSignature(tracks){return tracks.map(track=>track.kind+':'+track.sid+':'+track.mediaTrackId).sort().join(',');}
export function v51ReceivedPairReady(value,{now=Date.now()}={}){const tracks=value?.tracks,video=tracks?.find(track=>track.kind==='video');return value?.connected===true&&value.width===1280&&value.height===720&&value.paused===false&&value.audioContextState==='running'&&Number.isSafeInteger(value.lastFrameAt)&&value.lastFrameAt>now-1500&&value.lastFrameAt<=now+500&&tracks?.length===2&&['video','audio'].every(kind=>tracks.filter(track=>track.kind===kind&&track.readyState==='live'&&track.playing===true).length===1)&&Number.isSafeInteger(video.attachedAt)&&value.lastFrameAt>=video.attachedAt;}

/** Independent local external WebRTC receiver. Creates only its own context,
 * subscribe connection, recordings and observations. Never calls an app API. */
export async function runV51LocalReceiver(raw,{signal}={}){
 const config=localV51ReceiverConfig(raw),parent=await lstat(dirname(config.workDirectory));check(parent.isDirectory()&&parent.uid===process.getuid()&&!(parent.mode&0o077)&&await realpath(dirname(config.workDirectory))===dirname(config.workDirectory),'v51_receiver_directory');await mkdir(config.workDirectory,{mode:0o700});
 const work=config.workDirectory,report={version:1,pid:process.pid,gameId:config.gameId,generation:config.generation,startedAt:Date.now(),stage:'preflight',status:'niet uitgevoerd',receiveOnly:true,publication:false,realParticipants:0,cookies:0,network:{blocked:0,writes:0,externalHosts:0},recordings:[],samples:[],failures:[],physicalOBS:false,physicalCast:false,physicalAirPlay:false};let server,browser,context,page,recorder,activeToken=null,stopped=false;
 const assertLive=()=>check(!signal?.aborted&&Date.now()<config.expiresAt,'v51_receiver_expired_or_stopped');
 const abortBrowser=()=>{if(!recorder)void context?.close().catch(()=>{});};signal?.addEventListener('abort',abortBrowser,{once:true});const expiryTimer=setTimeout(abortBrowser,Math.max(1,config.expiresAt-Date.now()));
 const snapshot=()=>save(join(work,'progress.json'),{version:1,pid:process.pid,gameId:config.gameId,generation:config.generation,startedAt:report.startedAt,at:Date.now(),stage:report.stage,status:report.status,lastSample:report.samples.at(-1)||null,activeRecording:recorder?{id:recorder.id,file:recorder.file,startedAt:recorder.start.startedAt}:null,recordings:report.recordings.map(({file,sha256,bytes,seconds})=>({file,sha256,bytes,seconds})),failures:report.failures.length,failureEvents:report.failures.slice(-32).map(({at,code,oldRecording})=>({at,code,...(oldRecording?{oldRecording}:{})})),credentialsPrinted:false});
 try{
  const addresses=await lookup('milo-staging.dgwebservices.nl',{all:true});check(addresses.length>0&&addresses.every(address=>['128.140.93.95','2a01:4f8:c015:60a6::1'].includes(address.address)),'v51_receiver_dns_pin');report.dns=addresses.map(address=>address.address);
  report.stage='bundle';const {build}=await import('esbuild'),{chromium}=await import('@playwright/test'),entry=fileURLToPath(new URL('./rehearsal-local-receiver-browser.mjs',import.meta.url)),bundle=await build({entryPoints:[entry],bundle:true,format:'iife',globalName:'V51Receiver',target:'es2022',write:false,logLevel:'silent'});report.browserModuleSha256=createHash('sha256').update(bundle.outputFiles[0].contents).digest('hex');
  // The runner owns termination: MediaRecorder must flush before Chromium is
  // closed. Playwright's default process-signal handlers otherwise race this
  // runner's SIGTERM handler and can destroy the final in-browser journal.
  server=await chromium.launchServer({host:'127.0.0.1',headless:true,...V51_RECEIVER_BROWSER_SIGNALS,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0']});browser=await chromium.connect(server.wsEndpoint());report.browserVersion=browser.version();context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block'});context.setDefaultTimeout(15000);context.setDefaultNavigationTimeout(15000);
  const doc=config.origin+'/__vlampie_v51_receive__/'+randomUUID(),tokenPath=new URL(doc).pathname+'/viewer',script=doc+'/script.js';
  await context.route('**/*',async route=>{
   const request=route.request(),headers=request.headers(),url=request.url();if(headers.cookie){report.cookies++;return route.abort();}if(!['GET','HEAD'].includes(request.method())){report.network.writes++;return route.abort();}
   if(url===doc)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0;background:#000;overflow:hidden}video{display:block;width:1280px;height:720px}</style><script src="'+script+'"></script>'});
   if(url===script)return route.fulfill({contentType:'text/javascript',body:Buffer.from(bundle.outputFiles[0].contents)});
   if(url===config.origin+tokenPath){try{const viewer=localV51ViewerSession(await privateJson(config.viewerSessionFile),config);activeToken=viewer.token;return route.fulfill({contentType:'application/json',headers:{'Cache-Control':'no-store'},body:JSON.stringify(viewer)});}catch{return route.fulfill({status:503,body:'Private viewer credential unavailable'});}}
   if(!v51ReceiverNetworkAllowed(url,{config,token:activeToken})){report.network.blocked++;if(new URL(url).origin!==config.origin)report.network.externalHosts++;return route.abort();}return route.continue();
  });
  await context.routeWebSocket('**/*',socket=>{if(!v51ReceiverNetworkAllowed(socket.url(),{config,token:activeToken,websocket:true})){report.network.blocked++;return socket.close({code:1008,reason:'Scoped receiver only'});}socket.connectToServer();});
  report.stage='browser-join';page=await context.newPage();await page.goto(doc,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.V51Receiver);await page.evaluate(()=>window.V51Receiver.installV51LocalReceiver());await page.evaluate(value=>window.vlampieV51LocalReceiver.start(value),{gameId:config.gameId,expiresAt:config.expiresAt,tokenPath});
  await save(join(work,'browser.json'),{version:1,origin:config.origin,gameId:config.gameId,generation:config.generation,startedAt:Date.now(),expiresAt:config.expiresAt,cdpEndpoint:await privateBrowserCdpEndpoint(server)});
  report.stage='actual-av-readiness';report.status='verbinden';await snapshot();process.stdout.write(JSON.stringify({version:1,pid:process.pid,gameId:config.gameId,generation:config.generation,ready:false,stage:report.stage,receiveOnly:true,credentialsPrinted:false})+'\n');const readyUntil=Math.min(config.expiresAt-(config.seconds+20)*1000,Date.now()+180000);let received;
  do{assertLive();received=await page.evaluate(()=>window.vlampieV51LocalReceiver.sample());report.readiness=received;if(received.connected&&received.width===1280&&received.height===720&&received.frames>0&&Date.now()-received.lastFrameAt<1500&&received.audioRmsMax>.0001&&received.tracks.some(track=>track.kind==='audio'&&track.playing))break;await save(join(work,'readiness.json'),{version:1,gameId:config.gameId,at:Date.now(),sample:received});await sleep(250);}while(Date.now()<readyUntil);
  check(received?.connected&&received.width===1280&&received.height===720&&received.audioRmsMax>.0001,'v51_receiver_actual_av_not_ready');
  await page.locator('video').screenshot({path:join(work,'received-start.png')});recorder=await startRehearsalRecording(page,{file:join(work,'received-programme-'+Date.now()+'.webm'),expiresAt:config.expiresAt});report.stage='recording-and-soak';report.status='opnemen';report.recordingStartedAt=Date.now();await snapshot();
  process.stdout.write(JSON.stringify({version:1,gameId:config.gameId,generation:config.generation,ready:true,recordingStartedAt:report.recordingStartedAt,independentReceivedAV:true,credentialsPrinted:false})+'\n');
  let cumulativeFrames=0,lastTrackSignature=v51ReceivedTrackSignature(received.tracks),lastSource=null;
  const measured=async()=>{
   assertLive();received=await page.evaluate(()=>window.vlampieV51LocalReceiver.sample());let current=await recorder.sample();const signature=v51ReceivedTrackSignature(received.tracks);
   if(signature!==lastTrackSignature&&v51ReceivedPairReady(received)){
    report.failures.push({at:Date.now(),code:'received-track-replacement',oldRecording:recorder.file});const finished=await recorder.stop();cumulativeFrames+=finished.summary.displayedFrames;await save(join(work,'recording-'+report.recordings.length+'.json'),finished);report.recordings.push(finished);recorder=await startRehearsalRecording(page,{file:join(work,'received-programme-'+Date.now()+'.webm'),expiresAt:config.expiresAt});lastTrackSignature=signature;current=await recorder.sample();
   }
   const sample={...current,frames:cumulativeFrames+(current?.frames||0),at:Date.now(),lastFrameAt:received.lastFrameAt,width:received.width,height:received.height,paused:received.paused,audioContextState:received.audioContextState,audioRmsLatest:received.audioRmsLatest,error:received.error||current?.error||(current?.recordingActive!==true?'received-recording-not-current':null)};report.samples.push({at:sample.at,frames:sample.frames,uniqueSourceFrames:sample.uniqueSourceFrames,source:sample.source,audioRms:sample.audioRmsLatest,lastFrameAt:sample.lastFrameAt,stats:received.stats,recordingId:current?.id||null,recordingActive:current?.recordingActive===true,matchingCurrentTracks:current?.matchingCurrentTracks===true,reconnects:received.reconnects,disconnects:received.disconnects,heapUsedBytes:sample.heapUsedBytes});
   if(sample.source&&sample.source!==lastSource){lastSource=sample.source;await page.locator('video').screenshot({path:join(work,'received-source-'+sample.source+'-'+Date.now()+'.png')});}
   await snapshot();return sample;
  };
  report.soak=await runV51RehearsalSoak({gameId:config.gameId,generation:config.generation,seconds:config.seconds,expiresAt:config.expiresAt,sample:measured,save:value=>save(join(work,'soak-progress.json'),value),signal,onProgress:value=>{if(Math.floor(value.elapsedSeconds)%30===0)process.stdout.write(JSON.stringify({...value,receiveOnly:true})+'\n');}});
  report.status=report.soak.status;await snapshot();
  if(config.continueAfterSoak){
   // A four-round show can exceed the required one-hour soak. Keep the same
   // actual recording running after that completed measurement, until an
   // explicit stop or shortly before the immutable grant expires.
   report.stage='recording-after-soak';process.stdout.write(JSON.stringify({version:1,gameId:config.gameId,generation:config.generation,soakComplete:true,soakStatus:report.soak.status,observedSeconds:report.soak.observedSeconds,recordingContinues:true,credentialsPrinted:false})+'\n');
   while(!signal?.aborted&&Date.now()<config.expiresAt-5000){await measured();await sleep(Math.min(1000,Math.max(1,config.expiresAt-5000-Date.now())));}
  }
 }catch(error){report.status='mislukt';report.failures.push({at:Date.now(),stage:report.stage,code:/^v51_[a-z0-9_]+$/.test(error.safeCode||'')?error.safeCode:'v51_receiver_run_failed'});}
 finally{
  if(recorder)try{const finished=await recorder.stop();await save(join(work,'recording-'+report.recordings.length+'.json'),finished);report.recordings.push(finished);}catch{report.failures.push({at:Date.now(),code:'recording-finalization-failed'});report.status='mislukt';}
  clearTimeout(expiryTimer);signal?.removeEventListener('abort',abortBrowser);try{await page?.evaluate(()=>window.vlampieV51LocalReceiver?.stop());stopped=true;}catch{}await context?.close().catch(()=>{});await browser?.close().catch(()=>{});await server?.close().catch(()=>{});report.finishedAt=Date.now();report.cleanup={ownBrowserClosed:!!server,ownReceiverStopped:stopped,publisherTouched:false,providerCalls:0,appApiCalls:0};await unlink(join(work,'browser.json')).catch(()=>{});await save(join(work,'report.json'),report);await snapshot();
 }
 return report;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{check(process.argv.length===3,'v51_receiver_usage');const config=await privateJson(resolve(process.argv[2])),report=await runV51LocalReceiver(config,{signal:abort.signal});process.stdout.write(JSON.stringify({version:1,status:report.status,gameId:report.gameId,recordings:report.recordings.length,failures:report.failures,cleanup:report.cleanup,credentialsPrinted:false})+'\n');if(report.status!=='geslaagd')process.exitCode=1;}catch(error){process.stderr.write(JSON.stringify({version:1,status:'mislukt',code:/^v51_[a-z0-9_]+$/.test(error.safeCode||'')?error.safeCode:'v51_receiver_config_failed',credentialsPrinted:false})+'\n');process.exitCode=1;}}
