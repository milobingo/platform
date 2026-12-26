#!/usr/bin/env node
/** Private, bounded geometry preparation. Never starts control22/media22, audio or a lottery. */
import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {readFile,mkdir,open,rename,lstat,realpath,readdir,rm,statfs,chmod} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {canonicalPrivateResult,resultFingerprint,resultEntrantOrderHash,V22_RESULT_GAMES,privateResultPath,verifiedResultSource,loadResultArtifact,inspectV22Geometry} from './result-artifacts.mjs';
import {assertPrivateWindowsAcl,ensureProtectedDirectory} from '../studio-3d/private-file.mjs';
import {verifyWindowsGeometryRuntime,windowsProcessIdentity} from './geometry-windows.mjs';

const HERE=dirname(fileURLToPath(import.meta.url)),VENDOR=join(HERE,'vendor/duindorp-v22-20261215');
const SHA=/^[a-f0-9]{64}$/,MAX_BYTES=256*1024*1024,MAX_STORE_BYTES=2*1024*1024*1024,MAX_ARTIFACTS=32;
const fail=message=>{throw Object.assign(Error(message),{safeForLog:true});};
const hash=raw=>createHash('sha256').update(raw).digest('hex');
const hasOnly=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const windows=process.platform==='win32';
const requireActive=signal=>{if(signal?.aborted)fail('Geometry export was cancelled.');};

