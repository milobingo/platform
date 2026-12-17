/** Bounded raw-video component. No process, network or filesystem mutation. */
import {open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {V51_R4} from './rehearsal-r4-binding.mjs';
import {encodeFrameTime} from '../load/timecode.mjs';
export const DIRECT_FRAME_BYTES=1280*720*4;
const uuid=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v||'');
const check=(v,code)=>{if(!v){const e=Error(code);e.code=code;throw e;}};
export function validateDirectNativeMetadata(v,b,{now=Date.now()}={}){
 check(b?.gameId===V51_R4.gameId&&b.nativeBuildSha256===V51_R4.nativeBuildSha256&&uuid(b.engineId)&&uuid(b.epoch)&&Number.isSafeInteger(b.generation)&&b.generation>0,'direct_native_binding');
 check(['gameId','engineId','generation','epoch','nativeBuildSha256'].every(k=>v?.[k]===b[k])&&v.environment===V51_R4.origin&&uuid(v.captureId),'direct_native_binding');
 check(v.role==='programme'&&v.audio===false&&v.width===1280&&v.height===720&&v.pixelFormat==='BGRA8'&&v.fps===30&&v.encoding===undefined,'direct_native_format');
 check(Number.isSafeInteger(v.sequence)&&v.sequence>0&&v.slot===v.sequence%3&&v.file==='frame-'+v.slot+'.bgra','direct_native_sequence');
 check(Number.isSafeInteger(v.capturedAt)&&v.capturedAt<=now+200&&v.capturedAt>=now-250&&Number.isSafeInteger(v.expiresAt)&&v.expiresAt<=b.expiresAt&&v.expiresAt>now&&Number.isSafeInteger(v.appliedVersion?.game)&&Number.isSafeInteger(v.appliedVersion?.studio),'direct_native_freshness');return v;
}
async function ownedBytes(path,max){const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);try{const s=await f.stat();check(s.isFile()&&s.nlink===1&&s.uid===1000&&(s.mode&0o777)===0o600&&s.size<=max,'direct_private_raw_file');return f.readFile();}finally{await f.close();}}
export async function readDirectNativeFrame({directory,binding,now=Date.now(),read=ownedBytes}){
 check(directory===V51_R4.runtimeDirectory+'/capture','direct_native_directory');const before=await read(directory+'/frame.json',65536),meta=validateDirectNativeMetadata(JSON.parse(before),binding,{now});const bytes=await read(directory+'/'+meta.file,DIRECT_FRAME_BYTES);check(bytes.length===DIRECT_FRAME_BYTES,'direct_raw_size');const after=await read(directory+'/frame.json',65536);if(!before.equals(after))return null;return {metadata:meta,bytes};
}
/** Same diagnostic pixels as the existing browser publisher, in BGRA order.
 * Only the newly read owned memory buffer changes; the native ring stays intact. */
export function stampDirectFrame(bytes,{source,capturedAt}){
 check(Buffer.isBuffer(bytes)&&bytes.length===DIRECT_FRAME_BYTES&&['2d','3d'].includes(source)&&Number.isSafeInteger(capturedAt),'direct_stamp_frame');
 const fill=(x,y,w,h,r,g,b)=>{for(let row=y;row<y+h;row++){let at=(row*1280+x)*4;for(let i=0;i<w;i++,at+=4){bytes[at]=b;bytes[at+1]=g;bytes[at+2]=r;bytes[at+3]=255;}}};
 if(source==='3d')fill(0,610,100,28,24,213,184);else fill(0,610,100,28,217,154,34);
 fill(0,648,1280,72,136,136,136);encodeFrameTime(capturedAt).forEach((bit,i)=>{const v=bit?255:0;fill(16+i*19,656,19,48,v,v,v);});return bytes;
}
/** Queue one newest frame, one in flight. Submission is not a receive ACK. */
export function createDirectFrameWriter({write,allowFrame,now=Date.now,record=()=>{}}){
 check(typeof write==='function'&&typeof allowFrame==='function','direct_writer_dependencies');let pending=null,running=null,closed=false,failure=null;const seen=new Map(),counts={offered:0,submitted:0,queueDropped:0,staleDropped:0,blockedDropped:0,duplicateDropped:0};
 async function drain(){while(pending&&!closed&&!failure){const item=pending;pending=null;const {metadata,bytes}=item;if(now()-metadata.capturedAt>250||metadata.capturedAt>now()+200){counts.staleDropped++;continue;}if(!allowFrame(metadata)){counts.blockedDropped++;continue;}stampDirectFrame(bytes,metadata);const began=now();await write(bytes);counts.submitted++;record({source:metadata.source,captureId:metadata.captureId,sequence:metadata.sequence,capturedAt:metadata.capturedAt,writeStartedAt:began,writeCompletedAt:now(),submittedOnly:true,receivedConfirmed:false});}}
 function start(){if(running)return;running=drain().catch(()=>{failure='direct_encoder_write_failed';pending=null;}).finally(()=>{running=null;if(pending&&!closed&&!failure)start();});}
 return {offer(metadata,bytes){check(!closed&&!failure,'direct_writer_closed');check(Buffer.isBuffer(bytes)&&bytes.length===DIRECT_FRAME_BYTES&&['2d','3d'].includes(metadata?.source)&&uuid(metadata.captureId)&&Number.isSafeInteger(metadata.sequence)&&metadata.sequence>0&&Number.isSafeInteger(metadata.capturedAt),'direct_offered_frame');counts.offered++;const key=metadata.source+':'+metadata.captureId;if(seen.has(key)&&metadata.sequence<=seen.get(key)){counts.duplicateDropped++;return false;}check(seen.has(key)||seen.size<32,'direct_capture_limit');seen.set(key,metadata.sequence);if(pending)counts.queueDropped++;pending={metadata,bytes};start();return true;},read(){return {...counts,pending:!!pending,inFlight:!!running,failure,receivedConfirmed:false};},async flush(){await running;},async close(){closed=true;pending=null;await running;return this.read();}};
}
