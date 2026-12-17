import {decodeFrameTime} from '../load/timecode.mjs';
import {v51VideoMetrics} from './rehearsal-video-metrics.mjs';

/** Observes and records the existing, actually decoded programme. No SDK room,
 * publication, microphone, login or audio owner is created here. */
export function installRehearsalReceiverRecorder(){
 if(window.vlampieV51ReceiverRecorder)throw Error('V5.1 receiver recorder already installed.');
 let active=null;
 const mediaState=state=>{const original=state.sourceTracks,current=state.srcObjectMode?(state.video.srcObject?[...state.video.srcObject.getVideoTracks(),...(state.audioElement?.srcObject?.getAudioTracks()||[])]:[]):original;const matchingCurrentTracks=original.length===2&&original.every(track=>current.includes(track));const tracks=state.stream.getTracks().map(track=>({kind:track.kind,id:track.id,readyState:track.readyState}));return {recordingActive:state.recorder.state==='recording'&&matchingCurrentTracks&&tracks.length===2&&tracks.every(track=>track.readyState==='live')&&original.every(track=>track.readyState==='live'),matchingCurrentTracks,recordedTracks:tracks,sourceTrackIds:original.map(track=>track.id)};};
 const percentile=(list,q)=>{if(!list.length)return null;const sorted=[...list].sort((a,b)=>a-b);return sorted[Math.min(sorted.length-1,Math.floor((sorted.length-1)*q))];};
 window.vlampieV51ReceiverRecorder={
  async start({id,expiresAt,maxFrames=300000,maxBytes=6*1024*1024*1024}){
   if(active||!Number.isSafeInteger(expiresAt)||expiresAt<=Date.now()||expiresAt>Date.now()+4*3600000||!/^[a-f0-9-]{36}$/.test(id))throw Error('Private receiver recording scope required.');
   const video=[...document.querySelectorAll('video')].find(video=>video.videoWidth===1280&&video.videoHeight===720&&!video.paused);
   if(!video||typeof video.requestVideoFrameCallback!=='function')throw Error('An actual playing 720p programme receiver is required.');
   let stream,audio,sourceTracks;
   if(video.srcObject){audio=[...document.querySelectorAll('audio')].find(element=>element.srcObject?.getAudioTracks?.().some(track=>track.readyState==='live')&&!element.paused);if(!audio)throw Error('Actual received audio is missing.');sourceTracks=[...video.srcObject.getVideoTracks(),...audio.srcObject.getAudioTracks()];stream=new MediaStream(sourceTracks.map(track=>track.clone()));}
   else {stream=video.captureStream();sourceTracks=stream.getTracks();}
   if(stream.getVideoTracks().length!==1||stream.getAudioTracks().length!==1||stream.getTracks().some(track=>track.readyState!=='live')){for(const track of stream.getTracks())track.stop();throw Error('Exactly one actual programme video/audio pair is required.');}
   // Read only the timing stripe and one source-marker pixel. Copying an entire
   // 720p image back to CPU on every callback would load the receiver under test.
   const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=2;const context=canvas.getContext('2d',{willReadFrequently:true});
   const audioContext=new AudioContext(),source=audioContext.createMediaStreamSource(new MediaStream(stream.getAudioTracks())),analyser=audioContext.createAnalyser(),mute=audioContext.createGain();
   mute.gain.value=0;analyser.fftSize=2048;source.connect(analyser);analyser.connect(mute);mute.connect(audioContext.destination);await audioContext.resume();
   const mime=['video/webm;codecs=vp8,opus','video/webm'].find(type=>MediaRecorder.isTypeSupported(type));if(!mime)throw Error('Browser receiver recorder is unavailable.');
   const state=active={id,video,audioElement:audio,srcObjectMode:!!video.srcObject,sourceTracks,stream,audioContext,source,analyser,mute,context,startedAt:Date.now(),expiresAt,bytes:0,frames:[],audio:[],pending:Promise.resolve(),seen:new Set(),lastDisplay:null,stopped:false,complete:false,error:null,mime};
   const recorder=state.recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3500000,audioBitsPerSecond:128000});
   recorder.ondataavailable=event=>{if(!event.data.size)return;state.pending=state.pending.then(async()=>{state.bytes+=event.data.size;if(state.bytes>maxBytes)throw Error('Private recording byte budget exceeded.');const data=new Uint8Array(await event.data.arrayBuffer());let binary='';for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));await window.__vlampieV51RecordingChunk(id,btoa(binary));}).catch(error=>{state.error='recording-chunk-failed';state.stopped=true;clearInterval(state.audioTimer);if(recorder.state!=='inactive')recorder.stop();throw error;});};
   const frame=(displayAt,metadata)=>{
    if(state.stopped||active!==state)return;
    if(!mediaState(state).recordingActive){video.requestVideoFrameCallback(frame);return;}
    if(Date.now()>=expiresAt||state.frames.length>=maxFrames){state.error='recording-expired-or-frame-budget';if(recorder.state!=='inactive')recorder.stop();return;}
    const observed=performance.now();let sourceAt=null,programmeSource='unknown';try{
     context.drawImage(video,0,680,1280,1,0,0,1280,1);context.drawImage(video,10,615,1,1,0,1,1,1);
     const pixels=context.getImageData(0,0,1280,2).data,bits=Array.from({length:64},(_,i)=>{const x=(16+i*19+9)*4;return (pixels[x]+pixels[x+1]+pixels[x+2])/3>128?1:0;});sourceAt=decodeFrameTime(bits);
     const offset=1280*4;if(pixels[offset+1]>pixels[offset]*1.4)programmeSource='3d';else if(pixels[offset]>pixels[offset+1]*1.1)programmeSource='2d';
    }catch{state.error='receiver-pixels-unavailable';}
    const uniqueKey=programmeSource+':'+sourceAt,uniqueSourceFrame=sourceAt!==null&&!state.seen.has(uniqueKey);if(sourceAt!==null)state.seen.add(uniqueKey);
    const metrics=v51VideoMetrics(state.frames.at(-1),metadata,video);
    state.frames.push({at:Date.now(),displayAt,mediaTime:metadata.mediaTime,sourceAt,source:programmeSource,uniqueSourceFrame,gapMs:state.lastDisplay===null?null:displayAt-state.lastDisplay,...metrics,observationMs:performance.now()-observed});state.lastDisplay=displayAt;
    video.requestVideoFrameCallback(frame);
   };
   video.requestVideoFrameCallback(frame);
   const values=new Float32Array(analyser.fftSize);state.audioTimer=setInterval(()=>{analyser.getFloatTimeDomainData(values);state.audio.push({at:Date.now(),rms:Math.sqrt(values.reduce((sum,value)=>sum+value*value,0)/values.length),contextState:audioContext.state});},100);
   recorder.start(1000);return {version:1,id,startedAt:state.startedAt,videoTrackId:stream.getVideoTracks()[0].id,audioTrackId:stream.getAudioTracks()[0].id,simulated:false,receiver:true,publication:false};
  },
  sample(){const state=active;if(!state)return null;const frames=state.frames,audio=state.audio,last=frames.at(-1),media=mediaState(state);return {version:1,id:state.id,startedAt:state.startedAt,at:Date.now(),frames:frames.length,uniqueSourceFrames:frames.filter(frame=>frame.uniqueSourceFrame).length,audioRmsLatest:audio.at(-1)?.rms??null,audioContextState:state.audioContext.state,source:last?.source??null,sourceAt:last?.sourceAt??null,lastFrameAt:last?.at??null,presentedFrames:last?.presentedFrames??null,totalVideoFrames:last?.totalVideoFrames??null,droppedVideoFrames:last?.droppedVideoFrames??null,missedCallbackFrames:frames.reduce((n,frame)=>n+(frame.missedCallbackFrames??0),0),width:state.video.videoWidth,height:state.video.videoHeight,paused:state.video.paused,heapUsedBytes:performance.memory?.usedJSHeapSize??null,bytes:state.bytes,error:state.error||(!media.recordingActive?'received-recording-not-current':null),...media};},
  observe({since,until=Date.now()}={}){const state=active;if(!state||!Number.isSafeInteger(since)||!Number.isSafeInteger(until)||since>until||until-since>240000)throw Error('A bounded received-media observation is required.');return {version:1,id:state.id,at:Date.now(),startedAt:state.startedAt,simulated:false,receiver:true,...mediaState(state),frames:state.frames.filter(frame=>frame.at>=since&&frame.at<=until),audio:state.audio.filter(sample=>sample.at>=since&&sample.at<=until)};},
  async stop(id){
   const state=active;if(!state||state.id!==id)throw Error('This recording does not own the active receiver recorder.');state.stopped=true;clearInterval(state.audioTimer);
   try{if(state.recorder.state!=='inactive')await new Promise(resolve=>{state.recorder.addEventListener('stop',resolve,{once:true});state.recorder.stop();});await state.pending;state.complete=state.error===null;}finally{for(const track of state.stream.getTracks())track.stop();state.source.disconnect();state.analyser.disconnect();state.mute.disconnect();await state.audioContext.close();active=null;}
   const gaps=state.frames.map(frame=>frame.gapMs).filter(Number.isFinite),endedAt=Date.now(),first=state.frames[0],last=state.frames.at(-1);
   const videoCounters={firstPresentedFrames:first?.presentedFrames??null,lastPresentedFrames:last?.presentedFrames??null,presentedFramesDelta:Number.isSafeInteger(first?.presentedFrames)&&Number.isSafeInteger(last?.presentedFrames)&&last.presentedFrames>=first.presentedFrames&&!state.frames.some(frame=>frame.presentedCounterReset)?last.presentedFrames-first.presentedFrames:null,firstTotalVideoFrames:first?.totalVideoFrames??null,lastTotalVideoFrames:last?.totalVideoFrames??null,firstDroppedVideoFrames:first?.droppedVideoFrames??null,lastDroppedVideoFrames:last?.droppedVideoFrames??null,missedCallbackFrames:state.frames.reduce((n,frame)=>n+(frame.missedCallbackFrames??0),0),presentedCounterResets:state.frames.filter(frame=>frame.presentedCounterReset).length,playbackCounterResets:state.frames.filter(frame=>frame.playbackCounterReset).length,callbacksAreNotAllPresentedFrames:true};
   return {version:1,id,startedAt:state.startedAt,endedAt,seconds:(endedAt-state.startedAt)/1000,complete:state.complete,error:state.error,simulated:false,receiver:true,publication:false,bytes:state.bytes,format:state.mime,frames:state.frames,audio:state.audio,summary:{displayedFrames:state.frames.length,uniqueSourceFrames:state.frames.filter(frame=>frame.uniqueSourceFrame).length,duplicateSourceFrames:state.frames.filter(frame=>frame.sourceAt!==null&&!frame.uniqueSourceFrame).length,invalidTimecodes:state.frames.filter(frame=>frame.sourceAt===null).length,videoCounters,frameGapMs:{p50:percentile(gaps,.5),p95:percentile(gaps,.95),p99:percentile(gaps,.99),max:gaps.length?gaps.reduce((maximum,value)=>Math.max(maximum,value),0):null},positiveAudioSamples:state.audio.filter(sample=>sample.rms>.0001).length,audioContextFailures:state.audio.filter(sample=>sample.contextState!=='running').length},physicalOBS:false,physicalCast:false,physicalAirPlay:false};
  }
 };
}
