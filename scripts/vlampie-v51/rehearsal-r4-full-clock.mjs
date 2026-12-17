/** R4 source-only variant of rehearsal-full-clock.mjs; original SHA256 c4ab64b78c3d6715652c0962068bad746c46b7af428458315a75669ba595c373. No R2 runtime bytes are changed. */
import {v51R4RuntimeScope as v51FullRuntimeScope} from './rehearsal-r4-binding.mjs';
/** Read-only NTP evidence for the one isolated full-show receiver. This file
 * never disciplines a clock, changes networking, attaches CDP or contacts an
 * app/provider API. RunPod source samples arrive through the existing MCP. */
import {open,lstat,realpath,mkdir,rename,unlink,readFile,readdir,link} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join,basename,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {hostname} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {validateNtpClockProbe,commonNtpClockBounds} from '../vlampie-v5/private-clock-bounds.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
export const V51_NTP_SCRIPT_SHA256='cadcc6af1d3390104ad748c5e2c33e5fd46619d222952e669181d383e6c481c3';
export const V51_NTP_SOURCE_PATH='/tmp/vlampie-v51-browser-20261216/ntp-clock-v51.py';
export const V51_CLOCK_PAIR_LIMIT=96;
const ORIGIN='https://milo-staging.dgwebservices.nl';
const localScript=fileURLToPath(new URL('../vlampie-v5/private-clock-ntp.py',import.meta.url)),run=promisify(execFile),PPM=.000015,MAX_PAIR_MS=300000;
const canonical=p=>typeof p==='string'&&p.startsWith('/')&&resolve(p)===p&&!p.includes('\0');
export function v51FullClockConfig(c,{now=Date.now(),active=true}={}){
 check(c?.version===1&&c.origin===ORIGIN&&v51FullRuntimeScope(c,{now:active?now:c.expiresAt-1})&&c.realParticipants===0&&c.syntheticFamilies===true&&canonical(c.workDirectory)&&basename(c.workDirectory)==='full-runtime-r4'&&(!active||now<c.expiresAt),'v51_full_clock_scope');return c;
}
/** Fixed argv, no secret, shell, remote CDP or remote command parameter. */
export function v51ClockSourceArgv(){return ['python3','-c',"import hashlib,json,subprocess,sys\np="+JSON.stringify(V51_NTP_SOURCE_PATH)+"\ns="+JSON.stringify(V51_NTP_SCRIPT_SHA256)+"\nif hashlib.sha256(open(p,'rb').read()).hexdigest()!=s: raise SystemExit('v51_ntp_source_hash')\nr=subprocess.run([sys.executable,p],capture_output=True,text=True,timeout=8,check=True)\nprint(json.dumps({'version':1,'scriptSha256':s,'sourcePath':p,'probe':json.loads(r.stdout)}))"];}
export function v51ClockSourceEnvelope(raw,{now=Date.now()}={}){
 check(raw?.version===1&&raw.scriptSha256===V51_NTP_SCRIPT_SHA256&&raw.sourcePath===V51_NTP_SOURCE_PATH,'v51_full_clock_source');validateNtpClockProbe(raw.probe,{now});return raw;
}
export async function probeV51ReceiverClock({execute=run}={}){
 check(createHash('sha256').update(await readFile(localScript)).digest('hex')===V51_NTP_SCRIPT_SHA256,'v51_full_clock_script_hash');
 const r=await execute('python3',[localScript],{timeout:8000,maxBuffer:32768,encoding:'utf8'});check(!r.stderr?.trim()&&Buffer.byteLength(r.stdout)<=32768,'v51_full_clock_local_probe');const value=JSON.parse(r.stdout);validateNtpClockProbe(value);return value;
}
export function v51FullClockPair(c,{sourceEnvelope,receiverProbe,reason='periodic',now=Date.now()}={}){
 v51FullClockConfig(c,{now});const source=v51ClockSourceEnvelope(sourceEnvelope,{now});check(['start','periodic','end','hls'].includes(reason)&&Math.abs(source.probe.measuredAt-receiverProbe.measuredAt)<=15000&&now-source.probe.measuredAt<=20000&&now-receiverProbe.measuredAt<=10000,'v51_full_clock_pair_window');
 const audit=commonNtpClockBounds(receiverProbe,source.probe,{now});return {version:1,gameId:c.gameId,marker:c.marker,generation:c.generation,expiresAt:c.expiresAt,recordedAt:now,reason,scriptSha256:V51_NTP_SCRIPT_SHA256,receiverProbe,sourceProbe:source.probe,...audit,credentialsPrinted:false,systemClockChanged:false,networkConfigurationChanged:false};
}
async function directory(path){const st=await lstat(path);check(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o777)===0o700&&await realpath(path)===path,'v51_full_clock_directory');}
async function privateJson(path){check(canonical(path),'v51_full_clock_path');const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const st=await f.stat();check(st.isFile()&&st.uid===process.getuid()&&st.nlink===1&&(st.mode&0o777)===0o600&&st.size>2&&st.size<=65536&&await realpath(path)===path,'v51_full_clock_private_file');return JSON.parse(await f.readFile('utf8'));}finally{await f.close();}}
async function privateWrite(path,value,{replace=false}={}){
 const temporary=path+'.'+randomUUID()+'.tmp',f=await open(temporary,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);try{await f.writeFile(JSON.stringify(value)+'\n');await f.sync();}finally{await f.close();}
 try{if(!replace)await link(temporary,path);else await rename(temporary,path);}finally{await unlink(temporary).catch(()=>{});}
 const parent=await open(dirname(path),constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);try{await parent.sync();}finally{await parent.close();}
}
/** Called only after an actual MCP result. The inbox carries NTP packets, no
 * token/session/key. Scope is fixed and old evidence is never relabelled fresh. */
