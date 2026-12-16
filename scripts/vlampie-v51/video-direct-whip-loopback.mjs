/** Isolated offline WHIP receiver component. Importing starts no process/server. */
import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {open,lstat,mkdir,readFile,realpath} from 'node:fs/promises';
import {resolve} from 'node:path';

export const DIRECT_WHIP_FIXTURE_SHA256='628c5cf966281400f8a0537cbfe30d87d8ea0e59451a087b52a72000a1b310e1';
const MAX_SDP_BYTES=65536,MAX_RECORDING_BYTES=64*1024*1024;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const requireValue=(ok,message)=>{if(!ok)throw Error(message);};

export function validateOfflineWhipAdmission(value){
 if(value?.profile==='vlampie-v51-offline-whip-after-normal-close'){const fields=['version','profile','fixtureSha256','isolatedOwnedBrowser','normalCleanupCheckpointSha256','credentialsIncluded'];requireValue(value.version===1&&value.fixtureSha256===DIRECT_WHIP_FIXTURE_SHA256&&value.isolatedOwnedBrowser===true&&/^[a-f0-9]{64}$/.test(value.normalCleanupCheckpointSha256)&&value.credentialsIncluded===false&&Object.keys(value).length===fields.length&&Object.keys(value).every(key=>fields.includes(key)),'An explicit actual normal-closure artifact and preserved fictitious source are required.');return {...value};}
 if(value?.profile==='vlampie-v51-synthetic-cpu-whip-test'){const fields=['version','profile','synthetic','cpuOnly','credentialsIncluded'];requireValue(value.version===1&&value.synthetic===true&&value.cpuOnly===true&&value.credentialsIncluded===false&&Object.keys(value).length===fields.length&&Object.keys(value).every(key=>fields.includes(key)),'Only an explicitly synthetic CPU-only local fixture may use this test admission.');return {...value};}
 requireValue(value&&value.version===1&&value.profile==='vlampie-v51-offline-whip-loopback'&&value.fixtureSha256===DIRECT_WHIP_FIXTURE_SHA256&&value.isolatedOwnedBrowser===true&&value.afterActualM1===true&&/^[a-f0-9]{64}$/.test(value.m1ExternalMovieSha256)&&value.credentialsIncluded===false,'Explicit isolated post-M1 admission and the preserved fictitious source are required.');
 const allowed=['version','profile','fixtureSha256','isolatedOwnedBrowser','afterActualM1','m1ExternalMovieSha256','credentialsIncluded'];
 requireValue(Object.keys(value).every(key=>allowed.includes(key)),'No show, grant, destination or provider fields belong in this component.');
 return {...value};
}

export function validateOfflineSdp(value,allowedAddresses=['127.0.0.1','::1']){
 requireValue(typeof value==='string'&&Buffer.byteLength(value)<=MAX_SDP_BYTES&&value.startsWith('v=0\r\n'),'Bounded complete SDP required.');
 const media=value.split(/\r?\n/).filter(line=>line.startsWith('m='));
 requireValue(media.length===2&&media.some(line=>line.startsWith('m=audio '))&&media.some(line=>line.startsWith('m=video ')),'Exactly one audio and one video stream; no data channel.');
 requireValue(/a=rtpmap:\d+ H264\/90000/i.test(value)&&/a=rtpmap:\d+ opus\/48000/i.test(value),'H.264 and Opus required for the direct component.');
 for(const line of value.split(/\r?\n/).filter(line=>line.startsWith('a=candidate:'))){
  const fields=line.slice(2).trim().split(/\s+/);
  requireValue(fields.length>=8&&fields[6]==='typ'&&fields[7]==='host'&&allowedAddresses.includes(fields[4]),'Only explicitly owned local host ICE candidates are permitted.');
 }
 requireValue(!/a=ice-server:|a=remote-candidates:/i.test(value),'External endpoints are outside this isolated component.');
 return value;
}

