/** Local Chromium experiment only: no microphone, credentials, STUN/TURN,
 * application session or staging endpoint. Both peers live in one document.
 */
export async function observeLocalWebrtcAudioPull(){
 const frequency=1433,Context=globalThis.AudioContext||globalThis.webkitAudioContext;
 const sourceContext=new Context(),outputContext=new Context(),sender=new RTCPeerConnection({iceServers:[]}),receiver=new RTCPeerConnection({iceServers:[]});
 let oscillator,element,raw,source,analyser,guestGain,destination;
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const until=async(test,milliseconds=12000)=>{const end=Date.now()+milliseconds;while(Date.now()<end){if(test())return;await wait(25);}throw Error('Local WebRTC experiment did not connect.');};
 const stats=async()=>{const entries=[];for(const value of (await receiver.getStats()).values())if(value.type==='inbound-rtp'&&(value.kind||value.mediaType)==='audio')entries.push(Object.fromEntries(['bytesReceived','packetsReceived','packetsLost','audioLevel','totalAudioEnergy','totalSamplesDuration','jitter','jitterBufferDelay','jitterBufferEmittedCount'].filter(key=>Number.isFinite(value[key])).map(key=>[key,value[key]])));return entries;};
 const sample=()=>{const data=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(data);let re=0,im=0,weight=0,energy=0;for(let i=0;i<data.length;i++){const window=.5-.5*Math.cos(2*Math.PI*i/(data.length-1)),phase=2*Math.PI*frequency*i/outputContext.sampleRate;re+=data[i]*window*Math.cos(phase);im-=data[i]*window*Math.sin(phase);weight+=window;energy+=data[i]*data[i];}return {rms:Math.sqrt(energy/data.length),amplitude:2*Math.hypot(re,im)/weight};};
 const measure=async(label)=>{await wait(500);const startedAt=Date.now(),before=await stats(),samples=[];for(let i=0;i<20;i++){samples.push({at:Date.now(),...sample()});await wait(100);}return {label,startedAt,finishedAt:Date.now(),samples,before,after:await stats(),peakRms:Math.max(...samples.map(s=>s.rms)),peakAmplitude:Math.max(...samples.map(s=>s.amplitude)),track:{kind:raw.kind,readyState:raw.readyState,muted:raw.muted,enabled:raw.enabled},audioContextState:outputContext.state,mediaElementPresent:!!element,mediaElementPlaying:element?!element.paused:null,mediaElementMuted:element?.muted??null};};
 try{
  sender.onicecandidate=event=>{if(event.candidate)void receiver.addIceCandidate(event.candidate);};receiver.onicecandidate=event=>{if(event.candidate)void sender.addIceCandidate(event.candidate);};
  receiver.ontrack=event=>{raw=event.track;};
  await Promise.all([sourceContext.resume(),outputContext.resume()]);
  oscillator=sourceContext.createOscillator();oscillator.frequency.value=frequency;const level=sourceContext.createGain();level.gain.value=.1;const outgoing=sourceContext.createMediaStreamDestination();oscillator.connect(level);level.connect(outgoing);oscillator.start();sender.addTrack(outgoing.stream.getAudioTracks()[0],outgoing.stream);
  await sender.setLocalDescription(await sender.createOffer());await receiver.setRemoteDescription(sender.localDescription);await receiver.setLocalDescription(await receiver.createAnswer());await sender.setRemoteDescription(receiver.localDescription);
  await until(()=>raw&&sender.connectionState==='connected'&&receiver.connectionState==='connected');
  source=outputContext.createMediaStreamSource(new MediaStream([raw]));guestGain=outputContext.createGain();guestGain.gain.value=.95;destination=outputContext.createMediaStreamDestination();analyser=outputContext.createAnalyser();analyser.fftSize=8192;
  source.connect(analyser);source.connect(guestGain);guestGain.connect(destination);guestGain.connect(outputContext.destination);
  const withoutElement=await measure('raw remote track to existing-style Web Audio mix; no media element');
  element=document.createElement('audio');element.muted=true;element.autoplay=true;element.srcObject=new MediaStream([raw]);document.body.appendChild(element);await element.play();
  const withMutedElement=await measure('same remote track and mix; muted playing media element added');
  element.pause();element.srcObject=null;element.remove();element=null;
  const afterElementRemoval=await measure('same remote track and mix after media element removal');
  const bytesAdvance=phase=>phase.after.reduce((sum,row)=>sum+(row.bytesReceived||0),0)>phase.before.reduce((sum,row)=>sum+(row.bytesReceived||0),0);
  const tone=phase=>phase.peakAmplitude>=.003&&phase.peakRms>=.002&&bytesAdvance(phase);
  return {version:1,scope:'local-two-peer-synthetic-audio',frequency,rawRemoteAudioWithoutElement:tone(withoutElement),rawRemoteAudioWithMutedElement:tone(withMutedElement),rawRemoteAudioAfterElementRemoval:tone(afterElementRemoval),decoderPullHypothesisSupported:withoutElement.peakAmplitude<.0015&&tone(withMutedElement),externalRequests:0,stunTurnServers:0,microphoneRequests:0,applicationSessions:0,liveKitTest:false,stagingTest:false,phases:{withoutElement,withMutedElement,afterElementRemoval},cleanup:'finally closes both own peers and audio contexts'};
 }finally{
  if(element){element.pause();element.srcObject=null;element.remove();}oscillator?.stop();for(const node of [source,analyser,guestGain,destination])try{node?.disconnect();}catch{}sender.close();receiver.close();raw?.stop();await Promise.all([sourceContext.close(),outputContext.close()]);
 }
}
