#!/usr/bin/env node
/** Duindorp V22 is a read-only renderer. Never call Studio22.prepare(ball) here. */
import {V51_R4} from '../vlampie-v51/rehearsal-r4-binding.mjs';
import {nativeR4ScopeBinding} from '../vlampie-v51/native-r4-scope.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {readFile,mkdir,open,rename,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readPrivateFile,readEngineErrorCode} from '../studio-3d/sidecar.mjs';
import {nativeHeartbeatRecovery,isV51R2HeartbeatBinding} from '../vlampie-v51/native-heartbeat-recovery-r4.mjs';
import {NATIVE_CAMERAS,NATIVE_EXPRESSIONS,NATIVE_ACTIONS,NATIVE_LIGHTS,NATIVE_SCENES,NATIVE_EFFECTS,NATIVE_DECOR,NATIVE_MOVES,NATIVE_TYPES,validateNativeControl,validateNativeFraming,validateNativeMove,nativeRigSnapshot} from './native-controls.mjs';
import {canonicalPrivateResult,resultFingerprint,verifiedResultSource,resultSourceCapabilities,loadResultArtifact,validateResultReceipt,privateResultPath} from './result-artifacts.mjs';
import {verifyGeometrySource} from './geometry-worker.mjs';
import {createNativePreviewReader} from '../vlampie-v51/native-preview-uploader-r4.mjs';
import {isV51NativeBinding,validateNativeCallMagic,validateNativeResultTimeline,validateNativeResultObservation} from '../vlampie-v51/native-call-projection.mjs';
import {duplicateProbeEnabled,duplicateDigest,validateDuplicateResultRequest,duplicateResultReceiptUnchanged} from './duplicate-result-probe.mjs';
import {observeV51AdapterRequest,v51AdapterExitDiagnostic} from '../vlampie-v51/adapter-exit-diagnostic-r4.mjs';
import {v51ClosedFallbackBoardRecovery,makeV51BoardOnlyRecovery} from '../vlampie-v51/native-fallback-board-recovery-r4.mjs';
import {nativeHeartbeatTimeoutRecovery} from '../vlampie-v51/native-heartbeat-timeout-recovery-r4.mjs';
import {nativeInflightBackoff} from '../vlampie-v51/native-request-inflight-recovery-r4.mjs';

