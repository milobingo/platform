import React,{useEffect,useRef,useState} from 'react';
import {Film,MonitorPlay,Play,Square,Upload} from 'lucide-react';
import {send} from '../momenten/store.js';
import {snapshot} from '../momenten/live.js';

const introCue=intentId=>'preshow-intro:'+intentId;
export default function PreShowIntro({s,engine,moment,readOnly,onBusy}){
 const gameId=s.game.id,[media,setMedia]=useState(null),[assetId,setAsset]=useState(''),[file,setFile]=useState(null),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const active=useRef(false),epoch=useRef(0),working=useRef(false),requests=useRef(new Map()),controllers=useRef(new Set()),mediaRef=useRef(null),latest=useRef({moment,readOnly});
 latest.current={moment,readOnly};
 const intent=moment.preShow?.intro,intentId=intent?.intentId;
 const receive=data=>{
  if(data?.version!==1||data.gameId!==gameId||!Number.isSafeInteger(data.revision)||!Array.isArray(data.assets)||!Array.isArray(data.queue))throw Error('De introbestanden horen niet bij deze show.');
  if(mediaRef.current&&Number(data.revision)<Number(mediaRef.current.revision))return;
  if(engine.acceptProgramMediaView?.(data)===false)return;
  mediaRef.current=data;setMedia(data);
 };
 const transport=async(path,{body,method='GET',headers={},signal}={})=>{
  const controller=new AbortController();controllers.current.add(controller);
  try{
   const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(method==='PUT'?30000:12000),...(signal?[signal]:[])]),headers,body});let data;try{data=await response.json();}catch{throw Error('De introserver gaf geen bruikbaar antwoord. Vernieuw de actuele show.');}
   if(!response.ok)throw Object.assign(Error(data.error?.message||'De intro-actie is niet bevestigd.'),{code:data.error?.code,status:response.status});return data;
  }finally{controllers.current.delete(controller);}
 };
 const base='/api/vlampie-v5/media?game='+encodeURIComponent(gameId);
 const read=async signal=>{const generation=epoch.current,data=await transport(base,{signal});if(active.current&&generation===epoch.current)receive(data);return data;};
 useEffect(()=>{
  active.current=true;epoch.current++;working.current=false;mediaRef.current=null;setMedia(null);setAsset('');setFile(null);setError('');setNotice('');requests.current.clear();
  return()=>{active.current=false;epoch.current++;for(const controller of controllers.current)controller.abort();controllers.current.clear();onBusy?.(false);};
 },[gameId]);
 useEffect(()=>{
  if(!moment.preShow?.active)return;
  const controller=new AbortController();let pending=false;
  const poll=async()=>{if(pending||controller.signal.aborted)return;pending=true;try{await read(controller.signal);}catch(cause){if(!controller.signal.aborted&&active.current)setError(cause.message);}finally{pending=false;}};
  void poll();const timer=setInterval(poll,1500);return()=>{controller.abort();clearInterval(timer);};
 },[gameId,moment.preShow?.active]);
 const run=async(label,operation)=>{
  if(working.current||latest.current.readOnly||!active.current)return;
  working.current=true;setBusy(label);onBusy?.(true);setError('');setNotice('');const generation=epoch.current;
  const current=()=>{if(!active.current||generation!==epoch.current||engine.disposed||engine.game&&engine.game.id!==gameId||latest.current.readOnly)throw Error('De gekozen voorfase is gewijzigd. Controleer de huidige show.');};
  try{current();await operation(current);current();await read();}
  catch(cause){if(active.current&&generation===epoch.current&&cause.name!=='AbortError')setError(cause.message||'De intro is niet bevestigd. Controleer het uitzendvenster.');}
  finally{if(active.current&&generation===epoch.current){working.current=false;setBusy('');onBusy?.(false);}}
 };
 const idFor=key=>{if(!requests.current.has(key))requests.current.set(key,crypto.randomUUID());return requests.current.get(key);};
 const binding=()=>{
  const generation=engine.bridge?.generation;
  if(!Number.isSafeInteger(generation)||generation<1)throw Error('Verbind eerst de regie met het bestaande uitzendvenster.');
  return {clientId:engine.clientId,instanceId:engine.bridge.id,generation,regieId:engine.clientId};
 };
 const control=async(current,{program=false}={})=>{
  current();await engine.post('heartbeat');current();await engine.bridge.connect();current();
  if(program){await engine.bridge.route(true,{isCurrent:()=>active.current&&!engine.disposed&&(!engine.game||engine.game.id===gameId)});current();engine.outputRouting=engine.bridge.routing;engine.emit?.();}
  return binding();
 };
 const ensureIntent=async(current,{fresh=false}={})=>{
  current();let value=snapshot(gameId)?.preShow||latest.current.moment.preShow;
  if(fresh||value?.mode!=='intro'||!value.intro||['ended','failed'].includes(value.intro.status)){
   const data=await send(gameId,{type:'preshow',command:'intro',expectedRevision:value.revision});current();value=data?.moment?.preShow||snapshot(gameId)?.preShow;
  }
  if(value?.mode!=='intro'||!value.intro?.intentId)throw Error('De server heeft geen actuele intro bevestigd.');
  return value.intro.intentId;
 };
 const request=async(action,fields,current,expectedIntentId)=>{
  current();const state=snapshot(gameId)?.preShow||latest.current.moment.preShow;
  if(expectedIntentId&&(state?.mode!=='intro'||state.intro?.intentId!==expectedIntentId))throw Error('Een ander venster heeft de intro gewijzigd. Laad de actuele voorfase.');
  const value={...binding(),action,...fields},key=JSON.stringify(value),data=await transport(base,{method:'POST',headers:{'Content-Type':'application/json','X-Vlampie-V5':'1'},body:JSON.stringify({...value,requestId:idFor(key)})});
  current();receive(data);requests.current.delete(key);return data;
 };
 const upload=event=>{
  event.preventDefault();if(!file)return;
  void run('Introfilm opslaan',async current=>{
   const mime=file.type||(/\.mp4$/i.test(file.name)?'video/mp4':/\.webm$/i.test(file.name)?'video/webm':'');
   if(!['video/mp4','video/webm'].includes(mime)||file.size>25165824||file.size<24)throw Error('Kies een MP4- of WebM-introfilm van maximaal 24 MiB.');
   await ensureIntent(current);await control(current);current();const value={...binding(),action:'upload'},key=JSON.stringify([value,file.name,file.size,file.lastModified]);
   const bytes=await file.arrayBuffer();current();
   const data=await transport('/api/vlampie-v5/media/assets?game='+encodeURIComponent(gameId),{method:'PUT',headers:{'Content-Type':mime,'X-Vlampie-V5':'1','X-Vlampie-V5-Control':JSON.stringify({...value,requestId:idFor(key)}),'X-Vlampie-Media-Name':encodeURIComponent(file.name)},body:bytes});
   current();receive(data);requests.current.delete(key);setAsset(data.result?.assetId||'');setFile(null);setNotice('Introfilm opgeslagen. Laden en afspelen vragen elk een aparte actie.');
  });
 };
 const prepare=()=>run('Intro laden',async current=>{
  if(!assetId)throw Error('Kies eerst een opgeslagen introfilm.');
  const currentIntent=await ensureIntent(current,{fresh:needsRestart}),cueId=introCue(currentIntent);await control(current,{program:true});
  await request('queue',{cueId,assetId,target:'program'},current,currentIntent);await request('prepare',{cueId},current,currentIntent);setNotice('Laden aangevraagd. Wacht op de echte browserbevestiging van het uitzendvenster.');
 });
 const take=()=>run('Intro starten',async current=>{
  const currentIntent=(snapshot(gameId)?.preShow||latest.current.moment.preShow)?.intro?.intentId;
  if(!entry||!currentIntent||entry.cueId!==introCue(currentIntent)||entry.preparation?.status!=='ready')throw Error('Wacht tot de huidige introfilm werkelijk is ingeladen.');
  await control(current,{program:true});await request('take',{cueId:entry.cueId,preparationId:entry.preparation.id},current,currentIntent);setNotice('Afspelen aangevraagd. De status volgt de echte events van het uitzendvenster.');
 });
 const stop=()=>run('Intro stoppen',async current=>{if(!entry)return;await control(current);await request('abort',{cueId:entry.cueId},current,intentId);setNotice('Stop bevestigd. Een gestopte intro begint nooit vanzelf opnieuw.');});
 const openOutput=()=>{
  if(readOnly||working.current)return;
  window.open('/uitzending?show='+encodeURIComponent(gameId),'mf-output','popup,width=1280,height=720');
  void run('Uitzendvenster verbinden',async current=>{await engine.flushPreparation?.();current();await control(current);setNotice('Activeer beeld en geluid in het uitzendvenster. Controleer de bestaande OBS-audiomix.');});
 };
 const videos=(media?.assets||[]).filter(asset=>asset.kind==='video'),entry=(media?.queue||[]).find(cue=>cue.cueId===introCue(intentId));
 const terminal=entry&&['ended','skipped','aborted'].includes(entry.status),playing=intent?.status==='playing'||entry?.status==='playing';
 const needsRestart=['paused','ended','failed'].includes(intent?.status)||['paused','ended','skipped','aborted'].includes(entry?.status)||entry?.preparation?.status==='stale';
 const disabled=readOnly||!!busy;
 return <div className="pre-show-intro">
  <h3><Film size={17}/>INTROFILM</h3>
  <p>Alleen het bestaande uitzendvenster speelt de film met de bestaande programmamix. Er is hier geen tweede speler.</p>
  {error&&<p className="pre-show-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  <form onSubmit={upload}><label>Introfilm uploaden<input type="file" accept="video/mp4,video/webm,.mp4,.webm" disabled={disabled} onChange={event=>{setFile(event.target.files?.[0]||null);event.target.value='';}}/></label><button type="submit" disabled={disabled||!file}><Upload size={15}/>{busy==='Introfilm opslaan'?'Opslaan…':'Introfilm opslaan'}</button>{file&&<small>{file.name} · {Math.ceil(file.size/1024)} KiB</small>}</form>
  <label>Opgeslagen introfilm<select value={assetId} disabled={disabled||playing} onChange={event=>setAsset(event.target.value)}><option value="">Kies een introfilm</option>{videos.map(asset=><option key={asset.id} value={asset.id}>{asset.name}</option>)}</select></label>
  <div className="pre-show-buttons">
   <button type="button" disabled={disabled} onClick={openOutput}><MonitorPlay size={16}/>Uitzendvenster openen</button>
   <button type="button" disabled={disabled||!assetId||playing} onClick={prepare}>{needsRestart?'Intro opnieuw voorbereiden':'Intro laden'}</button>
   <button type="button" disabled={disabled||terminal||needsRestart||entry?.preparation?.status!=='ready'||playing||moment.preShow?.mode!=='intro'} onClick={take}><Play size={16}/>Speel introfilm</button>
   <button type="button" disabled={disabled||!entry||terminal} onClick={stop}><Square size={15}/>Stop intro</button>
  </div>
  <p className="pre-show-state" role="status">{playing?'Intro speelt · bevestigd door het uitzendvenster.':intent?.status==='ended'?'Intro afgelopen · bevestigd door het uitzendvenster.':intent?.status==='failed'||entry?.status==='aborted'?'Intro gestopt of mislukt. Controleer de uitvoer voordat je opnieuw laadt.':intent?.status==='paused'?'Intro gepauzeerd. Kies Intro opnieuw voorbereiden voor een bewuste herstart.':entry?.preparation?.status==='ready'?'Intro ingeladen. Kies bewust Speel introfilm.':entry?.preparation?.status==='requested'?'Intro wordt ingeladen in het uitzendvenster.':entry?.preparation?.status==='failed'?'De intro kon niet worden ingeladen. Controleer het bestand en het uitzendvenster.':'Geen afgespeelde intro bevestigd.'}</p>
  <small>MP4 of WebM · maximaal 24 MiB en 30 minuten. Een browserbevestiging bewijst geen hoorbaar beeld op de tv.</small>
 </div>;
}
