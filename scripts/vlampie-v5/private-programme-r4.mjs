/** Separate R4 source-only variant; primary source SHA256 418d52155f820a38d58228a7577387be052b7347a698b0026755273f021bbf13. */
import {open,readFile,writeFile,rename,mkdir,stat,appendFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {readPrivateFile} from '../studio-3d/private-file.mjs';
import {receivedProgrammeProof,private2dCallScope,PRIVATE_2D_CALL_PROFILE,privateProgrammeSourceAllowed,privateProgrammeEpochAllowed} from './private-programme-contract-r4.mjs';
import {privateBrowserCdpEndpoint} from './private-browser-endpoint.mjs';
import {sendPrivateProgrammePacket,programmeTransportProblem,programmeFailureReport} from './private-programme-transport-r4.mjs';
import {CALL_AUDIO_PRIVATE_FIXTURE_GAME,BROADCAST_READY_FULL_R4_GAME} from './private-fixture-targets.mjs';
import {programmeGpuArguments,inspectProgrammeGpu} from '../vlampie-v51/programme-gpu.mjs';
import {FULL_PROOF_READBACK_PROFILE,fullProofReadbackConfig} from '../vlampie-v51/programme-pixel-readback.mjs';
import {createV51CompositorProofRecovery} from '../vlampie-v51/compositor-proof-recovery-r4.mjs';
import {installV51OutputTimingObserver} from '../vlampie-v51/rehearsal-r4-output-timing.mjs';

import {V51_R4,v51R4RuntimeScope} from '../vlampie-v51/rehearsal-r4-binding.mjs';
const origin='https://milo-staging.dgwebservices.nl',uuid=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value||'');
const fail=()=>{throw Error('De besloten uitzendconfiguratie of ontvangstcontrole is ongeldig.');};
export function privateProgrammeConfig(input,now=Date.now()){
 if(input?.marker!==undefined&&input.marker!==input.fixtureMarker||!v51R4RuntimeScope({...input,marker:input?.fixtureMarker},{now})||input?.profile!==undefined||input.nativeDirectory!==V51_R4.runtimeDirectory+'/capture-jpeg'||input.nativeBuildSha256!==V51_R4.nativeBuildSha256)fail();
 const twoDimensional=private2dCallScope(input);
 if(input?.gameId===CALL_AUDIO_PRIVATE_FIXTURE_GAME&&!twoDimensional)fail();
 if(twoDimensional){const fields=['version','profile','gameId','ownerId','fixtureMarker','origin','engineId','generation','expiresAt','outputUrl','whip','viewer','workDirectory','grantTokenFile','publisherBundleFile','receiverBundleFile'];if(Object.keys(input).some(key=>!fields.includes(key))||Object.keys(input.whip||{}).some(key=>!['url','bearerToken'].includes(key))||Object.keys(input.viewer||{}).some(key=>!['url','token','room','publisherIdentity'].includes(key))||input.viewer?.room!=='programme-'+input.gameId)fail();}
 if(!input||input.version!==1||input.origin!==origin||!uuid(input.gameId)||!uuid(input.engineId)||!Number.isSafeInteger(input.generation)||input.generation<1||!Number.isSafeInteger(input.expiresAt)||input.expiresAt<=now||input.expiresAt>now+(twoDimensional?7200000:86400000))fail();
 if(input.profile!==undefined&&input.profile!==PRIVATE_2D_CALL_PROFILE||input.profile===PRIVATE_2D_CALL_PROFILE&&!twoDimensional)fail();
 if(twoDimensional?['nativeEngineId','nativeBuildSha256','nativeDirectory'].some(key=>Object.hasOwn(input,key)):!uuid(input.nativeEngineId)||!/^[a-f0-9]{64}$/.test(input.nativeBuildSha256||''))fail();
 const output=new URL(input.outputUrl),whip=new URL(input.whip?.url),viewer=new URL(input.viewer?.url);
 if(output.origin!==origin||output.pathname!=='/uitzending'||output.searchParams.get('show')!==input.gameId||!output.hash.startsWith('#obs=')||whip.origin!==origin||!/^\/whip\/[A-Za-z0-9_-]{8,200}$/.test(whip.pathname)||whip.search||whip.hash||viewer.origin!==origin.replace('https:','wss:')||viewer.pathname!=='/'||viewer.search||viewer.hash||input.viewer.publisherIdentity!=='programme-'+input.gameId||input.viewer.room!=='programme-'+input.gameId)fail();
 for(const key of [...(twoDimensional?[]:['nativeDirectory']),'workDirectory','grantTokenFile','publisherBundleFile','receiverBundleFile'])if(typeof input[key]!=='string'||!input[key].startsWith('/')||resolve(input[key])!==input[key])fail();
 if(typeof input.viewer.token!=='string'||typeof input.whip.bearerToken!=='string')fail();return input;
}
export async function readNativeFrame(directory,{now=Date.now(),binding,readMetadata=async path=>JSON.parse(await readFile(path,'utf8'))}={}){
 const path=resolve(directory,'frame.json'),first=await readMetadata(path);
 if(!Number.isSafeInteger(first.sequence)||first.sequence<1||!Number.isInteger(first.slot)||first.slot<0||first.slot>2||first.width!==1280||first.height!==720||first.fps!==30||!['BGRA8','RGBA8'].includes(first.pixelFormat)||!Number.isSafeInteger(first.capturedAt)||first.capturedAt>now+200||now-first.capturedAt>1500)fail();
 if(!uuid(first.captureId)||!binding||!uuid(binding.epoch)||!uuid(first.epoch)||first.gameId!==binding.gameId||first.engineId!==binding.engineId||first.environment!==origin||first.generation!==binding.generation||first.epoch!==binding.epoch||first.nativeBuildSha256!==binding.nativeBuildSha256||!Number.isSafeInteger(first.expiresAt)||first.expiresAt<=now||!Number.isSafeInteger(first.appliedVersion?.game)||!Number.isSafeInteger(first.appliedVersion?.studio))fail();
 const jpeg=first.encoding==='jpeg';
 if(first.encoding!==undefined&&!jpeg||jpeg&&(first.mediaType!=='image/jpeg'||![65,75,85].includes(first.jpegQuality)||!Number.isSafeInteger(first.bytes)||first.bytes<128||first.bytes>1024*1024||!Number.isSafeInteger(first.encodedAt)||first.encodedAt<first.capturedAt-200||first.encodedAt>now+200))fail();
 const file=await open(resolve(directory,'frame-'+(jpeg?first.sequence%3:first.slot)+'.'+(jpeg?'jpg':first.pixelFormat==='BGRA8'?'bgra':'rgba')),constants.O_RDONLY|constants.O_NOFOLLOW);
 let bytes;try{const info=await file.stat();if(!info.isFile()||info.size!==(jpeg?first.bytes:1280*720*4))fail();bytes=await file.readFile();if(jpeg&&(bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217))fail();}finally{await file.close();}
 const second=await readMetadata(path);if(JSON.stringify(second)!==JSON.stringify(first))return null;
 return {metadata:first,bytes};
}
async function privateSave(path,value){const temp=path+'.'+randomUUID()+'.tmp';await writeFile(temp,JSON.stringify(value)+'\n',{mode:0o600,flag:'wx'});await rename(temp,path);}

