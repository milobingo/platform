import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {build} from 'esbuild';
import {observeLocalWebrtcAudioPull} from '../scripts/vlampie-v5/private-webrtc-audio-pull.mjs';

test('real local Chromium measures remote Web Audio before, during and after a muted decoder element',async t=>{
 const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
 try{
  const context=await browser.newContext();let externalRequests=0;
  await context.route('**/*',route=>{externalRequests++;return route.abort();});await context.routeWebSocket('**/*',socket=>{externalRequests++;socket.close();});
  const page=await context.newPage();await page.setContent('<!doctype html><title>Local synthetic WebRTC diagnostic</title>');
  const result=await page.evaluate(observeLocalWebrtcAudioPull);
  t.diagnostic(JSON.stringify({version:result.version,scope:result.scope,chromiumVersion:browser.version(),frequency:result.frequency,rawRemoteAudioWithoutElement:result.rawRemoteAudioWithoutElement,rawRemoteAudioWithMutedElement:result.rawRemoteAudioWithMutedElement,rawRemoteAudioAfterElementRemoval:result.rawRemoteAudioAfterElementRemoval,decoderPullHypothesisSupported:result.decoderPullHypothesisSupported,externalRequests,stunTurnServers:result.stunTurnServers,microphoneRequests:result.microphoneRequests,applicationSessions:result.applicationSessions,liveKitTest:false,stagingTest:false,phases:Object.fromEntries(Object.entries(result.phases).map(([name,value])=>[name,{startedAt:value.startedAt,finishedAt:value.finishedAt,peakRms:value.peakRms,peakAmplitude:value.peakAmplitude,before:value.before,after:value.after,track:value.track,mediaElementPresent:value.mediaElementPresent,mediaElementPlaying:value.mediaElementPlaying,mediaElementMuted:value.mediaElementMuted}]))}));
  assert.equal(externalRequests,0);assert.equal(result.microphoneRequests,0);assert.equal(result.stagingTest,false);
  assert.equal(result.rawRemoteAudioWithMutedElement,true,'positive calibration must decode the synthetic remote track');
  for(const phase of Object.values(result.phases)){assert.equal(phase.track.readyState,'live');assert.equal(phase.track.muted,false);assert.ok(phase.after[0].bytesReceived>phase.before[0].bytesReceived,'each phase must receive actual RTP, including a silent Web Audio phase');}
  // This is a controlled diagnostic, not proof of a fixed application or of a
  // staging call. Chromium versions can differ; retain the measured comparison.
  assert.equal(result.decoderPullHypothesisSupported,result.phases.withoutElement.peakAmplitude<.0015&&result.rawRemoteAudioWithMutedElement);
 }finally{await browser.close();}
});

