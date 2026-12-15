#!/usr/bin/env node
/** One explicit duplicate incident request. The adapter alone writes native IPC. */
import {open,lstat,realpath,rename} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {genericReceiptConfig,sampleGenericNativeReceipt} from './native-receipt-library.mjs';
import {canonicalPrivateResult,resultFingerprint,loadResultArtifact} from '../../../scripts/vlampie-v5/result-artifacts.mjs';
import {validateDuplicateResultRequest,duplicateResultReceiptUnchanged} from '../../../scripts/vlampie-v5/duplicate-result-probe.mjs';
import {privateNativeRuntime} from '../../../scripts/vlampie-v5/private-native-targets.mjs';

const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=value=>hash(JSON.stringify(value));
const fail=code=>{throw Object.assign(Error(code),{safeCode:code});};
async function privateDirectory(path){const s=await lstat(path);if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o777)!==0o700||await realpath(path)!==path)fail('duplicate_operator_directory');}
async function readOwned(path,maximum=1048576){
 const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{
  const before=await fd.stat();if(!before.isFile()||before.nlink!==1||before.uid!==process.getuid()||(before.mode&0o777)!==0o600||before.size<2||before.size>maximum)fail('duplicate_operator_file');
  const bytes=await fd.readFile(),after=await fd.stat();if(after.ino!==before.ino||after.nlink!==1||after.size!==before.size||after.mtimeMs!==before.mtimeMs)fail('duplicate_operator_changed');
  return {bytes,value:JSON.parse(bytes.toString('utf8'))};
 }finally{await fd.close();}
}
/** Additional final-actor checks, shared by inspect and the single request write. */
export function guardDuplicateNativeResult(context,request,{now=Date.now()}={}){
 const {config,presentation,entry,receipt,privateResult,artifact,manifestSha256}=context;
 validateDuplicateResultRequest(request,{config,presentation,entry,receipt,privateResult,artifact,manifestSha256,now});
 if(receipt.resultState.visible!==true||receipt.resultState.localAudio!==false||presentation.snapshot.audio?.speaking!==false||presentation.snapshot.audio?.mouth!==0||receipt.lastNumber!==presentation.snapshot.lastNumber||digest(receipt.drawn)!==digest(presentation.snapshot.drawn)||receipt.sequence!==presentation.sequence||digest(receipt.appliedVersion)!==digest(presentation.snapshot.version))fail('duplicate_operator_actor_state');
 return request;
}
export function proveDuplicateNativeResult(request,rawBytes,entry,receipt){
 const proof=entry?.duplicateProbe;
 if(!proof||proof.id!==request.id||proof.requestSha256!==hash(rawBytes)||entry.duplicateProbeIntentId!==request.id||proof.status!=='applied'||proof.mode!=='start'||proof.originalCueReused!==true||proof.newCommandIds!==0||proof.replayAudio!==false||proof.programmeConfirmed!==false||!duplicateResultReceiptUnchanged({...receipt,resultState:proof.before},{...receipt,resultState:proof.after})||!duplicateResultReceiptUnchanged({...receipt,resultState:proof.after},receipt))fail('duplicate_operator_not_proven');
 return {version:1,id:request.id,presentationId:request.presentationId,resultId:request.resultId,gameId:request.gameId,engineId:request.engineId,generation:request.generation,epoch:request.epoch,sessionId:request.sessionId,captureId:request.captureId,preparationHash:request.preparationHash,originalCueSha256:request.originalCueSha256,requestSha256:hash(rawBytes),nativeBuildSha256:receipt.nativeBuildSha256,frame:receipt.resultState.frame,frameCount:receipt.resultState.frameCount,originalMode:proof.mode,originalCueReused:true,newCommandIds:0,replayAudio:false,localAudio:false,programmeConfirmed:false,status:'passed',completedAt:proof.completedAt,observedAt:Date.now()};
}
async function contextFor(configFile){
 const target=privateNativeRuntime(dirname(dirname(configFile))),RUNTIME=target?.runtime;
 if(!target||configFile!==join(RUNTIME,'private/generic-receipt.json'))fail('duplicate_operator_scope');
 await privateDirectory(RUNTIME);await privateDirectory(join(RUNTIME,'private'));
 const generic=genericReceiptConfig((await readOwned(configFile)).value),config=(await readOwned(join(RUNTIME,'private/adapter.json'))).value;
 if(generic.gameId!==target.gameId||generic.nativeDirectory!==join(RUNTIME,'ipc')||config.nativeDirectory!==generic.nativeDirectory||config.journalFile!==join(RUNTIME,'private/adapter-journal.json')||config.resultArtifactDirectory!==join(generic.nativeDirectory,'results')||config.duplicateResultRequestFile!==join(generic.nativeDirectory,'duplicate-result-request-v5.json')||!['gameId','engineId','generation'].every(key=>config[key]===generic[key])||config.environment!==generic.origin)fail('duplicate_operator_configuration');
 let presentation=(await readOwned(join(generic.nativeDirectory,'platform-v5.json'))).value;
 const journal=(await readOwned(config.journalFile)).value,saved=(await readOwned(join(generic.nativeDirectory,'private-result-v5.json'))).value;
 const privateResult=canonicalPrivateResult(saved.privateResult,config,presentation.snapshot),artifact=await loadResultArtifact(config.resultArtifactDirectory,privateResult),manifest=await readOwned(join(config.resultArtifactDirectory,privateResult.id,'manifest.json'),262144),entry=journal.results?.[privateResult.id];
 if(!entry||entry.fingerprint!==resultFingerprint(privateResult)||!Object.entries(journal.binding||{}).every(([key,value])=>config[key]===value))fail('duplicate_operator_changed');
 // Geometry verification can be expensive. Sample the actor only after it, so
 // that a complete artifact scan cannot age the factual end-frame evidence.
 presentation=(await readOwned(join(generic.nativeDirectory,'platform-v5.json'))).value;
 const envelope=await sampleGenericNativeReceipt(generic),receipt=envelope.receipt;
 if(digest(presentation)!==digest((await readOwned(join(generic.nativeDirectory,'platform-v5.json'))).value)||receipt.sequence!==presentation.sequence||receipt.sessionId!==presentation.sessionId||digest(canonicalPrivateResult(saved.privateResult,config,presentation.snapshot))!==digest(privateResult))fail('duplicate_operator_changed');
 return {config,generic,presentation,receipt,envelope,journal,entry,privateResult,artifact,manifestSha256:hash(manifest.bytes)};
}
function requestFor(c){return {version:1,id:randomUUID(),gameId:c.config.gameId,engineId:c.config.engineId,generation:c.config.generation,epoch:c.presentation.snapshot.epoch,sessionId:c.presentation.sessionId,captureId:c.receipt.captureId,presentationId:c.privateResult.id,resultId:c.privateResult.resultId,preparationHash:c.artifact.preparationHash,manifestSha256:c.manifestSha256,originalCueSha256:c.entry.originalPlay?.cueSha256,preparedBodySha256:c.entry.originalPlay?.preparedBodySha256,expiresAt:Math.min(Date.now()+5000,c.generic.expiresAt)};}
async function archiveApplied(c){
 const path=c.config.duplicateResultRequestFile;let old;
 try{old=await readOwned(path);}catch(e){if(e.code==='ENOENT')return;throw e;}
 const entry=c.journal.results?.[old.value.presentationId];
 if(!UUID.test(old.value.id||'')||!UUID.test(old.value.presentationId||'')||entry?.duplicateProbe?.status!=='applied'||entry.duplicateProbe.id!==old.value.id||entry.duplicateProbe.requestSha256!==hash(old.bytes)||entry.duplicateProbeIntentId!==old.value.id)fail('duplicate_operator_pending_request');
 const destination=join(c.config.nativeDirectory,'duplicate-result-request-'+old.value.id+'.json');
 try{await lstat(destination);fail('duplicate_operator_archive_exists');}catch(e){if(e.code!=='ENOENT')throw e;}
 await rename(path,destination);
}
export async function duplicateNativeResultCommand(mode,configFile){
 if(!['inspect','request','proof'].includes(mode))fail('duplicate_operator_usage');
 const c=await contextFor(resolve(configFile));
 if(mode==='proof'){
  const request=await readOwned(c.config.duplicateResultRequestFile);
  return proveDuplicateNativeResult(request.value,request.bytes,c.entry,c.receipt);
 }
 const request=guardDuplicateNativeResult(c,requestFor(c));
 if(mode==='inspect')return {ok:true,mode,presentationId:request.presentationId,resultId:request.resultId,preparationHash:request.preparationHash,frame:c.receipt.resultState.frame,frameCount:c.artifact.frameCount,sessionId:request.sessionId,captureId:request.captureId,gameStateChanged:false,requestWritten:false};
 await archiveApplied(c);
 // wx refuses pending/uncertain requests and leaves the adapter as the only
 // writer of platform-v5.json, private-result-v5.json and native sequences.
 const bytes=Buffer.from(JSON.stringify(request)),fd=await open(c.config.duplicateResultRequestFile,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
 try{await fd.writeFile(bytes);await fd.sync();}finally{await fd.close();}
 return {ok:true,mode,id:request.id,presentationId:request.presentationId,resultId:request.resultId,requestSha256:hash(bytes),expiresAt:request.expiresAt,requestWritten:true,nativeIpcWritten:false,automaticRetry:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{if(process.argv.length!==4)fail('duplicate_operator_usage');process.stdout.write(JSON.stringify(await duplicateNativeResultCommand(process.argv[2],process.argv[3]))+'\n');}
 catch(error){process.stderr.write(JSON.stringify({ok:false,code:/^duplicate_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'duplicate_operator_refused',credentialsPrinted:false,automaticRetry:false})+'\n');process.exitCode=1;}
}
