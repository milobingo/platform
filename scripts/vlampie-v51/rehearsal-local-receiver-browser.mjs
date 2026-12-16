import {Room,RoomEvent,Track,setLogLevel} from 'livekit-client';
import {v51VideoMetrics} from './rehearsal-video-metrics.mjs';
setLogLevel('silent');

/** A single receive-only room, one named programme picture and one named mix.
 * Fresh join credentials arrive only from the local private file relay. */
export function installV51LocalReceiver(){
 if(window.vlampieV51LocalReceiver)throw Error('Receiver already installed.');
 const video=document.createElement('video');video.autoplay=true;video.playsInline=true;video.muted=true;video.width=1280;video.height=720;document.body.append(video);
 const state={version:1,connected:false,frames:0,lastFrameAt:null,videoMetrics:null,missedCallbackFrames:0,presentedCounterResets:0,playbackCounterResets:0,width:0,height:0,reconnects:0,disconnects:0,trackChanges:0,audioRmsLatest:0,audioRmsMax:0,lastAudioAt:null,startedAt:null,error:null,tracks:[]};
 let room,config,stopped=true,connecting=false,credentials,audioContext,audioSource,analyser,zeroGain,audioElement,audioTimer,reconnectTimer,connection=0;
 const tracks=new Map();
 const frame=(_at,metadata)=>{if(stopped)return;const metrics=v51VideoMetrics(state.videoMetrics,metadata,video);state.videoMetrics=metrics;state.missedCallbackFrames+=metrics.missedCallbackFrames??0;state.presentedCounterResets+=Number(metrics.presentedCounterReset);state.playbackCounterResets+=Number(metrics.playbackCounterReset);state.frames++;state.lastFrameAt=Date.now();state.width=video.videoWidth;state.height=video.videoHeight;video.requestVideoFrameCallback(frame);};
 const permitted=(publication,participant)=>participant?.identity===credentials?.publisherIdentity&&((publication.kind==='video'&&publication.trackName===credentials.programTrackNames.video)||(publication.kind==='audio'&&publication.trackName===credentials.programTrackNames.audio));
 const clearAudio=async()=>{const previous={audioTimer,audioSource,analyser,zeroGain,audioContext,audioElement};audioContext=audioSource=analyser=zeroGain=audioElement=null;clearInterval(previous.audioTimer);previous.audioSource?.disconnect();previous.analyser?.disconnect();previous.zeroGain?.disconnect();if(previous.audioElement){previous.audioElement.pause();previous.audioElement.srcObject=null;previous.audioElement.remove();}await previous.audioContext?.close();};
 async function attach(track,publication,participant,expectedConnection){
  const valid=()=>!stopped&&connection===expectedConnection;if(!valid())return;
  if(!permitted(publication,participant)){publication.setSubscribed?.(false);state.error='unexpected-programme-track';return;}
  if(tracks.has(publication.trackSid))return;
  for(const [sid,entry]of tracks)if(entry.track.kind===track.kind){entry.track.detach(entry.element);tracks.delete(sid);state.trackChanges++;}
  if(track.kind===Track.Kind.Video){track.attach(video);await video.play();if(valid())tracks.set(publication.trackSid,{track,element:video,attachedAt:Date.now()});}
  else if(track.kind===Track.Kind.Audio){
   await clearAudio();if(!valid())return;const element=document.createElement('audio');element.autoplay=true;element.muted=false;element.volume=0;document.body.append(element);track.attach(element);await element.play();if(!valid()){track.detach(element);element.remove();return;}audioElement=element;
   audioContext=new AudioContext();await audioContext.resume();audioSource=audioContext.createMediaStreamSource(new MediaStream([track.mediaStreamTrack]));analyser=audioContext.createAnalyser();analyser.fftSize=2048;zeroGain=audioContext.createGain();zeroGain.gain.value=0;audioSource.connect(analyser);analyser.connect(zeroGain);zeroGain.connect(audioContext.destination);
   const data=new Float32Array(analyser.fftSize);audioTimer=setInterval(()=>{analyser.getFloatTimeDomainData(data);state.audioRmsLatest=Math.sqrt(data.reduce((sum,value)=>sum+value*value,0)/data.length);state.audioRmsMax=Math.max(state.audioRmsMax,state.audioRmsLatest);if(state.audioRmsLatest>.0001)state.lastAudioAt=Date.now();},100);
   tracks.set(publication.trackSid,{track,element:audioElement,attachedAt:Date.now()});
  }
 }
 async function join(){
  if(stopped||connecting||Date.now()>=config.expiresAt)return;connecting=true;
  try{
   const response=await fetch(config.tokenPath,{cache:'no-store',credentials:'omit',redirect:'error'});if(!response.ok)throw Error('Fresh private viewer credential unavailable.');credentials=await response.json();
   const prior=room;room=null;if(prior)await prior.disconnect();await clearAudio();tracks.clear();
   const next=room=new Room({adaptiveStream:false,dynacast:false,disconnectOnPageLeave:true}),currentConnection=++connection;
   next.on(RoomEvent.TrackPublished,(publication,participant)=>{if(room===next)publication.setSubscribed(permitted(publication,participant));});
   next.on(RoomEvent.TrackSubscribed,(track,publication,participant)=>{if(room===next)void attach(track,publication,participant,currentConnection).catch(()=>{if(room===next)state.error='programme-decoder-activation-failed';});});
   next.on(RoomEvent.TrackUnsubscribed,(track,publication)=>{if(room!==next)return;const entry=tracks.get(publication.trackSid);if(entry){track.detach(entry.element);tracks.delete(publication.trackSid);state.trackChanges++;}});
   next.on(RoomEvent.Reconnecting,()=>{if(room===next){state.connected=false;state.reconnects++;}});
   next.on(RoomEvent.Reconnected,()=>{if(room===next){state.connected=true;state.error=null;}});
   next.on(RoomEvent.Disconnected,()=>{if(room===next&&!stopped){state.connected=false;state.disconnects++;clearTimeout(reconnectTimer);reconnectTimer=setTimeout(()=>void join(),1000);}});
   await next.connect(credentials.url,credentials.token,{autoSubscribe:false});
   for(const participant of next.remoteParticipants.values())for(const publication of participant.trackPublications.values())publication.setSubscribed(permitted(publication,participant));
   if(room===next){state.connected=true;state.error=null;}
  }catch{state.error='private-programme-join-failed';clearTimeout(reconnectTimer);if(!stopped)reconnectTimer=setTimeout(()=>void join(),1000);}
  finally{connecting=false;}
 }
 window.vlampieV51LocalReceiver={
  async start(value){if(!stopped)throw Error('Receiver already active.');config=value;stopped=false;state.startedAt=Date.now();video.requestVideoFrameCallback(frame);await join();return {started:true,receiveOnly:true};},
  async sample(){const reports=[];for(const {track}of tracks.values())for(const row of (await track.getRTCStatsReport())?.values()||[])if(row.type==='inbound-rtp')reports.push({kind:track.kind,bytesReceived:row.bytesReceived,packetsReceived:row.packetsReceived,packetsLost:row.packetsLost,jitter:row.jitter,framesDecoded:row.framesDecoded,framesDropped:row.framesDropped,freezeCount:row.freezeCount,totalFreezesDuration:row.totalFreezesDuration,totalAudioEnergy:row.totalAudioEnergy});return {...state,at:Date.now(),audioContextState:audioContext?.state||null,paused:video.paused,tracks:[...tracks].map(([sid,entry])=>({sid,mediaTrackId:entry.track.mediaStreamTrack.id,kind:entry.track.kind,readyState:entry.track.mediaStreamTrack.readyState,playing:!entry.element.paused,attachedAt:entry.attachedAt})),stats:reports,cookies:document.cookie.length,publication:false};},
  programmeSample(){
   const samples=[];if(analyser){const data=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(data);const tones={};for(const frequency of [997,1433,1877]){let re=0,im=0,weight=0;for(let i=0;i<data.length;i++){const w=.5-.5*Math.cos(2*Math.PI*i/(data.length-1)),value=data[i]*w,phase=2*Math.PI*frequency*i/audioContext.sampleRate;re+=value*Math.cos(phase);im-=value*Math.sin(phase);weight+=w;}tones[frequency]=2*Math.hypot(re,im)/weight;}for(const [sid,entry]of tracks)if(entry.track.kind==='audio')samples.push({trackId:sid,readyState:entry.track.mediaStreamTrack.readyState,elementPlaying:!entry.element.paused&&entry.element.readyState>=2,rms:Math.sqrt(data.reduce((sum,value)=>sum+value*value,0)/data.length),tones});}
   const recorded=window.vlampieV51ReceiverRecorder?.sample();
   return {version:1,gameId:config?.gameId||null,at:Date.now(),tracks:samples,video:[{width:video.videoWidth,height:video.videoHeight,playing:!video.paused,frames:state.frames,lastFrameAt:state.lastFrameAt,source:recorded?.source??null,sourceAt:recorded?.sourceAt??null,presentedFrames:state.videoMetrics?.presentedFrames??null,totalVideoFrames:state.videoMetrics?.totalVideoFrames??null,droppedVideoFrames:state.videoMetrics?.droppedVideoFrames??null,missedCallbackFrames:state.missedCallbackFrames}]};
  },
  async stop(){stopped=true;connection++;clearTimeout(reconnectTimer);const previous=room;room=null;await previous?.disconnect();await clearAudio();for(const {track,element}of tracks.values())track.detach(element);tracks.clear();video.srcObject=null;state.connected=false;return {stopped:true,publisherTouched:false};}
 };
}
