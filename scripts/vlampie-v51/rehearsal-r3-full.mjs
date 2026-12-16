/** Exact R3 variant, prepared offline. Original R2 implementation remains unchanged. */
import {v51R3RuntimeScope,v51R3RunBudget} from './rehearsal-r3-binding.mjs';
import {v51FullRehearsalTarget} from './rehearsal-targets.mjs';
import {lstat,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {PRIVATE_FIXTURE_ACCOUNTS} from '../vlampie-v5/private-fixture-targets.mjs';
import {loopbackCdpEndpoint} from '../vlampie-v5/private-browser-endpoint.mjs';
import {rehearsalBinding,createV51ShowRehearsal} from './rehearsal-r3-show.mjs';
import {createV51BrowserProbes} from './rehearsal-r3-browser-api.mjs';
import {openRehearsalJournal,rehearsalRequire as check} from './rehearsal-journal.mjs';
import {createV51ShowPorts} from './rehearsal-r3-show-ports.mjs';
import {createV51PresenterRehearsal} from './rehearsal-r3-presenter.mjs';
import {createV51CallFailureRehearsal} from './rehearsal-r3-call-failure.mjs';
import {crashV51OwnedFamilyNetwork} from './rehearsal-network-process.mjs';
import {readV51PrivateJson} from './rehearsal-private-json.mjs';
import {createV51FirstNativeTakeObserver,createV51FirstQualifyingSpeechObserver} from './rehearsal-r3-first-native.mjs';
import {v51ExpectedInterruption} from './rehearsal-r3-eighth-interruption.mjs';

export const readV51RuntimeJson=readV51PrivateJson;
export function v51FullRuntimeConfig(raw,{now=Date.now()}={}){
 check(v51R3RuntimeScope(raw,{now}),'v51_r3_scope_not_pinned');const config={...raw,accounts:PRIVATE_FIXTURE_ACCOUNTS},binding=rehearsalBinding(config,{now});v51ExpectedInterruption(config);check(v51FullRehearsalTarget(binding.gameId)&&raw.syntheticFamilies===true&&raw.realParticipants===0&&Array.isArray(raw.familyBrowserFiles)&&raw.familyBrowserFiles.length===2,'v51_full_config');
 for(const path of [raw.workDirectory,raw.receiverWorkDirectory,raw.ownerBrowserFile,...raw.familyBrowserFiles,raw.receiverBrowserFile,...(raw.hlsFirstNativeObservationFile?[raw.hlsFirstNativeObservationFile]:[]),...(raw.telemetryFile?[raw.telemetryFile]:[raw.nativeObservationFile,raw.outputBrowserFile||raw.outputObservationFile])])check(typeof path==='string'&&path.startsWith('/')&&resolve(path)===path,'v51_full_config_path');return config;
}
export function v51CallNativeObservation(native,host,{now=Date.now()}={}){
 if(native.projection?.hold!=='call')return native;
 const mouth=native.presenterVisualState;check(host?.gameId===native.gameId&&host.generation===native.generation&&host.epoch===native.epoch&&host.call?.id&&(!native.projection.callId||native.projection.callId===host.call.id)&&native.nativeObservedAt>now-1500&&native.sourceCapturedAt>now-1500&&mouth?.actorBound===true&&mouth.appliedComponents>0&&mouth.audioOwner==='existing-output'&&native.audioOwner==='existing-output'&&native.programmeReceived===false,'v51_full_call_native_binding');
 return {...native,callId:host.call.id,nativeApplied:true,hold:'call',mouthApplied:mouth.mouthApplied,speakingApplied:mouth.speakingApplied,audioEnvelopeAgeMs:mouth.audioEnvelopeAgeMs};
}
export function v51ReceiverSoakObservation(current,soak,binding,{now=Date.now()}={}){
 check(current?.version===1&&current.gameId===binding.gameId&&current.generation===binding.generation&&current.at>now-1500&&current.at<=now+500&&soak?.version===1&&soak.gameId===binding.gameId&&soak.generation===binding.generation&&soak.executed===true&&soak.requiredSeconds>=3600,'v51_full_soak_binding');
 const completed=Number.isSafeInteger(soak.startedAt)&&Number.isSafeInteger(soak.finishedAt)&&soak.finishedAt<=now&&soak.observedSeconds===(soak.finishedAt-soak.startedAt)/1000&&soak.observedSeconds>=soak.requiredSeconds&&soak.durationPassed===true;
 return {version:1,gameId:binding.gameId,generation:binding.generation,at:current.at,completed,passed:completed&&current.stage==='recording-after-soak'&&soak.status==='geslaagd'&&soak.receiverContinuityPassed===true&&soak.failures?.length===0&&soak.positiveAudioSamples>0,observedSeconds:soak.observedSeconds??0,simulated:false};
}
function exactPage(browser,config,role){const pages=browser.contexts().flatMap(context=>context.pages()),page=pages.find(page=>{const url=new URL(page.url());return url.origin===config.origin&&(role==='owner'?url.pathname==='/'&&url.hash==='#/vlampie-v5/'+config.gameId:role==='receiver'?url.pathname.startsWith('/__vlampie_v51_receive__/'):role==='output'?url.pathname==='/uitzending':url.pathname==='/spelen'&&url.searchParams.get('spel')===config.gameId);});check(page,'v51_full_existing_page');return page;}
/** Local entry. Attaches only the existing fictional show clients; it does not
 * log in, alter any host configuration, create a publisher or renew any grant. */
export async function runV51FullRehearsal(raw,{action='inspect',signal,overrides={},log=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
 check(['inspect','prepare-audio','prepare-families','cards','start','run'].includes(action),'v51_full_action');const config=v51FullRuntimeConfig(raw),binding=rehearsalBinding(config),st=await lstat(dirname(config.workDirectory));check(st.isDirectory()&&st.uid===process.getuid()&&!(st.mode&0o077),'v51_full_parent');try{await mkdir(config.workDirectory,{mode:0o700});}catch(error){if(error.code!=='EEXIST')throw error;}const journal=await openRehearsalJournal(config.workDirectory),browsers=[];
 try{
  if(action==='run'){let previous;try{previous=await journal.read('r3-full-run-admission');}catch(error){if(error.code!=='ENOENT')throw error;}const admission=v51R3RunBudget(binding,previous);if(!previous)await journal.write('r3-full-run-admission',admission);}
  const {chromium}=await import('@playwright/test'),browserMetadata=new Map();
  async function attach(file,role){const meta=await readV51RuntimeJson(file,{maximumBytes:16384});check(meta.gameId===config.gameId&&meta.generation===config.generation&&(!meta.expiresAt||meta.expiresAt===config.expiresAt),'v51_full_browser_binding');const browser=await chromium.connectOverCDP(loopbackCdpEndpoint(meta.cdpEndpoint));browsers.push(browser);browserMetadata.set(file,meta);return exactPage(browser,config,role);}
  const ownerPage=await attach(config.ownerBrowserFile,'owner'),familyPages=[];for(const file of config.familyBrowserFiles)familyPages.push(await attach(file,'family'));const receiverPage=action==='run'?await attach(config.receiverBrowserFile,'receiver'):null,outputPage=action==='run'&&!config.telemetryFile&&config.outputBrowserFile?await attach(config.outputBrowserFile,'output'):null,probes=await createV51BrowserProbes({...binding,ownerPage,familyPages});
  const read=async name=>name==='external-receiver-progress'?readV51RuntimeJson(join(config.receiverWorkDirectory,'progress.json')):journal.read(name),write=journal.write;
  async function observation(file,kind){const value=await readV51RuntimeJson(file);check(value.version===1&&value.gameId===config.gameId&&value.generation===config.generation&&Number.isSafeInteger(value.at)&&value.at>Date.now()-1500&&value.at<=Date.now()+500&&value.simulated!==true,'v51_full_'+kind+'_observation');return value;}
  let presenter,stimulus,telemetry;if(action==='run'&&config.telemetryFile){const {createV51TelemetryObserver}=await import('./rehearsal-r3-telemetry.mjs');const rawTelemetry=await readV51RuntimeJson(config.telemetryFile,{maximumBytes:16384});check(rawTelemetry.gameId===binding.gameId&&rawTelemetry.marker===binding.marker&&rawTelemetry.generation===binding.generation&&rawTelemetry.expiresAt===binding.expiresAt&&rawTelemetry.origin===config.origin,'v51_full_telemetry_binding');telemetry=createV51TelemetryObserver(rawTelemetry,{signal});}
  if(outputPage||telemetry){const {createV51PreparedMicStimulus}=await import('./rehearsal-r3-presenter-stimulus.mjs');stimulus=createV51PreparedMicStimulus({config,ownerPage,outputPage,outputObserver:telemetry,hostSnapshot:()=>presenter.snapshot(),read,signal});}
  const observeNative=overrides.observeNative||(async()=>{const value=telemetry?await telemetry.readNative():await observation(config.nativeObservationFile,'native');return value.projection?.hold==='call'?v51CallNativeObservation(value,await presenter.snapshot()):value;}),observeOutput=overrides.observeOutput||(()=>stimulus?stimulus.observeOutput():observation(config.outputObservationFile,'output')),observeProgramme=()=>{check(receiverPage,'v51_full_receiver_unavailable');return receiverPage.evaluate(()=>window.vlampieV51LocalReceiver.programmeSample());};
  async function saveAudio(name,bytes,{mime}={}){check(/^presenter-(?:vlampie|milo)$/.test(name)&&Buffer.isBuffer(bytes)&&bytes.length<24*1024*1024&&typeof mime==='string','v51_full_audio_artifact');const file=join(config.workDirectory,name+'.webm');await writeFile(file,bytes,{mode:0o600,flag:'wx'});return {file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),mime,simulated:false};}
  const observeSoak=async()=>{const [current,soak]=await Promise.all([read('external-receiver-progress'),readV51RuntimeJson(join(config.receiverWorkDirectory,'soak-progress.json'))]);return v51ReceiverSoakObservation(current,soak,binding);};
  let ports;const failure=createV51CallFailureRehearsal({config,ownerPage,familyPages,read,write,observeProgramme,observeSoak,crashOwnNetwork:()=>crashV51OwnedFamilyNetwork(browserMetadata.get(config.familyBrowserFiles[1]),{signal,binding}),signal}),faults={...Object.fromEntries(['live','backstage'].map(phase=>['call-'+phase+'-network-loss',input=>ports.manualCallWithNativePicture(()=>failure.run({phase,notBefore:input.notBefore}),input)])),...overrides.faults};
  presenter=createV51PresenterRehearsal({config,ownerPage,familyPages,read,write,saveAudio,observeProgramme,observeOutput,observeNative,spokenInput:overrides.spokenInput||(input=>{check(stimulus,'v51_port_spoken_microphone_unavailable');return stimulus.spokenInput(input);}),signal,log});const hlsGate=action==='run'&&config.hlsFirstNativeObservationFile,beforeFirstNativeTake=hlsGate?createV51FirstNativeTakeObserver(config,{signal}):undefined,beforeFirstQualifyingBallSpeech=hlsGate?createV51FirstQualifyingSpeechObserver(config,{signal}):undefined;ports=createV51ShowPorts({config,probes,ownerPage,receiverPage,read,write,observeNative,beforeFirstNativeTake,beforeFirstQualifyingBallSpeech,beforeOfficialBallRecovery:overrides.beforeOfficialBallRecovery,faults,signal});const show=createV51ShowRehearsal({config,probes,read,write,ports:{...ports,call:input=>ports.callWithNativePicture(presenter.call,input),...overrides.ports},signal,log});
  try{
   if(telemetry)await telemetry.install();if(stimulus)await stimulus.install();
   let result;if(action==='inspect')result=await show.inspect();else if(action==='prepare-audio')result=await presenter.prepareAudio({explicit:true,approve:true});else if(action==='prepare-families')result=await presenter.prepareFamilies({explicitSyntheticConsent:true});else if(action==='cards')result=await show.cards();else if(action==='start')result=await show.start();else result=await show.run();
   await journal.write('latest-full-action',{version:1,gameId:binding.gameId,generation:binding.generation,action,at:Date.now(),result,simulatedEvents:false,clockManipulated:false,credentialsPrinted:false});return result;
  }finally{await stimulus?.dispose();await telemetry?.dispose();await presenter.dispose();}
 }finally{for(const browser of browsers)await browser.close().catch(()=>{});await journal.close();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{check(process.argv.length===4,'v51_full_usage');const config=await readV51RuntimeJson(resolve(process.argv[2]));const result=await runV51FullRehearsal(config,{action:process.argv[3],signal:abort.signal});process.stdout.write(JSON.stringify({version:1,completed:true,action:process.argv[3],gameId:config.gameId,result,credentialsPrinted:false})+'\n');}catch(error){process.stderr.write(JSON.stringify({version:1,stopped:true,code:/^v51_[a-z0-9_]+$/.test(error.safeCode||'')?error.safeCode:'v51_full_unconfirmed',automaticRecovery:false,credentialsPrinted:false})+'\n');process.exitCode=1;}}