export async function publishV51ClockSource(c,raw,{reason='periodic',now=Date.now()}={}){
 v51FullClockConfig(c,{now});await directory(c.workDirectory);v51ClockSourceEnvelope(raw,{now});check(['start','periodic','end','hls'].includes(reason),'v51_full_clock_reason');const path=join(c.workDirectory,'clock-source-latest.json');
 try{const prior=await privateJson(path);check(prior.gameId===c.gameId&&prior.marker===c.marker&&prior.generation===c.generation&&prior.expiresAt===c.expiresAt&&prior.sourceEnvelope?.probe?.measuredAt<raw.probe.measuredAt,'v51_full_clock_inbox_replay');}catch(error){if(error.code!=='ENOENT')throw error;}
 await privateWrite(path,{version:1,gameId:c.gameId,marker:c.marker,generation:c.generation,expiresAt:c.expiresAt,reason,publishedAt:now,sourceEnvelope:raw},{replace:true});return {version:1,gameId:c.gameId,generation:c.generation,publishedAt:now,sourceMeasuredAt:raw.probe.measuredAt,reason,sourcePackets:3,clockChanged:false,apiRequests:0};
}
export async function archiveV51ClockPair(c,pair){
 v51FullClockConfig(c,{active:false});auditedPair(c,pair);await directory(c.workDirectory);const path=join(c.workDirectory,'clock-samples');await mkdir(path,{mode:0o700}).catch(error=>{if(error.code!=='EEXIST')throw error;});await directory(path);check((await readdir(path)).filter(n=>n.endsWith('.json')).length<V51_CLOCK_PAIR_LIMIT,'v51_full_clock_archive_bound');const file=join(path,pair.recordedAt+'.json');await privateWrite(file,pair);return file;
}
/** The passive collector does not start source probes or probe the app. It
 * pairs each fresh MCP inbox sample with exactly three local NTP exchanges. */
