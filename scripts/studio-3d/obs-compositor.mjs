import {createHash,randomUUID} from 'node:crypto';
import {open,rename,unlink,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,basename} from 'node:path';
import {hostname} from 'node:os';
import {pathToFileURL} from 'node:url';
import WebSocket from 'ws';
import {readPrivateFile} from './sidecar.mjs';

const fail=message=>{throw Error(message);};
const hash=value=>createHash('sha256').update(value).digest('base64');
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
const uuid=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
export function validateObsConfig(value,{credentialFiles=true}={}){
 const origin=new URL(value.origin),obs=new URL(value.obsUrl);
 if(origin.protocol!=='https:'||origin.pathname!=='/'||origin.search||origin.hash||origin.username||origin.password)fail('Use the exact HTTPS platform origin.');
 if(obs.protocol!=='ws:'||!['127.0.0.1','[::1]'].includes(obs.hostname)||obs.pathname!=='/'||obs.search||obs.hash||obs.username||obs.password)fail('OBS WebSocket must remain on loopback.');
 if(!uuid(value.gameId)||!uuid(value.engineId)||!Number.isSafeInteger(value.generation)||value.generation<1)fail('Bind the compositor to one show, machine and producer generation.');
 const privatePaths=credentialFiles?['grantTokenFile','obsPasswordFile','obsLinkFile','journalFile']:['journalFile'];
 for(const field of privatePaths)if(typeof value[field]!=='string'||!value[field])fail('Use private credential and journal files.');
 const scenes={};for(const source of ['2d','3d']){
  const entry=value.scenes?.[source];
  if(!entry||!['scene','videoInput'].every(key=>typeof entry[key]==='string'&&entry[key].length>0&&entry[key].length<=100))fail('Configure both prepared OBS scenes and video inputs.');
  scenes[source]={scene:entry.scene,videoInput:entry.videoInput};
 }
 if(scenes['2d'].scene===scenes['3d'].scene||scenes['2d'].videoInput===scenes['3d'].videoInput||value.audioInput!==scenes['2d'].videoInput)fail('Both scenes must share the same existing 2D browser audio input; Unreal supplies muted video only.');
 return {...value,origin:origin.origin,obsUrl:obs.href,scenes};
}

/** OBS WebSocket 5 RPC. No password, screenshot bytes or request bodies logged. */
export async function connectObs(url,password,{timeoutMs=5000}={}){
 const socket=new WebSocket(url,'obswebsocket.json',{maxPayload:4*1024*1024});
 const pending=new Map();let identified=false,readyResolve,readyReject;
 const ready=new Promise((yes,no)=>{readyResolve=yes;readyReject=no;});
 const timer=setTimeout(()=>readyReject(Error('OBS identification timed out.')),timeoutMs);
 socket.on('message',raw=>{
  try{
   const message=JSON.parse(raw.toString()),data=message.d||{};
   if(message.op===0){const auth=data.authentication;socket.send(JSON.stringify({op:1,d:{rpcVersion:1,eventSubscriptions:0,...(auth?{authentication:hash(hash(password+auth.salt)+auth.challenge)}:{})}}));}
   else if(message.op===2){identified=true;clearTimeout(timer);readyResolve();}
   else if(message.op===7){const entry=pending.get(data.requestId);if(!entry)return;pending.delete(data.requestId);clearTimeout(entry.timer);if(data.requestStatus?.result)entry.resolve(data.responseData||{});else entry.reject(Error('OBS rejected '+entry.type+' ('+(data.requestStatus?.code||'unknown')+').'));}
  }catch{readyReject(Error('OBS returned an invalid RPC message.'));}
 });
 const lost=()=>{clearTimeout(timer);readyReject(Error('OBS connection lost.'));for(const entry of pending.values()){clearTimeout(entry.timer);entry.reject(Error('OBS connection lost.'));}pending.clear();};
 socket.on('error',lost);socket.on('close',lost);
 try{await ready;}catch(error){socket.terminate();throw error;}
 return {
  request(type,data={}){if(!identified||socket.readyState!==WebSocket.OPEN)return Promise.reject(Error('OBS is not connected.'));return new Promise((resolve,reject)=>{const id=randomUUID(),timer=setTimeout(()=>{pending.delete(id);reject(Error('OBS '+type+' timed out.'));},timeoutMs);pending.set(id,{resolve,reject,timer,type});socket.send(JSON.stringify({op:6,d:{requestType:type,requestId:id,requestData:data}}));});},
  close(){socket.close();},
 };
}

