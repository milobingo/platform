import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {build} from 'esbuild';

test('real browser timers keep LiveKit connected after microphone setup and stop on disconnect',async()=>{
 // Real Chromium timer APIs; the SDK/room/microphone are local stubs. This
 // reproduces the browser receiver error without contacting a media server.
 const bundled=await build({stdin:{contents:"export {LiveKitMedia} from './frontend/livekit-media.js';",resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'MediaRegression',write:false,platform:'browser',logLevel:'silent'});
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();await page.addScriptTag({content:bundled.outputFiles[0].text});
  const result=await page.evaluate(async()=>{
   let wrongReceiverError='';try{const timer=globalThis.setInterval.call({},()=>{},1000);clearInterval(timer);}catch(error){wrongReceiverError=error.message;}
   const call={id:'local-call',gameId:'local-game',phase:'backstage',transport:'livekit',brandId:'vlampie'},failures=[];let heartbeats=0,stopped=0,disconnected=0;
   const raw={kind:'audio',readyState:'live',addEventListener(){},removeEventListener(){},stop(){stopped++;}};
   const mic={mediaStreamTrack:raw,async mute(){},async unmute(){},stop(){stopped++;}};
   class Room{
    constructor(){this.remoteParticipants=new Map();this.canPlaybackAudio=true;this.localParticipant={publishTrack:async()=>({}),audioTrackPublications:new Map()};}
    on(){}off(){}async connect(){}async startAudio(){}async disconnect(){disconnected++;}
   }
   const api={token:async target=>({url:'wss://local.invalid',token:'local-sdk-stub',role:'player',target,identity:'player',hostIdentity:'director',allowedRemoteIdentities:['director'],room:'private'}),heartbeat:async()=>{heartbeats++;}};
   const media=new MediaRegression.LiveKitMedia({role:'player',api,getCall:()=>call,getGameId:()=>call.gameId,heartbeatMs:15,loadSDK:async()=>({Room,createLocalAudioTrack:async()=>mic,Track:{Source:{Microphone:'microphone'}}}),onFailure:error=>failures.push(error.message)});
   const connected=await media.connect('backstage');await new Promise(resolve=>setTimeout(resolve,100));const before=heartbeats;await media.disconnect();await new Promise(resolve=>setTimeout(resolve,60));const after=heartbeats,closed=media.getState();
   await media.connect('backstage');await new Promise(resolve=>setTimeout(resolve,60));const reconnected=media.getState();await media.dispose();const disposedAt=heartbeats;await new Promise(resolve=>setTimeout(resolve,60));
   return {wrongReceiverError,connected:connected.connected,micReady:connected.micReady,before,after,closed:closed.connected,reconnected:reconnected.connected,disposedAt,final:heartbeats,stopped,disconnected,failures};
  });
  assert.equal(result.wrongReceiverError,'Illegal invocation');assert.equal(result.connected,true);assert.equal(result.micReady,true);assert.ok(result.before>=3);assert.equal(result.after,result.before);assert.equal(result.closed,false);assert.equal(result.reconnected,true);assert.equal(result.final,result.disposedAt);assert.ok(result.stopped>=2);assert.ok(result.disconnected>=2);assert.deepEqual(result.failures,[]);
 }finally{await browser.close();}
});
