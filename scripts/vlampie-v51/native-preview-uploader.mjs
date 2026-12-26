/** Read a current private Preview; no provider, microphone or game authority. */
import {lstat,open,constants} from 'node:fs/promises';
import {resolve} from 'node:path';
import {isV51NativeBinding} from './native-call-projection.mjs';
import {assertPrivateWindowsAcl} from '../studio-3d/private-file.mjs';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const CAMERAS=['wide','host','ball','board','prize','crowd','game','sea','sign'];
const fail=()=>{throw Error('The independent V5.1 Preview is unbound or stale.');};
const windows=process.platform==='win32';
const previewFiles=['frame.json','frame-0.jpg','frame-1.jpg','frame-2.jpg'];
async function read(path,max){
 const before=windows?await lstat(path):null;
 if(before&&(!before.isFile()||before.nlink!==1))fail();
 const f=await open(path,constants.O_RDONLY|(windows?0:constants.O_NOFOLLOW));
 try{
  const s=await f.stat();
  if(!s.isFile()||s.nlink!==1||s.size>max)fail();
  if(windows?before.dev!==s.dev||before.ino!==s.ino:s.mode&0o077||process.getuid&&s.uid!==process.getuid())fail();
  return await f.readFile();
 }finally{await f.close();}
}
export function previewFramePayload(meta,bytes,config,{now=Date.now()}={}){
 if(!isV51NativeBinding(config)||!meta||meta.role!=='preview'||meta.independentCamera!==true||meta.audio!==false||meta.width!==640||meta.height!==360||meta.pixelFormat!=='BGRA8'||meta.encoding!=='jpeg'||!CAMERAS.includes(meta.camera)||!UUID.test(meta.captureId||'')||!UUID.test(meta.epoch||'')||!Number.isSafeInteger(meta.sequence)||meta.sequence<1||meta.file!=='frame-'+meta.sequence%3+'.jpg'||!['gameId','engineId','generation','nativeBuildSha256'].every(k=>meta[k]===config[k])||meta.environment!==config.environment||!/^[a-f0-9]{64}$/.test(meta.nativeBuildSha256||'')||!Number.isSafeInteger(meta.capturedAt)||now<meta.capturedAt||now-meta.capturedAt>500||meta.expiresAt<=now||!['game','studio'].every(k=>Number.isSafeInteger(meta.appliedVersion?.[k])&&meta.appliedVersion[k]>=0)||!Buffer.isBuffer(bytes)||bytes.length<128||bytes.length>250*1024||meta.bytes!==bytes.length||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)fail();
 return {version:1,role:'preview',independentCamera:true,captureId:meta.captureId,sequence:meta.sequence,capturedAt:meta.capturedAt,epoch:meta.epoch,appliedVersion:{game:meta.appliedVersion.game,studio:meta.appliedVersion.studio},nativeBuildSha256:meta.nativeBuildSha256,width:640,height:360,camera:meta.camera,jpeg:bytes.toString('base64')};
}
export function createNativePreviewReader(config,{now=Date.now()}={}){
 if(!config.previewDirectory)return null;
 if(!isV51NativeBinding(config)||resolve(config.previewDirectory)!==resolve(config.nativeDirectory,'..','preview-jpeg'))fail();
 let last=null;
 return async(requirement)=>{try{
  if(windows)await assertPrivateWindowsAcl(config.previewDirectory,previewFiles);
  const before=await read(resolve(config.previewDirectory,'frame.json'),65536),meta=JSON.parse(before.toString());if(!/^frame-[012]\.jpg$/.test(meta.file||'')||last===meta.captureId+':'+meta.sequence)return null;
  const bytes=await read(resolve(config.previewDirectory,meta.file||'invalid'),250*1024),after=await read(resolve(config.previewDirectory,'frame.json'),65536);if(!before.equals(after))return null;
  const frame=previewFramePayload(meta,bytes,config,{now:now()});if(requirement&&(frame.epoch!==requirement.epoch||frame.appliedVersion.game!==requirement.version.game||frame.appliedVersion.studio!==requirement.version.studio))return null;last=meta.captureId+':'+meta.sequence;return frame;
 }catch{return null;}};
}