export async function verifyObsScene(obs,config,source,{requireShowing=true}={}){
 const target=config.scenes[source],items=(await obs.request('GetSceneItemList',{sceneName:target.scene})).sceneItems;
 if(!Array.isArray(items)||items.length!==(source==='2d'?1:2)||items.some(item=>item.isGroup||!item.sceneItemEnabled||!new Set([target.videoInput,config.audioInput]).has(item.sourceName))||!items.some(item=>item.sourceName===target.videoInput)||!items.some(item=>item.sourceName===config.audioInput))fail('The prepared OBS scene must contain only its enabled video input and the one existing audio input.');
 const special=await obs.request('GetSpecialInputs');
 for(const name of new Set(Object.values(special).filter(Boolean)))if(name!==config.audioInput&&(await obs.request('GetInputMute',{inputName:name})).inputMuted!==true)fail('Mute global desktop and microphone inputs; they do not belong in the programme mix.');
 const audio=await obs.request('GetInputMute',{inputName:config.audioInput});if(audio.inputMuted!==false)fail('The existing programme mix is muted in OBS.');
 const audioMonitor=await obs.request('GetInputAudioMonitorType',{inputName:config.audioInput});if(audioMonitor.monitorType==='OBS_MONITORING_TYPE_MONITOR_ONLY')fail('The programme mix is monitor-only in OBS.');
 if(source==='3d'){
  const muted=await obs.request('GetInputMute',{inputName:target.videoInput});if(muted.inputMuted!==true)fail('Mute Unreal capture audio before taking the 3D source.');
  const capture=(await obs.request('GetInputSettings',{inputName:target.videoInput})).inputSettings;
  if(capture?.capture_mode!=='window'||capture.window!==config.unrealWindow||capture.capture_audio===true)fail('OBS is capturing another window or Unreal audio.');
  const canvas=await obs.request('GetVideoSettings'),audioItem=items.find(item=>item.sourceName===config.audioInput),videoItem=items.find(item=>item.sourceName===target.videoInput);
  const audioTransform=(await obs.request('GetSceneItemTransform',{sceneName:target.scene,sceneItemId:audioItem.sceneItemId})).sceneItemTransform,videoTransform=(await obs.request('GetSceneItemTransform',{sceneName:target.scene,sceneItemId:videoItem.sceneItemId})).sceneItemTransform;
  const outside=t=>t&&Number.isFinite(t.positionX)&&Number.isFinite(t.positionY)&&Number.isFinite(t.width)&&Number.isFinite(t.height)&&t.width>0&&t.height>0&&(t.positionX>=canvas.baseWidth||t.positionY>=canvas.baseHeight||t.positionX+t.width<=0||t.positionY+t.height<=0);
  const normal=t=>t&&t.alignment===5&&t.rotation===0&&t.scaleX>0&&t.scaleY>0;
  const fills=videoTransform&&videoTransform.positionX===0&&videoTransform.positionY===0&&(videoTransform.boundsType==='OBS_BOUNDS_STRETCH'&&videoTransform.boundsWidth===canvas.baseWidth&&videoTransform.boundsHeight===canvas.baseHeight||videoTransform.width===canvas.baseWidth&&videoTransform.height===canvas.baseHeight);
  if(!(canvas.baseWidth>0&&canvas.baseHeight>0)||!normal(audioTransform)||!outside(audioTransform)||!normal(videoTransform)||!fills||outside(videoTransform)||!(videoTransform.width>0&&videoTransform.height>0))fail('The shared browser picture must be outside the canvas and Unreal fill the prepared 3D scene without rotation or shifted anchors.');
 }
 const active=await obs.request('GetSourceActive',{sourceName:target.videoInput});
 if(active.videoActive!==true||requireShowing&&active.videoShowing!==true)fail('OBS has not activated the requested video input.');
 const image=(await obs.request('GetSourceScreenshot',{sourceName:target.scene,imageFormat:'png',imageWidth:320,imageHeight:180})).imageData;
 if(typeof image!=='string'||!image.startsWith('data:image/png;base64,')||Buffer.from(image.split(',')[1]||'','base64').length<100)fail('OBS has not returned a video frame.');
 return {kind:'obs-websocket',source,scene:target.scene,videoActive:true,audioOwner:'existing-output'};
}