export async function runPrivateProgramme(raw,{signal,fullPixelReadbackCandidate=false}={}){
 const config=privateProgrammeConfig(raw),twoDimensional=private2dCallScope(config),startedAt=Date.now();let step='initialise';
 if(fullPixelReadbackCandidate!==false&&(fullPixelReadbackCandidate!==true||!fullProofReadbackConfig(config)))fail();
 await mkdir(config.workDirectory,{recursive:true,mode:0o700});
 if((await stat(config.workDirectory)).mode&0o077)fail();
 const lockPath=resolve(config.workDirectory,'publisher.lock'),lock=await open(lockPath,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY,0o600);await lock.writeFile(String(process.pid));
 let token;const journalPath=resolve(config.workDirectory,'compositor.json'),browserPath=resolve(config.workDirectory,'browser.json');let browser,browserServer,publisher,receiver,currentEpoch,outputTiming;
 let journal;
 const proofRecovery=createV51CompositorProofRecovery(config);
 const validatePoll=packet=>{if(!privateProgrammeEpochAllowed(config,packet.snapshot,{previousEpoch:currentEpoch})||twoDimensional&&packet.snapshot?.programme?.source!=='2d')fail();};
 const samples=[],send=async (fields,{deadlineAt}={})=>{const packet=await sendPrivateProgrammePacket(fields,{engineId:config.engineId,token,expiresAt:config.expiresAt,signal,deadlineAt,nextSequence:async()=>{journal.sequence++;await privateSave(journalPath,journal);const file=await open(journalPath,'r');try{await file.sync();}finally{await file.close();}const directory=await open(config.workDirectory,'r');try{await directory.sync();}finally{await directory.close();}return journal.sequence;}});if(packet?.gameId!==config.gameId||packet.environment!==origin||packet.generation!==config.generation||packet.grant?.role!=='compositor')throw programmeTransportProblem('programme_response_binding');if(!Number.isSafeInteger(packet.grant.expiresAt)||packet.grant.expiresAt<=Date.now())throw programmeTransportProblem('programme_grant_expired');if(fields.action==='ack'&&(packet.ack?.commandId!==fields.commandId||packet.ack?.claimId!==fields.claimId||packet.ack?.status!==fields.status))throw programmeTransportProblem('programme_ack_binding');return packet;};
 const observe=async()=>receiver.evaluate(async cropped=>{
  const sample=await window.miloMediaProbe.sample(),video=document.querySelector('video');let source=null;
  if(cropped)source=window.miloMediaProbe.readFullProofSource();
  else{const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const context=canvas.getContext('2d',{willReadFrequently:true});if(video?.readyState>=2){context.drawImage(video,0,0,1280,720);const pixel=context.getImageData(96,612,1,1).data;if(pixel[1]>pixel[0]+35&&pixel[1]>130)source='3d';else if(pixel[0]>150&&pixel[1]>70&&pixel[0]>pixel[1]+20)source='2d';}}
  const videoTrack=video?.srcObject?.getVideoTracks?.()[0],audioTrack=[...document.querySelectorAll('audio')].flatMap(element=>element.srcObject?.getAudioTracks?.()||[])[0];
  return {sample,source,width:video?.videoWidth||0,height:video?.videoHeight||0,videoTrackId:videoTrack?.id||null,audioTrackId:audioTrack?.id||null};
 },fullPixelReadbackCandidate);
 let latestSourceAt=0;
 const proofOf=(observation,requirement={})=>{const result=receivedProgrammeProof(observation,{latestSourceAt,...requirement});latestSourceAt=result.latestSourceAt;return result.proof;};
 try{
  step='load-grant';token=await readPrivateFile(config.grantTokenFile);
  try{journal=JSON.parse(await readPrivateFile(journalPath));}catch(error){if(error.code!=='ENOENT')throw error;journal={gameId:config.gameId,generation:config.generation,engineId:config.engineId,sequence:0,commands:[],source:'2d'};}
  if(journal.gameId!==config.gameId||journal.generation!==config.generation||journal.engineId!==config.engineId||!privateProgrammeSourceAllowed(config,journal.source))fail();
  step='connect-compositor';const initial=await send({action:'poll'});if(!privateProgrammeEpochAllowed(config,initial.snapshot)||twoDimensional&&initial.snapshot?.programme?.source!=='2d')fail();currentEpoch=initial.snapshot.epoch;
  const {chromium}=await import('playwright-core').catch(()=>import('@playwright/test'));
  step='launch-browser';browserServer=await chromium.launchServer({host:'127.0.0.1',headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',...programmeGpuArguments(config)]});
  browser=await chromium.connect(browserServer.wsEndpoint());
  const cdpEndpoint=await privateBrowserCdpEndpoint(browserServer);
  await privateSave(browserPath,{version:1,gameId:config.gameId,generation:config.generation,wsEndpoint:browserServer.wsEndpoint(),cdpEndpoint,expiresAt:config.expiresAt});
  const context=await browser.newContext({viewport:{width:1280,height:720}});publisher=await context.newPage();receiver=await context.newPage();
  if(programmeGpuArguments(config).length)await privateSave(resolve(config.workDirectory,'gpu-diagnostic.json'),{at:Date.now(),gameId:config.gameId,...await inspectProgrammeGpu(publisher)});
  const publisherBundle=await readFile(config.publisherBundleFile),receiverBundle=await readFile(config.receiverBundleFile);
  await publisher.route(origin+'/__vlampie_private_capture__/latest',async route=>{if(twoDimensional)return route.fulfill({status:404});try{const frame=await readNativeFrame(config.nativeDirectory,{binding:{gameId:config.gameId,engineId:config.nativeEngineId,generation:config.generation,epoch:currentEpoch,nativeBuildSha256:config.nativeBuildSha256}});if(!frame)return await route.fulfill({status:204});await route.fulfill({status:200,contentType:frame.metadata.encoding==='jpeg'?'image/jpeg':'application/octet-stream',headers:{'Cache-Control':'no-store','X-Frame-Sequence':String(frame.metadata.sequence),'X-Frame-At':String(frame.metadata.capturedAt),'X-Frame-Format':frame.metadata.pixelFormat,'X-Frame-Encoding':frame.metadata.encoding||'raw','X-Frame-Capture':frame.metadata.captureId,'X-Frame-Epoch':frame.metadata.epoch,'X-Frame-Game-Version':String(frame.metadata.appliedVersion.game),'X-Frame-Studio-Version':String(frame.metadata.appliedVersion.studio)},body:frame.bytes});}catch{await route.fulfill({status:204});}});
  await publisher.route(origin+'/__vlampie_private_capture__/publisher.js',route=>route.fulfill({contentType:'text/javascript',body:publisherBundle}));
  await receiver.route(origin+'/__vlampie_private_receiver__',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body><script type="module" src="/__vlampie_private_capture__/receiver.js"></script></body></html>'}));
  await receiver.route(origin+'/__vlampie_private_capture__/receiver.js',route=>route.fulfill({contentType:'text/javascript',body:receiverBundle}));
  if(config.gameId===BROADCAST_READY_FULL_R4_GAME)outputTiming=await installV51OutputTimingObserver({page:publisher,config,workDirectory:config.workDirectory});
  step='open-output';await publisher.goto(config.outputUrl,{waitUntil:'domcontentloaded'});await publisher.waitForFunction(()=>document.querySelector('canvas'),null,{timeout:30000});
  // The actual output must acquire and prove its existing audio lease first.
  step='await-output-audio';await publisher.waitForFunction(()=>document.querySelector('.output-unlock')?.hidden===true,null,{timeout:30000});
  step='import-publisher';await publisher.evaluate(url=>import(url),'/__vlampie_private_capture__/publisher.js');
  step='start-publisher-whip';await publisher.evaluate(settings=>window.vlampiePrivatePublisher.start(settings),{whipUrl:config.whip.url,bearerToken:config.whip.bearerToken,expectedGameId:config.gameId,expectedGeneration:config.generation,ownerId:config.ownerId,fixtureMarker:config.fixtureMarker,...(twoDimensional?{profile:config.profile,ownerId:config.ownerId,fixtureMarker:config.fixtureMarker}:{})});
  step='open-receiver';await receiver.goto(origin+'/__vlampie_private_receiver__');await receiver.waitForFunction(()=>!!window.miloMediaProbe);step='connect-receiver';await receiver.evaluate(settings=>window.miloMediaProbe.connect(settings),{...config.viewer,...(fullPixelReadbackCandidate?{proofReadbackProfile:FULL_PROOF_READBACK_PROFILE}:{})});
  step='await-received-media';await receiver.waitForFunction(()=>document.querySelector('video')?.readyState>=2&&[...document.querySelectorAll('audio')].some(element=>element.srcObject?.getAudioTracks?.().length),null,{timeout:30000});
  step='record-received-media';let recordedBytes=0;const recordingPath=resolve(config.workDirectory,twoDimensional?'received-programme-'+randomUUID()+'.webm':'received-programme.webm');await writeFile(recordingPath,Buffer.alloc(0),{mode:0o600,flag:'wx'});if(twoDimensional)await privateSave(resolve(config.workDirectory,'recording-session.json'),{version:1,gameId:config.gameId,generation:config.generation,path:recordingPath,startedAt:Date.now(),profile:config.profile});
  await receiver.exposeBinding('__v5RecordingChunk',async({page},base64)=>{if(page!==receiver||typeof base64!=='string'||base64.length>4*1024*1024)fail();const chunk=Buffer.from(base64,'base64');recordedBytes+=chunk.length;if(recordedBytes>64*1024*1024)fail();await appendFile(recordingPath,chunk);});
  await receiver.evaluate(()=>{
   const video=document.querySelector('video'),audio=[...document.querySelectorAll('audio')].find(element=>element.srcObject?.getAudioTracks?.().length),recordingStream=new MediaStream([...video.srcObject.getVideoTracks(),...audio.srcObject.getAudioTracks()]);
   const recorder=window.__v5Recorder=new MediaRecorder(recordingStream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:1250000});
   window.__v5RecordingPending=Promise.resolve();recorder.ondataavailable=event=>{if(!event.data.size)return;window.__v5RecordingPending=window.__v5RecordingPending.then(async()=>{const bytes=new Uint8Array(await event.data.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));await window.__v5RecordingChunk(btoa(binary));});};recorder.start(1000);setTimeout(()=>{if(recorder.state!=='inactive')recorder.stop();},300000);
  });
  step='restore-programme';await publisher.evaluate(({epoch,snapshot})=>window.vlampiePrivatePublisher.updateEpoch(epoch,snapshot),{epoch:currentEpoch,snapshot:initial.snapshot});
  if(journal.source==='3d'){await publisher.waitForFunction(async()=>((await window.vlampiePrivatePublisher.sample()).nativeFrames>0),null,{timeout:30000});await publisher.evaluate(requirement=>window.vlampiePrivatePublisher.setSource('3d',requirement),{epoch:currentEpoch,version:initial.snapshot.version,notBefore:Date.now()-1000});}
  while(!signal?.aborted&&Date.now()<config.expiresAt){
   step='relay-running';const observation=await observe(),proof=proofOf(observation),sourceState=await publisher.evaluate(()=>window.vlampiePrivatePublisher.sample());samples.push({at:Date.now(),...observation,sourceState});if(samples.length>3600)samples.shift();
   await privateSave(resolve(config.workDirectory,'latest-observation.json'),{at:Date.now(),...observation,sourceState});
   let packet;const proofRecoveryDeadline=proofRecovery.assertBeforePoll(proof);try{packet=await send({action:'poll',...(proof?{outputProof:proof}:{})},{deadlineAt:proofRecoveryDeadline});proofRecovery.confirmed(packet);}catch(error){packet=await proofRecovery.recover(error,{send,remeasure:async()=>proofOf(await observe()),validatePacket:validatePoll});}validatePoll(packet);currentEpoch=packet.snapshot.epoch;await publisher.evaluate(({epoch,snapshot})=>window.vlampiePrivatePublisher.updateEpoch(epoch,snapshot),{epoch:currentEpoch,snapshot:packet.snapshot});
   for(const command of packet.commands||[]){
    if(command.type!=='source.take'||command.gameId!==config.gameId||command.generation!==config.generation||command.expiresAt<=Date.now()||!privateProgrammeSourceAllowed(config,command.payload.source))fail();
    let entry=journal.commands.find(e=>e.id===command.id);
    if(entry){if(entry.source!==command.payload.source)fail();if(entry.acknowledged)continue;throw Error('Onderbroken TAKE vereist controle; de bron wordt niet opnieuw geschakeld.');}
    entry={id:command.id,source:command.payload.source,claimId:randomUUID(),phase:'accepting',acknowledged:false};journal.commands.push(entry);journal.commands=journal.commands.slice(-32);await privateSave(journalPath,journal);
    await send({action:'ack',commandId:entry.id,claimId:entry.claimId,status:'accepted'});entry.phase='applying';await privateSave(journalPath,journal);
    let actual=null,error=null;try{
     await publisher.evaluate(({source,requirement})=>window.vlampiePrivatePublisher.setSource(source,requirement),{source:entry.source,requirement:{epoch:currentEpoch,version:command.version,notBefore:command.createdAt,expiresAt:command.expiresAt}});
     const end=Math.min(command.expiresAt,Date.now()+7000);while(Date.now()<end){const current=proofOf(await observe(),{source:entry.source,notBefore:command.createdAt});if(current){actual=current;break;}await new Promise(r=>setTimeout(r,100));}
     if(!actual)throw Error('De echte ontvanger heeft het aangevraagde beeld nog niet bevestigd.');
    }catch{error='De besloten ontvanger bevestigt deze bron niet. Controleer beeld en herstel bewust.';await publisher.evaluate(source=>window.vlampiePrivatePublisher.setSource(source),journal.source).catch(()=>{});}
    entry.phase=actual?'applied':'failed';entry.proof=actual;await privateSave(journalPath,journal);
    await send({action:'ack',commandId:entry.id,claimId:entry.claimId,status:entry.phase,...(actual?{proof:actual,outputProof:actual}:{error})});entry.acknowledged=true;if(actual)journal.source=entry.source;await privateSave(journalPath,journal);
   }
   await new Promise(r=>setTimeout(r,500));
  }
 }catch(error){await outputTiming?.checkpoint('failure').catch(()=>{});await publisher?.evaluate(()=>window.vlampiePrivatePublisher?.sample()).then(value=>privateSave(resolve(config.workDirectory,'publisher-failure-diagnostic.json'),{version:1,at:Date.now(),gameId:config.gameId,generation:config.generation,transportFailure:programmeFailureReport(Object.assign(error,{safeStep:step,elapsedMs:Date.now()-startedAt})),stopped:value?.stopped===true,lastStopReason:value?.lastStopReason||null,lastEpochFailure:value?.lastEpochFailure||null,captureDiagnostic:value?.captureDiagnostic||null,outputPanelVisible:value?.outputPanelVisible??null,credentialsPrinted:false})).catch(()=>{});throw Object.assign(error instanceof Error?error:Error('Programme failed.'),{safeStep:step,elapsedMs:Date.now()-startedAt});}finally{
  await privateSave(resolve(config.workDirectory,'media-observations.json'),{version:1,gameId:config.gameId,route:'private-whip-rehearsal',physicalOBS:false,physicalCast:false,samples}).catch(()=>{});
  await outputTiming?.dispose().catch(()=>{});
  await receiver?.evaluate(async()=>{if(window.__v5Recorder?.state!=='inactive')await new Promise(resolve=>{window.__v5Recorder.addEventListener('stop',resolve,{once:true});window.__v5Recorder.stop();});await window.__v5RecordingPending;}).catch(()=>{});
  await publisher?.evaluate(()=>window.vlampiePrivatePublisher?.stop()).catch(()=>{});await receiver?.evaluate(()=>window.miloMediaProbe?.disconnect()).catch(()=>{});await browser?.close();await browserServer?.close();await lock.close();const {unlink}=await import('node:fs/promises');await unlink(browserPath).catch(()=>{});await unlink(lockPath).catch(()=>{});
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{await runPrivateProgramme(JSON.parse(await readPrivateFile(resolve(process.argv[2]))),{signal:abort.signal});}catch(error){process.stderr.write(JSON.stringify(programmeFailureReport(error))+'\n');process.exitCode=1;}}