async function privateDirectory(path,{create=false}={}){
 if(create){
  if(windows)await ensureProtectedDirectory(path);
  else await mkdir(path,{recursive:true,mode:0o700});
 }
 const st=await lstat(path);
 if(!st.isDirectory()||st.isSymbolicLink()||!windows&&((st.mode&0o077)||st.uid!==process.getuid())||await realpath(path)!==path)fail('Geometry directories must be canonical, owned and private.');
 await assertPrivateWindowsAcl(path);
 return path;
}
async function jsonFile(base,path,max=65536){const file=await privateResultPath(base,path),st=await lstat(file);if(st.size>max)fail('Private geometry JSON exceeds its bound.');return JSON.parse(await readFile(file,'utf8'));}
async function syncDirectory(path){
 // Windows does not permit the directory file-handle fsync used on Linux.
 if(windows)return;
 const fd=await open(path,'r');try{await fd.sync();}finally{await fd.close();}
}
async function atomicJson(path,value){
 const temp=path+'.tmp-'+randomUUID(),fd=await open(temp,'wx',0o600);
 try{await fd.writeFile(JSON.stringify(value));await fd.sync();}finally{await fd.close();}
 await rename(temp,path);await syncDirectory(dirname(path));
}
export async function installGeometrySource(directory){
 const target=resolve(directory),manifest=JSON.parse(await readFile(join(VENDOR,'source-v22.json'),'utf8'));
 // Installation cannot replace an existing source directory or change original source bytes.
 await privateDirectory(dirname(target));await mkdir(target,{mode:0o700});
 try{
  await privateDirectory(target);
  for(const entry of [...manifest.files,manifest.exporter]){
   const relative=entry.path,raw=await readFile(join(VENDOR,relative));if(hash(raw)!==entry.sha256)fail('Pinned V22 source bytes changed.');
   const path=join(target,relative);await mkdir(dirname(path),{recursive:true,mode:0o700});const fd=await open(path,'wx',0o600);try{await fd.writeFile(raw);await fd.sync();}finally{await fd.close();}
  }
  await atomicJson(join(target,'source-v22.json'),manifest);await verifyGeometrySource(target);return {sourceFingerprint:hash(JSON.stringify(manifest.files)),exporterSha256:manifest.exporter.sha256};
 }catch(error){await rm(target,{recursive:true,force:true});throw error;}
}
export async function verifyGeometrySource(directory){
 const base=await privateDirectory(resolve(directory)),source=await verifiedResultSource(base),pinned=JSON.parse(await readFile(join(VENDOR,'source-v22.json'),'utf8'));
 if(!exact(source.files,pinned.files)||!exact(source.exporter,pinned.exporter)||!exact(source.games,pinned.games)||source.sourceArchiveSha256!==pinned.sourceArchiveSha256)fail('Use the pinned V22 source and the separate V5 end-exclusive exporter.');
 return source;
}
export function canonicalGeometryRequest(request){
 if(!hasOnly(request,['version','profile','canonical','preparationHash','geometryOnly','localAudio','localWinnerSelection','durationSeconds'])||request.version!==1||request.profile!=='duindorp-v22'||request.geometryOnly!==true||request.localAudio!==false||request.localWinnerSelection!==false||!SHA.test(request.preparationHash||''))fail('Invalid geometry-only preparation request.');
 const raw=request.canonical,p=canonicalPrivateResult(raw,{gameId:raw?.gameId},raw);
 if(!exact(raw,p)||request.preparationHash!==resultFingerprint(p))fail('The geometry request is not the exact canonical official result.');
 const spec=V22_RESULT_GAMES.find(g=>g.id===p.gameCode),duration=request.durationSeconds??p.durationSeconds;
 if(duration!==p.durationSeconds||!Number.isInteger(duration)||duration<spec.minSeconds||duration>spec.maxSeconds)fail('The geometry duration is outside the canonical V22 game bounds.');
 const winner=p.entrants.findIndex(e=>e.id===p.winnerId);
 if(winner<0||p.entrants.filter(e=>e.id===p.winnerId).length!==1)fail('The official winner must map to exactly one entrant index.');
 return {p,duration,winner};
}
function exporterCue(p,duration,winner,spec){
 return {id:p.id,game:p.gameCode,players:p.entrants.map(e=>e.label),cards:p.entrants.map(e=>e.ticket),winner,seed:p.seed,duration,total:duration+22,title:spec.title,prize:{title:'Officiële prijs',model:'gift'},disconnect:false,final:false,number:0,balls:[]};
}
async function checkWindowsExportSizes(directory){
 for(const [name,max] of [['geometry.bin',MAX_BYTES],['geometry.json',2*1024*1024]]){
  const file=await lstat(join(directory,name)).catch(error=>{if(error.code!=='ENOENT')throw error;});
  if(file&&(!file.isFile()||file.size>max))fail('Geometry export exceeded its private file bound.');
 }
}
export async function runGeometryExporter(sourceDirectory,outputDirectory,cue,options={}){
 requireActive(options.signal);
 if(windows)await verifyGeometrySource(sourceDirectory);
 return runVerifiedGeometryExporter(sourceDirectory,outputDirectory,cue,options);
}
async function runVerifiedGeometryExporter(sourceDirectory,outputDirectory,cue,{timeoutMs=120000,exporterExecutable,signal}={}){
 requireActive(signal);
 let executable,args,env,limits;
 if(windows){
  await privateDirectory(outputDirectory);
  const runtime=await verifyWindowsGeometryRuntime(exporterExecutable);
  executable=runtime.executable;env=runtime.env;
  args=['--max-old-space-size=512','--permission','--allow-fs-read='+sourceDirectory,'--allow-fs-write='+outputDirectory,
   join(sourceDirectory,'show/export-v5.cjs'),join(outputDirectory,'geometry')];
  limits={platform:'win32',network:'node-permission-denied',environment:'windows-system-root-only',nodePermission:true,nodeVersion:runtime.version,
   maxOldSpaceMiB:512,wallTimeoutMs:timeoutMs,maxFileBytes:MAX_BYTES,fileSizeChecks:'polled-and-final'};
 }else{
  if(process.platform!=='linux'||process.versions.node.split('.')[0]!=='24')fail('The private geometry exporter requires reviewed Linux/Node 24.');
  executable='/usr/bin/python3';env={};
  args=[join(HERE,'geometry-sandbox.py'),await realpath(process.execPath),sourceDirectory,outputDirectory];
  limits={network:'seccomp-sockets-denied',environment:'empty',nodePermission:true,maxOldSpaceMiB:512,maxDataMiB:2048,
   cpuSeconds:100,wallTimeoutMs:timeoutMs,maxFileBytes:MAX_BYTES};
 }
 requireActive(signal);
 const result=await new Promise((ok,bad)=>{
  const child=spawn(executable,args,{env,cwd:outputDirectory,windowsHide:true,stdio:['pipe','pipe','pipe']});
  let out=0,err=0,ended=false,reason=null;
  const stop=message=>{reason??=message;if(!ended)child.kill('SIGKILL');};
  const timer=setTimeout(()=>stop('Geometry export exceeded its wall-clock bound.'),timeoutMs);
  const abort=()=>stop('Geometry export was cancelled.');
  signal?.addEventListener('abort',abort,{once:true});
  let readingSizes=false;
  const monitor=windows?setInterval(async()=>{
   if(ended||readingSizes)return;
   readingSizes=true;
   try{await checkWindowsExportSizes(outputDirectory);}
   catch(error){stop(error.safeForLog?error.message:'The private geometry output could not be inspected.');}
   finally{readingSizes=false;}
  },100):null;
  const cleanup=()=>{clearTimeout(timer);clearInterval(monitor);signal?.removeEventListener('abort',abort);ended=true;};
  child.stdout.on('data',data=>{out+=data.length;if(out>16384)stop('Unexpected exporter output.');});
  child.stderr.on('data',data=>{err+=data.length;if(err>16384)stop('Unexpected exporter diagnostics.');});
  child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(cue));
  child.once('error',()=>{cleanup();bad(Object.assign(Error('The isolated geometry exporter could not start.'),{safeForLog:true}));});
  child.once('close',(code,termination)=>{cleanup();if(code!==0||reason)bad(Object.assign(Error(reason||'The isolated geometry exporter failed ('+(termination||code)+').'),{safeForLog:true}));else ok({exitCode:code,...limits});});
 });
 if(windows)await checkWindowsExportSizes(outputDirectory);
 return result;
}
let ownIdentity;
async function processIdentity(pid){
 if(!Number.isInteger(pid)||pid<1||pid>2147483647)fail('Invalid private geometry process identity.');
 if(windows){
  if(pid===process.pid)return ownIdentity??=windowsProcessIdentity(pid);
  return windowsProcessIdentity(pid);
 }
 try{const raw=await readFile('/proc/'+pid+'/stat','utf8');return raw.slice(raw.lastIndexOf(')')+2).split(' ')[19];}catch(error){if(error.code==='ENOENT')return null;throw error;}
}
async function acquireLock(base,id,fingerprint){
 const path=join(base,'.lock-'+id);let fd;
 for(let attempt=0;attempt<3;attempt++)try{fd=await open(path,'wx',0o600);break;}catch(error){
  if(error.code!=='EEXIST')throw error;
  const entry=await jsonFile(base,'.lock-'+id),identity=await processIdentity(entry.pid);
  if(!Number.isInteger(entry.pid)||!SHA.test(entry.fingerprint||'')||typeof entry.processIdentity!=='string')fail('Invalid private geometry lock; inspect it before retrying.');
  if(identity===entry.processIdentity)return null;
  const stale=path+'.stale-'+randomUUID();try{await rename(path,stale);await rm(stale);}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 if(!fd)return null;
 await fd.writeFile(JSON.stringify({version:1,pid:process.pid,processIdentity:await processIdentity(process.pid),fingerprint}));await fd.sync();await fd.close();
 return async()=>{const current=await jsonFile(base,'.lock-'+id);if(current.pid===process.pid&&current.fingerprint===fingerprint)await rm(path);};
}
async function enforceCapacity(directory){
 const items=await readdir(directory,{withFileTypes:true});let count=0,bytes=0;
 for(const item of items){
  if(item.name.startsWith('.tmp-'))fail('An interrupted private export needs recovery before another allocation.');
  if(!/^[a-f0-9-]{36}$/.test(item.name)||!item.isDirectory())continue;count++;
  for(const name of ['geometry.bin','manifest.json']){const path=await privateResultPath(directory,item.name+'/'+name);bytes+=(await lstat(path)).size;}
 }
 if(count>=MAX_ARTIFACTS||bytes+MAX_BYTES>MAX_STORE_BYTES)fail('Private geometry storage capacity reached; retain or remove completed artifacts explicitly.');
 const space=await statfs(directory);if(space.bavail*space.bsize<2*MAX_BYTES)fail('Insufficient private geometry disk capacity; no export was started.');
}
async function recoverOwnInterruptedWork(directory,id,fingerprint){
 for(const item of await readdir(directory,{withFileTypes:true})){
  if(!item.name.startsWith('.tmp-'+id+'-'))continue;
  const path=await privateDirectory(join(directory,item.name)),owner=await jsonFile(path,'.work-owner.json');
  if(owner.id!==id||owner.fingerprint!==fingerprint||!Number.isInteger(owner.pid)||typeof owner.processIdentity!=='string')fail('An interrupted export has an invalid owner record.');
  if(await processIdentity(owner.pid)===owner.processIdentity)fail('An earlier geometry export is still active.');
  const files=await readdir(path);if(files.some(name=>!['.work-owner.json','geometry.bin','geometry.json','manifest.json'].includes(name)))fail('Unknown files in interrupted export; inspect them before retrying.');
  for(const file of files)await privateResultPath(path,file);
  await rm(path,{recursive:true});
 }
}
/** Publishes a complete directory exactly once. An existing damaged or mismatched result is never overwritten. */
export async function prepareGeometryRequest(request,{sourceDirectory,nativeDirectory,durationSeconds,exporterExecutable,signal}={}){
 requireActive(signal);
 const input=canonicalGeometryRequest(request);if(durationSeconds!==undefined&&durationSeconds!==input.duration)fail('Worker duration must match the explicit preparation request.');
 const {p,duration,winner}=input,source=await verifyGeometrySource(sourceDirectory),native=await privateDirectory(resolve(nativeDirectory)),results=await privateDirectory(join(native,'results'),{create:true});
 const existing=async()=>{const artifact=await loadResultArtifact(results,p);if(artifact.durationSeconds!==duration||artifact.sourceFingerprint!==source.sourceFingerprint||artifact.exporterSha256!==source.exporter.sha256)fail('The existing artifact has another preparation/exporter binding.');return {status:'ready',id:p.id,gameCode:p.gameCode,reused:true,artifact};};
 try{return await existing();}catch(error){if(error.code!=='ENOENT')throw error;}
 const release=await acquireLock(results,p.id,resultFingerprint(p));if(!release)return {status:'busy',id:p.id,gameCode:p.gameCode};
 const temp=join(results,'.tmp-'+p.id+'-'+randomUUID());
 try{
  try{return await existing();}catch(error){if(error.code!=='ENOENT')throw error;}
  await recoverOwnInterruptedWork(results,p.id,resultFingerprint(p));await enforceCapacity(results);await mkdir(temp,{mode:0o700});
  await atomicJson(join(temp,'.work-owner.json'),{id:p.id,fingerprint:resultFingerprint(p),pid:process.pid,processIdentity:await processIdentity(process.pid)});
  const spec=JSON.parse(await readFile(await privateResultPath(resolve(sourceDirectory),'show/games.json'),'utf8')).find(g=>g.key===p.gameCode);
  const sandbox=await runVerifiedGeometryExporter(resolve(sourceDirectory),temp,exporterCue(p,duration,winner,spec),{exporterExecutable,signal});
  requireActive(signal);
  if(!windows)for(const name of ['geometry.bin','geometry.json'])await chmod(join(temp,name),0o600);
  const geometryFile=await privateResultPath(temp,'geometry.bin');
  if((await lstat(geometryFile)).size>MAX_BYTES)fail('Geometry export exceeded its private file bound.');
  const raw=await readFile(geometryFile),geometry=inspectV22Geometry(raw),meta=await jsonFile(temp,'geometry.json',2*1024*1024);
  if(geometry.frameCount!==(duration+22)*30||geometry.objectCount!==meta.objects||typeof meta.title!=='string'||typeof meta.rule!=='string')fail('The V5 geometry exporter did not produce the exact exclusive frame interval.');
  const manifest={version:1,profile:'duindorp-v22',sourceVersion:22,preparationHash:resultFingerprint(p),gameCode:p.gameCode,resultId:p.resultId,winnerId:p.winnerId,winnerIndex:winner,entrantOrderHash:resultEntrantOrderHash(p),seed:p.seed,localAudio:false,localWinnerSelection:false,durationSeconds:duration,totalSeconds:duration+22,title:meta.title,rule:meta.rule,sha256:geometry.sha256,objectCount:geometry.objectCount,frameCount:geometry.frameCount,sourceFingerprint:source.sourceFingerprint,exporterVersion:source.exporter.version,exporterSha256:source.exporter.sha256,sandbox};
  await atomicJson(join(temp,'manifest.json'),manifest);await rm(join(temp,'geometry.json'));await rm(join(temp,'.work-owner.json'));
  // fsync both data files before the directory rename. Consumers cannot observe a half-built result.
  for(const name of ['geometry.bin','manifest.json']){const fd=await open(join(temp,name),windows?'r+':'r');try{await fd.sync();}finally{await fd.close();}}
  requireActive(signal);
  await rename(temp,join(results,p.id));await syncDirectory(results);
  const artifact=await loadResultArtifact(results,p);return {status:'ready',id:p.id,gameCode:p.gameCode,reused:false,artifact};
 }finally{await rm(temp,{recursive:true,force:true});await release();}
}
export async function createGeometryWorker(raw,{exporterExecutable,signal}={}){
 if(!hasOnly(raw,['version','profile','nativeDirectory','sourceDirectory'])||raw.version!==1||raw.profile!=='duindorp-v22'||typeof raw.nativeDirectory!=='string'||typeof raw.sourceDirectory!=='string')fail('Invalid private geometry worker configuration.');
 const nativeDirectory=await privateDirectory(resolve(raw.nativeDirectory)),sourceDirectory=resolve(raw.sourceDirectory);await verifyGeometrySource(sourceDirectory);
 if(windows)await verifyWindowsGeometryRuntime(exporterExecutable);
 let active=false,cached=null;
 const fileIdentity=async id=>{const target=join(nativeDirectory,'results',id);return Promise.all(['geometry.bin','manifest.json'].map(async name=>{const path=await privateResultPath(target,name),st=await lstat(path,{bigint:true});return [st.dev,st.ino,st.size,st.mode,st.uid,st.mtimeNs,st.ctimeNs].map(String).join(':');}));};
 return {async step(){
  requireActive(signal);
  if(active)return {status:'busy'};active=true;
  try{
   let request;try{request=await jsonFile(nativeDirectory,'artifact-preparation-request.json');}catch(e){if(e.code==='ENOENT')return {status:'idle'};throw e;}
   const {p}=canonicalGeometryRequest(request),identity=hash(JSON.stringify(request));
   if(cached?.request===identity){try{if(exact(cached.files,await fileIdentity(p.id)))return {status:'ready',id:p.id,gameCode:p.gameCode,reused:true};}catch(error){if(error.code!=='ENOENT')throw error;}}
   const value=await prepareGeometryRequest(request,{sourceDirectory,nativeDirectory,exporterExecutable,signal});
   requireActive(signal);
   await atomicJson(join(nativeDirectory,'artifact-preparation-status.json'),{version:1,profile:'duindorp-v22',id:value.id,gameCode:value.gameCode,preparationHash:request.preparationHash,status:value.status,visible:false,localAudio:false});
   if(value.status==='ready')cached={request:identity,files:await fileIdentity(p.id)};
   return {status:value.status,id:value.id,gameCode:value.gameCode,reused:value.reused??false};
  }finally{active=false;}
 }};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  if(process.argv[2]==='--install-source'&&process.argv.length===4){const result=await installGeometrySource(process.argv[3]);process.stdout.write(JSON.stringify({status:'installed',...result})+'\n');}
  else{
   if(process.argv.length<3||process.argv.length>4||process.argv[3]&&process.argv[3]!=='--once')fail('Usage: node geometry-worker.mjs /private/worker.json [--once], or --install-source /private/new-source');
   const path=resolve(process.argv[2]),raw=await jsonFile(dirname(path),path.slice(dirname(path).length+1)),worker=await createGeometryWorker(raw);let stop=false;
   for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{stop=true;});
   let last=null;do{const result=await worker.step(),summary=JSON.stringify(result);if(summary!==last){process.stdout.write(summary+'\n');last=summary;}if(process.argv[3]==='--once')break;await new Promise(ok=>setTimeout(ok,250));}while(!stop);
  }
 }catch(error){process.stderr.write((error.safeForLog?error.message:'Private geometry preparation failed; inspect the owned source/configuration.')+'\n');process.exitCode=1;}
}