export async function verifyObsLink(config,link,fetcher=fetch){
 const url=new URL(link);if(url.origin!==config.origin||url.pathname!=='/uitzending'||url.search||!/^#obs=[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(url.hash))fail('Use the private scoped OBS link for this environment.');
 const response=await fetcher(config.origin+'/api/obs/session',{headers:{'X-Milo-OBS-Token':url.hash.slice(5)},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(6000)});
 if(!response.ok)fail('The OBS link is revoked or expired.');
 const session=await response.json();if(session.authenticated!==true||session.role!=='output'||session.gameId!==config.gameId||!(session.expiresAt>Date.now()))fail('The OBS browser source belongs to another show.');
 return true;
}

export async function applySourceTake(obs,config,command,{now=Date.now,delay=sleep,verifyLink=verifyObsLink,expectedPreviousScene}={}){
 if(command.type!=='source.take'||command.gameId!==config.gameId||command.generation!==config.generation||command.expiresAt<=now()||!['2d','3d'].includes(command.payload?.source)||!['cut','blend'].includes(command.payload.transition)||!Number.isInteger(command.payload.durationMs)||command.payload.durationMs<0||command.payload.durationMs>5000)fail('The source command is expired or belongs to another show.');
 const {source,transition,durationMs}=command.payload,target=config.scenes[source];
 const browserSettings=(await obs.request('GetInputSettings',{inputName:config.audioInput})).inputSettings;
 await verifyLink(config,browserSettings?.url);
 const old=(await obs.request('GetCurrentProgramScene')).currentProgramSceneName;
 if(expectedPreviousScene!==undefined&&old!==expectedPreviousScene)fail('OBS programme changed after the accepted reservation. Check OBS and issue a new TAKE.');
 if(!Object.values(config.scenes).some(scene=>scene.scene===old))fail('The current OBS programme is outside the configured Milo scenes.');
 if(old===target.scene)return verifyObsScene(obs,config,source);
 if((await obs.request('GetStudioModeEnabled')).studioModeEnabled!==true)fail('Enable OBS Studio Mode so preparation cannot replace the programme.');
 let switched=false;
 try{
  await obs.request('SetCurrentPreviewScene',{sceneName:target.scene});
  await verifyObsScene(obs,config,source,{requireShowing:false});
  if(command.expiresAt<=now()+durationMs+1000)fail('The source command has insufficient time left for a safe transition.');
  // OBS5 TriggerStudioModeTransition has no request fields: select the real
  // transition and its duration first. Resolve by kind so renamed/localised
  // transitions work too, rather than assuming English names such as Fade.
  const blend=transition==='blend'&&durationMs>=50,effectiveDuration=blend?durationMs:0,kind=blend?'fade_transition':'cut_transition';
  const available=(await obs.request('GetSceneTransitionList')).transitions||[],chosen=available.find(entry=>entry.transitionKind===kind);
  if(!chosen?.transitionName)fail('OBS has no matching prepared cut/fade transition.');
  await obs.request('SetCurrentSceneTransition',{transitionName:chosen.transitionName});
  if(blend)await obs.request('SetCurrentSceneTransitionDuration',{transitionDuration:effectiveDuration});
  if((await obs.request('GetCurrentPreviewScene')).currentPreviewSceneName!==target.scene)fail('OBS preview changed before the reserved TAKE.');
  if((await obs.request('GetCurrentProgramScene')).currentProgramSceneName!==old)fail('OBS programme changed before the reserved TAKE.');
  const started=now();switched=true;await obs.request('TriggerStudioModeTransition');
  const until=Math.min(command.expiresAt,now()+effectiveDuration+3000);
  while(now()<until){const current=(await obs.request('GetCurrentProgramScene')).currentProgramSceneName,cursor=(await obs.request('GetCurrentSceneTransitionCursor')).transitionCursor;if(current===target.scene&&cursor>=.999&&now()-started>=effectiveDuration)return await verifyObsScene(obs,config,source);await delay(80);}
  fail('OBS did not confirm the requested programme scene.');
 }catch(error){
  // Never claim a successful rollback without reading the actual scene back.
  if(switched){await obs.request('SetCurrentProgramScene',{sceneName:old});if((await obs.request('GetCurrentProgramScene')).currentProgramSceneName!==old)fail('OBS transition and rollback are unconfirmed. Pause and select the 2D scene in OBS.');}
  throw error;
 }
}

/** One owned private journal means one running compositor. A dead PID is an
 * explicit operator recovery case, never permission to steal a stale lock. */
export async function acquireCompositorLock(journalPath){
 const journalFile=resolve(await realpath(dirname(resolve(journalPath))),basename(journalPath)),lockFile=journalFile+'.lock',nonce=randomUUID();let file;
 try{file=await open(lockFile,'wx',0o600);}
 catch(error){
  if(error.code!=='EEXIST')throw error;
  let saved;try{saved=JSON.parse(await readPrivateFile(lockFile));}catch{throw Object.assign(Error('The compositor lock cannot be verified. Inspect the private lock explicitly; it was not removed.'),{code:'COMPOSITOR_LOCK_UNCERTAIN'});}
  if(saved.hostname!==hostname()||!Number.isSafeInteger(saved.pid)||saved.pid<1)throw Object.assign(Error('The compositor lock belongs to an unknown host or PID. Inspect it explicitly; it was not removed.'),{code:'COMPOSITOR_LOCK_UNCERTAIN'});
  try{process.kill(saved.pid,0);}catch(cause){if(cause.code==='ESRCH')throw Object.assign(Error('A stale compositor lock remains for PID '+saved.pid+'. Verify that process is stopped and remove only this private .lock file explicitly before restarting.'),{code:'COMPOSITOR_LOCK_STALE'});throw Object.assign(Error('The compositor PID cannot be checked. The lock was preserved.'),{code:'COMPOSITOR_LOCK_UNCERTAIN'});}
  throw Object.assign(Error('Another compositor process already owns this journal (PID '+saved.pid+'). Stop it before starting another.'),{code:'COMPOSITOR_LOCKED'});
 }
 try{await file.writeFile(JSON.stringify({version:1,pid:process.pid,hostname:hostname(),nonce,startedAt:Date.now()})+'\n');await file.sync();}catch(error){await file.close();await unlink(lockFile).catch(()=>{});throw error;}
 const entry=await file.stat();await file.close();let released=false;
 return {journalFile,lockFile,async release(){if(released)return;released=true;let current;try{current=await lstat(lockFile);}catch(error){if(error.code==='ENOENT')return;throw error;}if(current.dev!==entry.dev||current.ino!==entry.ino)fail('The compositor lock changed; it was preserved.');const saved=JSON.parse(await readPrivateFile(lockFile));if(saved.nonce!==nonce)fail('The compositor lock changed; it was preserved.');await unlink(lockFile);}};
}

async function saveJournal(path,value){
 const temporary=path+'.'+randomUUID()+'.tmp';let file;
 try{file=await open(temporary,'wx',0o600);await file.writeFile(JSON.stringify(value)+'\n');await file.sync();await file.close();file=null;await rename(temporary,path);
  // fsync the rename on POSIX. Windows does not permit directory fsync; the
  // private directory ACL and flushed replacement file remain mandatory.
  if(process.platform!=='win32'){const directory=await open(dirname(path),'r');try{await directory.sync();}finally{await directory.close();}}
 }finally{await file?.close().catch(()=>{});await unlink(temporary).catch(error=>{if(error.code!=='ENOENT')throw error;});}
}
const commandBinding=command=>createHash('sha256').update(JSON.stringify(command)).digest('hex');
function validateSourceCommand(command,config){
 if(!command||!uuid(command.id)||command.type!=='source.take'||command.gameId!==config.gameId||command.generation!==config.generation||!Number.isSafeInteger(command.sequence)||command.sequence<1||!Number.isFinite(command.expiresAt)||!['2d','3d'].includes(command.payload?.source)||!['cut','blend'].includes(command.payload.transition)||!Number.isInteger(command.payload.durationMs)||command.payload.durationMs<0||command.payload.durationMs>5000)fail('The source command does not belong to this compositor session.');
 return command;
}
function validateJournal(journal,config){
 if(journal.gameId!==config.gameId||journal.engineId!==config.engineId||journal.generation!==config.generation||!Number.isSafeInteger(journal.sequence)||journal.sequence<0||journal.commands!==undefined&&!Array.isArray(journal.commands))fail('The compositor journal belongs to another pairing. Use a new private journal for the new grant.');
 if(journal.version!==2&&journal.sequence>0)fail('The old compositor journal has no durable command outcomes. Stop OBS automation, inspect the real programme, and pair again with a new private journal.');
 journal.version=2;journal.commands??=[];
 if(journal.commands.length>32)fail('The compositor journal contains too many unreviewed commands.');
 const seen=new Set();for(const entry of journal.commands){validateSourceCommand(entry.command,config);if(seen.has(entry.command.id)||!uuid(entry.claimId)||entry.binding!==commandBinding(entry.command)||!['accepting','accepted','applying','applied','failed'].includes(entry.phase)||typeof entry.acknowledged!=='boolean')fail('The compositor command journal is invalid. Inspect it before restarting.');seen.add(entry.command.id);}
 return journal;
}

export async function runCompositor(raw,{signal,fetcher=fetch,connect=connectObs,now=Date.now,delay=sleep,credentials,onPoll}={}){
 const config=validateObsConfig(raw,{credentialFiles:!credentials}),lock=await acquireCompositorLock(resolve(config.journalFile));config.journalFile=lock.journalFile;let obs;
 try{
  const {token,password,link}=credentials??{
   token:await readPrivateFile(resolve(config.grantTokenFile)),password:await readPrivateFile(resolve(config.obsPasswordFile)),link:await readPrivateFile(resolve(config.obsLinkFile)),
  };
  await verifyObsLink(config,link,fetcher);
  let journal;try{journal=validateJournal(JSON.parse(await readPrivateFile(config.journalFile)),config);}catch(error){if(error.code!=='ENOENT')throw error;journal={version:2,gameId:config.gameId,engineId:config.engineId,generation:config.generation,sequence:0,commands:[]};await saveJournal(config.journalFile,journal);}
  obs=await connect(config.obsUrl,password);
  const send=async fields=>{
   for(let attempt=0;attempt<3;attempt++){
    try{
     journal.sequence++;await saveJournal(config.journalFile,journal);
     const response=await fetcher(config.origin+'/api/studio-3d/engine',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({engineId:config.engineId,sequence:journal.sequence,build:'milo-obs-compositor-v2',...fields}),signal:AbortSignal.timeout(6000)});
     if(!response.ok)throw Object.assign(Error('The platform did not confirm the compositor grant or command.'),{fatal:response.status<500});
     const packet=await response.json();if(packet.gameId!==config.gameId||packet.environment!==config.origin||packet.generation!==config.generation||packet.grant?.role!=='compositor')throw Object.assign(Error('The platform returned another studio session.'),{fatal:true});
     if(fields.action==='ack'&&(packet.ack?.commandId!==fields.commandId||packet.ack.status!==fields.status||packet.ack.claimId!==fields.claimId))throw Object.assign(Error('The platform did not return the exact persisted compositor reservation.'),{fatal:true});
     return packet;
    }catch(error){if(error.fatal||attempt===2||signal?.aborted)throw error;await delay(250*(attempt+1));}
   }
  };
  const complete=async(entry,proof)=>{
   const fields={action:'ack',commandId:entry.command.id,claimId:entry.claimId,status:entry.phase,...(proof?{proof,outputProof:proof}:{error:entry.error})};
   await send(fields);entry.acknowledged=true;await saveJournal(config.journalFile,journal);
  };
  const recover=async entry=>{
   // An accepting/applying journal is evidence that execution may have begun.
   // Recovery therefore only observes; it never replays TAKE or rolls back.
   const target=config.scenes[entry.command.payload.source],current=(await obs.request('GetCurrentProgramScene')).currentProgramSceneName;
   let proof;
   if(entry.phase!=='failed'&&current===target.scene&&(await obs.request('GetCurrentSceneTransitionCursor')).transitionCursor>=.999){
    try{const settings=(await obs.request('GetInputSettings',{inputName:config.audioInput})).inputSettings;if(settings?.url!==link)fail('The OBS link changed.');await verifyObsLink(config,link,fetcher);proof=await verifyObsScene(obs,config,entry.command.payload.source);}catch{proof=null;}
   }
   entry.phase=proof?'applied':'failed';entry.proof=proof||null;entry.error=proof?null:'Herstelcontrole bevestigt de aangevraagde OBS-bron niet. Er is niets opnieuw geschakeld; controleer OBS en kies een nieuwe TAKE.';entry.recoveredAt=now();await saveJournal(config.journalFile,journal);
   if(entry.command.expiresAt<=now())throw Object.assign(Error('An unfinished OBS reservation expired. Readback was saved without replaying or rolling back; inspect OBS before issuing a new TAKE.'),{code:'COMPOSITOR_RECOVERY_REQUIRED'});
   await complete(entry,proof);
  };
  const execute=async command=>{
   validateSourceCommand(command,config);let entry=journal.commands.find(value=>value.command.id===command.id);
   if(entry){if(entry.binding!==commandBinding(command))fail('An existing command ID was reused with another payload.');if(!entry.acknowledged)await recover(entry);return;}
   if(command.expiresAt<=now())return;
   journal.commands=journal.commands.filter(value=>!value.acknowledged||value.command.expiresAt>now());
   while(journal.commands.length>=32){const index=journal.commands.findIndex(value=>value.acknowledged);if(index<0)break;journal.commands.splice(index,1);}
   if(journal.commands.length>=32)fail('The compositor journal needs operator review before another TAKE.');
   entry={command,claimId:randomUUID(),binding:commandBinding(command),phase:'accepting',acknowledged:false};journal.commands.push(entry);await saveJournal(config.journalFile,journal);
   // A copied engine ID cannot win a second reservation: the server binds the
   // first accepted claimId. Nothing in OBS is changed before its exact ACK.
   await send({action:'ack',commandId:command.id,claimId:entry.claimId,status:'accepted'});entry.phase='accepted';await saveJournal(config.journalFile,journal);
   if(signal?.aborted)return;
   entry.previousScene=(await obs.request('GetCurrentProgramScene')).currentProgramSceneName;entry.phase='applying';await saveJournal(config.journalFile,journal);
   let proof;try{proof=await applySourceTake(obs,config,command,{now,delay,expectedPreviousScene:entry.previousScene,verifyLink:(settings,value)=>{if(value!==link)fail('OBS browser settings changed.');return verifyObsLink(settings,value,fetcher);}});entry.phase='applied';entry.proof=proof;entry.error=null;}
   catch{entry.phase='failed';entry.proof=null;entry.error='OBS bevestigde beeld en de enkele uitzendmix niet. Controleer Studio Mode, geluid en het werkelijk zichtbare programmabeeld voordat je verdergaat.';}
   await saveJournal(config.journalFile,journal);await complete(entry,proof);
  };
  while(!signal?.aborted){
   const currentScene=(await obs.request('GetCurrentProgramScene')).currentProgramSceneName,observed=Object.entries(config.scenes).find(([,scene])=>scene.scene===currentScene);let outputProof;
   if(observed){try{
    const settings=(await obs.request('GetInputSettings',{inputName:config.audioInput})).inputSettings;
    if(settings?.url!==link)fail('OBS browser settings changed.');
    outputProof=await verifyObsScene(obs,config,observed[0]);
   }catch{outputProof={kind:'obs-websocket',source:observed[0],scene:currentScene,videoActive:false,audioOwner:'invalid'};}}
   const packet=await send({action:'poll',...(outputProof?{outputProof}:{})});
   onPoll?.(outputProof);
   for(const entry of journal.commands.filter(value=>!value.acknowledged))await recover(entry);
   for(const command of packet.commands||[]){if(signal?.aborted)break;await execute(command);}
   if(!signal?.aborted)await delay(500);
  }
 }finally{try{obs?.close();}finally{await lock.release();}}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());
 try{if(process.argv.length!==3)fail('Usage: node scripts/studio-3d/obs-compositor.mjs /private/obs.json');const config=JSON.parse(await readPrivateFile(resolve(process.argv[2])));await runCompositor(config,{signal:abort.signal});}
 catch{process.stderr.write('OBS-compositor gestopt. Controleer de privéconfiguratie, koppeling en OBS-verbinding. De spelstand is behouden.\n');process.exitCode=1;}
}
