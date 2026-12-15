import {mkdir,readFile,writeFile,rename,unlink,lstat,realpath,open} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {installPrivateCallBrowser} from './private-call-browser.mjs';
import {privateBrowserCdpEndpoint,loopbackCdpEndpoint} from './private-browser-endpoint.mjs';
import {PRIVATE_FIXTURE_ORIGIN as ORIGIN,PRIVATE_FIXTURE_OWNER as OWNER,privateFixtureBinding,privateFixtureTarget} from './private-fixture-targets.mjs';
import {PRIVATE_2D_CALL_PROFILE,private2dCallScope} from './private-programme-contract.mjs';

const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const requireValue=(condition,code)=>{if(!condition)throw Object.assign(Error(code),{safeCode:code});};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const browserClient=()=>import('playwright-core').catch(()=>import('@playwright/test'));
export function privateCallConfig(raw,{now=Date.now()}={}){
 requireValue(raw?.version===1&&raw.origin===ORIGIN&&raw.ownerId===OWNER&&privateFixtureBinding(raw.gameId,raw.fixtureMarker,raw.ownerId)&&Number.isSafeInteger(raw.generation)&&raw.generation>0&&Number.isSafeInteger(raw.expiresAt)&&raw.expiresAt>now&&raw.expiresAt<=now+3600000,'call_probe_scope');
 for(const key of ['workDirectory','regieBrowserFile','receiverMetricsFile'])requireValue(typeof raw[key]==='string'&&raw[key].startsWith('/')&&resolve(raw[key])===raw[key],'call_probe_private_path');
 const target=privateFixtureTarget(raw.gameId);
 requireValue(raw.profile===undefined&&!private2dCallScope({...raw,profile:PRIVATE_2D_CALL_PROFILE})||private2dCallScope(raw),'call_probe_profile');
 requireValue(Array.isArray(raw.families)&&raw.families.length===2&&new Set(raw.families.map(f=>f.accountId)).size===2&&raw.families.every((f,i)=>UUID.test(f.accountId||'')&&UUID.test(f.profileId||'')&&f.accountId===target.accounts[i+1].id&&f.profileId===target.accounts[i+1].profileId&&f.name===target.accounts[i+1].name&&typeof f.storageStateFile==='string'&&f.storageStateFile.startsWith('/')&&resolve(f.storageStateFile)===f.storageStateFile),'call_probe_fictitious_accounts');
 return {...raw,families:raw.families.map((f,i)=>({...f,tone:i?1877:1433})),tones:{host:997,a:1433,b:1877}};
}
export function syntheticCallWav(frequency){
 requireValue([997,1433,1877].includes(frequency),'call_probe_tone');const rate=48000,frames=rate*2,body=Buffer.alloc(frames*2),header=Buffer.alloc(44);
 // Pulsed amplitude makes calibration gaps visible; this is an adult technical
 // signal, not generated speech and not an AI/provider request.
 for(let i=0;i<frames;i++){const t=i/rate,envelope=.12+.08*Math.sin(2*Math.PI*4*t);body.writeInt16LE(Math.round(32767*envelope*Math.sin(2*Math.PI*frequency*t)),i*2);}
 header.write('RIFF');header.writeUInt32LE(36+body.length,4);header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(rate,24);header.writeUInt32LE(rate*2,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(body.length,40);return Buffer.concat([header,body]);
}
async function privateRead(path,{max=2*1024*1024}={}){const st=await lstat(path);requireValue(st.isFile()&&st.uid===process.getuid()&&!(st.mode&0o077)&&st.size<=max&&await realpath(path)===path,'call_probe_private_file');return JSON.parse(await readFile(path,'utf8'));}
async function directory(path){await mkdir(path,{mode:0o700,recursive:true});const st=await lstat(path);requireValue(st.isDirectory()&&st.uid===process.getuid()&&!(st.mode&0o077)&&await realpath(path)===path,'call_probe_private_directory');}
async function save(path,value,{durable=false}={}){try{await privateRead(path);}catch(error){if(error.code!=='ENOENT')throw error;}const tmp=path+'.'+process.pid+'.tmp';try{await writeFile(tmp,JSON.stringify(value)+'\n',{mode:0o600,flag:'wx'});if(durable){const file=await open(tmp,'r');try{await file.sync();}finally{await file.close();}}await rename(tmp,path);if(durable){const parent=await open(dirname(path),'r');try{await parent.sync();}finally{await parent.close();}}}catch(error){await unlink(tmp).catch(()=>{});throw error;}}
function endpoint(value,config,{host=false}={}){requireValue(value?.version===1&&value.gameId===config.gameId&&value.expiresAt>Date.now()&&value.expiresAt<=config.expiresAt+3600000&&(!host||value.origin===config.origin),'call_probe_browser_binding');return loopbackCdpEndpoint(value.cdpEndpoint);}
async function attach(path,config,{host=false}={}){const {chromium}=await browserClient();return chromium.connectOverCDP(endpoint(await privateRead(path),config,{host}));}
function pageFor(browser,kind,config){const pages=browser.contexts().flatMap(c=>c.pages()),page=pages.find(page=>{const url=new URL(page.url());return url.origin===config.origin&&(kind==='host'?url.hash==='#/vlampie-v5/'+config.gameId:kind==='receiver'?url.pathname==='/__vlampie_private_receiver__':url.pathname==='/spelen'&&url.searchParams.get('spel')===config.gameId);});requireValue(page,'call_probe_real_page');return page;}
async function install(page,config,role){await page.evaluate(installPrivateCallBrowser,{gameId:config.gameId,generation:config.generation,fixtureMarker:config.fixtureMarker,role,callOnly2d:private2dCallScope(config)});}
async function snapshot(page){return page.evaluate(()=>window.vlampiePrivateCallProbe.snapshot());}
async function poll(fn,{seconds=20,code='call_probe_not_ready'}={}){const end=Date.now()+seconds*1000;while(Date.now()<end){const result=await fn();if(result)return result;await delay(200);}throw Object.assign(Error(code),{safeCode:code});}
function maxTone(samples,frequency){return Math.max(0,...samples.flatMap(sample=>(sample?.tracks||[]).filter(track=>track.elementPlaying&&track.readyState==='live').map(track=>track.tones?.[frequency]||0)));}
export function privateCallAudioVerdict(samples,{present=[],absent=[],requireVideo=false,requireEnergy=false}={}){
 const first=samples[0],last=samples.at(-1),durationMs=(last?.at||0)-(first?.at||0),enough=samples.length>=8&&durationMs>=3000;
 const playable=samples.every(sample=>sample.tracks?.some(track=>track.elementPlaying&&track.readyState==='live'));
 const video=!!first&&!!last&&last.video?.some((v,i)=>v.width>=640&&v.playing&&v.frames>(first.video?.[i]?.frames||0));
 const amplitudes=Object.fromEntries([997,1433,1877].map(frequency=>[frequency,maxTone(samples,frequency)]));
 const peakRms=Math.max(0,...samples.flatMap(sample=>(sample?.tracks||[]).filter(track=>track.elementPlaying&&track.readyState==='live').map(track=>track.rms||0)));
 return {passed:enough&&playable&&(!requireVideo||video)&&(!requireEnergy||peakRms>=.002)&&present.every(f=>amplitudes[f]>=.003)&&absent.every(f=>amplitudes[f]<.0015),durationMs,measurements:samples.length,playable,videoProgress:video,amplitudes,peakRms,criteria:{present,absent,requireVideo,requireEnergy,presentAmplitude:.003,absentAmplitude:.0015,minimumRms:.002},method:'actual-received-tracks-windowed-DFT',simulatedEvents:false};
}
const measuredActions={baseline:{checks:['programme','a','b'],code:'call_probe_baseline_not_playing'},private:{checks:['host','family','programme'],code:'call_probe_private_track_isolation_failed'},live:{checks:['programme','family'],code:'call_probe_live_track_isolation_failed'},'live-muted':{checks:['programme','family'],code:'call_probe_live_track_isolation_failed'},return:{checks:['family','programme'],code:'call_probe_return_media_failed'}};
/** Persist the actual failed measurements before throwing. A failed verdict
 * never marks a stage complete, confirms a return or releases the call hold.
 * These records are private technical evidence, not a media-readiness grant.
 */
export async function assertPrivateCallMeasurement(raw,journal,{action,report,failureCode=null},{now=Date.now()}={}){
 const config=privateCallConfig(raw,{now}),definition=measuredActions[action];
 requireValue(definition&&report&&typeof report==='object'&&report.samples&&typeof report.samples==='object','call_probe_measurement_report');
 requireValue(journal?.version===1&&journal.gameId===config.gameId&&journal.generation===config.generation&&journal.fixtureMarker===config.fixtureMarker&&Array.isArray(journal.events),'call_probe_measurement_binding');
 requireValue(failureCode===null||typeof failureCode==='string'&&/^call_probe_[a-z_]{1,100}$/.test(failureCode),'call_probe_measurement_code');
 const passed=failureCode===null&&definition.checks.every(key=>report[key]?.passed===true),code=passed?null:failureCode||definition.code;
 const event={at:now,type:action,status:passed?'measured':'failed',passed,actionCompleted:false,failureCode:code,report};
 await directory(config.workDirectory);journal.events.push(event);await save(config.workDirectory+'/call-probe.json',journal,{durable:true});
 requireValue(passed,code);return event;
}
export function privateCallStudioReady(studio,config,{now=Date.now()}={}){
 // GET returns studioStatus directly; only POST wraps that view in `state`.
 return studio?.version===1&&studio.gameId===config.gameId&&studio.producer?.generation===config.generation&&studio.producer.until>now&&studio.programme?.source==='2d'&&studio.programme.outputStatus==='verified'&&studio.compositor?.connected===true&&studio.compositor.outputProof?.kind==='private-whip-rehearsal'&&studio.compositor.outputProof.source==='2d'&&studio.compositor.outputProof.audioOwner==='existing-output'&&studio.compositor.outputProof.at>now-5000&&studio.compositor.outputProof.at<=now+500;
}
export function privateCallPauseSafe(state,config,{release=false}={}){
 if(!state?.paused||state.pending||state.windowOpen||state.resultOpen)return false;
 if(!private2dCallScope(config))return !release||state.goalWon===true;
 if(state.status!=='running'||state.phase!=='running'||state.autoDraw!==false||state.goalWon!==false||!Array.isArray(state.drawn)||state.drawn.length!==0||state.mediaHold||state.claimsPresent)return false;
 if(release)return !!state.holdId&&state.holdId===state.call?.id&&state.call.phase==='returned'&&state.call.resourcesClosed===true;
 return !state.holdId||state.holdId===state.call?.id;
}
/** One ordinary fresh viewer grant, requested by the existing fictitious A
 * account. This cannot prepare a publisher or renew any producer/engine lease. */
export async function mintPrivateCallViewer(raw){
 const config=privateCallConfig(raw);await directory(config.workDirectory);const family=config.families[0],storageState=await privateRead(family.storageStateFile),{request}=await browserClient();
 requireValue(Array.isArray(storageState.cookies)&&storageState.cookies.length&&storageState.cookies.every(cookie=>cookie.domain==='milo-staging.dgwebservices.nl'&&cookie.secure&&cookie.httpOnly)&&!storageState.origins?.length,'call_probe_family_login');
 const headers={'X-Vlampie-Player':'1',Origin:ORIGIN};let browser,familyPage,context,ownContext=false;
 try{
  try{const file=config.workDirectory+'/family-0-browser.json',meta=await privateRead(file);requireValue(meta.accountId===family.accountId&&meta.profileId===family.profileId,'call_probe_viewer_identity');browser=await attach(file,config);familyPage=pageFor(browser,'family',config);}catch(error){if(error.code!=='ENOENT')throw error;context=await request.newContext({baseURL:ORIGIN,storageState,extraHTTPHeaders:headers});ownContext=true;}
  // CDP can expose an existing incognito page through its default context while
  // context.request has an empty cookie jar. A normal fetch in that actual page
  // preserves its real HTTP-only session and the server's ordinary SSR refresh.
  const normalRequest=async(method,path)=>{
   if(familyPage)return familyPage.evaluate(async({method,path})=>{const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers:{'X-Vlampie-Player':'1',...(method==='POST'?{'X-Milo-Broadcast':'1','Content-Type':'application/json'}:{})},...(method==='POST'?{body:'{}'}:{})});return {ok:response.ok,data:await response.json()};},{method,path});
   const response=method==='POST'?await context.post(ORIGIN+path,{headers:{...headers,'X-Milo-Broadcast':'1'},data:{}}):await context.get(ORIGIN+path,{headers});return {ok:response.ok(),data:await response.json()};
  };
  const identity=await normalRequest('GET','/api/player/session');requireValue(identity.ok,'call_probe_viewer_login');const session=identity.data;requireValue(session.authenticated===true&&session.accountId===family.accountId&&session.host===false&&session.family?.profiles.some(p=>p.id===family.profileId&&p.name===family.name),'call_probe_viewer_identity');
  const response=await normalRequest('POST','/api/broadcast/'+config.gameId+'/token');requireValue(response.ok,'call_probe_viewer_not_issued');const viewer=response.data,parts=viewer.token?.split('.');let claims;try{claims=JSON.parse(Buffer.from(parts[1],'base64url'));}catch{requireValue(false,'call_probe_viewer_grant');}
  const grant=claims.video,now=Date.now();requireValue(viewer.url==='wss://milo-staging.dgwebservices.nl'&&viewer.room==='programme-'+config.gameId&&viewer.publisherIdentity==='programme-'+config.gameId&&viewer.identity===claims.sub&&/^viewer-[a-f0-9]{32}$/.test(claims.sub)&&viewer.programTrackNames?.video==='synthesized-camera'&&viewer.programTrackNames.audio==='synthesized-microphone'&&grant?.room===viewer.room&&grant.roomJoin===true&&grant.canSubscribe===true&&grant.canPublish===false&&grant.canPublishData===false&&grant.canUpdateOwnMetadata===false&&Array.isArray(grant.canPublishSources)&&grant.canPublishSources.length===0&&Number.isSafeInteger(claims.exp)&&claims.exp*1000>now+110000&&claims.exp*1000<=now+125000,'call_probe_viewer_grant');
  if(ownContext){const current=await context.storageState();requireValue(current.cookies.length&&current.cookies.every(cookie=>cookie.domain==='milo-staging.dgwebservices.nl'&&cookie.secure&&cookie.httpOnly),'call_probe_family_login');await save(family.storageStateFile,{cookies:current.cookies,origins:[]});}
  const path=config.workDirectory+'/viewer-session.json';await save(path,viewer);return {version:1,issued:true,gameId:config.gameId,generation:config.generation,viewerAccountId:family.accountId,expiresAt:viewer.expiresAt,jwtExpiresAt:claims.exp*1000,privateFile:path,authCookieSource:familyPage?'normal-existing-family-page-fetch':'normal-request-context',normalServerCookiesPersisted:ownContext,providerKeys:false,producerClaims:0,credentialsPrinted:false};
 }finally{if(ownContext)await context?.dispose();await browser?.close().catch(()=>{});}
}
export async function keepPrivateCallClients(raw,{signal}={}){
 const config=privateCallConfig(raw);await directory(config.workDirectory);const lock=config.workDirectory+'/clients.lock';await mkdir(lock,{mode:0o700});const servers=[];const browsers=[];
 try{
  const {chromium}=await browserClient();for(let i=0;i<2;i++){
   const family=config.families[i],state=await privateRead(family.storageStateFile);requireValue(Array.isArray(state.cookies)&&state.cookies.length&&state.cookies.every(cookie=>cookie.domain==='milo-staging.dgwebservices.nl'&&cookie.secure&&cookie.httpOnly)&&!state.origins?.length,'call_probe_family_login');
   const audio=config.workDirectory+'/family-'+i+'.wav';await writeFile(audio,syntheticCallWav(family.tone),{mode:0o600,flag:'wx'});
   const server=await chromium.launchServer({host:'127.0.0.1',headless:true,args:['--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+audio,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=0']});servers.push(server);const browser=await chromium.connect(server.wsEndpoint());browsers.push(browser);
   const context=await browser.newContext({storageState:state,viewport:{width:i?390:1366,height:i?844:900},permissions:['microphone']});const page=await context.newPage();await page.goto(config.origin+'/spelen?spel='+config.gameId+'&brand=vlampie',{waitUntil:'domcontentloaded'});await page.locator('.family-app .fam-tabs').waitFor({timeout:30000});
   const session=await page.evaluate(async()=>{const response=await fetch('/api/bingo/me',{headers:{'X-Vlampie-Player':'1'}});if(!response.ok)throw Error('Geen eigen gezinslogin.');return response.json();});requireValue(session.accountId===family.accountId&&session.family?.profiles.some(p=>p.id===family.profileId&&p.name===family.name),'call_probe_family_account');
   await install(page,config,'family');const view=await snapshot(page);requireValue(view.books.some(book=>book.profileId===family.profileId&&book.accountId===family.accountId&&book.name===family.name),'call_probe_family_book');
   const cdpEndpoint=await privateBrowserCdpEndpoint(server);await save(config.workDirectory+'/family-'+i+'-browser.json',{version:1,gameId:config.gameId,generation:config.generation,accountId:family.accountId,profileId:family.profileId,cdpEndpoint,expiresAt:config.expiresAt});
  }
  process.stdout.write(JSON.stringify({version:1,ready:true,gameId:config.gameId,fictitiousFamilies:2,syntheticAdultMicrophones:[1433,1877],credentialsPrinted:false,producerClaims:0})+'\n');
  while(!signal?.aborted&&Date.now()<config.expiresAt){requireValue(browsers.every(b=>b.isConnected()),'call_probe_family_browser_lost');await delay(500);}
 }finally{for(const browser of browsers)await browser.close().catch(()=>{});for(const server of servers)await server.close().catch(()=>{});for(let i=0;i<2;i++)await unlink(config.workDirectory+'/family-'+i+'-browser.json').catch(()=>{});await (await import('node:fs/promises')).rmdir(lock).catch(()=>{});}
}
export async function observePrivateCallProgramme(raw,{signal}={}){
 const config=privateCallConfig(raw);requireValue(raw.observerBrowserFile==='/tmp/vlampie-v5-browser-20261215/run/browser.json','call_probe_pod_browser');await directory(config.workDirectory);
 const browser=await attach(raw.observerBrowserFile,config),page=pageFor(browser,'receiver',config);await install(page,config,'receiver');
 try{while(!signal?.aborted&&Date.now()<config.expiresAt){const sample=await page.evaluate(()=>window.vlampiePrivateCallProbe.sample());requireValue(sample.gameId===config.gameId&&sample.role==='receiver','call_probe_receiver_binding');await save(config.receiverMetricsFile,{version:1,gameId:config.gameId,generation:config.generation,capturedAt:Date.now(),sample,source:'external-livekit-receiver',obsHardware:false});await delay(200);}}
 finally{await page.evaluate(()=>window.vlampiePrivateCallProbe?.dispose()).catch(()=>{});await browser.close().catch(()=>{});}
}
export async function runPrivateCallAction(raw,action){
 const config=privateCallConfig(raw),actions=['inspect','setup','baseline','prepare-a','prepare-b','ring','answer','private','stage','agree','live','live-muted','choice','thank','finish','return','confirm-return','release-hold','cancel'];requireValue(actions.includes(action),'call_probe_action');await directory(config.workDirectory);const lock=config.workDirectory+'/action.lock';await mkdir(lock,{mode:0o700});
 const hostBrowser=await attach(config.regieBrowserFile,config,{host:true}),familyBrowsers=[];
 try{
  const host=pageFor(hostBrowser,'host',config);await install(host,config,'host');const families=[];for(let i=0;i<2;i++){const browser=await attach(config.workDirectory+'/family-'+i+'-browser.json',config);familyBrowsers.push(browser);const page=pageFor(browser,'family',config);await install(page,config,'family');families.push(page);}
  const initial=await snapshot(host);requireValue(privateCallPauseSafe(initial,config),'call_probe_safe_pause');
  const studio=await host.evaluate(async gameId=>{const response=await fetch('/api/studio-3d?game='+gameId);if(!response.ok)throw Error('Studio niet bevestigd.');return response.json();},config.gameId);
  requireValue(privateCallStudioReady(studio,config),'call_probe_safe_verified_2d');
  const journalPath=config.workDirectory+'/call-probe.json';let journal;try{journal=await privateRead(journalPath);}catch(error){if(error.code!=='ENOENT')throw error;journal={version:1,gameId:config.gameId,generation:config.generation,fixtureMarker:config.fixtureMarker,initialDrawn:initial.drawn,initialEpoch:initial.epoch,calls:[],events:[]};}
  requireValue(journal.gameId===config.gameId&&journal.generation===config.generation&&journal.fixtureMarker===config.fixtureMarker&&journal.initialEpoch===initial.epoch&&JSON.stringify(journal.initialDrawn)===JSON.stringify(initial.drawn),'call_probe_changed_game');
  const record=async(type,data={})=>{journal.events.push({at:Date.now(),type,...data});await save(journalPath,journal);};
  const active=()=>{const entry=journal.calls.at(-1);requireValue(entry&&entry.callId===initial.call?.id,'call_probe_call_changed');return entry;};
  const hostAction=async(action,entry)=>host.evaluate(args=>window.vlampiePrivateCallProbe.hostAction(args),{action,expectedCallId:entry?.callId,profileId:entry?.profileId});
  const familyAction=async(action,entry)=>families[entry.index].evaluate(args=>window.vlampiePrivateCallProbe.familyAction(args),{action,expectedCallId:entry.callId});
  async function measure(seconds=5,{liveMutedCallId}={}){const samples={host:[],a:[],b:[],programme:[]},until=Date.now()+seconds*1000;try{while(Date.now()<until){const values=await Promise.all([host,...families].map(page=>page.evaluate(()=>window.vlampiePrivateCallProbe.sample())));for(let i=0;i<3;i++)samples[['host','a','b'][i]].push(values[i]);if(liveMutedCallId)requireValue(values[0].state?.call?.id===liveMutedCallId&&values[0].state.call.phase==='live'&&values[0].state.call.aiMuted===true&&values[0].state.holdId===liveMutedCallId,'call_probe_muted_transport_not_live');const observed=await privateRead(config.receiverMetricsFile);requireValue(observed.version===1&&observed.gameId===config.gameId&&observed.generation===config.generation&&observed.source==='external-livekit-receiver'&&observed.obsHardware===false&&Date.now()-observed.capturedAt<2000&&observed.capturedAt<=Date.now()+500&&observed.sample.at>=observed.capturedAt-1000&&observed.sample.role==='receiver','call_probe_actual_receiver_missing');samples.programme.push(observed.sample);await delay(300);}return samples;}catch(error){const failureCode=/^call_probe_[a-z_]{1,100}$/.test(error.safeCode||'')?error.safeCode:'call_probe_measurement_interrupted';await assertPrivateCallMeasurement(config,journal,{action,report:{samples,interrupted:true},failureCode});throw error;}}
  let report,measurementEvent;
  const measured=async value=>measurementEvent=await assertPrivateCallMeasurement(config,journal,{action,report:value});
  if(action==='inspect'){report={host:initial,families:await Promise.all(families.map(snapshot)),calls:journal.calls.map(c=>({index:c.index,callId:c.callId,stages:c.stages}))};}
  else if(action==='setup'){
   for(let i=0;i<2;i++){const page=families[i],section=page.locator('.fam-call-permission');await page.getByRole('button',{name:'Meedoen',exact:true}).click();await section.waitFor();const consent=section.getByRole('button',{name:'Mag gebeld worden inschakelen',exact:true});if(await consent.count()){await section.getByLabel(/mag vrijwillig worden gebeld/).check();await section.getByLabel(/Ik ben ouder of verzorger/).check();await consent.click();await poll(async()=>!(await consent.count()));await delay(2100);}
    await section.getByLabel(/Onze koptelefoon staat klaar/).check();await section.getByRole('button',{name:/Test microfoon & verbinding|Opnieuw controleren/}).click();await section.locator('.fam-mic-feedback').filter({hasText:'Microfoon en echte LiveKit-verbinding gecontroleerd.'}).waitFor({timeout:30000});await section.getByRole('button',{name:'Geluidscontrole opslaan',exact:true}).click();await delay(2100);const state=await snapshot(page);const entry=state.profiles.find(p=>p.profileId===config.families[i].profileId);requireValue(entry?.callConsentEnabled&&entry.micChecked&&entry.connectionChecked&&entry.headphones,'call_probe_real_preflight_not_saved');await page.getByRole('button',{name:'Kijken',exact:true}).click();const audio=page.getByRole('button',{name:'Geluid aanzetten',exact:true});if(await audio.count())await audio.click();}
   report={fictitiousFamilies:2,actualMicrophonePreflight:true,actualLiveKitPreflight:true,syntheticAdultTones:true};
  }else if(action==='baseline'){requireValue(!initial.holdId&&(!initial.call||initial.call.phase==='completed'),'call_probe_existing_call');const samples=await measure();report={programme:privateCallAudioVerdict(samples.programme,{absent:[997,1433,1877],requireVideo:true}),a:privateCallAudioVerdict(samples.a,{requireVideo:true}),b:privateCallAudioVerdict(samples.b,{requireVideo:true}),samples};await measured(report);}
  else if(action.startsWith('prepare-')){const index=action==='prepare-a'?0:1;requireValue(journal.calls.length===index&&(!initial.call||initial.call.phase==='completed'),'call_probe_one_attempt_per_family');const entry={index,profileId:config.families[index].profileId,stages:{}};await hostAction('prepare',entry);const state=await snapshot(host);requireValue(state.call?.phase==='preparing'&&state.call.profileId===entry.profileId&&state.call.privateProgramme&&state.holdId===state.call.id,'call_probe_prepare_not_bound');entry.callId=state.call.id;entry.stages.preparedAt=Date.now();journal.calls.push(entry);report={callId:entry.callId,index,holdConfirmed:true};}
  else{const entry=active(),tone=config.families[entry.index].tone,other=config.families[1-entry.index].tone;
   if(action==='ring'){await hostAction('ring',entry);report={callId:entry.callId,phase:(await snapshot(host)).call?.phase};}
   else if(action==='answer'){const before=await snapshot(families[entry.index]);requireValue(before.programme?.playing&&before.programme.audioPlaying&&before.programme.decodedFrames>0,'call_probe_checkpoint_not_received');await familyAction('answer',entry);await poll(async()=>{const state=await snapshot(families[entry.index]);return state.media.connected&&state.media.target==='backstage'&&state.media.micPublished?state:null;});report={callId:entry.callId,realMicrophone:true,programmeStopped:true};}
   else if(action==='private'){await hostAction('private',entry);await poll(async()=>{const state=await snapshot(host);return state.media.connected&&state.media.target==='backstage'&&state.media.remoteCount>0?state:null;});const samples=await measure();report={host:privateCallAudioVerdict(samples.host,{present:[tone],absent:[other]}),family:privateCallAudioVerdict(samples[entry.index?'b':'a'],{present:[997],absent:[tone,other]}),programme:privateCallAudioVerdict(samples.programme,{absent:[997,1433,1877],requireVideo:true}),samples};await measured(report);entry.stages.privateMeasuredAt=Date.now();}
   else if(action==='stage'){requireValue(entry.stages.privateMeasuredAt,'call_probe_measure_private_first');await hostAction('backstage-check',entry);await hostAction('stage',entry);report={callId:entry.callId,phase:(await snapshot(host)).call?.phase};}
   else if(action==='agree'){await familyAction('agree',entry);report={callId:entry.callId,explicitSyntheticFamilyAgreement:true};}
   else if(action==='live'){requireValue(entry.stages.privateMeasuredAt,'call_probe_measure_private_first');await hostAction('live',entry);await poll(async()=>{const s=await snapshot(families[entry.index]);requireValue(s.call?.phase!=='returning','call_probe_prepared_audio_failed');return s.media.connected&&s.media.target==='live'&&s.media.audioReady?s:null;},{seconds:25,code:'call_probe_live_not_ready'});const samples=await measure(8);report={programme:privateCallAudioVerdict(samples.programme,{present:[tone],absent:[997,other],requireVideo:true}),family:privateCallAudioVerdict(samples[entry.index?'b':'a'],{absent:[997,tone,other]}),samples,preparedSpeechIntelligibility:'requires-recording-review'};await measured(report);entry.stages.liveMeasuredAt=Date.now();}
   else if(action==='live-muted'){
    requireValue(entry.index===0&&entry.stages.privateMeasuredAt&&!entry.stages.liveMutedAttemptedAt,'call_probe_one_muted_attempt_for_a');entry.stages.liveMutedAttemptedAt=Date.now();await record('live-muted-attempt',{callId:entry.callId,preparedSpeech:'open-not-tested',normalActions:['go-live','ai-mute']});
    await hostAction('live-muted',entry);await poll(async()=>{const s=await snapshot(families[entry.index]);requireValue(s.call?.phase!=='returning','call_probe_prepared_audio_failed');return s.media.connected&&s.media.target==='live'&&s.media.audioReady?s:null;},{seconds:25,code:'call_probe_live_not_ready'});
    const samples=await measure(8,{liveMutedCallId:entry.callId});report={programme:privateCallAudioVerdict(samples.programme,{present:[tone],absent:[997,other],requireVideo:true}),family:privateCallAudioVerdict(samples[entry.index?'b':'a'],{absent:[997,tone,other]}),samples,presenterMuted:true,preparedSpeech:'open-not-tested',magicChoice:'open-not-tested',method:'one-normal-go-live-then-ai-mute',minimumLiveSeconds:8};await measured(report);entry.stages.liveMutedMeasuredAt=Date.now();
   }
   else if(action==='choice'){requireValue(entry.stages.liveMeasuredAt,'call_probe_measure_live_first');await poll(async()=>{const s=await snapshot(families[entry.index]);return s.call?.magicReadyAt;},{seconds:35,code:'call_probe_prepared_speech_missing'});await familyAction('choice',entry);report={callId:entry.callId,choice:'stars',source:'normal-family-controller'};}
   else if(action==='thank'){await hostAction('thank',entry);await poll(async()=>{const s=await snapshot(host);return s.call?.phase==='returning'&&s.call.resourcesClosed?s:null;},{seconds:35,code:'call_probe_prepared_outro_missing'});report={callId:entry.callId,preparedOutroAndResourcesClosed:true};}
   else if(['finish','cancel'].includes(action)){await hostAction(action,entry);report={callId:entry.callId,safeClosure:true,preparedOutroTested:false};}
   else if(action==='return'){
    await poll(async()=>{const s=await snapshot(host);return s.call?.phase==='returning'&&s.call.resourcesClosed?s:null;});await familyAction('return',entry);
    await poll(async()=>{const s=await snapshot(families[entry.index]),p=s.programme;return p?.playing&&p.audioPlaying&&p.roomConnected&&p.lastDecodedFrameAt>=s.call.endedAt?s:null;},{seconds:20,code:'call_probe_return_not_playing'});
    // The existing neutral three-chime programme test may play only after the
    // call sources have actually closed. The live programme gain and output
    // ACK remain authoritative; measurement starts before its real playback.
    const sound=hostAction('test-sound',entry).then(value=>({value}),error=>({error})),samples=await measure(),test=await sound;
    const ack=test.value?.programmeTest,played=!test.error&&ack?.status==='played'&&UUID.test(ack.id||'')&&Number.isSafeInteger(ack.at)&&ack.at>Date.now()-10000;
    report={family:privateCallAudioVerdict(samples[entry.index?'b':'a'],{absent:[997,1433,1877],requireVideo:true,requireEnergy:true}),programme:privateCallAudioVerdict(samples.programme,{absent:[997,1433,1877],requireVideo:true,requireEnergy:true}),neutralProgrammeTest:ack||null,normalShowConfirmedBySyntheticFamily:false,samples};
    if(!played)await assertPrivateCallMeasurement(config,journal,{action,report,failureCode:'call_probe_neutral_programme_not_played'});
    await measured(report);await familyAction('confirm-return',entry);report.normalShowConfirmedBySyntheticFamily=true;requireValue((await snapshot(host)).holdId===entry.callId,'call_probe_hold_released_early');entry.stages.returnMeasuredAt=Date.now();
   }
   else if(action==='confirm-return'){requireValue(entry.stages.returnMeasuredAt,'call_probe_measure_return_first');await hostAction('confirm-return',entry);requireValue((await snapshot(host)).holdId===entry.callId,'call_probe_hold_released_early');report={callId:entry.callId,phase:'returned',holdPreserved:true};}
   else if(action==='release-hold'){requireValue(entry.stages.returnMeasuredAt&&privateCallPauseSafe(initial,config,{release:true}),'call_probe_measure_return_first');await hostAction('release-hold',entry);const state=await snapshot(host);requireValue(state.paused&&!state.holdId&&state.call.phase==='completed'&&JSON.stringify(state.drawn)===JSON.stringify(journal.initialDrawn),'call_probe_unsafe_resume');report={callId:entry.callId,completed:true,explicitResumeOnly:true,drawnUnchanged:true,manualPausePreserved:true};entry.stages.completedAt=Date.now();}
  }
  const after=await snapshot(host);requireValue(after.paused&&JSON.stringify(after.drawn)===JSON.stringify(journal.initialDrawn),'call_probe_game_changed');if(measurementEvent){measurementEvent.status='completed';measurementEvent.actionCompleted=true;measurementEvent.completedAt=Date.now();await save(journalPath,journal,{durable:true});}else await record(action,{report});return {version:1,gameId:config.gameId,generation:config.generation,action,passed:true,report,actualStagingMedia:['baseline','private','live','live-muted','return'].includes(action),physicalOBS:false,physicalCast:false,noOpenAI:true,credentialsPrinted:false};
 }finally{for(const browser of familyBrowsers)await browser.close().catch(()=>{});await hostBrowser.close().catch(()=>{});await (await import('node:fs/promises')).rmdir(lock).catch(()=>{});}
}
export async function privateCallProbeMain(argv,{signal}={}){requireValue(argv.length===2,'call_probe_usage');const config=await privateRead(resolve(argv[1]));if(argv[0]==='clients')return keepPrivateCallClients(config,{signal});if(argv[0]==='observe')return observePrivateCallProgramme(config,{signal});const result=argv[0]==='viewer-token'?await mintPrivateCallViewer(config):await runPrivateCallAction(config,argv[0]);process.stdout.write(JSON.stringify(result)+'\n');return result;}
