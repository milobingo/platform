import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import Monitor from '../../../frontend/VlampieV5ProgrammeMonitor.jsx';
import '../../../frontend/vlampie-v5-workspace.css';

// Deliberately synthetic: actual browser video decoding, no network/LiveKit server,
// real participants, microphone, AudioContext, publisher or backstage connection.
const proof=window.__monitorProof={requests:[],rooms:[],subscriptions:[],tracks:[],sdkLoads:0,permissionRequests:0,audioContexts:0,framesPainted:0,errors:[]};
const control=window.__monitorControl={credentials:null,deferRequest:false,deferConnect:false};
Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{proof.permissionRequests++;throw Error('Microphone/camera access is forbidden in this fixture.');}});
Object.defineProperty(navigator.mediaDevices,'getDisplayMedia',{value:async()=>{proof.permissionRequests++;throw Error('Display capture is forbidden in this fixture.');}});
window.AudioContext=class{constructor(){proof.audioContexts++;throw Error('A silent monitor must not own an audio context.');}};
let roomIndex=0,trackIndex=0,paintTimer=null;
const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
const ctx=canvas.getContext('2d'),stream=canvas.captureStream(0),nativeTrack=stream.getVideoTracks()[0];
function paint(){
 proof.framesPainted++;ctx.fillStyle='#13243c';ctx.fillRect(0,0,1280,720);
 ctx.fillStyle='#ffcf6a';ctx.font='bold 34px sans-serif';ctx.fillText('SYNTHETISCHE LOKALE MONITORPROEF',42,82);
 ctx.fillStyle='#fff';ctx.font='27px sans-serif';ctx.fillText('Geen Unreal, LiveKit, OBS of echte uitzending',42,133);
 ctx.fillText('Echt gedecodeerd videoframe '+proof.framesPainted,42,190);
 ctx.fillStyle='#41dca5';ctx.fillRect((proof.framesPainted*17)%1100,300,150,150);
 nativeTrack.requestFrame();
}
control.startFrames=()=>{if(!paintTimer){paint();paintTimer=setInterval(paint,1000/30);}};
control.stopFrames=()=>{clearInterval(paintTimer);paintTimer=null;};
const makePublication=({kind='video',name='programme-video',identity,trackKind=kind}={})=>{
 const publication={kind,trackName:name,setSubscribed(value){proof.subscriptions.push({room:publication.room,identity,kind,name,value});}};
 const record={id:++trackIndex,kind:trackKind,name,identity,attached:0,detached:0,videoElements:0};proof.tracks.push(record);
 const track={kind:trackKind,attach(element){record.attached++;record.videoElements+=element?.tagName==='VIDEO'?1:0;if(trackKind==='video')element.srcObject=stream;return element;},detach(element){record.detached++;if(element?.srcObject===stream){element.pause();element.srcObject=null;}return element;}};
 publication.track=track;return {publication,track,participant:{identity},record};
};
class Room{
 constructor(options){this.handlers={};this.index=++roomIndex;this.options=options;this.remoteParticipants=new Map();this.localParticipant=new Proxy({},{get:(_,key)=>()=>{throw Error('Forbidden publisher method: '+String(key));}});this.proof={index:this.index,options,connections:[],disconnects:0};proof.rooms.push(this.proof);control.room=this;}
 on(type,handler){(this.handlers[type]||=[]).push(handler);return this;}
 emit(type,...args){for(const handler of this.handlers[type]||[])handler(...args);}
 async connect(url,token,options){this.proof.connections.push({url,token,options});if(control.deferConnect)await new Promise(resolve=>{control.resolveConnect=resolve;});}
 async disconnect(){this.proof.disconnects++;}
}
const sdk={Room,RoomEvent:Object.fromEntries(['TrackPublished','TrackSubscribed','TrackUnsubscribed','Reconnecting','Reconnected','Disconnected'].map(name=>[name,name]))};
const loadSDK=async()=>{proof.sdkLoads++;return sdk;};
const request=async(gameId,action,{signal})=>{
 const record={gameId,action,aborted:signal.aborted};proof.requests.push(record);signal.addEventListener('abort',()=>{record.aborted=true;},{once:true});
 if(control.deferRequest)await new Promise(resolve=>{control.resolveRequest=resolve;});
 return control.credentials||{room:'programme-'+gameId,publisherIdentity:'programme-'+gameId,programTrackNames:{video:'programme-video'},url:'wss://synthetic.invalid/rtc',token:'SYNTHETIC-NOT-A-JWT'};
};
control.emit=({room=control.room,subscribed=true,...spec})=>{const made=makePublication(spec);made.publication.room=room.index;room.emit('TrackPublished',made.publication,made.participant);if(subscribed)room.emit('TrackSubscribed',made.track,made.publication,made.participant);control.lastTrack=made;return made.record.id;};
function App(){const[gameId,setGameId]=useState(window.__monitorGame),[mounted,setMounted]=useState(true);control.changeGame=setGameId;control.unmount=()=>setMounted(false);return <main className="v5-workspace"><h1>Afgeschermde synthetische monitorproef</h1><p>Lokale canvasframes; geen echte media- of uitzendverbinding.</p>{mounted&&(window.__sourceFixture?.monitorPair?<div className="v5-monitors"><article className="v5-monitor preview"><header>PREVIEW · SYNTHETISCHE STILL</header><div className="v5-no-feed"><div>Gelabelde lokale referentie</div></div></article><article className="v5-monitor program"><header>PROGRAMMA · LOKALE UI-PROEF</header><Monitor gameId={gameId} request={request} loadSDK={loadSDK}/></article></div>:<Monitor gameId={gameId} request={request} loadSDK={loadSDK}/>)}</main>;}
window.addEventListener('error',event=>proof.errors.push(event.message));window.addEventListener('beforeunload',()=>{control.stopFrames();nativeTrack.stop();});
createRoot(document.getElementById('root')).render(<App/>);
