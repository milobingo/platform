/** Separate R3 source-only variant; primary source SHA256 0d08bd17d45fcad816e4e7e1c1d01eb4ffed05672278078dcebde17cfd9d760b. */
import {drawFrameTime} from '../load/timecode.mjs';
import {nativeFrameMeetsRequirement,privatePublisherRun,private2dCallScope,PRIVATE_2D_CALL_PROFILE,privateProgrammeEpochAllowed,privateProgrammeEpochDiagnostic} from './private-programme-contract-r3.mjs';
import {runNativeFramePrefetch} from './private-native-prefetch.mjs';
import {CALL_AUDIO_PRIVATE_FIXTURE_GAME,BROADCAST_READY_FULL_R3_GAME} from './private-fixture-targets.mjs';

// Loaded only inside the existing, show-authorised /uitzending document.
// The native frame endpoint is fulfilled by the local private test runner.
let capture,canvas,context,stream,pc,sessionUrl,timer,nativeAbort,stopped=true,source='2d',nativeFrame=null;
const seenCaptures=new Set();let captureId=null;
const runs=privatePublisherRun();let starting=false,sourceIntent;
let currentEpoch=null,nativeMetadata=null,sourceRequirement=null;
let twoDimensionalOnly=false;
let eventDrivenNative=false,lastPresentedNative=null;
let sessionBinding=null,lastStopReason=null,lastCaptureTracks=[],lastEpochFailure=null,lastCaptureDiagnostic=null,lastOutputPanelVisible=null;
const guardReasons=['ready','not-output','output-inactive','audio-not-ready','audio-context-not-running','private-scope-missing','target-show-mismatch','producer-show-mismatch','private-scope-expired','producer-lease-expired','output-owner-mismatch','output-generation-mismatch','output-lease-expired','output-sequence-missing','routing-disabled','publication-missing','publication-stale'];
function captureDiagnostic(){
 let raw;try{raw=capture?.diagnostic?.();}catch{return lastCaptureDiagnostic;}if(raw?.version!==1)return lastCaptureDiagnostic;
 const integer=v=>Number.isSafeInteger(v)?v:null,id=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v||'')?v:null,g=raw.guard;
 return {version:1,gameId:id(raw.gameId),generation:integer(raw.generation),createdAt:integer(raw.createdAt),stoppedAt:integer(raw.stoppedAt),stopReason:['permission-withdrawn','binding-changed','capture-released','capture-unmounted'].includes(raw.stopReason)?raw.stopReason:null,programMixDisposed:raw.programMixDisposed===true,tracks:(raw.tracks||[]).slice(0,4).map(t=>({kind:['audio','video'].includes(t.kind)?t.kind:null,readyState:['live','ended'].includes(t.readyState)?t.readyState:null})),guard:g?.version===1?{version:1,at:integer(g.at),ready:g.ready===true,reason:guardReasons.includes(g.reason)?g.reason:null,checks:Object.fromEntries(guardReasons.filter(k=>k!=='ready'&&typeof g.checks?.[k]==='boolean').map(k=>[k,g.checks[k]])),gameId:id(g.gameId),generation:integer(g.generation),outputId:id(g.outputId),scopeExpiresAt:integer(g.scopeExpiresAt),producerUntil:integer(g.producerUntil),outputUntil:integer(g.outputUntil),outputSequence:integer(g.outputSequence),publishedAt:integer(g.publishedAt),publishedAgeMs:integer(g.publishedAgeMs),bridgeContextState:['running','suspended','closed','interrupted'].includes(g.bridgeContextState)?g.bridgeContextState:null}:null};
}
function outputPanelVisible(){const panel=globalThis.document?.querySelector?.('.output-unlock');return panel?panel.hidden===false:lastOutputPanelVisible;}
const state={frames:0,nativeFrames:0,nativeFetches:0,nativeEmpty:0,nativeFetchMs:0,nativeDecodeMs:0,lastNativeSequence:0,lastNativeAt:0,lastDrawAt:0,source:'2d',error:null};
const wait=async(test,ms=12000)=>{const end=Date.now()+ms;while(Date.now()<end){if(test())return;await new Promise(r=>setTimeout(r,50));}throw Error('De begrensde uitzendcontrole is niet bevestigd.');};
async function nativeLoop(run){
 const abort=new AbortController();nativeAbort=abort;const current=()=>!stopped&&runs.current(run);
 await runNativeFramePrefetch({current,cancel:()=>abort.abort(),intervalMs:eventDrivenNative?8:33,
  read:async()=>{
   const began=performance.now();state.nativeFetches++;
   const response=await fetch('/__vlampie_private_capture__/latest',{cache:'no-store',signal:AbortSignal.any([abort.signal,AbortSignal.timeout(1200)])});
   if(!current())return null;
   if(response.status===204){state.nativeEmpty++;return null;}
   if(!response.ok)throw Error('Native frame is niet beschikbaar.');
   const value={sequence:Number(response.headers.get('X-Frame-Sequence')),at:Number(response.headers.get('X-Frame-At')),format:response.headers.get('X-Frame-Format'),encoding:response.headers.get('X-Frame-Encoding')||'raw',nextCapture:response.headers.get('X-Frame-Capture'),epoch:response.headers.get('X-Frame-Epoch'),appliedVersion:{game:Number(response.headers.get('X-Frame-Game-Version')),studio:Number(response.headers.get('X-Frame-Studio-Version'))},raw:new Uint8ClampedArray(await response.arrayBuffer())};
   if(!current())return null;
   state.nativeFetchMs+=performance.now()-began;return value;
  },
  apply:async({sequence,at,format,encoding,nextCapture,epoch,appliedVersion,raw})=>{
   if(!current())return;
   if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(nextCapture||'')||!['raw','jpeg'].includes(encoding)||(encoding==='raw'?raw.length!==1280*720*4:raw.length<128||raw.length>1024*1024)||!Number.isSafeInteger(sequence)||nextCapture===captureId&&sequence<=state.lastNativeSequence||!Number.isFinite(at)||Date.now()-at>2000||at>Date.now()+200)return;
   if(nextCapture!==captureId){if(seenCaptures.has(nextCapture)||seenCaptures.size>=16||at<state.lastNativeAt)return;seenCaptures.add(nextCapture);captureId=nextCapture;state.lastNativeSequence=0;}
   const decodeBegan=performance.now();
   if(encoding==='jpeg'){
    const bitmap=await createImageBitmap(new Blob([raw],{type:'image/jpeg'}));
    if(bitmap.width!==1280||bitmap.height!==720){bitmap.close();throw Error('Onbekende native beeldafmetingen.');}
    if(!current()){bitmap.close();return;}
    // Decode may outlive freshness or a show-epoch update. Keep the confirmed
    // frame rather than briefly displaying stale presentation state.
    if(Date.now()-at>1500||currentEpoch&&epoch!==currentEpoch){bitmap.close();return;}
    nativeFrame?.close?.();nativeFrame=bitmap;
   }else{
    if(Date.now()-at>1500||currentEpoch&&epoch!==currentEpoch)return;
    if(!(nativeFrame instanceof HTMLCanvasElement)){nativeFrame?.close?.();nativeFrame=document.createElement('canvas');nativeFrame.width=1280;nativeFrame.height=720;}
    if(format==='BGRA8'){for(let i=0;i<raw.length;i+=4){const red=raw[i];raw[i]=raw[i+2];raw[i+2]=red;}}else if(format!=='RGBA8')throw Error('Onbekend native pixelformaat.');
    nativeFrame.getContext('2d').putImageData(new ImageData(raw,1280,720),0,0);
   }
   state.nativeDecodeMs+=performance.now()-decodeBegan;
   nativeMetadata={epoch,appliedVersion,capturedAt:at};state.lastNativeSequence=sequence;state.lastNativeAt=at;state.nativeFrames++;
   // The V5.1 candidate presents the completed decoded frame immediately.
   // A second independent 30Hz compositor clock used to skip source frames.
   if(eventDrivenNative&&source==='3d')render();
  },
  onError:()=>{if(current())state.error='Native beeldverbinding onderbroken. Bevestig herstel of kies bewust 2D.';}
 });
 if(nativeAbort===abort)nativeAbort=null;
}
function render({timerTick=false}={}){
 if(stopped)return;
 const transport=capture.transportState?.();state.publicationHeld=transport?.held===true;
 if(state.publicationHeld)return; // Keep exact last frame/timecode and the same silent audio track.
 const captureTracks=capture.stream.getTracks(),ended=captureTracks.find(track=>track.readyState==='ended');
 if(Date.now()>=capture.expiresAt||ended){void stop(Date.now()>=capture.expiresAt?'scope-expired':ended.kind==='audio'?'audio-track-ended':ended.kind==='video'?'video-track-ended':'capture-track-ended');return;}
 if(eventDrivenNative&&source==='3d'&&timerTick)return;
 // A stale 3D source freezes; it never reveals a different source or resumes play.
 if(source==='3d'&&(!nativeFrame||nativeMetadata?.epoch!==currentEpoch||Date.now()-state.lastNativeAt>1500||sourceRequirement?.epoch===currentEpoch&&!nativeFrameMeetsRequirement(nativeMetadata,sourceRequirement,{maxAgeMs:1500})))return;
 const nativeKey=source==='3d'?captureId+':'+state.lastNativeSequence:null;
 if(eventDrivenNative&&nativeKey&&lastPresentedNative===nativeKey)return;
 context.drawImage(source==='3d'?nativeFrame:capture.canvas,0,0,1280,720);
 context.fillStyle=source==='3d'?'#18d5b8':'#d99a22';context.fillRect(0,610,100,28);
 context.fillStyle='#061018';context.font='bold 18px sans-serif';context.fillText(source==='3d'?'V22 · 3D':'SHOW · 2D',6,631);
 drawFrameTime(context,source==='3d'?state.lastNativeAt:Date.now());
 stream.getVideoTracks()[0].requestFrame();state.frames++;state.lastDrawAt=Date.now();state.source=source;
 lastPresentedNative=nativeKey;
}
export async function start(settings){
 const {whipUrl,bearerToken,expectedGameId,expectedGeneration,profile,ownerId,fixtureMarker}=settings;
 if(expectedGameId!==BROADCAST_READY_FULL_R3_GAME||ownerId!=='23258f80-b4b4-490b-84a3-81cf5ae0416e'||fixtureMarker!=='b2a9ee00-4733-4992-b3c3-497dc70d7112'||!Number.isSafeInteger(expectedGeneration)||expectedGeneration<1)throw Error('Use only the separately issued R3 programme.');
 if(!stopped||starting)throw Error('De bestaande publisher is al actief.');
 twoDimensionalOnly=private2dCallScope({profile,gameId:expectedGameId,ownerId,fixtureMarker});
 eventDrivenNative=[BROADCAST_READY_FULL_R3_GAME].includes(expectedGameId);
 if(expectedGameId===CALL_AUDIO_PRIVATE_FIXTURE_GAME&&!twoDimensionalOnly)throw Error('De afzonderlijke oproepproef vereist expliciet de uitsluitend 2D-machtiging.');
 if(twoDimensionalOnly&&Object.keys(settings).some(key=>!['whipUrl','bearerToken','expectedGameId','expectedGeneration','profile','ownerId','fixtureMarker'].includes(key)))throw Error('De uitsluitend 2D-opname accepteert geen native- of andere extra uitvoerinstellingen.');
 if(profile!==undefined&&(profile!==PRIVATE_2D_CALL_PROFILE||!twoDimensionalOnly))throw Error('Deze uitsluitend 2D-opname hoort niet bij de afzonderlijke technische oproepproef.');
 starting=true;const run=runs.begin();
 try{
 sessionBinding=Object.freeze({gameId:expectedGameId,generation:expectedGeneration});lastStopReason=null;lastCaptureTracks=[];lastEpochFailure=null;lastCaptureDiagnostic=null;lastOutputPanelVisible=null;
 source='2d';lastPresentedNative=null;nativeFrame?.close?.();nativeFrame=null;nativeMetadata=null;sourceRequirement=null;currentEpoch=null;captureId=null;seenCaptures.clear();Object.assign(state,{frames:0,nativeFrames:0,nativeFetches:0,nativeEmpty:0,nativeFetchMs:0,nativeDecodeMs:0,lastNativeSequence:0,lastNativeAt:0,lastDrawAt:0,source:'2d',error:null});
 capture=null;const readyUntil=Date.now()+30000;let captureError;
 // The operator enables the existing output route after its audio activation.
 // Retry only acquisition; no second WHIP publisher or audio owner is created.
 while(!capture&&Date.now()<readyUntil&&runs.current(run)){
  try{capture=await new Promise((resolve,reject)=>{let expired=false;const timeout=setTimeout(()=>{expired=true;reject(Error('Het bestaande uitzendvenster heeft de opnameverbinding niet bevestigd.'));},1000);window.dispatchEvent(new CustomEvent('milo-private-programme-capture',{detail:{resolve:value=>{clearTimeout(timeout);if(expired){for(const track of value?.stream?.getTracks?.()||[])track.stop();return;}resolve(value);},reject:error=>{clearTimeout(timeout);reject(error);}}}));});}
  catch(error){captureError=error;await new Promise(resolve=>setTimeout(resolve,300));}
 }
 if(!capture)throw captureError||Error('Activeer de bestaande programmamix in de regie.');
 if(!runs.current(run)){for(const track of capture?.stream?.getTracks?.()||[])track.stop();capture=null;throw Error('De publisherstart is geannuleerd.');}
 if(capture?.gameId!==expectedGameId||capture?.generation!==expectedGeneration){for(const track of capture?.stream?.getTracks?.()||[])track.stop();throw Error('De opnameverbinding hoort bij een andere show of regiegeneratie.');}
 if(!capture?.stream?.getAudioTracks().length)throw Error('De bestaande programmamix ontbreekt.');
 if(!['backgroundVideo','foregroundVideo','release'].every(key=>typeof capture[key]==='function'))throw Error('Deze uitzendversie ondersteunt de gecontroleerde 2D–3D-renderwissel nog niet.');
 canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;canvas.dataset.vlampiePrivateProgramme='true';canvas.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;z-index:1000';document.body.append(canvas);context=canvas.getContext('2d');
 stream=new MediaStream([...canvas.captureStream(0).getVideoTracks(),...capture.stream.getAudioTracks()]);
 pc=new RTCPeerConnection({bundlePolicy:'max-bundle'});
 const v=pc.addTransceiver(stream.getVideoTracks()[0],{direction:'sendonly',sendEncodings:[{maxBitrate:1186000,maxFramerate:30,scaleResolutionDownBy:1}]}),a=pc.addTransceiver(stream.getAudioTracks()[0],{direction:'sendonly',sendEncodings:[{maxBitrate:64000}]});
 const video=RTCRtpSender.getCapabilities('video').codecs.filter(c=>c.mimeType.toLowerCase()==='video/h264'),audio=RTCRtpSender.getCapabilities('audio').codecs.filter(c=>c.mimeType.toLowerCase()==='audio/opus');
 video.sort((a,b)=>Number(/profile-level-id=42/i.test(b.sdpFmtpLine||''))-Number(/profile-level-id=42/i.test(a.sdpFmtpLine||'')));if(!video.length||!audio.length)throw Error('H.264/Opus ontbreken.');v.setCodecPreferences(video);a.setCodecPreferences(audio);
 stopped=false;timer=setInterval(()=>{if(runs.current(run))render({timerTick:true});},1000/30);if(!twoDimensionalOnly)void nativeLoop(run);render();
 const offer=await pc.createOffer();await pc.setLocalDescription(offer);await wait(()=>pc.iceGatheringState==='complete');
 const response=await fetch(whipUrl,{method:'POST',redirect:'error',headers:{'Content-Type':'application/sdp',...(bearerToken?{Authorization:'Bearer '+bearerToken}:{})},body:pc.localDescription.sdp,signal:AbortSignal.timeout(12000)});
 if(response.status!==201)throw Error('WHIP heeft de eigen uitzendbron geweigerd.');
 const location=response.headers.get('Location');if(location){const url=new URL(location,whipUrl);if(url.origin!==new URL(whipUrl).origin)throw Error('Onverwacht WHIP-beheeradres.');sessionUrl=url.href;}
 const sdp=await response.text();if(sdp.length>1000000)throw Error('Onverwacht groot SDP-antwoord.');await pc.setRemoteDescription({type:'answer',sdp});
 const parameters=v.sender.getParameters();parameters.degradationPreference='maintain-resolution';await v.sender.setParameters(parameters);
 await wait(()=>pc.connectionState==='connected',15000);
 return {route:'private-whip-rehearsal',gameId:capture.gameId,generation:capture.generation};
 }catch(error){if(runs.current(run))await stop('start-failed');throw error;}finally{starting=false;}
}
export function updateEpoch(epoch,snapshot){if(stopped||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(epoch||'')&&!(source==='2d'&&snapshot?.epoch===epoch&&privateProgrammeEpochAllowed({origin:location.origin,gameId:capture?.gameId,generation:capture?.generation},snapshot,{previousEpoch:currentEpoch}))){lastEpochFailure=privateProgrammeEpochDiagnostic({stopped,source,currentEpoch,requestedEpoch:epoch,capture,sessionBinding,snapshot,lastStopReason,tracks:capture?.stream?.getTracks?.()||lastCaptureTracks});throw Error(stopped?'De programmabron is gestopt. Controleer de vastgelegde uitvoer- en trackstatus en verbind bewust opnieuw.':'De actuele spelperiode ontbreekt.');}currentEpoch=epoch;}
export async function setSource(next,requirement){
 if(!['2d','3d'].includes(next)||stopped)throw Error('Onbekende of gestopte bron.');
 if(capture.transportState?.().held)await wait(()=>!stopped&&capture?.transportState?.().ready===true,Math.min(5000,Math.max(1,capture.expiresAt-Date.now())));
 if(twoDimensionalOnly&&next!=='2d')throw Error('Deze afzonderlijke oproepproef ondersteunt uitsluitend de bestaande 2D-uitzending.');
 const intent=sourceIntent=Symbol(),activeCapture=capture;let expected;
 if(next==='3d'){
  expected=requirement||{epoch:currentEpoch,version:nativeMetadata?.appliedVersion,notBefore:Date.now()-1000};
  if(expected.epoch!==currentEpoch)throw Error('Het studioshot hoort bij een andere spelperiode.');
  await wait(()=>!stopped&&!!nativeFrame&&nativeFrameMeetsRequirement(nativeMetadata,expected),Math.max(1,Math.min(5000,(expected.expiresAt||Date.now()+5000)-Date.now())));
 }
 if(next==='2d'){
  try{await activeCapture.foregroundVideo?.();}catch(error){if(!stopped&&capture===activeCapture&&source==='3d')activeCapture.backgroundVideo?.();throw error;}
 }
 if(stopped||sourceIntent!==intent||capture!==activeCapture)throw Error('De bronkeuze is intussen gewijzigd.');
 if(next==='3d')sourceRequirement=expected;
 source=next;render();if(next==='3d')activeCapture.backgroundVideo?.();return {source,at:state.lastDrawAt};
}
export async function sample(){const tracks=[];for(const row of (await pc?.getStats())?.values()||[])if(row.type==='outbound-rtp')tracks.push({kind:row.kind,bytesSent:row.bytesSent,framesEncoded:row.framesEncoded,framesPerSecond:row.framesPerSecond,frameWidth:row.frameWidth,frameHeight:row.frameHeight,totalEncodeTime:row.totalEncodeTime,encoderImplementation:row.encoderImplementation,powerEfficientEncoder:row.powerEfficientEncoder,qualityLimitationReason:row.qualityLimitationReason,qualityLimitationDurations:row.qualityLimitationDurations,qpSum:row.qpSum,nackCount:row.nackCount,pliCount:row.pliCount});return {...state,stopped,lastStopReason,lastEpochFailure,captureDiagnostic:captureDiagnostic(),outputPanelVisible:outputPanelVisible(),profile:twoDimensionalOnly?PRIVATE_2D_CALL_PROFILE:null,nativePacing:eventDrivenNative?'decoded-frame-event':'independent-30hz',nativeLoopEnabled:!twoDimensionalOnly,connectionState:pc?.connectionState,tracks};}
export async function stop(reason='requested'){
 if(!stopped||!lastStopReason)lastStopReason=['requested','scope-expired','audio-track-ended','video-track-ended','capture-track-ended','start-failed'].includes(reason)?reason:'requested';
 lastCaptureDiagnostic=captureDiagnostic();lastOutputPanelVisible=outputPanelVisible();
 if(capture?.stream)lastCaptureTracks=capture.stream.getTracks().map(track=>({kind:track.kind,readyState:track.readyState}));
 runs.invalidate();sourceIntent=Symbol();stopped=true;nativeAbort?.abort();nativeAbort=null;clearInterval(timer);
 // Capture resources before asynchronous DELETE: a new start must never be
 // closed by the previous stop's delayed network completion.
 const previous={pc,sessionUrl,stream,capture,canvas,nativeFrame};pc=null;sessionUrl=null;stream=null;capture=null;canvas=null;nativeFrame=null;context=null;
 previous.pc?.close();for(const track of previous.stream?.getTracks()||[])track.stop();if(previous.capture?.release)previous.capture.release();else for(const track of previous.capture?.stream?.getTracks()||[])track.stop();previous.canvas?.remove();previous.nativeFrame?.close?.();
 if(previous.sessionUrl)await fetch(previous.sessionUrl,{method:'DELETE',redirect:'error',signal:AbortSignal.timeout(5000)}).catch(()=>{});
}
window.vlampiePrivatePublisher={start,setSource,updateEpoch,sample,stop};
