import {isNativePresentationBroadcast} from './native-presentation-policy.js';
import {studioProblem,validStudioUuid,studioEnvironment} from './studio-3d-model.js';
export const V51_PREVIEW_MAX_JPEG_BYTES=250*1024;
export const V51_PREVIEW_MAX_BODY_BYTES=350*1024;
export const V51_PREVIEW_FRESH_MS=500;
const frames=new Map(),MAX_SCOPES=4;
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&Object.keys(value).every(key=>keys.includes(key));
function authority({env,game,state,show,grant,now}){
 const peer=show?.engine;
 if(!isNativePresentationBroadcast(env,game)||game.cancelledAt||game.status==='finished'||grant?.role!=='engine'||grant.environment!==studioEnvironment(env)||!validStudioUuid(grant.id)||grant.gameId!==game.id||!Number.isSafeInteger(grant.expiresAt)||grant.expiresAt<=now||grant.generation!==state.producer?.generation||state.producer.gameId!==game.id||!Number.isSafeInteger(state.producer.until)||state.producer.until<=now||!validStudioUuid(peer?.id)||!Number.isSafeInteger(peer.lastSeen)||peer.lastSeen>now+1000||peer.lastSeen<=now-10000||show.enabled!==true||game.status==='running'&&(game.state.control?.id!==state.producer.id||game.state.control.until<=now))throw studioProblem('De besloten preview heeft geen actuele V5.1-studiokoppeling.',403,'preview_scope');
 return `${game.id}:${grant.id}:${grant.generation}:${peer.id}`;
}
function prune(now){for(const [key,entry]of frames)if(entry.expiresAt<=now)frames.delete(key);}
function reserve(key){if(!frames.has(key)&&frames.size>=MAX_SCOPES)frames.delete(frames.keys().next().value);}
// Check the compressed JPEG's actual SOF dimensions before it enters memory.
// This does not claim that a browser has decoded or displayed the image.
export function previewJpegDimensions(bytes){
 if(bytes.length<16||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)throw studioProblem('De preview bevat geen volledig JPEG-beeld.',400,'preview_jpeg');
 let offset=2;
 while(offset+4<=bytes.length){if(bytes[offset++]!==255)throw studioProblem('De preview bevat ongeldige JPEG-segmenten.',400,'preview_jpeg');while(bytes[offset]===255)offset++;const marker=bytes[offset++];if(marker===217||marker===218)break;if(marker===1||marker>=208&&marker<=215)continue;const size=bytes[offset]*256+bytes[offset+1];if(size<2||offset+size>bytes.length)break;if([192,193,194].includes(marker)){if(size<8||bytes[offset+2]!==8)break;return {width:bytes[offset+5]*256+bytes[offset+6],height:bytes[offset+3]*256+bytes[offset+4],channels:bytes[offset+7]};}offset+=size;}
 throw studioProblem('De JPEG-beeldmaat kon niet worden gecontroleerd.',400,'preview_jpeg');
}
export async function readV51PreviewBody(request){
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))throw studioProblem('Gebruik een begrensd JSON-previewbericht.',415,'preview_body');
 const advertised=request.headers.get('content-length');if(advertised&&Number(advertised)>V51_PREVIEW_MAX_BODY_BYTES)throw studioProblem('Het previewbericht is te groot.',413,'preview_size');
 const reader=request.body?.getReader();if(!reader)throw studioProblem('Het previewbericht ontbreekt.',400,'preview_body');let size=0,timer;const chunks=[];
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{void reader.cancel().catch(()=>{});reject(studioProblem('De previewaanvoer duurde te lang.',408,'preview_timeout'));},1500);});
 try{for(;;){if(request.signal.aborted)throw studioProblem('De previewaanvoer is gestopt.',408,'cancelled');const part=await Promise.race([reader.read(),deadline]);if(part.done)break;size+=part.value.length;if(size>V51_PREVIEW_MAX_BODY_BYTES){void reader.cancel().catch(()=>{});throw studioProblem('Het previewbericht is te groot.',413,'preview_size');}chunks.push(part.value);}}finally{clearTimeout(timer);reader.releaseLock();}
 let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw studioProblem('Het previewbericht is ongeldig.',400,'preview_body');}return body;
}
export async function receiveV51Preview(request,context){
 authority({...context,now:Date.now()});const body=await readV51PreviewBody(request);
 // A revocation/takeover during the bounded upload must take effect before RAM
 // publication too. The route supplies a second read-only grant verification.
 if(context.revalidate)context=await context.revalidate();
 const now=Date.now(),key=authority({...context,now}),frame=body?.frame,peer=context.show.engine;prune(now);
 const previous=frames.get(key);
 if(!exact(body,['action','engineId','sequence','frame'])||body.action!=='preview-frame'||body.engineId!==peer.id||!Number.isSafeInteger(body.sequence)||body.sequence<1||body.sequence<=(peer.lastSequence||0)||previous&&body.sequence<=previous.requestSequence)throw studioProblem('Dit previewbericht is achterhaald of hoort bij een andere engine.',409,'preview_sequence');
 if(!exact(frame,['version','role','independentCamera','captureId','sequence','capturedAt','epoch','appliedVersion','nativeBuildSha256','width','height','camera','jpeg'])||frame.version!==1||frame.role!=='preview'||frame.independentCamera!==true||!validStudioUuid(frame.captureId)||!Number.isSafeInteger(frame.sequence)||frame.sequence<1||frame.width!==640||frame.height!==360||frame.epoch!==context.game.state.epoch||!Number.isSafeInteger(frame.capturedAt)||frame.capturedAt>now+100||now-frame.capturedAt>V51_PREVIEW_FRESH_MS||typeof frame.nativeBuildSha256!=='string'||!/^[a-f0-9]{64}$/.test(frame.nativeBuildSha256)||typeof frame.jpeg!=='string'||frame.jpeg.length>Math.ceil(V51_PREVIEW_MAX_JPEG_BYTES/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(frame.jpeg))throw studioProblem('Het previewframe is verlopen, te groot of hoort bij een andere spelstand.',400,'preview_frame');
 const version=frame.appliedVersion,current=context.game.revision||1,applied=peer.appliedVersion;
 if(!exact(version,['game','studio'])||!Number.isSafeInteger(version.game)||!Number.isSafeInteger(version.studio)||version.game<0||version.studio<0||version.game>current||version.studio>context.show.revision||applied&&(version.game<applied.game||version.studio<applied.studio))throw studioProblem('De preview heeft geen passende toegepaste studioversie.',409,'preview_version');
 const camera=context.show.preview?.camera||context.show.nativeCamera||'wide';if(frame.camera!==camera||!peer.capabilities?.cameras?.some(item=>item.id===frame.camera))throw studioProblem('De preview hoort nog bij een ander voorbereid shot.',409,'preview_camera');
 if(previous){if(now-previous.receivedAt<125)throw studioProblem('De previewaanvoer is begrensd op maximaal acht beelden per seconde.',429,'preview_rate');if(previous.captureId===frame.captureId&&(frame.sequence<=previous.sequence||frame.nativeBuildSha256!==previous.nativeBuildSha256||frame.capturedAt<=previous.capturedAt)||previous.captureId!==frame.captureId&&previous.previousCaptureIds.includes(frame.captureId))throw studioProblem('Dit oude previewbeeld mag niet opnieuw verschijnen.',409,'preview_sequence');}
 const bytes=Buffer.from(frame.jpeg,'base64');if(bytes.length>V51_PREVIEW_MAX_JPEG_BYTES||bytes.toString('base64')!==frame.jpeg)throw studioProblem('De previewafbeelding is te groot of verkeerd gecodeerd.',413,'preview_size');const size=previewJpegDimensions(bytes);if(size.width!==640||size.height!==360||size.channels!==3)throw studioProblem('De echte previewafbeelding moet 640 bij 360 kleurenpixels bevatten.',400,'preview_dimensions');
 // Recheck the still-live request scope after reading/decoding. This is purely
 // ephemeral; no producer, engine heartbeat, game version or ACK is written.
 authority({...context,now:Date.now()});
 reserve(key);frames.set(key,{...frame,jpeg:bytes,requestSequence:body.sequence,receivedAt:now,expiresAt:Math.min(context.grant.expiresAt,now+5000),previousCaptureIds:previous?[...new Set([...previous.previousCaptureIds,...(previous.captureId!==frame.captureId?[previous.captureId]:[])])].slice(-8):[]});
 return {ok:true,version:1,gameId:context.game.id,accepted:true,previewOnly:true,programmeConfirmed:false,displayConfirmed:false,dbWrites:0,sequence:frame.sequence,captureId:frame.captureId,receivedAt:now};
}
export function readV51Preview(context){
 const now=context.now??Date.now(),key=authority({...context,now});prune(now);const entry=frames.get(key);
 if(!entry)return {version:1,gameId:context.game.id,status:'waiting',serverTime:now,previewOnly:true,audio:false,programmeConfirmed:false,frame:null};
 const camera=context.show.preview?.camera||context.show.nativeCamera||'wide',applied=context.show.engine.appliedVersion;
 const fresh=now-entry.capturedAt<=V51_PREVIEW_FRESH_MS&&entry.epoch===context.game.state.epoch&&entry.camera===camera&&(!applied||entry.appliedVersion.game>=applied.game&&entry.appliedVersion.studio>=applied.studio),frame={version:1,role:'preview',independentCamera:true,captureId:entry.captureId,sequence:entry.sequence,capturedAt:entry.capturedAt,receivedAt:entry.receivedAt,epoch:entry.epoch,appliedVersion:entry.appliedVersion,nativeBuildSha256:entry.nativeBuildSha256,width:entry.width,height:entry.height,camera:entry.camera,jpeg:entry.jpeg.toString('base64')};
 return {version:1,gameId:context.game.id,status:fresh?'available':'stale',serverTime:now,fresh,previewOnly:true,audio:false,programmeConfirmed:false,frame};
}