export const PROFILE='duindorp-v22';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const CAMERAS=NATIVE_CAMERAS;
const TYPES=new Set(NATIVE_TYPES);
const fail=message=>{throw Object.assign(new Error(message),{safeForLog:true});};
const nativeWait=message=>{throw Object.assign(new Error(message),{safeForLog:true,retryableNative:true,code:'native_waiting'});};
export function engineConflictBackoff(action,status,code,retries,remainingMs){
 const delay=[100,200,400][retries];
 return ['heartbeat','poll'].includes(action)&&status===409&&code==='conflict'&&Number.isInteger(retries)&&retries>=0&&delay!==undefined&&remainingMs>delay?delay:null;
}
const version=v=>v&&Number.isSafeInteger(v.game)&&v.game>=0&&Number.isSafeInteger(v.studio)&&v.studio>=0;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const selected=(value,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(value||{},k)).map(k=>[k,value[k]]));
const LABELS={warm:'Warm',proud:'Trots',excited:'Enthousiast',calm:'Rustig',rest:'Rust',wave:'Zwaaien',offer:'Aanwijzen',listen:'Luisteren',nod:'Knikken',applause:'Applaus',stand:'Publiek staat op',idle:'Warme basis',opening:'Opening',ball:'Trekking',control:'Kaartcontrole',caller:'Gesprek',intro:'Uitleg',hold:'Rustig wachten',finale:'Finale',wait:'Afsluiting','sign-auto':'Lichtbord automatisch','sign-steady':'Lichtbord constant','sign-chase':'Lichtbord looplicht','sign-blink':'Lichtbord knipperen','sign-off':'Lichtbord uit',sign:'Lichtbord','prize-display':'Prijzentafel',rules:'Speluitleg','round-change':'Rondewissel',pause:'Pauze',call:'Belmoment',end:'Afsluiting',sparks:'Gouden vonken',confetti:'Confetti'};
const catalog=values=>values.map(id=>({id,label:LABELS[id]||id}));
export const DUINDORP_CAPABILITIES=Object.freeze({
 cameras:CAMERAS.map(id=>({id,label:{wide:'Studio totaal',host:'Vlampie',ball:'Bingomolen',board:'Nummerbord',prize:'Prijzentafel',crowd:'Publiek',game:'Speltafel',sea:'Kust en wand',sign:'Lichtbord'}[id]})),
 functions:[...TYPES].map(id=>({id,label:id})),moves:Object.keys(NATIVE_MOVES).map(id=>({id,label:{'grand-opening':'Grand opening','grand-intro':'Grand introductie','grand-finale':'Grand finale'}[id]||id})),lights:catalog(NATIVE_LIGHTS),actions:catalog(NATIVE_ACTIONS),actors:[{id:'vlampie',label:'Vlampie'}],expressions:catalog(NATIVE_EXPRESSIONS),decor:catalog(NATIVE_DECOR),scenes:catalog(NATIVE_SCENES),effects:catalog(NATIVE_EFFECTS),minigames:[],preview:{kind:'none'},programme:{kind:'none'}
});
export function binding(value){
 if(!value||!UUID.test(value.gameId||'')||!UUID.test(value.engineId||'')||!Number.isSafeInteger(value.generation)||value.generation<1)fail('Invalid show/engine/generation binding.');
 const environment=new URL(value.environment);if(environment.origin!==value.environment||environment.username||environment.password||!(environment.protocol==='https:'||environment.protocol==='http:'&&['127.0.0.1','[::1]'].includes(environment.hostname)))fail('Invalid platform environment.');
 return {gameId:value.gameId,engineId:value.engineId,generation:value.generation,environment:value.environment};
}
export function validateAdapterConfig(raw,{now=Date.now()}={}){
 if(!nativeR4ScopeBinding(raw,{now,requireGrant:false}))fail('Only the actually issued R4 renderer metadata may start this adapter.');
 const bound=binding(raw),sidecar=new URL(raw.sidecarUrl||'http://127.0.0.1:17858/bridge');
 if(sidecar.protocol!=='http:'||sidecar.hostname!=='127.0.0.1'||sidecar.pathname!=='/bridge'||sidecar.search||sidecar.hash||sidecar.username||sidecar.password)fail('Use the existing authenticated sidecar on 127.0.0.1/bridge.');
 if(!raw.localTokenFile||!raw.journalFile||raw.nativeDirectory!==V51_R4.nativeDirectory)fail('Private token, journal and native directory paths are required.');
 if(raw.resultArtifactDirectory&&resolve(raw.resultArtifactDirectory)!==resolve(raw.nativeDirectory,'results'))fail('Keep native result artifacts in the private IPC results directory.');
 if(raw.allowDuplicateResultProbe!==undefined&&raw.allowDuplicateResultProbe!==false||raw.duplicateResultRequestFile!==undefined){if(!duplicateProbeEnabled({...raw,...bound})||raw.duplicateResultRequestFile!==resolve(raw.nativeDirectory,'duplicate-result-request-v5.json'))fail('Duplicate result probes require the explicit isolated private fixture and exact owned request path.');}
 if(raw.previewDirectory&&(!isV51NativeBinding(bound)||resolve(raw.previewDirectory)!==resolve(V51_R4.runtimeDirectory,'preview-jpeg')))fail('Only the independent V5.1 private Preview directory is accepted.');
 return {...bound,ownerId:raw.ownerId,fixtureMarker:raw.fixtureMarker,expiresAt:raw.expiresAt,...(raw.previewDirectory?{previewDirectory:resolve(raw.previewDirectory),nativeBuildSha256:raw.nativeBuildSha256}:{}),allowPrivatePreparation:raw.allowPrivatePreparation===true,allowPrivateBroadcast:raw.allowPrivateBroadcast===true,allowDuplicateResultProbe:raw.allowDuplicateResultProbe===true,duplicateResultRequestFile:raw.allowDuplicateResultProbe===true?raw.duplicateResultRequestFile:null,resultArtifactDirectory:raw.resultArtifactDirectory?resolve(raw.resultArtifactDirectory):null,resultSourceDirectory:raw.resultSourceDirectory?resolve(raw.resultSourceDirectory):null,sidecarUrl:sidecar.href,localTokenFile:resolve(raw.localTokenFile),journalFile:resolve(raw.journalFile),nativeDirectory:resolve(raw.nativeDirectory),pollMs:Math.max(100,Math.min(1000,Number(raw.pollMs)||250)),nativeTimeoutMs:Math.max(500,Math.min(10000,Number(raw.nativeTimeoutMs)||8000))};
}
async function atomicJson(path,value){
 await mkdir(dirname(path),{recursive:true,mode:0o700});
 const temp=path+'.tmp-'+randomUUID(),file=await open(temp,'wx',0o600);
 try{await file.writeFile(JSON.stringify(value));await file.sync();}finally{await file.close();}
 await rename(temp,path);
}
export async function assertPrivateDirectory(path){
 await mkdir(path,{recursive:true,mode:0o700});const st=await lstat(path);
 if(!st.isDirectory()||st.isSymbolicLink()||process.platform!=='win32'&&((st.mode&0o077)||process.getuid&&st.uid!==process.getuid()||await realpath(path)!==path))fail('Native directory must be an owned private directory (0700).');
 // Windows ACL validation reuses the established private-file check via a temporary owned file.
 const probe=resolve(path,'.acl-check-'+randomUUID()),handle=await open(probe,'wx',0o600);await handle.writeFile('private');await handle.close();
 try{await readPrivateFile(probe);}finally{const {unlink}=await import('node:fs/promises');await unlink(probe);}
}
export class DuindorpProjection {
 constructor(config,{journal=null,now=Date.now}={}){
  this.binding=binding(config);this.allowPrivateBroadcast=config.allowPrivateBroadcast===true;this.now=now;this.sessionId=randomUUID();this.sequence=0;this.last=null;this.lastAt=0;this.journal=journal||{version:1,binding:this.binding,commits:{},commands:{}};
  if(this.journal.version!==1||!same(this.journal.binding,this.binding)||!this.journal.commits||!this.journal.commands)fail('The presentation journal belongs to another pairing.');
 }
 translate(packet){
  const b=this.binding,s=packet?.snapshot,now=this.now();
  if(packet?.version!==1||!s||packet.gameId!==b.gameId||packet.environment!==b.environment||packet.generation!==b.generation||packet.grant?.role!=='engine'||packet.grant.expiresAt<=now||packet.serverTime<now-10000||packet.serverTime>now+10000)fail('Expired, delayed or wrong platform binding.');
  const privateBroadcast=s.privateBroadcast;
  if(privateBroadcast!==undefined){
   const keys=['version','id','gameId','engineId','generation','mode','expiresAt'];
   if(!this.allowPrivateBroadcast||!privateBroadcast||Object.keys(privateBroadcast).some(k=>!keys.includes(k))||privateBroadcast.version!==1||!UUID.test(privateBroadcast.id||'')||privateBroadcast.gameId!==b.gameId||privateBroadcast.engineId!==b.engineId||privateBroadcast.generation!==b.generation||privateBroadcast.mode!=='private-rehearsal'||!Number.isSafeInteger(privateBroadcast.expiresAt)||privateBroadcast.expiresAt<=now||privateBroadcast.expiresAt>packet.grant.expiresAt)fail('Private broadcast permission is absent, expired or belongs to another show/engine.');
  }
  if(s.schemaVersion!==1||s.profile!==PROFILE||s.brandId!=='vlampie'||s.gameId!==b.gameId||s.environment!==b.environment||s.generation!==b.generation||!version(s.version)||s.replayEffects!==false||!['2d','3d'].includes(s.programme?.source)||s.programme.source==='3d'&&!privateBroadcast)fail('Only the authorized Vlampie rehearsal and explicitly permitted private 3D programme are supported.');
  if(!Number.isInteger(s.roundIndex)||s.roundIndex< -1||s.roundIndex>127||!Number.isInteger(s.goalIndex)||s.goalIndex<0||s.goalIndex>127||typeof s.epoch!=='string'||s.epoch.length>100)fail('Invalid canonical round/goal/epoch.');
  if(!Array.isArray(s.drawn)||s.drawn.length>75||new Set(s.drawn).size!==s.drawn.length||s.drawn.some(n=>!Number.isInteger(n)||n<1||n>75)||s.lastNumber!==(s.drawn.at(-1)??null)||s.commitId!==null&&(!UUID.test(s.commitId||'')||!s.lastNumber))fail('Invalid confirmed number register.');
  if(!['standby','drawing','spin','checking','winner','minigame','pause','call','end'].includes(s.scene)||s.hold!==null&&!['call','bingo-window','result','minigame','pause','cancelled','ended'].includes(s.hold))fail('Invalid canonical scene/hold.');
  if(s.pattern&&(!Array.isArray(s.pattern.cells)||s.pattern.cells.length>25||s.pattern.cells.some(n=>!Number.isInteger(n)||n<0||n>24)))fail('Invalid canonical pattern.');
  if(s.roundIndex===-1&&(s.drawn.length||s.lastNumber!==null||s.commitId!==null))fail('A lobby cannot contain an active round register.');
  if(this.last&&(s.version.game<this.last.version.game||s.version.studio<this.last.version.studio))fail('Stale platform revision.');
  const boundary=!this.last||this.last.epoch!==s.epoch||this.last.roundIndex!==s.roundIndex;
  const deliveryRecovery=!this.last||now-this.lastAt>2500,recovery=boundary||deliveryRecovery;
  if(!boundary&&(!this.last.drawn.every((n,i)=>s.drawn[i]===n)||s.drawn.length<this.last.drawn.length))fail('Confirmed numbers cannot be replaced within one epoch.');
  if(!boundary&&s.drawn.length>this.last.drawn.length&&!s.commitId)fail('A new confirmed number requires its official commit identity.');
  let reveal=null;
  if(s.commitId){
   const identity={roundIndex:s.roundIndex,number:s.lastNumber},seen=this.journal.commits[s.commitId];
   if(seen&&!same(seen,identity))fail('An official commit ID changed content.');
   if(!seen&&!recovery&&!s.hold&&s.scene!=='spin'&&s.drawn.length===this.last.drawn.length+1)reveal={commitId:s.commitId,number:s.lastNumber};
   this.journal.commits[s.commitId]=identity;
  }
  const commands=(packet.commands||[]).map(c=>{
   if(!UUID.test(c?.id||'')||c.gameId!==b.gameId||c.generation!==b.generation||!Number.isSafeInteger(c.sequence)||!version(c.version)||c.expiresAt<=now||!TYPES.has(c.type))fail('Unsupported or stale native command.');
   validateNativeControl(c.type,c.payload);
   const content=JSON.stringify(selected(c,['type','payload','gameId','generation','version','sequence'])),seen=this.journal.commands[c.id];
   if(seen&&seen.content!==content)fail('A native command ID changed content.');
   return {...selected(c,['id','type','payload','sequence']),recovered:!!seen||deliveryRecovery&&['effect.play','actor.action','scene.cue','light.pulse','camera.move.take','camera.move.resume'].includes(c.type),previousStatus:seen?.status||null};
  });
  if(commands.length>64)fail('Too many queued native commands.');
  let result=null;
  const r=s.result;
  if((r?.acknowledged===true||isV51NativeBinding(b)&&r?.presentationAuthorized===true)&&UUID.test(r.id||'')&&r.roundIndex===s.roundIndex&&r.goalIndex===s.goalIndex&&typeof r.winner?.name==='string'&&typeof r.winner?.ticket==='string'&&Array.isArray(r.entrants)&&r.entrants.length<=128){
   result={id:r.id,roundIndex:r.roundIndex,goalIndex:r.goalIndex,minigame:r.minigame,prize:{title:String(r.prize?.title||'').slice(0,100)},acknowledged:r.acknowledged===true,...(isV51NativeBinding(b)&&r.presentationAuthorized===true?{presentationAuthorized:true}:{}),presenting:r.presenting===true,winner:selected(r.winner,['name','ticket']),entrants:r.entrants.map(e=>selected(e,['name','ticket']))};
  }
  const audible=!s.hold||s.hold==='call'&&isV51NativeBinding(b);
  const snapshot={roundIndex:s.roundIndex,round:s.roundIndex<0?null:s.roundIndex+1,goalIndex:s.goalIndex,goal:s.goalIndex+1,epoch:s.epoch,version:s.version,drawn:[...s.drawn],lastNumber:s.lastNumber,commitId:s.commitId,phase:String(s.phase).slice(0,40),hold:s.hold===null?null:String(s.hold).slice(0,40),scene:String(s.scene).slice(0,40),camera:CAMERAS.includes(s.programme.camera)?s.programme.camera:'wide',preview:CAMERAS.includes(s.preview?.camera)?s.preview.camera:null,...(s.programme.framing!==undefined?{framing:validateNativeFraming(s.programme.framing)}:{}),...(s.preview?.framing!==undefined?{previewFraming:validateNativeFraming(s.preview.framing)}:{}),rig:nativeRigSnapshot({...s,result}),pattern:s.pattern?selected(s.pattern,['id','title','cells','variant','freeCenter']):null,...(result?{result}:{}),audio:{owner:'existing-output',speaking:audible&&s.audio?.speaking===true,mouth:audible&&s.audio?.speaking===true?Math.max(0,Math.min(1,Number(s.audio?.mouth)||0)):0}};
  if(s.resultTimeline!==undefined)snapshot.resultTimeline=validateNativeResultTimeline(s.resultTimeline,{binding:b,now:packet.serverTime});
  if(s.callMagic!==undefined)snapshot.callMagic=validateNativeCallMagic(s.callMagic,{binding:b,hold:s.hold,now:packet.serverTime});
  snapshot.previewMove=validateNativeMove(s.preview?.move??null,{preview:true});
  snapshot.cameraMove=validateNativeMove(s.cameraMove??null);
  this.last={version:{...s.version},epoch:s.epoch,roundIndex:s.roundIndex,goalIndex:s.goalIndex,drawn:[...s.drawn]};this.lastAt=now;
  return {version:1,profile:PROFILE,brandId:'vlampie',...b,sessionId:this.sessionId,sequence:++this.sequence,issuedAt:now,expiresAt:Math.min(now+10000,packet.grant.expiresAt),recovery,replayAudio:false,programmeSource:s.programme.source,...(privateBroadcast?{privateBroadcast:{...selected(privateBroadcast,['version','id','gameId','engineId','generation','mode','expiresAt']),expiresAt:Math.min(privateBroadcast.expiresAt,now+10000,packet.grant.expiresAt)}}:{}),snapshot,reveal,commands};
 }
}
export function nativeCapabilities(receipt,{minigames=[],rehearsalMinigames=[]}={}){
 const raw=receipt?.supportedFunctions;
 const ids=[2,3].includes(receipt?.controlProtocolVersion)&&Array.isArray(raw)&&raw.length<=80&&new Set(raw).size===raw.length&&raw.every(id=>typeof id==='string')?new Set(raw):new Set();
 const functions=DUINDORP_CAPABILITIES.functions.filter(item=>ids.has(item.id)&&(!item.id.startsWith('camera.move.')||receipt.controlProtocolVersion===3));
 const moves=receipt?.controlProtocolVersion===3&&Array.isArray(receipt.supportedMoves)&&receipt.supportedMoves.length<=3&&new Set(receipt.supportedMoves.map(m=>m?.id)).size===receipt.supportedMoves.length?DUINDORP_CAPABILITIES.moves.filter(move=>receipt.supportedMoves.some(m=>m?.id===move.id&&m.durationMs===NATIVE_MOVES[move.id])):[];
 const resultDecoder=receipt?.simulated!==true&&receipt?.resultProtocolVersion===1&&/^[a-f0-9]{64}$/.test(receipt?.nativeBuildSha256||'')&&Array.isArray(receipt.supportedResultGames)&&receipt.supportedResultGames.length<=7&&new Set(receipt.supportedResultGames).size===receipt.supportedResultGames.length;
 const games=resultDecoder?minigames.filter(game=>game.nativeBuildSha256===receipt.nativeBuildSha256&&receipt.supportedResultGames.includes(game.id)).map(({id,label})=>({id,label})):[];
 const rehearsal=resultDecoder?rehearsalMinigames.filter(game=>receipt.supportedResultGames.includes(game.id)).map(({id,label})=>({id,label})):[];
 return {...DUINDORP_CAPABILITIES,functions,moves,minigames:games,...(rehearsalMinigames.length?{rehearsalMinigames:rehearsal}:{})};
}
export function validateNativeReceipt(receipt,presentation){
 if(!receipt||receipt.version!==1||receipt.profile!==PROFILE||receipt.gameId!==presentation.gameId||receipt.environment!==presentation.environment||receipt.engineId!==presentation.engineId||receipt.generation!==presentation.generation||receipt.sessionId!==presentation.sessionId||receipt.sequence!==presentation.sequence||receipt.status!=='applied'||receipt.lastNumber!==presentation.snapshot.lastNumber||!same(receipt.drawn,presentation.snapshot.drawn)||!same(receipt.appliedVersion,presentation.snapshot.version)||receipt.programmeConfirmed!==false||receipt.audioOwner!=='existing-output'||receipt.localAudio!==false||receipt.controlProtocolVersion===3&&(!UUID.test(receipt.captureId||'')||!/^[a-f0-9]{64}$/.test(receipt.nativeBuildSha256||'')))fail('Native application differs from the official projection. Presentation stopped; preserve 2D and use pause/recovery.');
 for(const c of presentation.commands){const r=receipt.commands?.find(r=>r.id===c.id);if(!r||!['applied','failed'].includes(r.status)||r.status==='applied'&&c.type.startsWith('camera.')&&!CAMERAS.includes(r.camera))fail('Native command application was not confirmed.');}
 return receipt;
}
export async function fileNativeReceiver(directory,{timeoutMs=5000,now=Date.now}={}){
 await assertPrivateDirectory(directory);
 return async presentation=>{
  await atomicJson(resolve(directory,'binding-v5.json'),{version:1,profile:PROFILE,...selected(presentation,['gameId','environment','engineId','generation'])});
  await atomicJson(resolve(directory,'platform-v5.json'),presentation);
  const until=now()+timeoutMs;
  while(now()<until){
   let r;try{r=JSON.parse(await readFile(resolve(directory,'response-v5.json'),'utf8'));}catch(error){if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;}
   if(r?.sessionId===presentation.sessionId&&r.sequence===presentation.sequence){if(r.status==='failed')fail('Native renderer rejected the projection. Keep 2D active and inspect the private runtime.');return validateNativeReceipt(r,presentation);}
   await new Promise(ok=>setTimeout(ok,35));
  }
  nativeWait('No native application receipt. Waiting for the same native renderer; preserve the programme and all holds.');
 };
}
export async function filePrivateResultReceiver(directory,{timeoutMs=5000,now=Date.now}={}){
 await assertPrivateDirectory(directory);
 return async packet=>{
  await atomicJson(resolve(directory,'private-result-v5.json'),packet);
  const until=now()+timeoutMs;
  while(now()<until){let r;try{r=JSON.parse(await readFile(resolve(directory,'private-result-response-v5.json'),'utf8'));}catch(e){if(e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e;}
   if(r?.sessionId===packet.sessionId&&r.sequence===packet.sequence){if(r.status==='failed')fail('The native V22 renderer rejected the prepared geometry.');return validateResultReceipt(r,packet);}
   await new Promise(ok=>setTimeout(ok,35));
  }nativeWait('The native V22 renderer did not confirm a private geometry load. Waiting without releasing the result.');
 };
}
export async function createAdapter(raw,{fetchImpl=fetch,nativeApply,nativePrepareResult,now=Date.now}={}){
 const config=validateAdapterConfig(raw,{now:now()}),token=await readPrivateFile(config.localTokenFile);
 if(!/^[!-~]{24,4096}$/.test(token))fail('Invalid private sidecar token.');
 let saved;try{saved=JSON.parse(await readPrivateFile(config.journalFile));}catch(e){if(e.code!=='ENOENT')throw e;}
 const projection=new DuindorpProjection(config,{journal:saved,now}),apply=nativeApply||await fileNativeReceiver(config.nativeDirectory,{timeoutMs:config.nativeTimeoutMs,now}),nativeInstance=randomUUID();
 let lastNativeReceipt=null;const readPreview=createNativePreviewReader(config,{now});
 let availableGames=[],approvedGames=[],rehearsalGames=[],capabilityReason='private_result_preparation_disabled';
 if(config.allowPrivatePreparation){try{const source=await verifiedResultSource(config.resultSourceDirectory);availableGames=(source?.games||[]).map(id=>({id,label:id}));approvedGames=await resultSourceCapabilities(config.resultSourceDirectory);capabilityReason=approvedGames.length?null:availableGames.length?'native_integrated_rehearsal_not_approved':'full_v22_geometry_source_missing';}catch{capabilityReason='full_v22_geometry_source_unverified';}}
 if(config.allowPrivatePreparation&&config.allowPrivateBroadcast){try{const source=await verifyGeometrySource(config.resultSourceDirectory);rehearsalGames=source.games.map(id=>({id,label:id}));}catch{capabilityReason='full_v22_geometry_worker_source_unverified';}}
 const resultApply=nativePrepareResult||await filePrivateResultReceiver(config.nativeDirectory,{timeoutMs:config.nativeTimeoutMs,now});
 let sequence=0,busy=false,stopped=false,waitingNative=false,nativeFailures=0,nextNativeAttemptAt=0,lastGrantExpiresAt=0,waitingStudio=false,studioRecoveryStarted=null,studioFailures=0,studioTimeoutRetries=0,nextStudioAttemptAt=0,status={received:false,applied:false,programme:'2d-not-verified',error:null};
 const upstream=async(action,extra={})=>observeV51AdapterRequest(action,async()=>{
  const deadline=Date.now()+(action==='preview-frame'?500:6000);let lastFailure=null;
  for(let retries=0;;retries++){
   const remaining=Math.min(deadline-Date.now(),action==='heartbeat'&&waitingStudio&&studioTimeoutRetries>0?studioRecoveryStarted+30000-now():Infinity);
   if(remaining<=0||lastGrantExpiresAt&&lastGrantExpiresAt<=now()){if(lastFailure)throw lastFailure;fail('The engine request deadline or existing grant expired before transmission.');}
   const r=await fetchImpl(config.sidecarUrl,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...extra,engineId:config.engineId,nativeInstance,sequence:++sequence}),signal:AbortSignal.timeout(remaining)});
   if(isV51R2HeartbeatBinding(config,{now:now()})&&lastGrantExpiresAt&&lastGrantExpiresAt<=now())fail('The existing engine grant expired while awaiting the platform. Pair explicitly.');
   if(!r.ok){
    const code=await readEngineErrorCode(r),remainingMs=deadline-Date.now(),delay=engineConflictBackoff(action,r.status,code,retries,remainingMs)??nativeInflightBackoff(config,{action,status:r.status,code,retries,remainingMs,now:now(),grantExpiresAt:lastGrantExpiresAt});
    lastFailure=Object.assign(new Error('Authenticated studio connection was not confirmed ('+r.status+', code='+code+', action='+action+'). Pair/reconnect the same show.'),{safeForLog:true,code,upstreamStatus:r.status,upstreamAction:action});
    if(delay!==null&&(!lastGrantExpiresAt||lastGrantExpiresAt>now()+delay)){await new Promise(ok=>setTimeout(ok,delay));continue;}
    throw lastFailure;
   }
   const text=await r.text();if(text.length>262144)fail('Oversized sidecar response.');if(isV51R2HeartbeatBinding(config,{now:now()})&&lastGrantExpiresAt&&lastGrantExpiresAt<=now())fail('The existing engine grant expired while reading the platform response. Pair explicitly.');return JSON.parse(text);
  }
 },{now});
 const persist=()=>{
  projection.journal.commits=Object.fromEntries(Object.entries(projection.journal.commits).slice(-300));
  projection.journal.commands=Object.fromEntries(Object.entries(projection.journal.commands).slice(-32));
  if(projection.journal.results)projection.journal.results=Object.fromEntries(Object.entries(projection.journal.results).slice(-32));
  return atomicJson(config.journalFile,projection.journal);
 };
 const waitForNative=async error=>{waitingNative=true;nativeFailures++;nextNativeAttemptAt=now()+Math.min(4000,500*2**Math.min(3,nativeFailures-1));projection.lastAt=0;projection.journal.runtime={...(projection.journal.runtime||{}),waitingNative:true,recoveryRequired:true,nextAttemptAt:nextNativeAttemptAt};await persist();status={...status,applied:false,waitingNative:true,recoveryRequired:true,retryAfterMs:nextNativeAttemptAt-now(),error:error.message};return {presentation:null,receipt:null,status:{...status}};};
 const duplicatePreparation=async(id,entry)=>{
  const saved=JSON.parse(await readPrivateFile(resolve(config.nativeDirectory,'private-result-v5.json'))),privateResult=canonicalPrivateResult(saved.privateResult,config,projection.last),artifact=await loadResultArtifact(config.resultArtifactDirectory,privateResult);
  if(privateResult.id!==id||resultFingerprint(privateResult)!==entry.fingerprint)fail('The duplicate probe preparation differs from the original canonical result.');
  const manifest=await readFile(await privateResultPath(config.resultArtifactDirectory,id+'/manifest.json'));
  return {privateResult,artifact,manifestSha256:createHash('sha256').update(manifest).digest('hex')};
 };
 let lastDuplicateRequestSha=null;
 const applyDuplicateProbe=async(p,receipt)=>{
  if(!duplicateProbeEnabled(config))return;
  let request,entry,requestSha256,attempted=false;
  try{
   let raw;try{raw=await readPrivateFile(config.duplicateResultRequestFile);}catch(error){if(error.code==='ENOENT')return;throw error;}
   requestSha256=createHash('sha256').update(raw).digest('hex');if(requestSha256===lastDuplicateRequestSha)return;lastDuplicateRequestSha=requestSha256;request=JSON.parse(raw);entry=projection.journal.results?.[request.presentationId];
   if(!entry)throw Object.assign(Error('Missing preparation.'),{safeCode:'duplicate_original_play'});
   // A previous durable intent is never retried, even when its native ACK was lost.
   if(entry.duplicateProbeIntentId===request.id)return;
   const prepared=await duplicatePreparation(request.presentationId,entry),original=validateDuplicateResultRequest(request,{config,presentation:p,entry,receipt,...prepared,now:now()});
   const at=now(),duplicate={...p,sequence:++projection.sequence,issuedAt:at,expiresAt:Math.min(at+10000,lastGrantExpiresAt),resultPresentation:structuredClone(original.cue)};
   entry.duplicateProbeIntentId=request.id;entry.duplicateProbe={id:request.id,status:'intent',at,requestSha256,sessionId:duplicate.sessionId,captureId:receipt.captureId,sequence:duplicate.sequence,originalCueSha256:original.cueSha256,preparedBodySha256:original.preparedBodySha256,before:structuredClone(receipt.resultState)};await persist();attempted=true;
   const after=validateNativeReceipt(await apply(duplicate),duplicate);if(!duplicateResultReceiptUnchanged(receipt,after))throw Object.assign(Error('The native result changed during duplicate proof.'),{safeCode:'duplicate_end_frame_changed'});
   entry.duplicateProbe={...entry.duplicateProbe,status:'applied',completedAt:now(),after:structuredClone(after.resultState),receiptSha256:duplicateDigest(after),sequence:after.sequence,mode:duplicate.resultPresentation.mode,originalCueReused:true,newCommandIds:0,replayAudio:false,programmeConfirmed:false};lastNativeReceipt=after;await persist();
  }catch(error){
   const code=/^duplicate_[a-z_]+$/.test(error.safeCode||'')?error.safeCode:'duplicate_probe_refused';
   if(attempted){entry.duplicateProbe={...entry.duplicateProbe,status:error.retryableNative?'uncertain':'failed',completedAt:now(),code};await persist();}
   status={...status,duplicateProbe:{id:UUID.test(request?.id||'')?request.id:null,status:attempted?entry.duplicateProbe.status:'refused',code,automaticRetry:false}};
  }
 };
 const prepareResult=async resultId=>{
  const packet=await upstream('presentation',{resultId}),raw=packet.privatePresentation;
  if(!raw||raw.mode!=='native')return {id:raw?.id||null,resultId,status:'fallback-2d',mode:'announcement',reason:raw?.fallbackReason||'native_game_unavailable'};
  const p=canonicalPrivateResult(raw,config,projection.last),fingerprint=resultFingerprint(p);
  projection.journal.results??={};
  const prior=projection.journal.results[p.id];
  if(prior&&prior.fingerprint!==fingerprint)fail('A prepared result identity changed content.');
  if(prior?.status==='failed')return {id:p.id,resultId,status:'fallback-2d',mode:'announcement',reason:'native_v22_geometry_unavailable_or_not_applied'};
  if(prior?.status==='loaded')return {id:p.id,resultId,status:'loaded',replayed:true};
  if(!prior||prior.status==='failed')await upstream('presentation-ack',{presentationId:p.id,resultId,status:'accepted'});
  return applyPreparedResult(p,prior);
 };
 const applyPreparedResult=async(p,prior=projection.journal.results?.[p.id])=>{
  const fingerprint=resultFingerprint(p),resultId=p.resultId;
  try{
   if(!availableGames.some(g=>g.id===p.gameCode))fail('The complete verified V22 geometry source is unavailable.');
   if(!prior){
    // Private geometry production may take time. Heartbeats continue; no provider or generator is executed here.
    await atomicJson(resolve(config.nativeDirectory,'artifact-preparation-request.json'),{version:1,profile:PROFILE,canonical:p,preparationHash:fingerprint,geometryOnly:true,localAudio:false,localWinnerSelection:false});
    projection.journal.results[p.id]={fingerprint,status:'preparing',startedAt:now(),resultId:p.resultId,gameCode:p.gameCode,epoch:p.epoch};await persist();
   }
   let artifact;
   try{artifact=await loadResultArtifact(config.resultArtifactDirectory,p);}catch(error){
    const entry=projection.journal.results[p.id];if(error.code==='ENOENT'&&now()-(entry?.startedAt||0)<120000)return {id:p.id,resultId,status:'waiting-geometry',visible:false};throw error;
   }
   const at=now(),nativePacket={version:1,profile:PROFILE,brandId:'vlampie',...binding(config),sessionId:projection.sessionId,sequence:++projection.sequence,issuedAt:at,expiresAt:Math.min(at+10000,lastGrantExpiresAt),privateResult:p,artifact};
   projection.journal.results[p.id]={...projection.journal.results[p.id],fingerprint,status:'pending',resultId:p.resultId,gameCode:p.gameCode,epoch:p.epoch};await persist();
   const receipt=validateResultReceipt(await resultApply(nativePacket),nativePacket);
   projection.journal.results[p.id]={...projection.journal.results[p.id],status:'loaded',runtimeSession:projection.sessionId,...(UUID.test(lastNativeReceipt?.captureId||'')?{runtimeCaptureId:lastNativeReceipt.captureId}:{})};await persist();
   const observed=isV51NativeBinding(config)?validateNativeResultObservation({frameCount:receipt.frameCount,frameRate:receipt.frameRate,geometrySha256:receipt.geometrySha256,nativeBuildSha256:receipt.nativeBuildSha256}):null;
   if(observed&&observed.frameCount!==artifact.frameCount)fail('Actual native geometry frame count differs.');
   if(observed){Object.assign(projection.journal.results[p.id],{frameCount:observed.frameCount,geometrySha256:observed.geometrySha256,nativeBuildSha256:observed.nativeBuildSha256});await persist();}
   await upstream('presentation-ack',{presentationId:p.id,resultId,status:'applied',...(observed?{observed}:{})});
   return {id:p.id,resultId,status:'loaded',visible:false,simulated:receipt.simulated===true};
  }catch(error){
   if(error.retryableNative){projection.journal.results[p.id]={...projection.journal.results[p.id],fingerprint,status:'pending',resultId:p.resultId,gameCode:p.gameCode,epoch:p.epoch};await persist();throw error;}
   projection.journal.results[p.id]={fingerprint,status:'failed',resultId:p.resultId,gameCode:p.gameCode,epoch:p.epoch};await persist();
   await upstream('presentation-ack',{presentationId:p.id,resultId,status:'failed',error:'native_v22_geometry_unavailable_or_not_applied'});
   return {id:p.id,resultId,status:'fallback-2d',mode:'announcement',reason:'native_v22_geometry_unavailable_or_not_applied'};
  }

 };
 return {config,get status(){return {...status,privateResultCapability:capabilityReason};},async prepareResult(resultId){
  if(!config.allowPrivatePreparation)fail('Private result preparation is disabled for the first-ball rehearsal.');
  if(!UUID.test(resultId||'')||busy||stopped)fail('Cannot prepare a result during another native action or after connection loss.');
  busy=true;try{return await prepareResult(resultId);}catch(error){if(error.retryableNative&&lastGrantExpiresAt>now()){await waitForNative(error);return {id:null,resultId,status:'waiting-native',visible:false};}throw error;}finally{busy=false;}
 },async step(){
  if(stopped)fail('Presentation is stopped. Reconnect after checking the cause.');if(busy)fail('A native application is already in flight.');
  if(waitingStudio&&lastGrantExpiresAt<=now()){stopped=true;fail('The existing engine grant expired while reconnecting. Pair explicitly; no automatic claim was made.');}
  if(waitingStudio&&now()-studioRecoveryStarted>=30000){stopped=true;fail('The bounded studio heartbeat recovery ended. Reconnect explicitly; no show state was changed.');}
  if(waitingStudio&&nextStudioAttemptAt>now())return {presentation:null,receipt:null,status:{...status,retryAfterMs:nextStudioAttemptAt-now()}};
  if(waitingNative&&lastGrantExpiresAt<=now()){stopped=true;fail('The existing engine grant expired while waiting. Pair explicitly; no automatic claim was made.');}
  if(waitingNative&&nextNativeAttemptAt>now())return {presentation:null,receipt:null,status:{...status,retryAfterMs:nextNativeAttemptAt-now()}};
  busy=true;
  try{
   const declaredCapabilities=status.applied?nativeCapabilities(lastNativeReceipt,{minigames:approvedGames,rehearsalMinigames:rehearsalGames}):{...DUINDORP_CAPABILITIES,cameras:[],functions:[],actors:[],moves:[],minigames:[],...(config.allowPrivateBroadcast?{rehearsalMinigames:[]}:{})};
   const packet=await upstream('heartbeat',{build:status.applied?(status.simulated?'Duindorp-V22-SIMULATED-receiver':'Duindorp-V22-platform-native-applied'):'Duindorp-V22-adapter-native-unconfirmed',capabilities:declaredCapabilities,...(status.appliedVersion?{appliedVersion:status.appliedVersion}:{})});
   if(waitingStudio&&studioTimeoutRetries>0&&now()>=studioRecoveryStarted+30000)fail('The bounded studio heartbeat recovery ended before a fresh response arrived.');
   if(waitingStudio&&studioTimeoutRetries>0&&packet.grant?.expiresAt!==lastGrantExpiresAt)fail('The issued engine grant changed during timeout recovery; reconnect explicitly.');
   const p=projection.translate(packet);lastGrantExpiresAt=packet.grant.expiresAt;
   if(waitingNative||waitingStudio){p.recovery=true;p.reveal=null;for(const c of p.commands)c.recovered=true;if(waitingStudio)p.snapshot.audio={owner:'existing-output',speaking:false,mouth:0};}
   const r=p.snapshot.result,prepared=r&&Object.entries(projection.journal.results||{}).find(([,x])=>x.resultId===r.id&&x.status==='loaded'&&x.epoch===p.snapshot.epoch),boardOnly=v51ClosedFallbackBoardRecovery(config,packet,projection.journal,now());
   if(boardOnly)makeV51BoardOnlyRecovery(p);
   if(prepared&&r.presenting){const [id,entry]=prepared;const winner=r.entrants.find(e=>e.name===r.winner.name&&e.ticket===r.winner.ticket);if(!winner)fail('The officially released winner is absent from the result.');p.resultPresentation={id,resultId:r.id,mode:p.recovery||entry.forceRestore||entry.runtimeSession!==projection.sessionId?'restore':entry.released?'continue':'start'};if(duplicateProbeEnabled(config)&&p.resultPresentation.mode==='start'&&!entry.originalPlay){const prepared=await duplicatePreparation(id,entry);entry.originalPlay={cue:structuredClone(p.resultPresentation),cueSha256:duplicateDigest(p.resultPresentation),preparedBodySha256:duplicateDigest({privateResult:prepared.privateResult,artifact:prepared.artifact}),manifestSha256:prepared.manifestSha256,artifactSha256:prepared.artifact.sha256,frameCount:prepared.artifact.frameCount,sessionId:p.sessionId,captureId:lastNativeReceipt?.captureId||null,createdAt:now(),acceptedAt:null};}entry.released=true;}
   status={received:true,applied:false,programme:'2d-not-verified',lastNumber:p.snapshot.lastNumber,error:null};
   // Journal before native delivery. A restart restores state; it never replays uncertain effects.
   for(const c of p.commands){const old=projection.journal.commands[c.id];if(old?.status==='applied')continue;projection.journal.commands[c.id]={content:JSON.stringify(selected((packet.commands||[]).find(x=>x.id===c.id),['type','payload','gameId','generation','version','sequence'])),status:'pending'};await upstream('ack',{commandId:c.id,status:'accepted'});}
   await persist();
   const receipt=validateNativeReceipt(await apply(p),p),captureChanged=UUID.test(receipt.captureId||'')&&lastNativeReceipt?.captureId!==receipt.captureId;if(isV51R2HeartbeatBinding(config,{now:now()})&&lastGrantExpiresAt<=now())fail('The existing engine grant expired while awaiting native application. Pair explicitly.');lastNativeReceipt=receipt;
   if(prepared&&p.resultPresentation?.mode==='start'&&prepared[1].originalPlay&&!prepared[1].originalPlay.acceptedAt){const original=prepared[1].originalPlay;if(original.sessionId===p.sessionId&&original.captureId===receipt.captureId){original.acceptedAt=now();original.receiptSha256=duplicateDigest(receipt);await persist();}}
   const loaded=Object.entries(projection.journal.results||{}).filter(([,entry])=>entry.status==='loaded'&&entry.epoch===p.snapshot.epoch),candidate=boardOnly?null:prepared&&r.presenting?prepared:loaded.length===1?loaded[0]:null;
   if(!boardOnly&&!candidate&&loaded.length>1&&(captureChanged||receipt.resultState?.loaded===false))fail('Multiple preparations require an explicit operator recovery; no result was selected automatically.');
   if(candidate){
    const [id,entry]=candidate,missing=receipt.resultState?.loaded===false,captureMismatch=UUID.test(receipt.captureId||'')&&entry.runtimeCaptureId!==receipt.captureId;
    if(entry.runtimeSession!==projection.sessionId||captureMismatch||missing){
     const saved=JSON.parse(await readPrivateFile(resolve(config.nativeDirectory,'private-result-v5.json'))),privateResult=canonicalPrivateResult(saved.privateResult,config,projection.last),artifact=await loadResultArtifact(config.resultArtifactDirectory,privateResult);
     if(privateResult.id!==id||resultFingerprint(privateResult)!==entry.fingerprint)fail('The saved V22 preparation does not match the canonical result.');
     if(!entry.released){const current=await upstream('presentation',{resultId:entry.resultId}),verified=canonicalPrivateResult(current.privatePresentation,config,projection.last);if(resultFingerprint(verified)!==entry.fingerprint)fail('The server no longer confirms the same hidden preparation.');}
     const at=now(),restorePacket={version:1,profile:PROFILE,brandId:'vlampie',...binding(config),sessionId:projection.sessionId,sequence:++projection.sequence,issuedAt:at,expiresAt:Math.min(at+10000,lastGrantExpiresAt),privateResult,artifact};
     validateResultReceipt(await resultApply(restorePacket),restorePacket);entry.runtimeSession=projection.sessionId;if(UUID.test(receipt.captureId||''))entry.runtimeCaptureId=receipt.captureId;entry.forceRestore=true;await persist();
    }else if(p.resultPresentation?.mode==='restore'&&entry.forceRestore){delete entry.forceRestore;await persist();}
   }
   for(const c of p.commands){const r=receipt.commands.find(x=>x.id===c.id);projection.journal.commands[c.id].status=r.status;await persist();await upstream('ack',{commandId:c.id,status:r.status,appliedVersion:p.snapshot.version,...(r.status==='applied'?(c.type.startsWith('camera.')?{observed:{camera:r.camera}}:{}):{error:'Native rig action was not applied.'})});}
   if(readPreview){const frame=await readPreview(p.snapshot);if(frame){try{await upstream('preview-frame',{frame});}catch{status={...status,preview:'unavailable'};}}}
   const recovered=waitingNative||captureChanged&&!!projection.journal.runtime?.captureId;
   waitingNative=false;nativeFailures=0;nextNativeAttemptAt=0;projection.journal.runtime={captureId:receipt.captureId||null,waitingNative:false,recoveryRequired:recovered||projection.journal.runtime?.recoveryRequired===true,lastAppliedAt:now()};await persist();
   waitingStudio=false;studioRecoveryStarted=null;studioFailures=0;studioTimeoutRetries=0;nextStudioAttemptAt=0;
   status={...status,applied:true,waitingNative:false,waitingStudio:false,retryAfterMs:0,recoveryRequired:projection.journal.runtime.recoveryRequired,simulated:receipt.simulated===true,appliedVersion:p.snapshot.version};
   if(config.allowPrivatePreparation){
    const pending=Object.entries(projection.journal.results||{}).find(([,e])=>['preparing','pending'].includes(e.status)&&e.epoch===p.snapshot.epoch);
    if(pending){const request=JSON.parse(await readPrivateFile(resolve(config.nativeDirectory,'artifact-preparation-request.json'))),privateResult=canonicalPrivateResult(request.canonical,config,projection.last);if(privateResult.id!==pending[0]||resultFingerprint(privateResult)!==pending[1].fingerprint)fail('The queued V22 geometry request changed content.');await applyPreparedResult(privateResult,pending[1]);}
    else if(packet.presentationRequest&&!projection.journal.results?.[packet.presentationRequest.id])await prepareResult(packet.presentationRequest.resultId);
   }
   if(!boardOnly&&isV51NativeBinding(config)&&receipt.resultState?.loaded&&receipt.resultState.released&&receipt.resultState.frame===receipt.resultState.frameCount-1){
    const r=receipt.resultState,entry=projection.journal.results?.[r.presentationId];
    if(entry?.status==='loaded'&&entry.resultId===r.resultId&&!entry.nativeCompleteReported){
     const observed=validateNativeResultObservation({presentationId:r.presentationId,resultId:r.resultId,captureId:receipt.captureId,frame:r.frame,frameCount:r.frameCount,geometrySha256:r.geometrySha256,nativeBuildSha256:receipt.nativeBuildSha256,capturedAt:receipt.capturedAt},{complete:true});
     if(observed.frameCount!==entry.frameCount||observed.geometrySha256!==entry.geometrySha256||observed.nativeBuildSha256!==entry.nativeBuildSha256)fail('Native result completion differs from its actual preparation.');
     await upstream('presentation-complete',{presentationId:r.presentationId,resultId:r.resultId,observed});entry.nativeCompleteReported=true;await persist();
    }
   }
   await applyDuplicateProbe(p,receipt);
   return {presentation:p,receipt,status:{...status}};
  }catch(error){
   const timeoutRecovery=nativeHeartbeatTimeoutRecovery(config,error,{now:now(),grantExpiresAt:lastGrantExpiresAt,startedAt:studioRecoveryStarted,retries:studioTimeoutRetries}),reconnect=timeoutRecovery||nativeHeartbeatRecovery(config,error,{now:now(),grantExpiresAt:lastGrantExpiresAt,startedAt:studioRecoveryStarted,attempts:studioFailures});
   if(timeoutRecovery)studioTimeoutRetries++;
   if(reconnect){waitingStudio=true;studioRecoveryStarted=reconnect.startedAt;studioFailures++;nextStudioAttemptAt=reconnect.nextAttemptAt;projection.lastAt=0;projection.journal.runtime={...(projection.journal.runtime||{}),waitingStudio:true,recoveryRequired:true,nextAttemptAt:nextStudioAttemptAt};await persist();status={...status,applied:false,waitingStudio:true,recoveryRequired:true,retryAfterMs:reconnect.retryAfterMs,error:error.message};return {presentation:null,receipt:null,status:{...status}};}
   if(error.retryableNative&&lastGrantExpiresAt>now())return await waitForNative(error);
   stopped=true;status={...status,applied:false,error:error.message,exitDiagnostic:v51AdapterExitDiagnostic(error,{config,grantExpiresAt:lastGrantExpiresAt,at:now()})};throw error;
  }finally{busy=false;}
 }};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 let adapter;
 try{if(process.argv.length!==3)fail('Usage: node scripts/vlampie-v5/adapter.mjs /private/adapter.json');const config=JSON.parse(await readPrivateFile(resolve(process.argv[2])));adapter=await createAdapter(config);let stop=false;for(const s of ['SIGINT','SIGTERM'])process.once(s,()=>{stop=true;});while(!stop){await adapter.step();await new Promise(ok=>setTimeout(ok,Math.max(adapter.config.pollMs,adapter.status.retryAfterMs||0)));}}
 catch(error){if(adapter?.status.exitDiagnostic)process.stderr.write(JSON.stringify(adapter.status.exitDiagnostic)+'\n');process.stderr.write((error.safeForLog?error.message:'Duindorp renderer stopped. Check show binding, private runtime and native receipt.')+' Keep the existing 2D output. No game state was changed.\n');process.exitCode=1;}
}
