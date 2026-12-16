/** R4 source-only variant of rehearsal-telemetry.mjs; original SHA256 aace839a095f89b1d139c1bca485f043058f012eb8d44308a7231cc2125751ef. No R2 runtime bytes are changed. */
import {v51R4RuntimeScope as v51FullRuntimeScope} from './rehearsal-r4-binding.mjs';
/** Temporary, receive-only V51 telemetry on the ALREADY provisioned RunPod
 * proxy19123. Never exports CDP, cookies, credentials, snapshots or control RPC.
 * It expires at the existing fixture deadline and never extends that deadline. */
import {createServer} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {sampleNativeObservation,nativeObservationConfig} from './video-native-observation-r4.mjs';
import {installV51PresenterOutputObserver} from './rehearsal-r4-presenter-stimulus.mjs';
import {loopbackCdpEndpoint} from '../vlampie-v5/private-browser-endpoint.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const ORIGIN='https://milo-staging.dgwebservices.nl',PROXY='https://4gfnut4nr5l0xr-19123.proxy.runpod.net';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,HASH=/^[a-f0-9]{64}$/,MAX_BYTES=65536;
const path=value=>typeof value==='string'&&value.startsWith('/')&&resolve(value)===value&&!value.includes('\0');
export function v51TelemetryConfig(c,{now=Date.now(),server=false}={}){
 check(c?.version===1&&v51FullRuntimeScope(c,{now})&&c.origin===ORIGIN&&c.expiresAt>now&&c.proxyOrigin===PROXY&&HASH.test(c.secret||''),'v51_telemetry_scope');
 if(server)check(path(c.nativeConfigFile)&&path(c.outputBrowserFile),'v51_telemetry_private_paths');return c;
}
const integer=value=>Number.isSafeInteger(value)&&value>=0,finite=value=>Number.isFinite(value)&&Math.abs(value)<=1e15,bool=value=>typeof value==='boolean',uuid=value=>UUID.test(value||''),hash=value=>HASH.test(value||''),tag=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{0,80}$/.test(value),nullableUuid=value=>value===null||uuid(value);
function pick(value,schema){const out={};for(const [key,validator]of Object.entries(schema))if(Object.hasOwn(value||{},key)){check(validator(value[key]),'v51_telemetry_field');out[key]=value[key];}return out;}
/** A second explicit allowlist after the native sampler: never raw actor,
 * render projection, account metadata, token, hidden number or winning name. */
