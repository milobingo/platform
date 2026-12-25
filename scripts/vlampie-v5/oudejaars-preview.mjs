/** Local V22 preview. This process owns a dedicated IPC directory, never a live sidecar
 * or a programme grant. A native receipt confirms actor state, not OBS or viewer video. */
import {createHash,randomUUID} from 'node:crypto';
import {lstat,open,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileNativeReceiver,filePrivateResultReceiver,PROFILE} from './adapter.mjs';
import {canonicalGeometryRequest} from './geometry-worker.mjs';
import {nativeRigSnapshot} from './native-controls.mjs';
import {nativeFrameMeetsRequirement} from './private-programme-contract.mjs';
import {privateResultPath} from './result-artifacts.mjs';

export const PREVIEW_ORIGIN='https://oudejaars-preview.invalid';
const check=(condition,message)=>{if(!condition)throw Error(message);};
const same=(v,w,fields)=>fields.every(k=>v?.[k]===w[k]);
const bindingFields=['gameId','environment','engineId','generation','version','profile'];
const previewFields=['preparationHash','gameCode','frameCount','resultId','presentationId','geometrySha256'];

export function previewSession(binding,request,previous=null){
 const {p,winner}=canonicalGeometryRequest(request);
 check(binding.environment===PREVIEW_ORIGIN&&binding.profile===PROFILE&&binding.gameId===p.gameId&&
  binding.version===1&&binding.generation===1,'Gebruik uitsluitend de lokale V22-proefmap voor deze show.');
 // V22 clears its hidden mesh on session changes. Continue our own hidden
 // session only. A fresh native ACK and exact artifact checks remain required.
 const resume=previous&&same(previous,binding,bindingFields)&&previous.programmeSource==='2d'&&
  !previous.privateBroadcast&&!previous.resultPresentation&&previous.snapshot?.hold==='pause'&&
  same(previous.snapshot,p,['roundIndex','goalIndex','epoch'])&&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(previous.sessionId)&&
  Number.isSafeInteger(previous.sequence)&&previous.sequence>=3&&previous.sequence<1000000;
 const sessionId=resume?previous.sessionId:randomUUID();
 const envelope={version:1,profile:PROFILE,brandId:'vlampie',gameId:p.gameId,engineId:binding.engineId,
  environment:PREVIEW_ORIGIN,generation:1,sessionId};
 const entrants=p.entrants.map(({label,ticket})=>({name:label,ticket}));
 const result={id:p.resultId,roundIndex:p.roundIndex,goalIndex:p.goalIndex,minigame:p.gameCode,
  presenting:true,winner:entrants[winner],entrants};
 let sequence=resume?previous.sequence:0;
 const next=()=>{const issuedAt=Date.now();return {...envelope,sequence:++sequence,issuedAt,expiresAt:issuedAt+9000};};
 return {
  load(artifact){return {...next(),privateResult:p,artifact};},
  frame(mode,acknowledged=false){
   const playing=mode==='start'||mode==='continue';
   check(playing||mode==='hidden','Onbekende voorbeeldstap.');
   check(!playing||acknowledged===true,'Exporteer de officieel aangekondigde uitslag opnieuw.');
   const packet=next(),snapshot={
    roundIndex:p.roundIndex,round:p.roundIndex+1,goalIndex:p.goalIndex,goal:p.goalIndex+1,epoch:p.epoch,
    version:{game:packet.issuedAt,studio:packet.issuedAt},drawn:[],lastNumber:null,commitId:null,
    phase:'result',scene:playing?'minigame':'pause',hold:playing?null:'pause',camera:playing?'game':'wide',
    rig:nativeRigSnapshot({}),audio:{owner:'existing-output',speaking:false,mouth:0},
    ...(playing?{result:{...result,acknowledged}}:{})
   };
   return {...packet,replayAudio:false,programmeSource:'2d',recovery:sequence===1,commands:[],snapshot,
    ...(playing?{resultPresentation:{id:p.id,resultId:p.resultId,mode}}:{})};
  }
 };
}

async function ensureOwnedIPC(directory,binding){
 for(const name of ['binding-v5.json','platform-v5.json']){
  try{
   const data=JSON.parse(await readFile(await privateResultPath(directory,name),'utf8'));
   check(same(data,binding,bindingFields),'In deze map is een andere studio gekoppeld.');
   if(name==='platform-v5.json')return data;
  }catch(error){if(error.code!=='ENOENT')throw error;}
 }
}

// Read two matching headers around a sealed 720p backbuffer. Native state alone
// says nothing about pixels. The sampled buffers remain on the studio PC.
async function sampleCapture(nativeDirectory,receipt,request,startedAt){
 const base=join(nativeDirectory,'..','capture'),header=join(base,'frame.json');
 try{
  const stat=await lstat(header);
  if(!stat.isFile()||stat.size>8192)return null;
  const raw=await readFile(header,'utf8'),meta=JSON.parse(raw);
  const requirement={epoch:request.canonical.epoch,notBefore:startedAt,version:{game:startedAt,studio:startedAt}};
  if(meta.version!==1||!same(meta,receipt,['gameId','environment','engineId','generation','captureId','nativeBuildSha256'])||
    !nativeFrameMeetsRequirement(meta,requirement)||meta.role!=='programme'||meta.audio!==false||
    !Number.isSafeInteger(meta.expiresAt)||meta.expiresAt<=Date.now()||meta.width!==1280||meta.height!==720||meta.fps!==30||
    ![0,1,2].includes(meta.slot)||!['BGRA8','RGBA8'].includes(meta.pixelFormat))return null;
  const name='frame-'+meta.slot+(meta.pixelFormat==='BGRA8'?'.bgra':'.rgba');
  if(meta.file!==name)return null;
  const file=join(base,name);
  const info=await lstat(file);
  if(!info.isFile()||info.size!==1280*720*4)return null;
  const pixels=await readFile(file);
  if(raw!==await readFile(header,'utf8'))return null;
  return createHash('sha256').update(pixels).digest('hex');
 }catch(error){if(error.code==='ENOENT'||error instanceof SyntaxError)return null;throw error;}
}

