#!/usr/bin/env node
/** Read-only native sampler / local private importer. No network, session or game actions. */
import {open,lstat,realpath,writeFile,rename,unlink} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {NATIVE_TYPES} from './native-controls.mjs';
import {privateNativeTarget} from './private-native-targets.mjs';

const ORIGIN='https://milo-staging.dgwebservices.nl';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,HASH=/^[a-f0-9]{64}$/,GAMES=['plingo','race','stack','wheel','case','pusher','midnight'];
const fail=code=>{throw Object.assign(Error(code),{safeCode:code});};
const only=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key));
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function nativeReceiptConfig(raw,{now=Date.now()}={}){
 const target=privateNativeTarget(raw?.gameId);
 if(!target||!only(raw,['version','origin','gameId','engineId','generation','epoch','nativeBuildSha256','expiresAt','nativeDirectory'])||raw.version!==1||raw.origin!==ORIGIN||raw.nativeBuildSha256!==target.nativeBuildSha256||!UUID.test(raw.engineId||'')||!UUID.test(raw.epoch||'')||!Number.isSafeInteger(raw.generation)||raw.generation<1||!HASH.test(raw.nativeBuildSha256||'')||!Number.isSafeInteger(raw.expiresAt)||raw.expiresAt<=now||raw.expiresAt>now+7200000||typeof raw.nativeDirectory!=='string'||!raw.nativeDirectory.startsWith('/')||resolve(raw.nativeDirectory)!==raw.nativeDirectory)fail('receipt_configuration');
 return raw;
}
async function privateDirectory(path){const info=await lstat(path);if(!info.isDirectory()||info.isSymbolicLink()||info.uid!==process.getuid()||(info.mode&0o777)!==0o700||await realpath(path)!==path)fail('receipt_directory');}
async function ownedJson(path){
 const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{
  const before=await fd.stat();if(!before.isFile()||before.nlink!==1||before.uid!==process.getuid()||(before.mode&0o777)!==0o600||before.size<2||before.size>65536)fail('receipt_file');
  const bytes=await fd.readFile(),after=await fd.stat();if(after.ino!==before.ino||after.nlink!==1||after.size!==before.size||after.mtimeMs!==before.mtimeMs)fail('receipt_changed_during_read');
  return {value:JSON.parse(bytes.toString('utf8')),modifiedAt:Math.floor(before.mtimeMs)};
 }finally{await fd.close();}
}
function validateReceipt(receipt,config){
 const keys=['version','profile','gameId','environment','engineId','sessionId','generation','sequence','status','appliedVersion','drawn','lastNumber','audioOwner','captureId','programmeSource','localAudio','programmeConfirmed','commands','controlProtocolVersion','resultProtocolVersion','nativeBuildSha256','supportedMoves','supportedResultGames','supportedFunctions','cameraMove','resultState','cameraState'];
 if(!Array.isArray(receipt?.supportedFunctions)||receipt.supportedFunctions.length!==NATIVE_TYPES.length||new Set(receipt.supportedFunctions).size!==NATIVE_TYPES.length||receipt.supportedFunctions.some(type=>!NATIVE_TYPES.includes(type)))fail('receipt_native_functions');
 if(!only(receipt,keys)||receipt.version!==1||receipt.profile!=='duindorp-v22'||receipt.gameId!==config.gameId||receipt.environment!==ORIGIN||receipt.engineId!==config.engineId||receipt.generation!==config.generation||!UUID.test(receipt.sessionId||'')||!UUID.test(receipt.captureId||'')||!Number.isSafeInteger(receipt.sequence)||receipt.sequence<1||receipt.status!=='applied'||receipt.nativeBuildSha256!==config.nativeBuildSha256||receipt.audioOwner!=='existing-output'||receipt.localAudio!==false||receipt.programmeConfirmed!==false||receipt.programmeSource!=='3d'||receipt.controlProtocolVersion!==3||receipt.resultProtocolVersion!==1||!Number.isSafeInteger(receipt.appliedVersion?.game)||receipt.appliedVersion.game<1||!Number.isSafeInteger(receipt.appliedVersion?.studio)||receipt.appliedVersion.studio<0||!Array.isArray(receipt.drawn)||receipt.drawn.length>75||new Set(receipt.drawn).size!==receipt.drawn.length||receipt.drawn.some(n=>!Number.isInteger(n)||n<1||n>75)||receipt.lastNumber!==(receipt.drawn.at(-1)??null))fail('receipt_native_binding');
 const s=receipt.resultState;
 if(!only(s,['loaded','visible','released','frame','frameCount','gameCode','presentationId','resultId','geometrySha256','preparationHash','localAudio','visibleMeshes','objectCount'])||!GAMES.includes(s.gameCode)||!UUID.test(s.presentationId||'')||!UUID.test(s.resultId||'')||s.loaded!==true||s.visible!==true||s.released!==true||s.localAudio!==false||!Number.isInteger(s.frame)||s.frame<0||!Number.isInteger(s.frameCount)||s.frameCount<1||s.frameCount>3400||s.frame>=s.frameCount||!Number.isInteger(s.visibleMeshes)||s.visibleMeshes<0||!Number.isInteger(s.objectCount)||s.objectCount<1||s.objectCount>4096||s.visibleMeshes>s.objectCount||!HASH.test(s.geometrySha256||'')||!HASH.test(s.preparationHash||''))fail('receipt_result_state');
 return receipt;
}
export function validateNativeReceiptEnvelope(envelope,raw,{now=Date.now()}={}){
 const config=nativeReceiptConfig(raw,{now});
 if(!only(envelope,['version','capturedAt','sourceModifiedAt','projectionIssuedAt','epoch','receiptSha256','receipt'])||envelope.version!==1||envelope.epoch!==config.epoch||!Number.isSafeInteger(envelope.capturedAt)||envelope.capturedAt>now+200||now-envelope.capturedAt>10000||!Number.isSafeInteger(envelope.sourceModifiedAt)||envelope.sourceModifiedAt>envelope.capturedAt+200||envelope.capturedAt-envelope.sourceModifiedAt>2000||!Number.isSafeInteger(envelope.projectionIssuedAt)||envelope.projectionIssuedAt>envelope.capturedAt+200||envelope.capturedAt-envelope.projectionIssuedAt>2000||envelope.receiptSha256!==hash(envelope.receipt))fail('receipt_envelope_freshness');
 validateReceipt(envelope.receipt,config);return envelope;
}
/** Execute on the native host. The complete unchanged receipt stays in private tool memory. */
export async function sampleNativeReceipt(raw,{now=Date.now}={}){
 const config=nativeReceiptConfig(raw,{now:now()});await privateDirectory(config.nativeDirectory);
 const projectionPath=join(config.nativeDirectory,'platform-v5.json'),first=await ownedJson(projectionPath),read=await ownedJson(join(config.nativeDirectory,'response-v5.json')),second=await ownedJson(projectionPath),p=first.value,r=read.value,at=now();
 if(hash(first.value)!==hash(second.value)||p.gameId!==config.gameId||p.engineId!==config.engineId||p.environment!==ORIGIN||p.generation!==config.generation||p.snapshot?.epoch!==config.epoch||p.expiresAt<=at||p.sessionId!==r.sessionId||p.sequence!==r.sequence||hash(p.snapshot?.version)!==hash(r.appliedVersion))fail('receipt_projection_changed');
 return validateNativeReceiptEnvelope({version:1,capturedAt:at,sourceModifiedAt:read.modifiedAt,projectionIssuedAt:p.issuedAt,epoch:config.epoch,receiptSha256:hash(r),receipt:r},config,{now:at});
}
/** Execute on staging after a private tool/SSH transfer; no upstream request is made. */
export async function importNativeReceiptEnvelope(envelope,raw,{now=Date.now(),directory=null}={}){
 validateNativeReceiptEnvelope(envelope,raw,{now});directory??=privateNativeTarget(raw.gameId).root;await privateDirectory(directory);
 const path=join(directory,'result-native-receipt-'+envelope.receipt.resultState.gameCode+'.json'),temp=path+'.'+randomUUID()+'.tmp';
 try{await writeFile(temp,JSON.stringify(envelope)+'\n',{mode:0o600,flag:'wx'});const fd=await open(temp,'r');try{await fd.sync();}finally{await fd.close();}await rename(temp,path);}finally{await unlink(temp).catch(()=>{});}
 return {imported:true,gameId:raw.gameId,gameCode:envelope.receipt.resultState.gameCode,frame:envelope.receipt.resultState.frame,capturedAt:envelope.capturedAt,receiptSha256:envelope.receiptSha256,credentialsPrinted:false,gameStateChanged:false};
}
async function stdinJson(){let size=0;const chunks=[];for await(const chunk of process.stdin){size+=chunk.length;if(size>131072)fail('receipt_input_size');chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{if(process.argv.length!==4||!['sample','import'].includes(process.argv[2]))fail('receipt_usage');const config=(await ownedJson(resolve(process.argv[3]))).value;
  if(process.argv[2]==='sample')process.stdout.write(JSON.stringify(await sampleNativeReceipt(config))+'\n');
  else{if(process.getuid()!==0)fail('receipt_root_import');process.stdout.write(JSON.stringify(await importNativeReceiptEnvelope(await stdinJson(),config))+'\n');}
 }catch(error){process.stderr.write(JSON.stringify({ok:false,code:/^receipt_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'receipt_read_failed',credentialsPrinted:false,gameStateChanged:false})+'\n');process.exitCode=1;}
}
