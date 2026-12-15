import React,{useEffect,useRef,useState} from 'react';
import {Monitor,RefreshCw} from 'lucide-react';
import {Button} from './components.jsx';
import {programBroadcastRequest} from './program-broadcast-api.js';

const loadClient=()=>import('livekit-client');
/** Video-only observation of the existing programme room. Never owns audio. */
export default function VlampieV5ProgrammeMonitor({gameId,request=programBroadcastRequest,loadSDK=loadClient}){
 const video=useRef(null),generation=useRef(0),[attempt,setAttempt]=useState(0),[phase,setPhase]=useState('idle'),[error,setError]=useState('');
 useEffect(()=>{
  const own=++generation.current;let room,closed=false,connected=false,timer,frameCallback,lastFrameAt=0,currentTrack;
  const current=()=>!closed&&own===generation.current;
  setError('');setPhase(attempt?'connecting':'idle');if(!attempt)return()=>{closed=true;};
  const controller=new AbortController();
  const run=async()=>{
   const credentials=await request(gameId,'token',{body:{},signal:controller.signal});if(!current())return;
   if(credentials.room!=='programme-'+gameId||credentials.publisherIdentity!=='programme-'+gameId||!credentials.programTrackNames?.video||!/^wss:\/\//.test(credentials.url||'')||!credentials.token)throw Error('De server heeft geen passende programme-room verstrekt.');
   const sdk=await loadSDK();if(!current())return;room=new sdk.Room({adaptiveStream:false,dynacast:false});
   const permitted=(publication,participant)=>participant?.identity===credentials.publisherIdentity&&(publication.kind||publication.track?.kind)==='video'&&(publication.trackName||publication.name)===credentials.programTrackNames.video;
   const bind=(name,fn)=>room.on(sdk.RoomEvent?.[name]||name,fn);
   bind('TrackPublished',(publication,participant)=>{if(current())publication.setSubscribed?.(permitted(publication,participant));});
   bind('TrackSubscribed',(track,publication,participant)=>{if(!current()||track.kind!=='video'||!permitted(publication,participant)){publication.setSubscribed?.(false);return;}if(currentTrack&&currentTrack!==track)currentTrack.detach(video.current);currentTrack=track;track.attach(video.current);video.current.muted=true;void video.current.play().catch(()=>{if(current())setError('Beeld afspelen is geblokkeerd. Verbind de monitor opnieuw.');});});
   bind('TrackUnsubscribed',track=>{if(current()&&currentTrack===track){track.detach(video.current);currentTrack=null;setPhase('waiting');}});
   bind('Reconnecting',()=>{connected=false;if(current())setPhase('reconnecting');});bind('Reconnected',()=>{connected=true;if(current())setPhase('waiting');});bind('Disconnected',()=>{connected=false;if(current())setPhase('disconnected');});
   const observe=()=>{if(!current()||!video.current)return;frameCallback=video.current.requestVideoFrameCallback(()=>{if(!current())return;if(connected&&currentTrack){lastFrameAt=Date.now();setPhase('live');}observe();});};observe();
   await room.connect(credentials.url,credentials.token,{autoSubscribe:false});if(!current()){await room.disconnect();return;}
   connected=true;for(const participant of room.remoteParticipants.values())for(const publication of participant.trackPublications.values())publication.setSubscribed?.(permitted(publication,participant));
   setPhase(lastFrameAt?'live':'waiting');timer=setInterval(()=>{if(current()&&lastFrameAt&&Date.now()-lastFrameAt>5000)setPhase('reconnecting');},1000);
  };
  void run().catch(cause=>{if(current()){setPhase('disconnected');setError(cause.message||'De programmamonitor kon niet verbinden.');}});
  return()=>{closed=true;controller.abort();clearInterval(timer);if(frameCallback&&video.current)video.current.cancelVideoFrameCallback?.(frameCallback);currentTrack?.detach(video.current);void room?.disconnect();};
 },[gameId,attempt,request,loadSDK]);
 return <div className="v5-programme-receiver" data-phase={phase}><video ref={video} muted autoPlay playsInline aria-label="Werkelijk ontvangen programmabeeld zonder geluid"/>{phase!=='live'&&<div className="v5-programme-receiver-status" role="status"><Monitor size={25}/><strong>{phase==='idle'?'Ontvangen programmabeeld bekijken':phase==='connecting'?'Verbinden met de uitzendserver…':phase==='waiting'?'Wachten op programmabeeld':phase==='reconnecting'?'Beeldverbinding herstellen…':'Programmamonitor niet verbonden'}</strong><Button icon={RefreshCw} onClick={()=>setAttempt(value=>value+1)}>{phase==='idle'?'Open stille programmamonitor':'Opnieuw verbinden'}</Button>{error&&<small>{error}</small>}</div>}<span className="v5-programme-receiver-label">{phase==='live'?'ONTVANGEN PROGRAMMABEELD':'PROGRAMMAMONITOR'} · GEEN GELUID</span></div>;
}
