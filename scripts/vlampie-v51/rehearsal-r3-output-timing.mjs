/** Exact R3 variant, prepared offline. Original R2 implementation remains unchanged. */
/** Passive, private metadata only. Never fetches, routes, throttles or changes
 * an output request. Raw state, URLs, credentials and error strings are never
 * retained. The rolling window and observer lifetime are separate bounds. */
import {open,lstat,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {v51FullRuntimeScope,v51FullRehearsalTarget} from './rehearsal-targets.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
export const V51_OUTPUT_TIMING_LIMITS=Object.freeze({windowMs:120000,entries:500,bytes:10*1024*1024,checkpointMs:60000,bodyWaitMs:2000,concurrentBodies:4,recordBytes:1536,finalReserveBytes:1024*1024});
const GAME='fe57ac30-6154-4f65-8c5a-59709715438b',ORIGIN='https://milo-staging.dgwebservices.nl';
const integer=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const timingFields=['startTime','domainLookupStart','domainLookupEnd','connectStart','secureConnectionStart','connectEnd','requestStart','responseStart','responseEnd'];
export function v51OutputTimingConfig(c,{now=Date.now(),workDirectory=c?.workDirectory}={}){
 const target=v51FullRehearsalTarget(c?.gameId);check(c?.gameId===GAME&&c.origin===ORIGIN&&(c.marker===undefined||c.marker===target?.marker)&&(c.fixtureMarker===undefined||c.fixtureMarker===target?.marker)&&(c.ownerId===undefined||c.ownerId===target?.ownerId)&&v51FullRuntimeScope({...c,marker:target?.marker})&&c.expiresAt>now&&typeof workDirectory==='string'&&workDirectory.startsWith('/')&&resolve(workDirectory)===workDirectory&&workDirectory===c.workDirectory,'v51_output_timing_scope');return c;
}
function methodOf(request){const value=request.method();return value==='GET'||value==='POST'?value:null;}
function matches(request){try{const u=new URL(request.url());return u.origin===ORIGIN&&['/api/output','/api/obs/output'].includes(u.pathname)&&!u.username&&!u.password&&!!methodOf(request);}catch{return false;}}
export function v51OutputRequestTiming(request){let raw;try{raw=request.timing();}catch{return null;}return Object.fromEntries(timingFields.map(k=>[k,typeof raw?.[k]==='number'&&Number.isFinite(raw[k])&&raw[k]>=-1&&raw[k]<=Number.MAX_SAFE_INTEGER?raw[k]:null]));}
export function v51OutputFailureCategory(request){let text;try{text=request.failure()?.errorText;}catch{return 'network-other';}if(typeof text!=='string')return 'network-other';if(/timed?_?out|timeout/i.test(text))return 'network-timeout';if(/aborted|cancelled/i.test(text))return 'network-aborted';if(/connection|network_changed|internet_disconnected|name_not_resolved/i.test(text))return 'network-connection';return 'network-other';}
/** Explicit numeric projection; even a malformed/foreign response cannot
 * smuggle a name, token, voice text, error or private snapshot into evidence. */
export function selectV51OutputTimingMetadata(value){
 const state=value?.state,bound=state?.producer?.gameId===GAME&&(!state.snapshot?.gameId||state.snapshot.gameId===GAME);
 return {serverTime:integer(value?.serverTime),binding:bound?'matched':'foreign-or-unbound',state:bound?{seq:integer(state.seq),publishedAt:integer(state.publishedAt),producer:{until:integer(state.producer?.until),generation:integer(state.producer?.generation)},output:{at:integer(state.output?.at),until:integer(state.output?.until)}}:null};
}
const httpCategory=status=>status>=500?'http-server-error':status>=400?'http-client-error':status>=200&&status<300?'http-success':'http-other';
export async function installV51OutputTimingObserver({page,config,workDirectory=config?.workDirectory,now=Date.now}={}){
 const c=v51OutputTimingConfig(config,{now:now(),workDirectory}),st=await lstat(workDirectory);check(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o777)===0o700&&await realpath(workDirectory)===workDirectory,'v51_output_timing_directory');check(typeof page?.on==='function'&&typeof page?.off==='function','v51_output_timing_page');
 const id=randomUUID(),startedAt=now(),limits=V51_OUTPUT_TIMING_LIMITS,requests=new WeakMap(),pending=new Set(),bodyParses=new Set(),rows=[];let requestSequence=0,entrySequence=0,checkpointSequence=0,bytesWritten=0,droppedEntries=0,capacitySkipped=0,bodyFailures=0,suppressedCheckpoints=0,persistenceFailed=false,closed=false,disposePromise=null,lastFailureCheckpointAt=-Infinity,queue=Promise.resolve();
 const files=[],base=()=>({version:1,gameId:c.gameId,generation:c.generation,expiresAt:c.expiresAt,observerId:id,startedAt,memoryWindowMs:limits.windowMs,maximumEntries:limits.entries,maximumBytes:limits.bytes,lifetimeBound:'original-fixture-expiry',additionalHttpRequests:0,requestMutation:false,credentialsPrinted:false});
 async function save(kind,value,reserve=true){const bytes=Buffer.from(JSON.stringify(value)+'\n'),limit=limits.bytes-(reserve?limits.finalReserveBytes:0);if(bytesWritten+bytes.length>limit){suppressedCheckpoints++;return null;}const file=join(workDirectory,'output-timing-'+id+'-'+String(checkpointSequence++).padStart(3,'0')+'-'+kind+'.json'),f=await open(file,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);try{await f.writeFile(bytes);await f.sync();}finally{await f.close();}bytesWritten+=bytes.length;files.push(file);return file;}
 const prune=at=>{while(rows.length&&rows[0].observedAt<at-limits.windowMs)rows.shift();};
 const receipt=()=>({...base(),at:now(),closed,entries:rows.length,observedRequests:requestSequence,observedEntries:entrySequence,droppedEntries,capacitySkipped,bodyFailures,unresolvedBodyParses:bodyParses.size,suppressedCheckpoints,persistenceFailed,bytesWritten,files:[...files]});
 const checkpoint=(reason='manual')=>{check(['periodic','failure','manual','final'].includes(reason),'v51_output_timing_checkpoint');const action=async()=>{prune(now());return save(reason,{...receipt(),reason,entries:[...rows]},reason!=='final');};queue=queue.then(action).catch(()=>{persistenceFailed=true;return null;});return queue;};
 const identify=request=>{let id=requests.get(request);if(!id){id=++requestSequence;requests.set(request,id);}return id;};
 function append(row){if(closed||now()>=c.expiresAt)return;const value={sequence:++entrySequence,...row};if(Buffer.byteLength(JSON.stringify(value))>limits.recordBytes){droppedEntries++;return;}prune(value.observedAt);rows.push(value);while(rows.length>limits.entries){rows.shift();droppedEntries++;}if(value.failureCategory!=='http-success'&&value.failureCategory!=='http-other'&&now()-lastFailureCheckpointAt>=1000){lastFailureCheckpointAt=now();void checkpoint('failure');}}
 function eventBase(request,observedAt){const timing=v51OutputRequestTiming(request);return {requestId:identify(request),method:methodOf(request),observedAt,requestTiming:timing,durationMs:timing?.startTime!==null&&timing?.startTime<=observedAt?observedAt-timing.startTime:null};}
 function onFailure(request){if(closed||!matches(request))return;append({...eventBase(request,now()),kind:'requestfailed',status:null,failureCategory:v51OutputFailureCategory(request),response:null});}
 function onResponse(response){if(closed)return;let request,status;try{request=response.request();status=response.status();}catch{return;}if(!matches(request)||!Number.isInteger(status)||status<100||status>599)return;const receivedAt=now(),base=eventBase(request,receivedAt);if(bodyParses.size>=limits.concurrentBodies){capacitySkipped++;append({...base,kind:'response',status,failureCategory:'observer-body-capacity',response:null});return;}
  const body=Promise.resolve().then(()=>response.json());bodyParses.add(body);void body.then(()=>bodyParses.delete(body),()=>bodyParses.delete(body));
  let timer,timedOut=false;const task=(async()=>{try{const value=await Promise.race([body,new Promise((_,reject)=>{timer=setTimeout(()=>{timedOut=true;reject(null);},limits.bodyWaitMs);timer.unref?.();})]);append({...base,observedAt:now(),responseReceivedAt:receivedAt,bodyReadAt:now(),durationMs:base.requestTiming?.startTime!==null&&base.requestTiming?.startTime<=now()?now()-base.requestTiming.startTime:null,kind:'response',status,failureCategory:httpCategory(status),response:selectV51OutputTimingMetadata(value)});}catch{bodyFailures++;append({...base,observedAt:now(),responseReceivedAt:receivedAt,bodyReadAt:null,durationMs:base.requestTiming?.startTime!==null&&base.requestTiming?.startTime<=now()?now()-base.requestTiming.startTime:null,kind:'response',status,failureCategory:timedOut?'body-read-timeout':'json-unavailable',response:null});}finally{clearTimeout(timer);}})();pending.add(task);void task.finally(()=>pending.delete(task));
 }
 await save('started',{...base(),at:startedAt},false);
 page.on('response',onResponse);page.on('requestfailed',onFailure);
 const periodic=setInterval(()=>{if(!closed)void checkpoint('periodic');},limits.checkpointMs);periodic.unref?.();
 const expiry=setTimeout(()=>{void dispose();},Math.max(1,c.expiresAt-now()));expiry.unref?.();
 async function dispose(){if(disposePromise)return disposePromise;disposePromise=(async()=>{page.off('response',onResponse);page.off('requestfailed',onFailure);clearInterval(periodic);clearTimeout(expiry);await Promise.allSettled([...pending]);await checkpoint('final');closed=true;return receipt();})();return disposePromise;}
 return {checkpoint,dispose,read:receipt};
}