export async function runV51FullClockCollector(raw,{signal,now=Date.now,probe=probeV51ReceiverClock,sleep=ms=>delay(ms,undefined,{signal}),onPair=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
 const c=v51FullClockConfig(raw,{now:now()});check(hostname()==='codex-worker-01','v51_full_clock_dev_host');await directory(c.workDirectory);const lockPath=join(c.workDirectory,'clock-collector.lock'),lock=await open(lockPath,constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW|constants.O_WRONLY,0o600);await lock.writeFile(JSON.stringify({version:1,pid:process.pid,gameId:c.gameId,generation:c.generation,expiresAt:c.expiresAt})+'\n');await lock.sync();let last=null,count=0,failures=0;
 try{while(!signal?.aborted&&now()<c.expiresAt){
  let input;try{input=await privateJson(join(c.workDirectory,'clock-source-latest.json'));}catch(error){if(error.code!=='ENOENT')throw error;}
  if(input&&input.sourceEnvelope?.probe?.measuredAt!==last){last=input.sourceEnvelope?.probe?.measuredAt;try{check(input.gameId===c.gameId&&input.marker===c.marker&&input.generation===c.generation&&input.expiresAt===c.expiresAt,'v51_full_clock_inbox_scope');v51ClockSourceEnvelope(input.sourceEnvelope,{now:now()});check(now()-input.sourceEnvelope.probe.measuredAt<=20000,'v51_full_clock_source_stale');const pair=v51FullClockPair(c,{sourceEnvelope:input.sourceEnvelope,receiverProbe:await probe(),reason:input.reason,now:now()}),file=await archiveV51ClockPair(c,pair);count++;await onPair({version:1,gameId:c.gameId,generation:c.generation,verified:true,recordedAt:pair.recordedAt,reason:pair.reason,file,protocolRepliesValidated:6,sourceOffsetLowerMs:pair.clock.sourceOffsetLowerMs,sourceOffsetUpperMs:pair.clock.sourceOffsetUpperMs,systemClockChanged:false,apiRequests:0});}catch(error){failures++;await onPair({version:1,gameId:c.gameId,generation:c.generation,verified:false,at:now(),code:/^v51_[a-z0-9_]+$/.test(error.safeCode||'')?error.safeCode:'v51_full_clock_pair_unverified',apiRequests:0});}}
  try{await sleep(Math.min(1000,Math.max(1,c.expiresAt-now())));}catch(error){if(!signal?.aborted)throw error;}
 }return {version:1,gameId:c.gameId,generation:c.generation,verifiedPairs:count,failedPairs:failures,stoppedAt:now(),scopeExtended:false,systemClockChanged:false,apiRequests:0};
 }finally{const own=await lock.stat();await lock.close();try{const current=await lstat(lockPath);if(current.ino===own.ino&&current.dev===own.dev)await unlink(lockPath);}catch(error){if(error.code!=='ENOENT')throw error;}}
}
function auditedPair(c,pair){
 check(pair?.version===1&&pair.gameId===c.gameId&&pair.marker===c.marker&&pair.generation===c.generation&&pair.expiresAt===c.expiresAt&&pair.scriptSha256===V51_NTP_SCRIPT_SHA256&&Number.isSafeInteger(pair.recordedAt)&&pair.recordedAt<c.expiresAt,'v51_full_clock_archive_scope');const audit=commonNtpClockBounds(pair.receiverProbe,pair.sourceProbe,{now:pair.recordedAt});check(JSON.stringify(audit.clock)===JSON.stringify(pair.clock),'v51_full_clock_archive_clock');
 const d=validateNtpClockProbe(pair.receiverProbe,{now:pair.recordedAt}),s=validateNtpClockProbe(pair.sourceProbe,{now:pair.recordedAt});return {at:pair.recordedAt,receiverAt:d.measuredAt,sourceAt:s.measuredAt,lower:d.lower-s.upper,upper:d.upper-s.lower};
}
const percentile=(v,p)=>v.length?v.toSorted((a,b)=>a-b)[Math.min(v.length-1,Math.floor(p*(v.length-1)))]:null;
const maximum=v=>v.length?v.reduce((a,b)=>Math.max(a,b),-Infinity):null;
const summary=v=>({count:v.length,p50:percentile(v,.5),p95:percentile(v,.95),p99:percentile(v,.99),max:maximum(v)});
function frameBounds(pair,at){const drift=PPM*(Math.abs(at-pair.receiverAt)+Math.abs(at-pair.sourceAt));return {lower:pair.lower-drift,upper:pair.upper+drift};}
/** Offline only. Every verified frame is bracketed by independently audited
 * packet pairs at most five minutes apart. End bounds must agree with the
 * start after 15ppm drift on each clock, or the whole segment is unverified. */
export function analyseV51ReceivedLatency({config,frames,pairs}={}){
 const c=v51FullClockConfig(config,{active:false});check(Array.isArray(frames)&&frames.length<=500000&&Array.isArray(pairs)&&pairs.length<=V51_CLOCK_PAIR_LIMIT,'v51_full_clock_analysis');const rejectedPairs=[],audited=[];
 for(const pair of pairs)try{audited.push(auditedPair(c,pair));}catch{rejectedPairs.push({recordedAt:Number.isSafeInteger(pair?.recordedAt)?pair.recordedAt:null,reason:'invalid-packet-pair'});}
 audited.sort((a,b)=>a.at-b.at);const measured=frames.filter(f=>Number.isSafeInteger(f?.at)&&Number.isSafeInteger(f.sourceAt)&&f.at<c.expiresAt),raw=measured.map(f=>f.at-f.sourceAt),verified=[],unverified=[],segments=[];
 for(let i=0;i<audited.length-1;i++){
  const left=audited[i],right=audited[i+1],duration=right.at-left.at,a=frameBounds(left,right.at),b=frameBounds(right,right.at),consistent=duration>0&&duration<=MAX_PAIR_MS&&Math.max(a.lower,b.lower)<=Math.min(a.upper,b.upper),selected=measured.filter(f=>f.at>=left.at&&f.at<right.at),local=[];
  for(const frame of selected){if(!consistent){unverified.push({at:frame.at,reason:duration>MAX_PAIR_MS?'clock-pair-gap':'end-clock-inconsistent'});continue;}const l=frameBounds(left,frame.at),r=frameBounds(right,frame.at),lower=Math.max(l.lower,r.lower),upper=Math.min(l.upper,r.upper),delay=frame.at-frame.sourceAt;if(lower>upper||delay+upper<0){unverified.push({at:frame.at,reason:'frame-clock-inconsistent'});continue;}const value={at:frame.at,sourceAt:frame.sourceAt,rawMs:delay,lowerMs:delay+lower,upperMs:delay+upper,midpointMs:delay+(lower+upper)/2,uncertaintyMs:(upper-lower)/2};verified.push(value);local.push(value);}
  segments.push({startedAt:left.at,endedAt:right.at,seconds:duration/1000,clockVerified:consistent,frames:selected.length,verifiedFrames:local.length,latencyMs:summary(local.map(v=>v.midpointMs)),latencyLowerMs:summary(local.map(v=>v.lowerMs)),latencyUpperMs:summary(local.map(v=>v.upperMs)),uncertaintyMaxMs:maximum(local.map(v=>v.uncertaintyMs)),endCheckPassed:consistent,driftPpmPerClock:15});
 }
 const covered=new Set([...verified,...unverified].map(v=>v.at));for(const frame of measured)if(!covered.has(frame.at))unverified.push({at:frame.at,reason:'no-bracketing-fresh-clock-pair'});
 return {version:1,gameId:c.gameId,generation:c.generation,executed:false,analysisOnly:true,physicalOBS:false,physicalCast:false,physicalAirPlay:false,clockMethod:'read-only-ntpv4-client/common-source/bracketed',authenticated:false,systemClockChanged:false,networkConfigurationChanged:false,frames:frames.length,timecodeFrames:measured.length,invalidTimecodeFrames:frames.length-measured.length,rawUnverifiedLatencyMs:summary(raw),verifiedFrames:verified.length,unverifiedFrames:unverified.length,allTimecodeFramesClockVerified:measured.length>0&&verified.length===measured.length,latencyMs:summary(verified.map(v=>v.midpointMs)),latencyLowerMs:summary(verified.map(v=>v.lowerMs)),latencyUpperMs:summary(verified.map(v=>v.upperMs)),uncertaintyMaxMs:maximum(verified.map(v=>v.uncertaintyMs)),segments,rejectedPairs,unverifiedReasons:unverified.reduce((o,v)=>(o[v.reason]=(o[v.reason]||0)+1,o),{})};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{check(process.argv.length===4&&process.argv[2]==='watch','v51_full_clock_usage');process.stdout.write(JSON.stringify(await runV51FullClockCollector(await privateJson(resolve(process.argv[3])),{signal:abort.signal}))+'\n');}catch(error){process.stderr.write(JSON.stringify({version:1,verified:false,code:/^v51_[a-z0-9_]+$/.test(error.safeCode||'')?error.safeCode:'v51_full_clock_unconfirmed',clockChanged:false,apiRequests:0})+'\n');process.exitCode=1;}}
