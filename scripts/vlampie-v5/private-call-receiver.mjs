import {readFile,writeFile,mkdir,lstat,realpath,rename,unlink,open} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,dirname,join} from 'node:path';
import {privateBrowserCdpEndpoint} from './private-browser-endpoint.mjs';
import {HARNESS_BROWSER_SIGNAL_OPTIONS} from '../load/browser-runtime.mjs';

const ORIGIN='https://milo-staging.dgwebservices.nl',GAME='e3a59cb6-f6f5-4a92-aad8-24561316915c',ROOM='programme-'+GAME,UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const TRACKS={video:'synthesized-camera',audio:'synthesized-microphone'},FORMAT='vlampie-v5-call-receiver-v1';
const fail=code=>{throw Object.assign(Error(code),{safeCode:code});};
const only=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key));
const validPath=value=>typeof value==='string'&&value.startsWith('/')&&resolve(value)===value&&!value.includes('\0');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const part=value=>{try{return JSON.parse(Buffer.from(value,'base64url').toString('utf8'));}catch{fail('call_receiver_token');}};

/** A server signature is verified by LiveKit itself, never invented locally.
 * These checks additionally reject a broader token before it reaches a browser. */
export function privateCallReceiverConfig(raw,{now=Date.now()}={}){
 if(!only(raw,['format','origin','ready','testOnly','realParticipants','gameId','generation','fixtureMarker','viewerAccountId','expiresAt','workDirectory','metricsFile','viewer'])||raw.format!==FORMAT||raw.origin!==ORIGIN||raw.ready!==true||raw.testOnly!==true||raw.realParticipants!==0||raw.gameId!==GAME||!Number.isSafeInteger(raw.generation)||raw.generation<1||!UUID.test(raw.fixtureMarker||'')||!UUID.test(raw.viewerAccountId||'')||!Number.isSafeInteger(raw.expiresAt)||raw.expiresAt<=now+10000||raw.expiresAt>now+600000||!validPath(raw.workDirectory)||!validPath(raw.metricsFile)||dirname(raw.metricsFile)!==raw.workDirectory)fail('call_receiver_scope');
 const viewer=raw.viewer;if(!only(viewer,['url','token','room','identity','expiresAt','publisherIdentity','programTrackNames'])||viewer.url!==ORIGIN.replace('https:','wss:')||viewer.room!==ROOM||viewer.publisherIdentity!==ROOM||!only(viewer.programTrackNames,['video','audio'])||viewer.programTrackNames.video!==TRACKS.video||viewer.programTrackNames.audio!==TRACKS.audio||typeof viewer.token!=='string'||viewer.token.length>6000||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(viewer.token))fail('call_receiver_credential_scope');
 const [head,payload]=viewer.token.split('.'),header=part(head),claims=part(payload),video=claims.video;
 if(!only(header,['alg','typ'])||header.alg!=='HS256'||header.typ!=='JWT'||!only(claims,['iss','iat','nbf','exp','sub','video'])||typeof claims.iss!=='string'||!claims.iss||!/^viewer-[a-f0-9]{32}$/.test(claims.sub||'')||viewer.identity!==claims.sub||!Number.isSafeInteger(claims.exp)||!Number.isSafeInteger(claims.nbf)||claims.nbf*1000>now+1000||claims.exp*1000<=now+10000||claims.exp*1000>now+125000||raw.expiresAt>claims.exp*1000||!Number.isSafeInteger(viewer.expiresAt)||viewer.expiresAt<raw.expiresAt||viewer.expiresAt>now+125000||!only(video,['room','roomJoin','canSubscribe','canPublish','canPublishData','canPublishSources','canUpdateOwnMetadata'])||video.room!==ROOM||video.roomJoin!==true||video.canSubscribe!==true||video.canPublish!==false||video.canPublishData!==false||video.canUpdateOwnMetadata!==false||!Array.isArray(video.canPublishSources)||video.canPublishSources.length)fail('call_receiver_read_only_grants');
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

/** One extra, ordinary subscribe-only browser on the dev VPS. There is no
 * tunnel, account session, provider API, token renewal, or compositor ACK. */
export async function keepPrivateCallReceiver(raw,{signal}={}){
 const config=privateCallReceiverConfig(raw);await privateDirectory(config.workDirectory);const lockPath=join(config.workDirectory,'receiver.lock'),lock=await open(lockPath,'wx',0o600);let server,browser,context,page;
 const report={version:1,gameId:config.gameId,generation:config.generation,startedAt:Date.now(),publisher:false,ownerSession:false,tokenRenewal:false,compositorAcks:false,physicalOBS:false,realParticipants:0,samples:0,network:{blocked:0,writes:0,cookies:0},cleanup:{}};
 try{
  const [{build},{chromium}]=await Promise.all([import('esbuild'),import('playwright-core').catch(()=>import('@playwright/test'))]);
  const source=fileURLToPath(new URL('./private-call-receiver-browser.mjs',import.meta.url)),bundled=await build({entryPoints:[source],bundle:true,write:false,format:'esm',platform:'browser',target:'chrome156',logLevel:'silent'});
  server=await chromium.launchServer({host:'127.0.0.1',headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0']});browser=await chromium.connect(server.wsEndpoint());context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block'});
  const documentUrl=ORIGIN+'/__vlampie_private_receiver__',scriptUrl=documentUrl+'.js';
  await context.route('**/*',async route=>{const request=route.request(),headers=request.headers(),url=request.url();if(headers.cookie){report.network.cookies++;return route.abort();}if(!['GET','HEAD'].includes(request.method())){report.network.writes++;return route.abort();}if(url===documentUrl)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0;background:#000}main>video:first-child{width:1280px;height:720px}audio,main>video:not(:first-child){display:none}</style><main></main><script type="module" src="'+scriptUrl+'"></script>'});if(url===scriptUrl)return route.fulfill({contentType:'text/javascript',body:bundled.outputFiles[0].contents});if(!privateCallReceiverURLAllowed(url,config,{method:request.method(),cookie:headers.cookie,authorization:headers.authorization})){report.network.blocked++;return route.abort();}return route.continue();});
  await context.routeWebSocket('**/*',socket=>{if(!privateCallReceiverURLAllowed(socket.url(),config,{websocket:true})){report.network.blocked++;return socket.close({code:1008,reason:'Scoped receive only'});}socket.connectToServer();});
  page=await context.newPage();await page.goto(documentUrl);await page.waitForFunction(()=>typeof window.startPrivateCallReceiver==='function',null,{timeout:15000});await page.evaluate(config=>window.startPrivateCallReceiver(config),config);
  const cdpEndpoint=await privateBrowserCdpEndpoint(server);await save(join(config.workDirectory,'browser.json'),{version:1,origin:ORIGIN,gameId:config.gameId,generation:config.generation,expiresAt:config.expiresAt,cdpEndpoint});
  process.stdout.write(JSON.stringify({version:1,started:true,gameId:config.gameId,localReceiver:true,receiveOnly:true,credentialsPrinted:false,expiresAt:config.expiresAt})+'\n');
  while(!signal?.aborted&&Date.now()<config.expiresAt){
   if(!browser.isConnected()||page.isClosed())fail('call_receiver_browser_lost');
   const value=await page.evaluate(async()=>{const receiver=window.privateCallReceiver;if(receiver.getInfo().roomConnected&&!receiver.getInfo().audioPlaying)await receiver.activateAudio().catch(()=>{});return {sample:await window.vlampiePrivateCallProbe.sample(),player:receiver.getInfo()};});
   if(value.sample.role!=='receiver'||value.sample.gameId!==config.gameId)fail('call_receiver_binding');
   await save(config.metricsFile,{version:1,gameId:config.gameId,generation:config.generation,capturedAt:Date.now(),sample:value.sample,player:value.player,source:'external-livekit-receiver',obsHardware:false});report.samples++;report.lastPlayer={phase:value.player.phase,roomConnected:value.player.roomConnected,audioPlaying:value.player.audioPlaying,decodedFrames:value.player.decodedFrames,lastDecodedFrameAt:value.player.lastDecodedFrameAt};await delay(200);
  }
  report.stoppedBecause=signal?.aborted?'operator-stop':'limited-token-expiry';
 }catch(error){report.error={code:/^call_receiver_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'call_receiver_runtime_failed',credentialsPrinted:false};throw Object.assign(Error(report.error.code),{safeCode:report.error.code});}
 finally{
  if(page)await page.evaluate(async()=>{await window.vlampiePrivateCallProbe?.dispose();window.privateCallReceiver?.dispose();}).catch(()=>{});report.cleanup.receiverDisconnected=!!page;report.cleanup.cookiesAbsent=context?(await context.cookies().catch(()=>[])).length===0:true;
  await context?.close().catch(()=>{});await browser?.close().catch(()=>{});await server?.close().catch(()=>{});report.cleanup.ownBrowserClosed=!!server;await unlink(join(config.workDirectory,'browser.json')).catch(()=>{});await unlink(config.metricsFile).catch(()=>{});report.finishedAt=Date.now();await save(join(config.workDirectory,'report.json'),report);await lock.close();await unlink(lockPath).catch(()=>{});
 }
 return report;
}
export async function privateCallReceiverMain(argv,{signal}={}){if(argv.length!==1)fail('call_receiver_usage');return keepPrivateCallReceiver(await privateFile(resolve(argv[0])),{signal});}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{await privateCallReceiverMain(process.argv.slice(2),{signal:abort.signal});}catch(error){process.stderr.write(JSON.stringify({started:false,code:/^call_receiver_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'call_receiver_configuration',credentialsPrinted:false})+'\n');process.exitCode=1;}}