export function v51NativeTelemetry(raw,c,{now=Date.now()}={}){
 check(raw?.version===1&&raw.gameId===c.gameId&&raw.generation===c.generation&&integer(raw.at)&&raw.at>now-1500&&raw.at<=now+500&&raw.audioOwner==='existing-output'&&raw.programmeReceived===false&&raw.localAudio===false,'v51_telemetry_native');
 const value=pick(raw,{version:v=>v===1,gameId:uuid,engineId:uuid,generation:integer,epoch:uuid,at:integer,nativeObservedAt:integer,nativeBuildSha256:hash,receiptSequence:integer,captureId:uuid,sourceSequence:integer,sourceCapturedAt:integer,programmeReceived:v=>v===false,audioOwner:v=>v==='existing-output',localAudio:v=>v===false});
 value.appliedVersion=pick(raw.appliedVersion,{game:integer,studio:integer});
 check(typeof raw.resultState?.loaded==='boolean','v51_telemetry_result');
 value.resultState=pick(raw.resultState,{loaded:bool,visible:bool,released:bool,frame:v=>integer(v)||raw.resultState.loaded===false&&v===-1,frameCount:integer,positionMs:finite,finalFrameApplied:bool,externalClockBound:bool,externalClockFresh:bool,visibleMeshes:integer,objectCount:integer,localAudio:v=>v===false});
 // Native idle/cleared geometry really reports Frame=-1 and empty FString IDs.
 // It is still a valid camera/mouth observation, never a loaded result proof.
 if(raw.resultState.loaded)Object.assign(value.resultState,pick(raw.resultState,{gameCode:v=>['plingo','race','stack','wheel','case','pusher','midnight'].includes(v),presentationId:uuid,resultId:uuid,geometrySha256:hash,preparationHash:hash}));
 value.presenterVisualState=pick(raw.presenterVisualState,{actorBound:bool,appliedComponents:integer,jawMinimum:finite,jawMaximum:finite,mouthApplied:v=>finite(v)&&v>=0&&v<=1,speakingApplied:bool,audioEnvelopeAgeMs:finite,displayConfirmed:v=>v===false,audioOwner:v=>v==='existing-output',neutralReason:tag});
 value.callVisualState=pick(raw.callVisualState,{magicId:v=>v===''||nullableUuid(v),status:tag,choice:v=>v===''||v===null||['stars','bubbles'].includes(v),effectApplications:integer,visibleBubbleComponents:integer,nativeStars:bool,nativeBubbles:bool,guestDoor:bool,guestActor:bool,localAudio:v=>v===false});
 value.projection=pick(raw.projection,{hold:v=>v===null||['cancelled','ended','call','bingo-window','result','minigame','pause'].includes(v),callId:nullableUuid});value.projection.audio=pick(raw.projection?.audio,{owner:v=>v==='existing-output',speaking:bool,mouth:v=>finite(v)&&v>=0&&v<=1});return value;
}
export function v51OutputTelemetry(raw,c,{now=Date.now()}={}){
 check(raw?.version===1&&raw.gameId===c.gameId&&raw.generation===c.generation&&integer(raw.at)&&raw.at>now-1500&&raw.at<=now+500&&raw.actualOutputStage===true&&integer(raw.sequence),'v51_telemetry_output');
 const value=pick(raw,{version:v=>v===1,gameId:uuid,generation:integer,at:integer,callId:nullableUuid,speakerId:v=>['vlampie','milo',null].includes(v),voiceLevel:v=>finite(v)&&v>=0&&v<=1,playing:bool,actualOutputStage:v=>v===true,sequence:integer});
 const events=Array.isArray(raw.events)?raw.events.slice(-32):[];value.events=events.map(e=>{check(e.callId===value.callId&&uuid(e.callId)&&integer(e.sequence)&&e.sequence<=value.sequence&&integer(e.at)&&e.at<=now+500&&typeof e.delta==='string'&&e.delta.length<=2000&&finite(e.start_ms)&&finite(e.end_ms)&&e.start_ms>=0&&e.end_ms>=e.start_ms,'v51_telemetry_input');return pick(e,{sequence:integer,at:integer,callId:uuid,delta:v=>typeof v==='string'&&v.length<=2000,start_ms:finite,end_ms:finite,event_id:v=>typeof v==='string'&&v.length<=160});});
 // Bound the text too, while retaining complete actual deltas; no fabricated or
 // truncated transcript is ever treated as a measured spoken choice.
 while(Buffer.byteLength(JSON.stringify(value))>36000&&value.events.length)value.events.shift();return value;
}
export function createV51TelemetryHandler(c,{observeNative,observeOutput,now=Date.now}={}){
 v51TelemetryConfig(c,{now:now()});const expected=Buffer.from('Bearer '+c.secret);let lastNative=null,lastOutput=null,busy=false,windowAt=now(),requests=0;
 return async function handler(req,res){
  const end=(status,body)=>{const bytes=Buffer.from(JSON.stringify(body));res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store, private','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Content-Length':bytes.length,'Connection':'close'});res.end(bytes);};
  if(now()>=c.expiresAt)return end(410,{error:'expired'});
  const auth=req.headers.authorization;const supplied=typeof auth==='string'&&auth.length<=128?Buffer.from(auth):Buffer.alloc(0);if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return end(401,{error:'not_authorized'});
  if(req.method!=='GET'||req.url!=='/observations'||req.headers.origin||req.headers.cookie||req.headers['content-length']&&req.headers['content-length']!=='0'||req.headers['transfer-encoding'])return end(404,{error:'not_available'});
  if(now()-windowAt>=1000){windowAt=now();requests=0;}if(++requests>20||busy)return end(429,{error:'busy'});busy=true;
  try{
   await Promise.all([Promise.resolve().then(observeNative).then(raw=>{lastNative=v51NativeTelemetry(raw,c,{now:now()});}).catch(()=>{}),Promise.resolve().then(observeOutput).then(raw=>{lastOutput=v51OutputTelemetry(raw,c,{now:now()});}).catch(()=>{})]);
   if(now()>=c.expiresAt)return end(410,{error:'expired'});const body={version:1,gameId:c.gameId,generation:c.generation,expiresAt:c.expiresAt,at:now(),native:lastNative&&now()-lastNative.at<1500?lastNative:null,output:lastOutput&&now()-lastOutput.at<1500?lastOutput:null,apiWrites:0,providerRequests:0,controlAvailable:false};
   if(Buffer.byteLength(JSON.stringify(body))>MAX_BYTES)return end(503,{error:'unconfirmed'});return end(200,body);
  }catch{return end(503,{error:'unconfirmed'});}finally{busy=false;}
 };
}
async function privateJson(file){check(path(file),'v51_telemetry_private_path');const input=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);try{const st=await input.stat();check(st.isFile()&&st.uid===process.getuid()&&st.nlink===1&&!(st.mode&0o077)&&st.size>2&&st.size<=65536,'v51_telemetry_private_file');return JSON.parse(await input.readFile('utf8'));}finally{await input.close();}}
export async function runV51TelemetryServer(raw,{signal}={}){
 const c=v51TelemetryConfig(raw,{server:true}),native=nativeObservationConfig(await privateJson(c.nativeConfigFile));check(native.gameId===c.gameId&&native.marker===c.marker&&native.generation===c.generation&&native.expiresAt===c.expiresAt&&native.followEpoch===true,'v51_telemetry_native_scope');
 const meta=await privateJson(c.outputBrowserFile);check(meta.gameId===c.gameId&&meta.generation===c.generation&&meta.expiresAt===c.expiresAt,'v51_telemetry_browser_scope');const {chromium}=await import('playwright-core').catch(()=>import('@playwright/test'));let browser,server,timer,outputPage,observerId;
 try{
  browser=await chromium.connectOverCDP(loopbackCdpEndpoint(meta.cdpEndpoint));const pages=browser.contexts().flatMap(context=>context.pages()).filter(page=>{const u=new URL(page.url());return u.origin===c.origin&&u.pathname==='/uitzending'&&u.searchParams.get('show')===c.gameId;});check(pages.length===1,'v51_telemetry_existing_output');const page=outputPage=pages[0];observerId=(await page.evaluate(installV51PresenterOutputObserver,{gameId:c.gameId,marker:c.marker,generation:c.generation})).instanceId;check(uuid(observerId),'v51_telemetry_observer_instance');
  const handler=createV51TelemetryHandler(c,{observeNative:()=>sampleNativeObservation(native),observeOutput:()=>page.evaluate(()=>{const observer=window.vlampieV51PresenterOutput,out=observer.read();return {...out,events:out.callId?observer.inputSince({callId:out.callId,afterSeq:-1}).events:[]};})});
  server=createServer({maxHeaderSize:4096,requestTimeout:3000,headersTimeout:3000},(req,res)=>{void handler(req,res);});server.maxConnections=8;server.keepAliveTimeout=1;await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(19123,'0.0.0.0',resolve);});
  await new Promise(resolve=>{const stop=()=>{server.closeAllConnections();server.close(()=>resolve());};timer=setTimeout(stop,Math.max(1,c.expiresAt-Date.now()));signal?.addEventListener('abort',stop,{once:true});if(signal?.aborted)stop();});
 }finally{clearTimeout(timer);server?.closeAllConnections();server?.close();if(observerId)await outputPage?.evaluate(expected=>{const observer=window.vlampieV51PresenterOutput;if(observer?.instanceId===expected)observer.dispose();},observerId).catch(()=>{});await browser?.close().catch(()=>{});}
 return {version:1,gameId:c.gameId,stopped:true,apiWrites:0,credentialsPrinted:false};
}
export function createV51TelemetryObserver(raw,{signal,fetchImpl=fetch,now=Date.now,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 const c=v51TelemetryConfig(raw,{now:now()});let disposed=false,pending,latest;
 const live=()=>check(!disposed&&!signal?.aborted&&now()<c.expiresAt,'v51_telemetry_expired');
 async function sample(){live();if(latest&&now()-latest.at<75)return latest;if(pending)return pending;pending=(async()=>{const r=await fetchImpl(c.proxyOrigin+'/observations',{method:'GET',redirect:'error',cache:'no-store',credentials:'omit',headers:{Authorization:'Bearer '+c.secret},signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(2500)])});check(r.ok&&Number(r.headers.get('content-length')||0)<=MAX_BYTES,'v51_telemetry_unconfirmed');let size=0;const chunks=[];for await(const chunk of r.body){size+=chunk.length;check(size<=MAX_BYTES,'v51_telemetry_response_size');chunks.push(chunk);}const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));check(value.version===1&&value.gameId===c.gameId&&value.generation===c.generation&&value.expiresAt===c.expiresAt&&integer(value.at)&&value.at>now()-1500&&value.at<=now()+500&&value.controlAvailable===false&&value.apiWrites===0&&value.providerRequests===0,'v51_telemetry_response_binding');latest={...value,native:value.native?v51NativeTelemetry(value.native,c,{now:now()}):null,output:value.output?v51OutputTelemetry(value.output,c,{now:now()}):null};return latest;})();try{return await pending;}finally{pending=null;}}
 async function read(key){const deadline=Math.min(c.expiresAt,now()+2000);while(now()<deadline){const value=(await sample())[key];if(value)return value;await sleep(100);}check(false,'v51_telemetry_'+key+'_unconfirmed');}
 async function install(){live();await sample();return {installed:true,gameId:c.gameId,readOnly:true,providerRequests:0};}
 async function readOutput(){const value=await read('output');const {events,...out}=value;void events;return out;}
 return {install,readNative:()=>read('native'),readOutput,markInput:async callId=>{const value=await readOutput();check(value.callId===callId,'v51_telemetry_call_binding');return {sequence:value.sequence,at:value.at};},inputSince:async({callId,afterSeq})=>{check(uuid(callId)&&integer(afterSeq),'v51_telemetry_input_cursor');const value=await read('output');check(value.callId===callId,'v51_telemetry_call_binding');return {version:1,gameId:c.gameId,generation:c.generation,callId,at:value.at,events:value.events.filter(e=>e.sequence>afterSeq)};},dispose:async()=>{disposed=true;latest=null;}};
}
export async function runV51TelemetryCli(args=process.argv.slice(2)){const abort=new AbortController(),stop=()=>abort.abort();for(const name of ['SIGINT','SIGTERM'])process.once(name,stop);try{check(args.length===1,'v51_telemetry_usage');process.stdout.write(JSON.stringify(await runV51TelemetryServer(await privateJson(resolve(args[0])),{signal:abort.signal}))+'\n');}catch{process.stderr.write(JSON.stringify({version:1,stopped:true,code:'v51_telemetry_unconfirmed',apiWrites:0,credentialsPrinted:false})+'\n');process.exitCode=1;}finally{for(const name of ['SIGINT','SIGTERM'])process.off(name,stop);}}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await runV51TelemetryCli();
