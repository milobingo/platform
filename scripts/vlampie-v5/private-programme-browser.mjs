import {drawFrameTime} from '../load/timecode.mjs';

// Loaded only inside the existing, show-authorised /uitzending document.
// The native frame endpoint is fulfilled by the local private test runner.
let capture,canvas,context,stream,pc,sessionUrl,timer,stopped=true,source='2d',nativeFrame=null;
const seenCaptures=new Set();let captureId=null;
const state={frames:0,nativeFrames:0,lastNativeSequence:0,lastNativeAt:0,lastDrawAt:0,source:'2d',error:null};
const wait=async(test,ms=12000)=>{const end=Date.now()+ms;while(Date.now()<end){if(test())return;await new Promise(r=>setTimeout(r,50));}throw Error('De begrensde uitzendcontrole is niet bevestigd.');};
async function nativeLoop(){
 while(!stopped){
  const began=performance.now();
  try{
   const response=await fetch('/__vlampie_private_capture__/latest',{cache:'no-store',signal:AbortSignal.timeout(1200)});
   if(response.status===204){await new Promise(r=>setTimeout(r,20));continue;}
   if(!response.ok)throw Error('Native frame is niet beschikbaar.');
   const sequence=Number(response.headers.get('X-Frame-Sequence')),at=Number(response.headers.get('X-Frame-At')),format=response.headers.get('X-Frame-Format'),nextCapture=response.headers.get('X-Frame-Capture'),raw=new Uint8ClampedArray(await response.arrayBuffer());
   if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(nextCapture||'')||raw.length!==1280*720*4||!Number.isSafeInteger(sequence)||nextCapture===captureId&&sequence<=state.lastNativeSequence||!Number.isFinite(at)||Date.now()-at>2000||at>Date.now()+200)continue;
   if(nextCapture!==captureId){if(seenCaptures.has(nextCapture)||seenCaptures.size>=16||at<state.lastNativeAt)continue;seenCaptures.add(nextCapture);captureId=nextCapture;state.lastNativeSequence=0;}
   if(format==='BGRA8'){for(let i=0;i<raw.length;i+=4){const red=raw[i];raw[i]=raw[i+2];raw[i+2]=red;}}else if(format!=='RGBA8')throw Error('Onbekend native pixelformaat.');
   nativeFrame??=document.createElement('canvas');nativeFrame.width=1280;nativeFrame.height=720;nativeFrame.getContext('2d').putImageData(new ImageData(raw,1280,720),0,0);
   state.lastNativeSequence=sequence;state.lastNativeAt=at;state.nativeFrames++;
  }catch{state.error='Native beeldverbinding onderbroken. Bevestig herstel of kies bewust 2D.';}
  await new Promise(r=>setTimeout(r,Math.max(1,33-(performance.now()-began))));
 }
}
function render(){
 if(stopped)return;
 if(Date.now()>=capture.expiresAt||capture.stream.getTracks().some(track=>track.readyState==='ended')){void stop();return;}
 // A stale 3D source freezes; it never reveals a different source or resumes play.
 if(source==='3d'&&(!nativeFrame||Date.now()-state.lastNativeAt>1500))return;
 context.drawImage(source==='3d'?nativeFrame:capture.canvas,0,0,1280,720);
 context.fillStyle=source==='3d'?'#18d5b8':'#d99a22';context.fillRect(0,610,100,28);
 context.fillStyle='#061018';context.font='bold 18px sans-serif';context.fillText(source==='3d'?'V22 · 3D':'SHOW · 2D',6,631);
 drawFrameTime(context,source==='3d'?state.lastNativeAt:Date.now());
 stream.getVideoTracks()[0].requestFrame();state.frames++;state.lastDrawAt=Date.now();state.source=source;
}
export async function start({whipUrl,bearerToken,expectedGameId,expectedGeneration}){
 if(!stopped)throw Error('De bestaande publisher is al actief.');
 capture=null;const readyUntil=Date.now()+30000;let captureError;
 // The operator enables the existing output route after its audio activation.
 // Retry only acquisition; no second WHIP publisher or audio owner is created.
 while(!capture&&Date.now()<readyUntil){
  try{capture=await new Promise((resolve,reject)=>{let expired=false;const timeout=setTimeout(()=>{expired=true;reject(Error('Het bestaande uitzendvenster heeft de opnameverbinding niet bevestigd.'));},1000);window.dispatchEvent(new CustomEvent('milo-private-programme-capture',{detail:{resolve:value=>{clearTimeout(timeout);if(expired){for(const track of value?.stream?.getTracks?.()||[])track.stop();return;}resolve(value);},reject:error=>{clearTimeout(timeout);reject(error);}}}));});}
  catch(error){captureError=error;await new Promise(resolve=>setTimeout(resolve,300));}
 }
 if(!capture)throw captureError||Error('Activeer de bestaande programmamix in de regie.');
 if(capture?.gameId!==expectedGameId||capture?.generation!==expectedGeneration){for(const track of capture?.stream?.getTracks?.()||[])track.stop();throw Error('De opnameverbinding hoort bij een andere show of regiegeneratie.');}
 if(!capture?.stream?.getAudioTracks().length)throw Error('De bestaande programmamix ontbreekt.');
 canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;canvas.dataset.vlampiePrivateProgramme='true';canvas.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;z-index:1000';document.body.append(canvas);context=canvas.getContext('2d');
 stream=new MediaStream([...canvas.captureStream(0).getVideoTracks(),...capture.stream.getAudioTracks()]);
 pc=new RTCPeerConnection({bundlePolicy:'max-bundle'});
 const v=pc.addTransceiver(stream.getVideoTracks()[0],{direction:'sendonly',sendEncodings:[{maxBitrate:1186000,maxFramerate:30}]}),a=pc.addTransceiver(stream.getAudioTracks()[0],{direction:'sendonly',sendEncodings:[{maxBitrate:64000}]});
 const video=RTCRtpSender.getCapabilities('video').codecs.filter(c=>c.mimeType.toLowerCase()==='video/h264'),audio=RTCRtpSender.getCapabilities('audio').codecs.filter(c=>c.mimeType.toLowerCase()==='audio/opus');
 video.sort((a,b)=>Number(/profile-level-id=42/i.test(b.sdpFmtpLine||''))-Number(/profile-level-id=42/i.test(a.sdpFmtpLine||'')));if(!video.length||!audio.length)throw Error('H.264/Opus ontbreken.');v.setCodecPreferences(video);a.setCodecPreferences(audio);
 stopped=false;timer=setInterval(render,1000/30);void nativeLoop();render();
 const offer=await pc.createOffer();await pc.setLocalDescription(offer);await wait(()=>pc.iceGatheringState==='complete');
 const response=await fetch(whipUrl,{method:'POST',redirect:'error',headers:{'Content-Type':'application/sdp',...(bearerToken?{Authorization:'Bearer '+bearerToken}:{})},body:pc.localDescription.sdp,signal:AbortSignal.timeout(12000)});
 if(response.status!==201)throw Error('WHIP heeft de eigen uitzendbron geweigerd.');
 const location=response.headers.get('Location');if(location){const url=new URL(location,whipUrl);if(url.origin!==new URL(whipUrl).origin)throw Error('Onverwacht WHIP-beheeradres.');sessionUrl=url.href;}
 const sdp=await response.text();if(sdp.length>1000000)throw Error('Onverwacht groot SDP-antwoord.');await pc.setRemoteDescription({type:'answer',sdp});await wait(()=>pc.connectionState==='connected',15000);
 return {route:'private-whip-rehearsal',gameId:capture.gameId,generation:capture.generation};
}
export async function setSource(next){
 if(!['2d','3d'].includes(next)||stopped)throw Error('Onbekende of gestopte bron.');
 if(next==='3d'&&(!nativeFrame||Date.now()-state.lastNativeAt>1000))throw Error('Er is nog geen actueel native beeld. De bestaande bron blijft actief.');
 source=next;render();return {source,at:state.lastDrawAt};
}
export async function sample(){const tracks=[];for(const row of (await pc?.getStats())?.values()||[])if(row.type==='outbound-rtp')tracks.push({kind:row.kind,bytesSent:row.bytesSent,framesEncoded:row.framesEncoded,framesPerSecond:row.framesPerSecond,frameWidth:row.frameWidth,frameHeight:row.frameHeight});return {...state,connectionState:pc?.connectionState,tracks};}
export async function stop(){stopped=true;clearInterval(timer);pc?.close();if(sessionUrl)await fetch(sessionUrl,{method:'DELETE',redirect:'error',signal:AbortSignal.timeout(5000)}).catch(()=>{});for(const track of stream?.getTracks()||[])track.stop();for(const track of capture?.stream?.getTracks()||[])track.stop();canvas?.remove();sessionUrl=null;}
window.vlampiePrivatePublisher={start,setSource,sample,stop};
