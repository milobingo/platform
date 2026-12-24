import {preview as rehearsalServices} from './studio-environment.js';
import React,{useEffect,useState} from 'react';
import LiveCallDesk from './LiveCallDesk.jsx';
import {vlampieV5Control} from './vlampie-v5-client.js';

/** Additional UI gate only; every call action still uses the existing server contract. */
export function vlampieV5CallsEnabled(s,engine,profile,now=Date.now()){
 const rehearsal=profile?.broadcastRehearsal,gameId=s?.game?.id;
 return !!gameId&&s?.production==='vlampie'&&!s.demo&&engine?.game?.id===gameId&&
  profile?.profile==='duindorp-v22'&&profile.scope==='private-rehearsal'&&profile.gameId===gameId&&
  rehearsal?.version===1&&rehearsal.gameId===gameId&&Number.isSafeInteger(rehearsal.expiresAt)&&rehearsal.expiresAt>now&&
  profile.integrations?.calls?.externalEnabled===true&&vlampieV5Control(profile,engine,now);
}

export default function VlampieV5CallPanel({s,engine,profile,run,children}){
 const[,tick]=useState(0),enabled=vlampieV5CallsEnabled(s,engine,profile);
 // Close the controls at the lease deadline even if the next profile poll is delayed.
 useEffect(()=>{
  const now=Date.now(),deadlines=[profile?.broadcastRehearsal?.expiresAt,profile?.control?.until,profile?.studio?.producer?.until].filter(value=>Number.isSafeInteger(value)&&value>now);
  if(!deadlines.length)return;
  const timer=setTimeout(()=>tick(value=>value+1),Math.min(2147483647,Math.max(1,Math.min(...deadlines)-now)));
  return()=>clearTimeout(timer);
 },[profile?.broadcastRehearsal?.expiresAt,profile?.control?.until,profile?.studio?.producer?.until]);
 if(rehearsalServices&&s.demo)return <section aria-label="Vlampie belbediening"><p className="v5-capability-note">Oefen een belmoment met fictieve gezinnen. Niemand wordt gebeld.</p><a className="mf-btn secondary" href="#/audience">Open Publiek &amp; bellen</a></section>;return <section aria-label="Vlampie belbediening"><p className="v5-capability-note" role="status">{enabled?'Alleen de toegelaten fictieve gezinnen van deze besloten repetitie kunnen via de bestaande LiveKit-belbediening meedoen. Privécontrole en live zetten blijven aparte, bewuste regieacties.':'Het bestaande LiveKit-belcontract blijft van toepassing. Oproepen zijn voor dit venster vergrendeld: verbind de bevoegde regie met de actuele besloten repetitie en controleer de geldigheid.'}</p><fieldset disabled={!enabled} inert={!enabled?true:undefined} className="v5-existing-module"><legend className="mf-sr-only">{enabled?'Bestaande belbediening · besloten fictieve gezinnen':'Bestaande belbediening · oproepen vergrendeld'}</legend>{children||<LiveCallDesk s={s} engine={engine} run={run}/>}</fieldset></section>;
}
