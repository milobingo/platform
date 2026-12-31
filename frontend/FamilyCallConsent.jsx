import React,{useEffect,useRef,useState} from 'react';
import {Check,ChevronLeft,Phone,ShieldCheck,Users} from 'lucide-react';
import {birthAge} from '../server/player-identity.js';
import {activeConsentProfile,callConsentDecision} from '../public/family-call-consent.js';
import {playerApi} from './player-api.js';
import './family-call-consent.css';

const isChild=profile=>{const age=profile.dateOfBirth?birthAge(profile.dateOfBirth):profile.age;return !Number.isInteger(age)||age<18||age>120;};
export default function FamilyCallConsent({Dialog,game,profiles,accountId,blocked,onApply,onRefresh,onNotice,onWarning}){
 const people=profiles.filter(activeConsentProfile),entries=game.production?.participation||[];
 const pending=people.filter(profile=>callConsentDecision(entries.find(entry=>entry.profileId===profile.id))===null);
 const scope=accountId+':'+game.id+':'+pending.map(profile=>profile.id).sort().join('|');
 const [dismissed,setDismissed]=useState(''),[mode,setMode]=useState(''),[selection,setSelection]=useState(()=>people.filter(profile=>callConsentDecision(entries.find(entry=>entry.profileId===profile.id))==='yes').map(profile=>profile.id)),[parentConsent,setParentConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const active=useRef(true),operation=useRef(false),intent=useRef(null),controller=useRef(null);
 useEffect(()=>{active.current=true;return()=>{active.current=false;controller.current?.abort();};},[]);
 const close=()=>{controller.current?.abort();setDismissed(scope);};
 const selected=mode==='all'?people.map(profile=>profile.id):selection;
 const needsParent=people.some(profile=>selected.includes(profile.id)&&isChild(profile));
 async function save(choice,chosen){
  if(operation.current||!active.current)return;
  operation.current=true;setBusy(true);setError('');
  const body={choice,profileIds:people.map(profile=>profile.id).sort(),selectedProfileIds:[...chosen].sort(),parentConsent,expectedRevision:game.production?.callConsentRevision||0};
  const identity=JSON.stringify(body);if(intent.current?.identity!==identity)intent.current={identity,body:{...body,requestId:crypto.randomUUID()}};
  controller.current=new AbortController();
  try{
   const response=await playerApi('/games/'+game.id+'/call-consent',{method:'POST',body:intent.current.body,signal:controller.current.signal});
   if(!active.current||controller.current.signal.aborted)return;
   if(response.game?.production?.callConsentRevision!==body.expectedRevision+1)throw Object.assign(Error('De beltoestemming is op een ander apparaat gewijzigd. Bekijk de actuele keuze en bevestig opnieuw.'),{status:409});
   if(response.game?.id!==game.id||response.consent?.revision!==body.expectedRevision+1||response.consent?.choice!==choice||JSON.stringify(response.consent.selectedProfileIds)!==JSON.stringify(body.selectedProfileIds))throw Error('De server heeft deze keuze nog niet bevestigd. Probeer dezelfde keuze opnieuw.');
   onApply(response);if(response.callCleanup?.pending)onWarning(response.callCleanup.message||'De beltoestemming is ingetrokken. De regie controleert de afsluiting; de trekking blijft geblokkeerd.');else onNotice(choice==='none'?'Jullie keuze is opgeslagen: geen beltoestemming.':'Beltoestemming opgeslagen voor '+chosen.length+' '+(chosen.length===1?'speler.':'spelers.'));
   setDismissed(scope);
  }catch(error){if(active.current&&error.name!=='AbortError'){setError(error.message||'Je keuze is nog niet bevestigd. Probeer opnieuw.');if(error.status===409)await onRefresh().catch(()=>{});}}
  finally{operation.current=false;if(active.current)setBusy(false);}
 }
 if(blocked||!game.production?.calls?.enabled||game.production.callConsentPromptVersion!==1||!['draft','running'].includes(game.status)||!pending.length||dismissed===scope)return null;
 return <Dialog title="Mag Vlampie jullie bellen?" onClose={close}>
  <div className="vcc-prompt" aria-busy={busy}>
   <span className="vcc-symbol"><Phone size={29}/></span>
   <p className="vcc-question">Vlampie wil spelers graag bellen als ze bingo hebben of voor een leuk gesprekje, mag hij jou/jullie bellen via deze pagina?</p>
   {!mode?<div className="vcc-choices">
    <button type="button" className="fam-button primary" disabled={busy} onClick={()=>people.some(isChild)?setMode('all'):save('all',people.map(profile=>profile.id))}><Check size={19}/>Ja voor alle spelers</button>
    <button type="button" className="fam-button secondary" disabled={busy} onClick={()=>setMode('selection')}><Users size={19}/>Selectie van spelers</button>
    <button type="button" className="fam-button secondary" disabled={busy} onClick={()=>save('none',[])}>Nee</button>
   </div>:<div className="vcc-selection">
    <h3>{mode==='all'?'Toestemming voor alle spelers':'Wie mag Vlampie bellen?'}</h3>
    <ul className="vcc-players">{people.map(profile=><li key={profile.id}>{mode==='selection'?<label><input type="checkbox" checked={selection.includes(profile.id)} disabled={busy} onChange={event=>setSelection(old=>event.target.checked?[...old,profile.id]:old.filter(id=>id!==profile.id))}/><span>{profile.name}</span></label>:<span><Check size={17}/>{profile.name}</span>}</li>)}</ul>
    {needsParent&&<label className="vcc-parent"><input type="checkbox" checked={parentConsent} disabled={busy} onChange={event=>setParentConsent(event.target.checked)}/><span>Ik geef als ouder of verzorger toestemming voor de geselecteerde kinderen en blijf tijdens het gesprek aanwezig.</span></label>}
    <button type="button" className="fam-button primary" disabled={busy||!selected.length||needsParent&&!parentConsent} onClick={()=>save(mode,selected)}><Check size={18}/>{busy?'Keuze opslaan…':'Toestemming opslaan'}</button>
    <button type="button" className="fam-text-button" disabled={busy} onClick={()=>{setMode('');setError('');}}><ChevronLeft size={17}/>Terug naar de keuzes</button>
   </div>}
   {error&&<p className="vcc-error" role="alert">{error}</p>}
   {!mode&&busy&&<p role="status">Je keuze wordt opgeslagen…</p>}
   <p className="vcc-assurance"><ShieldCheck size={19}/><span>Vrijwillig en alleen voor deze show. Je kunt je keuze aanpassen bij Groeten & belmomenten. Bij een oproep kies je zelf of je opneemt.</span></p>
  </div>
 </Dialog>;
}