/** Serialized only into a NEW owned blank page; never an existing output page. */
export function installOfflineWhipReceiver(){
 const video=globalThis.document.createElement('video');video.width=1280;video.height=720;video.muted=true;video.playsInline=true;globalThis.document.body.append(video);
 const pc=new globalThis.RTCPeerConnection({iceServers:[],bundlePolicy:'max-bundle'}),stream=new globalThis.MediaStream();
 const context=new globalThis.AudioContext({sampleRate:48000}),analyser=context.createAnalyser();analyser.fftSize=1024;
 const pcm=new Float32Array(analyser.fftSize),frames=[],audio=[],stats=[],events=[],pending=new Set();
 let finalObservation=null;
 let recorder,recordingStartedAt=null,recordingStoppedAt=null,recordingBytes=0,firstFrameAt=null,lastFrameAt=null,closed=false,error=null,timer,frameCallback=null;
 const fail=reason=>{error??=reason;};
 const snapshot=()=>{const q=video.getVideoPlaybackQuality?.();return {at:Date.now(),connectionState:pc.connectionState,iceConnectionState:pc.iceConnectionState,width:video.videoWidth,height:video.videoHeight,frames:frames.length,firstFrameAt,lastFrameAt,recordingStartedAt,recordingStoppedAt,recordingBytes,audioSamples:audio.length,positivePcmSamples:audio.filter(x=>x.rms>=.0005).length,quality:q?{totalVideoFrames:q.totalVideoFrames,droppedVideoFrames:q.droppedVideoFrames,corruptedVideoFrames:q.corruptedVideoFrames}:null,tracks:stream.getTracks().map(t=>({kind:t.kind,readyState:t.readyState,muted:t.muted})),error};};
 const startRecorder=()=>{
  if(recorder||!firstFrameAt||video.videoWidth!==1280||video.videoHeight!==720||!['audio','video'].every(kind=>stream.getTracks().some(t=>t.kind===kind&&t.readyState==='live')))return;
  const mimeType=['video/webm;codecs=vp8,opus','video/webm'].find(t=>globalThis.MediaRecorder.isTypeSupported(t));
  if(!mimeType){fail('local-mediarecorder-unavailable');return;}
  recorder=new globalThis.MediaRecorder(stream,{mimeType,videoBitsPerSecond:3500000,audioBitsPerSecond:96000});
  recorder.ondataavailable=event=>{
   if(!event.data.size)return;
   if(event.data.size>2*1024*1024||pending.size>=4){fail('bounded-recording-queue-exceeded');return;}
   const task=event.data.arrayBuffer().then(buffer=>{
    const bytes=new Uint8Array(buffer);let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
    return globalThis.v51OfflineWhipChunk(globalThis.btoa(binary)).then(()=>{recordingBytes+=bytes.length;});
   }).catch(()=>fail('local-recording-write-failed'));
   pending.add(task);task.finally(()=>pending.delete(task));
  };
  recorder.onerror=()=>fail('local-mediarecorder-error');recorder.start(500);recordingStartedAt=Date.now();
 };
 const tick=(_now,metadata)=>{
  if(closed)return;
  const at=Date.now();firstFrameAt??=at;lastFrameAt=at;
  if(frames.length<4000)frames.push({at,mediaTime:metadata.mediaTime,presentedFrames:metadata.presentedFrames,processingDuration:metadata.processingDuration??null,width:video.videoWidth,height:video.videoHeight});else fail('bounded-frame-observation-exceeded');
  startRecorder();frameCallback=video.requestVideoFrameCallback(tick);
 };
 frameCallback=video.requestVideoFrameCallback(tick);
 pc.onconnectionstatechange=()=>{if(events.length<64)events.push({at:Date.now(),connectionState:pc.connectionState});};
 pc.ontrack=event=>{
  stream.addTrack(event.track);if(video.srcObject!==stream)video.srcObject=stream;
  if(event.track.kind==='audio'){
   const source=context.createMediaStreamSource(new globalThis.MediaStream([event.track]));source.connect(analyser);
  }
  if(event.track.kind==='video')video.play().catch(()=>fail('local-video-autoplay-failed'));context.resume().catch(()=>fail('local-audio-context-blocked'));startRecorder();
 };
 let sampling=false;
 timer=setInterval(async()=>{
  if(closed||sampling)return;sampling=true;
  try{
   if(audio.length<1500&&stream.getAudioTracks().some(t=>t.readyState==='live')){analyser.getFloatTimeDomainData(pcm);let power=0;for(const value of pcm)power+=value*value;audio.push({at:Date.now(),rms:Math.sqrt(power/pcm.length),contextState:context.state});}
   const reports=await pc.getStats();const inbound=[];
   for(const report of reports.values())if(report.type==='inbound-rtp')inbound.push(Object.fromEntries(['kind','packetsReceived','packetsLost','bytesReceived','framesReceived','framesDecoded','framesDropped','freezeCount','totalFreezesDuration','jitter','totalDecodeTime','totalProcessingDelay'].filter(k=>report[k]!==undefined).map(k=>[k,report[k]])));
   if(stats.length<1500)stats.push({at:Date.now(),inbound,observation:snapshot()});else fail('bounded-stats-observation-exceeded');
  }catch{fail('local-receiver-stats-failed');}finally{sampling=false;}
 },100);
 globalThis.v51OfflineWhipReceiver={
  async acceptOffer(sdp){
   await pc.setRemoteDescription({type:'offer',sdp});await pc.setLocalDescription(await pc.createAnswer());
   if(pc.iceGatheringState!=='complete')await new Promise((ok,no)=>{const timeout=setTimeout(()=>{pc.removeEventListener('icegatheringstatechange',changed);no(Error('Bounded local ICE gathering timeout'));},5000);const changed=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timeout);pc.removeEventListener('icegatheringstatechange',changed);ok();}};pc.addEventListener('icegatheringstatechange',changed);changed();});
   return pc.localDescription.sdp;
  },
  read:snapshot,
  async finish(){
   if(!closed){closed=true;clearInterval(timer);if(frameCallback!==null)video.cancelVideoFrameCallback(frameCallback);
    if(recorder&&recorder.state!=='inactive')await new Promise((ok,no)=>{const timeout=setTimeout(()=>no(Error('Bounded own recorder stop timeout')),10000);recorder.addEventListener('stop',()=>{clearTimeout(timeout);ok();},{once:true});recorder.stop();});
    await Promise.all([...pending]);recordingStoppedAt=Date.now();finalObservation=snapshot();for(const t of stream.getTracks())t.stop();pc.close();await context.close();video.remove();
   }
   return {snapshot:finalObservation||snapshot(),ownTracksClosed:stream.getTracks().every(t=>t.readyState==='ended'),ownPeerClosed:pc.connectionState==='closed',frames,audio,stats,events,recordingFormat:'webm',interpolation:false,forcedFps:false,source:'fictitious-offline-component',officialResult:false};
  }
 };
 return {ready:true,iceServers:0,source:'isolated-offline-component'};
}

