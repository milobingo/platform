/** R4-only split tmpfs IPC/tmp Preview; original SHA256 fbe39d7a51bc98a7287d906d8d8590ac99d5e6ebed605e3e521e7a36cf466a84. */
/** Read a current private Preview; no provider, microphone or game authority. */
import {open,constants} from 'node:fs/promises';
import {resolve} from 'node:path';
import {V51_R4} from './rehearsal-r4-binding.mjs';
import {isV51NativeBinding} from './native-call-projection.mjs';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const CAMERAS=['wide','host','ball','board','prize','crowd','game','sea','sign'];
const fail=()=>{throw Error('The independent V5.1 Preview is unbound or stale.');};
async function read(path,max){const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const s=await f.stat();if(!s.isFile()||s.nlink!==1||s.size>max||s.mode&0o077||process.getuid&&s.uid!==process.getuid())fail();return await f.readFile();}finally{await f.close();}}
export function previewFramePayload(meta,bytes,config,{now=Date.now()}={}){
 if(!isV51NativeBinding(config)||!meta||meta.role!=='preview'||meta.independentCamera!==true||meta.audio!==false||meta.width!==640||meta.height!==360||meta.pixelFormat!=='BGRA8'||meta.encoding!=='jpeg'||!CAMERAS.includes(meta.camera)||!UUID.test(meta.captureId||'')||!UUID.test(meta.epoch||'')||!Number.isSafeInteger(meta.sequence)||meta.sequence<1||meta.file!=='frame-'+meta.sequence%3+'.jpg'||!['gameId','engineId','generation','nativeBuildSha256'].every(k=>meta[k]===config[k])||meta.environment!==config.environment||!/^[a-f0-9]{64}$/.test(meta.nativeBuildSha256||'')||!Number.isSafeInteger(meta.capturedAt)||now<meta.capturedAt||now-meta.capturedAt>500||meta.expiresAt<=now||!['game','studio'].every(k=>Number.isSafeInteger(meta.appliedVersion?.[k])&&meta.appliedVersion[k]>=0)||!Buffer.isBuffer(bytes)||bytes.length<128||bytes.length>250*1024||meta.bytes!==bytes.length||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)fail();
 return {version:1,role:'preview',independentCamera:true,captureId:meta.captureId,sequence:meta.sequence,capturedAt:meta.capturedAt,epoch:meta.epoch,appliedVersion:{game:meta.appliedVersion.game,studio:meta.appliedVersion.studio},nativeBuildSha256:meta.nativeBuildSha256,width:640,height:360,camera:meta.camera,jpeg:bytes.toString('base64')};
}
export function createNativePreviewReader(config,{now=Date.now()}={}){
 if(!config.previewDirectory)return null;
 if(!isV51NativeBinding(config)||config.gameId!==V51_R4.gameId||config.nativeDirectory!==V51_R4.nativeDirectory||resolve(config.previewDirectory)!==resolve(V51_R4.runtimeDirectory,'preview-jpeg'))fail();
 let last=null;
 return async(requirement)=>{try{const before=await read(resolve(config.previewDirectory,'frame.json'),65536),meta=JSON.parse(before.toString());if(!/^frame-[012]\.jpg$/.test(meta.file||'')||last===meta.captureId+':'+meta.sequence)return null;const bytes=await read(resolve(config.previewDirectory,meta.file||'invalid'),250*1024),after=await read(resolve(config.previewDirectory,'frame.json'),65536);if(!before.equals(after))return null;const frame=previewFramePayload(meta,bytes,config,{now:now()});if(requirement&&(frame.epoch!==requirement.epoch||frame.appliedVersion.game!==requirement.version.game||frame.appliedVersion.studio!==requirement.version.studio))return null;last=meta.captureId+':'+meta.sequence;return frame;}catch{return null;}};
}
