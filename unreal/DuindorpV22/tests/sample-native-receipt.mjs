#!/usr/bin/env node
/** Read-only actor receipt for this one staging rehearsal; no API, IPC write or process start. */
import {open,lstat,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';

const ORIGIN='https://milo-staging.dgwebservices.nl';
const GAME='e3a59cb6-f6f5-4a92-aad8-24561316915c';
const BUILD='a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const fail=code=>{throw Object.assign(Error(code),{safeCode:code});};
const only=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key));
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const integer=(value,min=0)=>Number.isSafeInteger(value)&&value>=min;
const finite=value=>typeof value==='number'&&Number.isFinite(value);
export function genericReceiptConfig(raw,{now=Date.now()}={}){
 if(!only(raw,['version','origin','gameId','engineId','generation','epoch','nativeBuildSha256','expiresAt','nativeDirectory'])||raw.version!==1||raw.origin!==ORIGIN||raw.gameId!==GAME||!UUID.test(raw.engineId||'')||!UUID.test(raw.epoch||'')||!integer(raw.generation,1)||raw.nativeBuildSha256!==BUILD||!integer(raw.expiresAt)||raw.expiresAt<=now||raw.expiresAt>now+7200000||typeof raw.nativeDirectory!=='string'||!raw.nativeDirectory.startsWith('/')||resolve(raw.nativeDirectory)!==raw.nativeDirectory)fail('native_sample_configuration');
 return raw;
}
async function privateDirectory(path){const info=await lstat(path);if(!info.isDirectory()||info.isSymbolicLink()||info.uid!==process.getuid()||(info.mode&0o777)!==0o700||await realpath(path)!==path)fail('native_sample_directory');}
async function ownedJson(path){
 const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{
  const before=await fd.stat();if(!before.isFile()||before.nlink!==1||before.uid!==process.getuid()||(before.mode&0o777)!==0o600||before.size<2||before.size>65536)fail('native_sample_file');
  const bytes=await fd.readFile(),after=await fd.stat();if(after.ino!==before.ino||after.nlink!==1||after.size!==before.size||after.mtimeMs!==before.mtimeMs)fail('native_sample_changed');
  return {value:JSON.parse(bytes.toString('utf8')),modifiedAt:Math.floor(before.mtimeMs)};
 }finally{await fd.close();}
}
function validateReceipt(receipt,config){
 const keys=['version','profile','gameId','environment','engineId','sessionId','generation','sequence','status','appliedVersion','drawn','lastNumber','audioOwner','captureId','programmeSource','localAudio','programmeConfirmed','commands','controlProtocolVersion','resultProtocolVersion','nativeBuildSha256','supportedMoves','supportedResultGames','supportedFunctions','cameraMove','resultState','cameraState'];
 if(!only(receipt,keys)||receipt.version!==1||receipt.profile!=='duindorp-v22'||receipt.gameId!==config.gameId||receipt.environment!==ORIGIN||receipt.engineId!==config.engineId||receipt.generation!==config.generation||!UUID.test(receipt.sessionId||'')||!UUID.test(receipt.captureId||'')||!integer(receipt.sequence,1)||receipt.status!=='applied'||receipt.nativeBuildSha256!==BUILD||receipt.audioOwner!=='existing-output'||receipt.localAudio!==false||receipt.programmeConfirmed!==false||!['2d','3d'].includes(receipt.programmeSource)||receipt.controlProtocolVersion!==3||receipt.resultProtocolVersion!==1||!only(receipt.appliedVersion,['game','studio'])||!integer(receipt.appliedVersion.game,1)||!integer(receipt.appliedVersion.studio)||!Array.isArray(receipt.drawn)||receipt.drawn.length>75||new Set(receipt.drawn).size!==receipt.drawn.length||receipt.drawn.some(n=>!integer(n,1)||n>75)||receipt.lastNumber!==(receipt.drawn.at(-1)??null))fail('native_sample_binding');
 if(!Array.isArray(receipt.commands)||receipt.commands.length>64||receipt.commands.some(c=>!only(c,['id','status','camera'])||!UUID.test(c.id||'')||!['applied','failed'].includes(c.status)))fail('native_sample_commands');
 const camera=receipt.cameraState;
 if(!only(camera,['camera','fov','position'])||typeof camera.camera!=='string'||!finite(camera.fov)||!only(camera.position,['x','y','z'])||!['x','y','z'].every(key=>finite(camera.position[key])))fail('native_sample_camera');
 // No result-state requirement: Grand and prepared/hidden results need the same
 // factual actor receipt. Publication and official result checks are separate.
 return receipt;
}
export function validateGenericReceiptEnvelope(envelope,raw,{now=Date.now()}={}){
 const config=genericReceiptConfig(raw,{now});
 if(!only(envelope,['version','capturedAt','sourceModifiedAt','projectionIssuedAt','epoch','receiptSha256','receipt'])||envelope.version!==1||envelope.epoch!==config.epoch||!integer(envelope.capturedAt)||envelope.capturedAt>now+200||now-envelope.capturedAt>10000||!integer(envelope.sourceModifiedAt)||envelope.sourceModifiedAt>envelope.capturedAt+200||envelope.capturedAt-envelope.sourceModifiedAt>2000||!integer(envelope.projectionIssuedAt)||envelope.projectionIssuedAt>envelope.capturedAt+200||envelope.capturedAt-envelope.projectionIssuedAt>2000||envelope.receiptSha256!==hash(envelope.receipt))fail('native_sample_freshness');
 validateReceipt(envelope.receipt,config);return envelope;
}
export async function sampleGenericNativeReceipt(raw,{now=Date.now}={}){
 const config=genericReceiptConfig(raw,{now:now()});await privateDirectory(config.nativeDirectory);
 const path=join(config.nativeDirectory,'platform-v5.json');
 const first=await ownedJson(path),read=await ownedJson(join(config.nativeDirectory,'response-v5.json')),second=await ownedJson(path),p=first.value,r=read.value,at=now();
 if(hash(first.value)!==hash(second.value)||p.gameId!==config.gameId||p.engineId!==config.engineId||p.environment!==ORIGIN||p.generation!==config.generation||p.snapshot?.epoch!==config.epoch||!integer(p.expiresAt)||p.expiresAt<=at||p.sessionId!==r.sessionId||p.sequence!==r.sequence||hash(p.snapshot?.version)!==hash(r.appliedVersion))fail('native_sample_projection_changed');
 return validateGenericReceiptEnvelope({version:1,capturedAt:at,sourceModifiedAt:read.modifiedAt,projectionIssuedAt:p.issuedAt,epoch:config.epoch,receiptSha256:hash(r),receipt:r},config,{now:at});
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  if(process.argv.length!==3)fail('native_sample_usage');
  const config=(await ownedJson(resolve(process.argv[2]))).value;
  process.stdout.write(JSON.stringify(await sampleGenericNativeReceipt(config))+'\n');
 }catch(error){process.stderr.write(JSON.stringify({ok:false,code:/^native_sample_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'native_sample_read_failed',credentialsPrinted:false,gameStateChanged:false})+'\n');process.exitCode=1;}
}