test('actual output media controller keeps prepared, AI-muted guest PCM in the single programme mixer and cleans its silent decoder',async t=>{
 const bundled=await build({stdin:{contents:"export {LiveKitMedia} from './frontend/livekit-media.js';export {LiveCallAudio} from './frontend/live-call-audio.js';",resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'OutputAudioRegression',write:false,platform:'browser',logLevel:'silent'});
 const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
 try{
  const context=await browser.newContext();let externalRequests=0;await context.route('**/*',route=>{externalRequests++;return route.abort();});await context.routeWebSocket('**/*',socket=>{externalRequests++;socket.close();});const page=await context.newPage();await page.setContent('<!doctype html><title>Local output mixer regression</title>');await page.addScriptTag({content:bundled.outputFiles[0].text});
  const result=await page.evaluate(async()=>{
   const {LiveKitMedia,LiveCallAudio}=OutputAudioRegression,sourceContext=new AudioContext(),outputContext=new AudioContext(),sender=new RTCPeerConnection({iceServers:[]}),receiver=new RTCPeerConnection({iceServers:[]}),failures=[],forwarded=[];
   let raw,oscillator,media,mixer,analysisSource,analyser,analysisSink,micRequests=0,tokenRequests=0,sdkAttachCalls=0,detaches=0;
   const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),until=async test=>{const end=Date.now()+10000;while(Date.now()<end){if(test())return;await wait(20);}throw Error('Local output regression timed out.');};
   const call={id:'local-call',gameId:'local-only-game',phase:'live',transport:'livekit',brandId:'vlampie',mode:'prepared',aiMuted:true,muted:false,guestIdentity:'guest-local-call',outputIdentity:'output-local-call'},hold={callId:call.id,reason:'local synthetic regression; unchanged'};
   class Room{constructor(){this.remoteParticipants=new Map();this.canPlaybackAudio=true;this.localParticipant={};}on(){}off(){}async connect(){}async disconnect(){}}
   const read=()=>{const data=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(data);let re=0,im=0,weight=0,energy=0;for(let i=0;i<data.length;i++){const w=.5-.5*Math.cos(2*Math.PI*i/(data.length-1)),p=2*Math.PI*1433*i/outputContext.sampleRate;re+=data[i]*w*Math.cos(p);im-=data[i]*w*Math.sin(p);weight+=w;energy+=data[i]*data[i];}return {rms:Math.sqrt(energy/data.length),amplitude:2*Math.hypot(re,im)/weight};};
   try{
    sender.onicecandidate=event=>{if(event.candidate)void receiver.addIceCandidate(event.candidate);};receiver.onicecandidate=event=>{if(event.candidate)void sender.addIceCandidate(event.candidate);};receiver.ontrack=event=>raw=event.track;
    await sourceContext.resume();const sendBus=sourceContext.createMediaStreamDestination(),level=sourceContext.createGain();level.gain.value=.1;oscillator=sourceContext.createOscillator();oscillator.frequency.value=1433;oscillator.connect(level);level.connect(sendBus);oscillator.start();sender.addTrack(sendBus.stream.getAudioTracks()[0],sendBus.stream);
    await sender.setLocalDescription(await sender.createOffer());await receiver.setRemoteDescription(sender.localDescription);await receiver.setLocalDescription(await receiver.createAnswer());await sender.setRemoteDescription(receiver.localDescription);await until(()=>raw&&sender.connectionState==='connected'&&receiver.connectionState==='connected');
    mixer=new LiveCallAudio({context:outputContext});await mixer.unlock();mixer.setSession(call);
    const api={token:async target=>{tokenRequests++;return {url:'wss://local.invalid',token:'local-sdk-stub',role:'output',target,identity:call.outputIdentity,participantIdentity:call.guestIdentity,outputIdentity:call.outputIdentity,allowedRemoteIdentities:[call.guestIdentity],room:'local-only-room'};},heartbeat:async()=>({call})};
    media=new LiveKitMedia({role:'output',api,getCall:()=>call,getGameId:()=>call.gameId,heartbeatMs:0,loadSDK:async()=>({Room,Track:{Kind:{Audio:'audio'},Source:{Microphone:'microphone'}},createLocalAudioTrack:async()=>{micRequests++;throw Error('Output must not request a microphone.');}}),onFailure:error=>failures.push(error.code),onRemoteTrack:(track,meta)=>{forwarded.push({removed:meta.removed,target:meta.target,identity:meta.identity});mixer.attachGuest(track,meta);}});
    await media.connect('live');const sdkTrack={kind:'audio',source:'microphone',mediaStreamTrack:raw,attach(){sdkAttachCalls++;throw Error('SDK attach may unmute the element.');},detach(){detaches++;}},publication={kind:'audio',source:'microphone',trackSid:'local-received-audio',setSubscribed(){}};
    media.addRemote(sdkTrack,publication,{identity:call.guestIdentity});await until(()=>!!mixer.guestTrack);
    const decoder=document.querySelector('audio[data-livekit-audio="live-decoder"]');if(!decoder)throw Error('Silent decoder missing.');
    analysisSource=outputContext.createMediaStreamSource(mixer.programAudioStream);analyser=outputContext.createAnalyser();analyser.fftSize=8192;analysisSink=outputContext.createGain();analysisSink.gain.value=0;analysisSource.connect(analyser);analyser.connect(analysisSink);analysisSink.connect(outputContext.destination);
    await wait(600);const samples=[];for(let i=0;i<20;i++){samples.push(read());await wait(100);}const decoderDuringLive={muted:decoder.muted,defaultMuted:decoder.defaultMuted,volume:decoder.volume,paused:decoder.paused,hidden:decoder.hidden,usesSelectedTrack:decoder.srcObject.getAudioTracks()[0]===raw};
    media.removeRemote(publication.trackSid);await wait(600);const afterRemoval=read(),cleanup={elementRemoved:!decoder.isConnected,sourceCleared:decoder.srcObject===null,elementPaused:decoder.paused,remoteTracks:media.remoteTracks.size,guestCleared:mixer.guestTrack===null,rawTrackPreserved:raw.readyState==='live'};
    return {version:1,scope:'local-actual-output-controller-and-mixer',frequency:1433,peakRms:Math.max(...samples.map(v=>v.rms)),peakAmplitude:Math.max(...samples.map(v=>v.amplitude)),decoderDuringLive,afterRemoval,cleanup,forwarded,failures,micRequests,tokenRequests,sdkAttachCalls,detaches,hold,mode:call.mode,aiMuted:call.aiMuted,guestGain:mixer.guestGain.gain.value,liveKitServer:false,staging:false};
   }finally{await media?.dispose();await mixer?.dispose();oscillator?.stop();for(const node of [analysisSource,analyser,analysisSink])try{node?.disconnect();}catch{}sender.close();receiver.close();raw?.stop();await Promise.all([sourceContext.close(),outputContext.close()]);}
  });
  t.diagnostic(JSON.stringify({...result,chromiumVersion:browser.version(),externalRequests}));assert.equal(externalRequests,0);assert.equal(result.micRequests,0);assert.equal(result.sdkAttachCalls,0);assert.equal(result.tokenRequests,1);assert.deepEqual(result.failures,[]);assert.ok(result.peakAmplitude>.003);assert.ok(result.peakRms>.002);assert.equal(result.mode,'prepared');assert.equal(result.aiMuted,true);assert.ok(Math.abs(result.guestGain-.95)<1e-6,'AudioParam stores its gain as float32');assert.deepEqual(result.decoderDuringLive,{muted:true,defaultMuted:true,volume:0,paused:false,hidden:true,usesSelectedTrack:true});assert.deepEqual(result.forwarded.map(v=>v.removed),[false,true]);assert.equal(result.afterRemoval.rms,0);assert.equal(result.afterRemoval.amplitude,0);assert.ok(Object.values(result.cleanup).every(value=>value===true||value===0));assert.equal(result.hold.callId,'local-call');
 }finally{await browser.close();}
});