export async function createOfflineWhipSink({page,workDirectory,admission,allowedAddresses=['127.0.0.1','::1']}={}){
 const binding=validateOfflineWhipAdmission(admission);
 requireValue(page?.url?.()==='about:blank'&&page.context().pages().length===1,'Only a new exclusively owned blank browser context is supported.');
 requireValue(typeof workDirectory==='string'&&resolve(workDirectory)===workDirectory&&/^\/(?:dev\/shm|tmp)\/vlampie-v51-direct-whip-loopback-20261216\/run-[A-Za-z0-9-]+$/.test(workDirectory),'Exact new isolated component work directory required.');
 const parent=workDirectory.slice(0,workDirectory.lastIndexOf('/'));
 const info=await lstat(parent);requireValue(await realpath(parent)===parent&&info.isDirectory()&&!info.isSymbolicLink()&&info.uid===process.getuid()&&(info.mode&0o777)===0o700,'An owned0700 isolated parent is required.');
 await mkdir(workDirectory,{mode:0o700});
 const recordingFile=workDirectory+'/received.webm',file=await open(recordingFile,'wx',0o600);
 let bytes=0,closed=false,negotiated=false,sessionDeleted=false,bodyReads=0,error=null,answerSha256=null,offerSha256=null,chain=Promise.resolve();
 const chunksHash=createHash('sha256'),startedAt=Date.now(),nonce=randomBytes(24).toString('base64url'),path='/whip/'+nonce,resourcePath=path+'/session';
 await page.exposeFunction('v51OfflineWhipChunk',async value=>{
  requireValue(!closed&&typeof value==='string'&&value.length<=2800000&&/^[A-Za-z0-9+/]*={0,2}$/.test(value),'Bounded local recording chunk required.');
  const chunk=Buffer.from(value,'base64');requireValue(bytes+chunk.length<=MAX_RECORDING_BYTES,'Recording byte budget exceeded.');bytes+=chunk.length;
  chain=chain.then(async()=>{await file.write(chunk);chunksHash.update(chunk);});await chain;
 });
 await page.evaluate(installOfflineWhipReceiver);
 const server=createServer({requestTimeout:10000,headersTimeout:5000,keepAliveTimeout:1000,maxHeaderSize:8192},async(request,response)=>{
  try{
   if(request.url===resourcePath&&request.method==='DELETE'){sessionDeleted=true;response.writeHead(200);response.end();return;}
   if(request.url!==path||request.method!=='POST'){response.writeHead(404);response.end();return;}
   if(negotiated||bodyReads){response.writeHead(409);response.end();return;}
   requireValue(request.headers['content-type']?.split(';')[0]==='application/sdp','Only an SDP WHIP request is accepted.');bodyReads++;
   let size=0;const chunks=[];
   for await(const chunk of request){size+=chunk.length;requireValue(size<=MAX_SDP_BYTES,'SDP byte budget exceeded.');chunks.push(chunk);}
   const offer=validateOfflineSdp(Buffer.concat(chunks).toString('utf8'),allowedAddresses);offerSha256=hash(offer);
   const answer=validateOfflineSdp(await page.evaluate(sdp=>globalThis.v51OfflineWhipReceiver.acceptOffer(sdp),offer),allowedAddresses);answerSha256=hash(answer);negotiated=true;
   response.writeHead(201,{'Content-Type':'application/sdp','Location':resourcePath,'Cache-Control':'no-store','ETag':'"offline-component"'});response.end(answer);
  }catch(e){error=e.message;response.writeHead(400);response.end('Isolated component request rejected.');}
 });
 server.maxHeadersCount=32;server.setTimeout(10000,socket=>socket.destroy());
 await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});
 const origin='http://127.0.0.1:'+server.address().port;
 const close=async()=>{
  if(closed)throw Error('Own component has already been finalized.');
  let actual,failure;try{actual=await page.evaluate(()=>globalThis.v51OfflineWhipReceiver.finish());await chain;}catch(e){failure=e;}finally{closed=true;try{await file.sync();}finally{await file.close();}await new Promise(ok=>{const timeout=setTimeout(()=>{server.closeAllConnections();ok();},3000);server.close(()=>{clearTimeout(timeout);ok();});});}if(failure)throw failure;const recordingSha256=chunksHash.digest('hex');
  // Verify the exact finalized file, rather than treating a live queue as durable.
  requireValue(hash(await readFile(recordingFile))===recordingSha256,'Finalized component recording differs.');
  const result={version:1,profile:'vlampie-v51-offline-whip-receiver',binding,startedAt,finishedAt:Date.now(),network:'owned-host-loopback-only',negotiated,offerSha256,answerSha256,sessionDeleted,error,recordingFile,recordingBytes:bytes,recordingSha256,actual,liveShow:false,officialResult:false,forcedFps:false,endToEnd30fpsClaimed:false};
  const report=await open(workDirectory+'/receiver.json','wx',0o600);try{await report.writeFile(JSON.stringify(result));await report.sync();}finally{await report.close();}
  return result;
 };
 return {endpoint:origin+path,read:()=>page.evaluate(()=>globalThis.v51OfflineWhipReceiver.read()),close};
}
