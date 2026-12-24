import {preview as rehearsalServices} from './studio-environment.js';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Radio,Copy,RefreshCw,Cast} from 'lucide-react';
import {Button} from './components.jsx';
import {programBroadcastRequest} from './program-broadcast-api.js';
import './program-broadcast.css';
import {studio3DBinding} from './studio-3d-client.js';

const phase={waiting:'Wachten op OBS',live:'Programma ontvangt beeld en geluid',ended:'Uitzending gestopt',reconnecting:'Uitzendbron wordt hersteld'};

/** Optional per-show route. It never starts/resumes drawing or alters a rundown. */
export default function ProgramBroadcastSettings({s,engine,studio,privateRehearsal=null,canControl=true}){
 const [open,setOpen]=useState(false),[status,setStatus]=useState(null),[credentials,setCredentials]=useState(null),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const generation=useRef(0),statusRevision=useRef(0),statusRequest=useRef(0),requestIds=useRef(new Map()),pending=useRef(false),id=s.game.id,privateMode=privateRehearsal?.version===1&&privateRehearsal.gameId===id,eligible=s.game.brandId==='milo'||privateMode;
 useEffect(()=>{generation.current++;statusRevision.current++;requestIds.current.clear();setStatus(null);setCredentials(null);pending.current=false;setBusy('');setError('');setNotice('');return()=>{generation.current++;};},[id]);
 const refreshStatus=useCallback(async({signal}={})=>{
  if(pending.current)return;
  const current=generation.current,revision=statusRevision.current,request=++statusRequest.current;
  try{const data=await programBroadcastRequest(id,'status',{signal});if(!signal?.aborted&&current===generation.current&&revision===statusRevision.current&&request===statusRequest.current&&!pending.current)setStatus(data);}
  catch(cause){if(!signal?.aborted&&current===generation.current&&revision===statusRevision.current&&request===statusRequest.current&&!pending.current)setError(cause.message);}
 },[id]);
 useEffect(()=>{
  if(!open||(s.demo&&!rehearsalServices)||!eligible)return;
  const abort=new AbortController();let refreshing=false;
  const refresh=async()=>{if(refreshing)return;refreshing=true;try{await refreshStatus({signal:abort.signal});}finally{refreshing=false;}};
  void refresh();const timer=setInterval(()=>void refresh(),6000);return()=>{abort.abort();clearInterval(timer);};
 },[open,(s.demo&&!rehearsalServices),eligible,refreshStatus]);
 if(!eligible||(s.demo&&!rehearsalServices))return null;
 const run=async(action)=>{
  if(pending.current||privateMode&&!canControl)return;
  if(action==='stop'&&!globalThis.confirm('De rechtstreekse uitzending en tv-feed stoppen? De show en trekking worden hiermee niet gestopt.'))return;
  const current=generation.current;statusRevision.current++;pending.current=true;setBusy(action);setError('');setNotice('');
  if(!requestIds.current.has(action))requestIds.current.set(action,crypto.randomUUID());
  try{
   const data=await programBroadcastRequest(id,'control',{body:privateMode?studio3DBinding(studio,engine,action,{},requestIds.current.get(action)):{action,requestId:requestIds.current.get(action)}});if(current!==generation.current)return;
   requestIds.current.delete(action);setStatus(data.status||data);
   if(action==='prepare'&&data.whip)setCredentials({whip:data.whip,encoder:data.encoder});
   if(action==='stop')setCredentials(null);
   setNotice(action==='prepare'?(rehearsalServices?'Voorbeeld van de uitzendroute staat klaar.':'Eigen uitzendroute staat klaar. Verbind OBS met de gegevens hieronder.'):action==='start-hls'?(rehearsalServices?'De gesimuleerde tv-feed is gestart.':'Tv-feed is aangevraagd. Cast en AirPlay worden beschikbaar zodra de liveplaylist is bevestigd.'):action==='stop-hls'?data.status?.hls?.encoderActive===true||data.status?.hls?.encoderStopping===true?'Stoppen van de tv-feed is aangevraagd. Wacht op de bevestiging en start daarna bewust opnieuw.':'Tv-feed gestopt. Je kunt de tv-feed opnieuw starten. Rechtstreekse WebRTC-kijkers blijven verbonden.':'Eigen uitzending gestopt. De spelstand blijft bewaard.');
  }catch(cause){if(current===generation.current)setError(cause.message);}
  finally{if(current===generation.current){pending.current=false;setBusy('');}}
 };
 const copy=async value=>{try{await navigator.clipboard.writeText(value);setNotice('Gekopieerd. Plaats dit alleen in je eigen OBS-uitvoer.');}catch{setError('Kopiëren lukte niet. Selecteer het veld en kopieer het handmatig.');}};
 const hls=status?.hls,recoverHls=hls?.recoveryAction==='stop-hls-then-start-hls',hlsStopping=hls?.encoderStopping===true,showStopHls=hls?.available===true||hls?.encoderActive===true||recoverHls,hlsStartBlocked=hls?.available===true||hls?.encoderActive===true||hlsStopping||recoverHls||['changed','unknown','stopping','conflict','unverified'].includes(hls?.trackBinding);
 const configured=status?.providerConfigured===true,terminal=s.game.status==='finished'||privateMode&&(!canControl||privateRehearsal.expiresAt<=Date.now());
 return <details className="mf-program-broadcast-settings" open={open} onToggle={event=>setOpen(event.currentTarget.open)}><summary><Radio size={16}/> {privateMode?'Besloten uitzendproef · rechtstreeks & tv':'Rechtstreeks uitzenden & tv'}</summary>{privateMode&&<p role="status">Alleen de fictieve gezinnen van deze repetitie hebben kijkrechten. Toegang vervalt {new Date(privateRehearsal.expiresAt).toLocaleString('nl-NL')}. Publicatie verandert geen spelstand. Een technische WHIP-proef bevestigt geen fysieke OBS-, Chromecast- of AirPlay-test.</p>}
  <p>{rehearsalServices?'Simulatie van OBS en tv. De voorbeeldgegevens maken geen externe verbinding.':'OBS levert één programmabeeld en één audiomix aan de eigen uitzendserver.'} Gezinnen kijken op de showpagina. Privégesprekken en fluisteraudio horen uitsluitend in de aparte belverbinding.</p>
  {status?<div className="mf-program-status" role="status"><p><strong>{status.enabled?phase[status.state]||'Uitzendroute geselecteerd':configured?'Eigen uitzendserver ingesteld':'Eigen uitzendserver nog niet ingesteld'}</strong></p>{status.enabled&&<p>WebRTC: {status.state==='live'?'programmabeeld ontvangen':'wachten op programmabeeld'} · Tv-feed: {hls?.available?'beschikbaar voor Cast en AirPlay':recoverHls?'herstel nodig':hlsStopping?'wordt gestopt':'nog niet beschikbaar'}</p>}{hls?.message&&<p role="status">{hls.message}</p>}{recoverHls&&<p role="status">Stop eerst de oude tv-feed. Wacht op de bevestiging en kies daarna ‘Start tv-feed’. Deze handeling stopt alleen de tv-feed.</p>}{hlsStopping&&<p role="status">De tv-feed wordt gestopt. Wacht op de bevestiging; daarna kun je bewust opnieuw starten.</p>}{!configured&&<p>Laat de serverbeheerder de eigen LiveKit-, Ingress- en tv-feedconfiguratie voor deze omgeving aansluiten. Dit vraagt geen nieuw streamingabonnement.</p>}</div>:<p role="status">Uitzendinstellingen ophalen…</p>}
  <div className="mf-obs-actions"><Button icon={Radio} disabled={!configured||!!busy||terminal} onClick={()=>void run('prepare')}>{busy==='prepare'?'OBS-uitvoer voorbereiden…':status?.enabled?'OBS-gegevens ophalen':'Eigen uitzending voorbereiden'}</Button><Button icon={Cast} disabled={!configured||!!busy||terminal||status?.state!=='live'||hlsStartBlocked} onClick={()=>void run('start-hls')}>{busy==='start-hls'?'Tv-feed starten…':'Start tv-feed'}</Button>{showStopHls&&<Button disabled={!!busy||terminal||hlsStopping} onClick={()=>void run('stop-hls')}>Stop tv-feed</Button>}{status?.enabled&&status?.state!=='ended'&&<Button disabled={!!busy||terminal} onClick={()=>void run('stop')}>Stop eigen uitzending</Button>}<Button icon={RefreshCw} disabled={!!busy} onClick={()=>void refreshStatus()}>Status vernieuwen</Button></div>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {credentials&&<section className="mf-program-credentials" aria-label="Beschermde OBS-uitvoer"><strong>OBS → Instellingen → Stream → WHIP</strong><p>{rehearsalServices?'Voorbeeldgegevens. Hiermee kun je geen uitzending starten.':'Deze gegevens geven publicatierechten op alleen deze show. Deel ze niet met kijkers. Ze worden niet in de browseropslag bewaard.'}</p><label>WHIP-server<input readOnly value={credentials.whip.url} autoComplete="off" spellCheck={false}/></label><Button icon={Copy} onClick={()=>void copy(credentials.whip.url)}>Kopieer WHIP-server</Button><label>WHIP-bearertoken<input type="password" readOnly value={credentials.whip.bearerToken} autoComplete="off" spellCheck={false}/></label><Button icon={Copy} onClick={()=>void copy(credentials.whip.bearerToken)}>Kopieer bearertoken</Button><p>Profiel: {credentials.encoder?.width} × {credentials.encoder?.height} · {credentials.encoder?.fps} fps · H.264/Opus · video {Math.round((credentials.encoder?.videoBitrate||0)/1000)} kbit/s · audio {Math.round((credentials.encoder?.audioBitrate||0)/1000)} kbit/s · keyframe elke {credentials.encoder?.keyframeSeconds} seconden. Er is één kwaliteitsprofiel; geen onbewezen lagere laag.</p><Button onClick={()=>setCredentials(null)}>Gegevens verbergen</Button></section>}
  <details><summary>Bron, geluid en doorgaan bij gesloten regie</summary><p>Houd OBS en het uitzendvenster dat OBS opneemt geopend. De verbinding OBS → eigen uitzendserver blijft bestaan als alleen de regietab sluit. Het bestaande uitzendvenster kan voor nieuwe showcues wel afhankelijk blijven van de regie; controleer de herstelstatus vóór hervatten. De server houdt de spelstand en blokkades vast.</p><p>Zend alleen de Program-mix uit. Algemene desktopaudio, privéregie en backstage horen niet in de OBS-mixer. Live zetten van een beller blijft een aparte bewuste regieactie.</p><p>Start de tv-feed nadat OBS echt beeld en geluid publiceert. Controleer daarna op een fysieke tv het livepunt, leesbare cijfers, geluid en de vertraging. Een groene verbinding is geen bewijs van afspelen op tv.</p></details>
 </details>;
}