/** Durable intent comes before the first visible packet. Even a lost first ACK must
 * never cause another attempt to start the same presentation in this workspace. */
export async function reservePreview(nativeDirectory,request){
 const {p}=canonicalGeometryRequest(request);
 const fd=await open(join(nativeDirectory,'results',p.id,'preview-started.json'),'wx',0o600);
 try{await fd.writeFile(JSON.stringify({preparationHash:request.preparationHash,startedAt:Date.now()}));await fd.sync();}
 finally{await fd.close();}
}

export async function previewLocalResult({nativeDirectory,binding,request,artifact,action,acknowledged,started=performance.now()}){
 const p=request.canonical;
 check(action==='load'||action==='preview-once'&&acknowledged===true,'Een privépreview vereist een reeds aangekondigde uitslag.');
 if(await lstat(join(nativeDirectory,'results',p.id,'preview-started.json')).catch(error=>{
  if(error.code!=='ENOENT')throw error;
 }))throw Error('Privépreview eerder gestart. Een tweede start is geblokkeerd.');
 const session=previewSession(binding,request,await ensureOwnedIPC(nativeDirectory,binding));
 const apply=await fileNativeReceiver(nativeDirectory),load=await filePrivateResultReceiver(nativeDirectory);
 const first=await apply(session.frame('hidden'));
 check(first.simulated!==true&&first.programmeSource==='2d'&&first.controlProtocolVersion===3&&
  first.resultProtocolVersion===1&&first.supportedResultGames?.includes(p.gameCode)&&
  typeof first.captureId==='string'&&/^[a-f0-9]{64}$/.test(first.nativeBuildSha256),
  'Geen passende echte V22-ontvanger met lokale capture. Controleer de module en de opstartopties.');
 const loaded=await load(session.load(artifact));
 check(loaded.simulated!==true&&loaded.nativeBuildSha256===first.nativeBuildSha256&&loaded.resultProtocolVersion===1&&
  loaded.frameRate===30&&loaded.frameCount===artifact.frameCount,
  'Unreal bevestigde de voorbereide geometrie niet met dezelfde module.');
 const expected={gameCode:p.gameCode,presentationId:p.id,resultId:p.resultId,preparationHash:request.preparationHash,
  geometrySha256:artifact.sha256,frameCount:artifact.frameCount};
 const frame=async mode=>{
  const receipt=await apply(session.frame(mode,acknowledged)),state=receipt.resultState;
  check(receipt.simulated!==true&&same(receipt,first,['captureId','nativeBuildSha256','programmeSource'])&&
   same(state,expected,previewFields)&&state.loaded===true&&state.localAudio===false&&
   state.visible===(mode!=='hidden')&&Number.isInteger(state.frame)&&state.frame>=0&&state.frame<artifact.frameCount,
   'De privépreview is onderbroken. Controleer de module, verbinding en het geladen resultaat.');
  return state;
 };
 const hidden=await frame('hidden');
 check(hidden.released===false&&hidden.frame===0&&hidden.visibleMeshes===0,'Het eerste frame is niet verborgen geladen.');
 const readyUntil=Date.now()+2500;
 // Catch an incorrectly sized render target before consuming the single start.
 while(!await sampleCapture(nativeDirectory,first,request,first.appliedVersion.game)){
  check(Date.now()<readyUntil,'Geen actueel Unreal-beeld van 1280 × 720. Controleer het venster vóór de preview.');
  await delay(55);
 }
 const summary={nativeLoaded:true,nativeBuildSha256:first.nativeBuildSha256,localCapture720p:true,
  nativeReadyMs:Math.round(performance.now()-started),
  reusedNativeGeometry:first.resultState?.loaded===true&&same(first.resultState,expected,previewFields)};
 if(action==='load')return {...summary,status:'loaded-hidden',previewCompleted:false};
 await reservePreview(nativeDirectory,request);
 const startedAt=Date.now(),deadline=startedAt+1000*(artifact.totalSeconds+45),samples=new Set();
 let previous=-1,observations=0,visible=false;
 try{
  for(;;){
   const state=await frame(observations?'continue':'start');
   check(state.released===true&&state.frame>=previous&&Date.now()<deadline,'Onvolledige of teruglopende Unreal-weergave.');
   observations++;previous=state.frame;visible||=state.visibleMeshes>0;
   if(state.visibleMeshes>0&&observations%5===0){
    const sample=await sampleCapture(nativeDirectory,first,request,startedAt);
    if(sample)samples.add(sample);
   }
   if(state.finalFrameApplied===true){
    check(previous===artifact.frameCount-1&&observations>1&&visible&&samples.size>=2,
     'Geen volledige, zichtbare privépreview bevestigd. Controleer de ontvangen beelden zonder opnieuw te starten.');
    break;
   }
   await delay(200);
  }
 }finally{
  await frame('hidden');
 }
 return {...summary,status:'preview-complete',previewCompleted:true,playbackElapsedMs:Date.now()-startedAt,
  observations,lastFrame:previous,distinctCaptureSamples:samples.size};
}
