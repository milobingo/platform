'use client';

import React,{useEffect,useEffectEvent,useRef,useState} from 'react';
import {CheckCircle2,Hand,Headphones,Pause,Phone,PhoneCall,PhoneOff,Play,Radio,RotateCcw,SkipForward,Trophy,Volume2} from 'lucide-react';
import {drawOudejaarsSpel} from '../public/oudejaars-spellen.js';
import {VLAMPIE_V22_GAMES} from '../public/vlampie-v5-minigames.js';
import '../momenten/beeld.css';
import './oefen-spellen.css';

const uitleg={
 plingo:{
  winner:2,rule:'Gelijkspel! De computer loot uit de geldige bingo’s die tegelijk als eerste compleet waren.',
  hint:'Volg de ballen langs de pinnen. De winnende bal valt door het middelste poortje!'
 },
 race:{
  winner:0,rule:'Samen als eerste bingo? De computer loot tussen die geldige kaarten.',
  hint:'Moedig je bal aan! De bal van de winnaar rolt als eerste over de finish.'
 },
 stack:{
  winner:1,rule:'Deze vier geldige bingo’s delen de eerste plek. De computer heeft al geloot.',
  hint:'Kijk omhoog! De hoogste toren krijgt een ster en laat zien wie er wint.'
 },
 wheel:{
  winner:3,rule:'Tegelijk als eerste bingo! De computer loot tussen die geldige kaarten.',
  hint:'Kijk naar het gouden pijltje. Op welk vakje blijft het rad staan? Dat boekje wint!'
 },
 case:{
  winner:0,rule:'Vier geldige bingo’s delen de eerste plek. De computer heeft al geloot.',
  hint:'Je hoeft geen koffer te kiezen. Kijk in welke koffer de gouden ster van de winnaar verschijnt!'
 },
 pusher:{
  winner:2,rule:'Samen als eerste bingo? Dan loot de computer tussen die geldige kaarten.',
  hint:'Hou de gouden rand in de gaten! Alleen de winnende munt schuift eroverheen.'
 },
 midnight:{
  winner:1,rule:'Bij een gedeelde eerste plek loot de computer tussen de geldige bingo’s op die bal.',
  hint:'Tel mee tot twaalf uur. De poort gaat open en je ziet het winnende lot onder de klok!'
 }
};
export const oefenSpellen=Object.entries(uitleg).map(([id,{rule,hint}])=>({
 id,title:VLAMPIE_V22_GAMES.find(game=>game.id===id).name,text:rule+' '+hint
}));

// The same renderer as the show, with a shorter local clock and fixed, fictitious results.
const entrants=['Noor','Sam','Luna','Daan'].map((name,i)=>({name,bookId:'oefen-'+i,ticket:'00'+(i+1)}));
const intro=3,duration=11,finish=duration-4+1.15;

function OefenSpel({id,onDone,reducedMotion}){
 const canvas=useRef(null),age=useRef(intro);
 const [phase,setPhase]=useState('ready');
 const winner=entrants[uitleg[id].winner],finished=phase==='done',running=phase==='playing';
 const complete=useEffectEvent(()=>onDone?.());

 useEffect(()=>{
  const context=canvas.current.getContext('2d');
  if(!context){if(running)setPhase('done');return;}
  // Crop the broadcast header and caption. Use legible HTML for the labels on a phone.
  context.setTransform(.5,0,0,.5,-32,-90);
  const stage={duration,result:{entrants,winner,oudejaarsSpel:id,prize:{title:'Oefenprijs'}}};
  const paint=()=>drawOudejaarsSpel(context,{age:age.current,paused:phase==='paused',preview:true,reducedMotion:reducedMotion||phase==='ready'},stage);
  if(finished)age.current=finish;
  paint();
  if(!running)return;
  let frame;
  const start=performance.now(),offset=age.current;
  function tick(now){
   age.current=Math.min(finish,offset+Math.max(0,now-start)/1000);
   if(age.current>=finish){setPhase('done');return;}
   paint();
   frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
  return ()=>cancelAnimationFrame(frame);
 },[id,winner,phase,finished,running,reducedMotion]);
 useEffect(()=>{if(finished)complete();},[finished]);

 const toggle=()=>{
  if(finished){age.current=intro;setPhase('ready');onDone?.(false);return;}
  if(running){setPhase('paused');return;}
  const still=reducedMotion||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  setPhase(still?'done':'playing');
 };
 const Control=finished?RotateCcw:running?Pause:Play;
 return <div className="voef-game">
  <div className="voef-scene">
   <canvas ref={canvas} width="896" height="352" role="img" aria-label={uitleg[id].hint}/>
   <div className="voef-players">
    {entrants.map((player,i)=><span key={player.bookId}><b>{i+1}</b> {player.name}</span>)}
   </div>
  </div>
  <div className="voef-actions">
   <button type="button" className="voef-btn voef-gold" onClick={toggle}>
    <Control size={17} aria-hidden="true"/>{finished?'Opnieuw':running?'Pauzeer spel':phase==='paused'?'Verder spelen':'Start oefenspel'}
   </button>
   <span role="status" className="voef-result">{finished&&<><Trophy size={18} aria-hidden="true"/>{winner.name} wint met {winner.ticket}!</>}</span>
   {!finished&&<button type="button" className="voef-btn" onClick={()=>setPhase('done')}><SkipForward size={17} aria-hidden="true"/>Toon uitslag</button>}
  </div>
 </div>;
}

function Opnieuw({reset}){
 return <button type="button" className="voef-btn" onClick={reset}><RotateCcw size={17} aria-hidden="true"/>Opnieuw oefenen</button>;
}

// Reuse the appearance of LiveButton, never its connection or the live call runtime.
function RodeKnop({onDone}){
 const [phase,setPhase]=useState('waiting');
 useEffect(()=>{
  if(phase!=='waiting')return;
  const timer=setTimeout(()=>setPhase('armed'),1000);
  return ()=>clearTimeout(timer);
 },[phase]);
 const armed=phase==='armed';
 return <div className="voef-red vx-invite vx-inline">
  {phase==='pressed'?<>
   <strong role="status"><CheckCircle2 aria-hidden="true"/> Je hebt gedrukt!</strong>
   <p>De regie gaat verder met de loting.</p>
   <Opnieuw reset={()=>{setPhase('waiting');onDone?.(false);}}/>
  </>:<>
   <strong>Noor, jij mag de loting starten!</strong>
   <button className="vx-red" type="button" disabled={!armed}
    onClick={()=>{setPhase('pressed');onDone?.();}}>
    <Hand aria-hidden="true"/><span aria-live="polite">{armed?'Druk hier!':'Wacht even'}</span>
   </button>
  </>}
 </div>;
}

function BelKaart({onDone}){
 const [phase,setPhase]=useState('ringing');
 const [heard,setHeard]=useState(false),[updated,setUpdated]=useState(false);
 const ringing=phase==='ringing',live=phase==='live';
 const titleRef=useRef(null);
 const move=next=>{
  titleRef.current?.focus({preventScroll:true});
  setHeard(false);setUpdated(false);setPhase(next);
 };
 useEffect(()=>{
  if(phase!=='private')return;
  const timer=setTimeout(()=>setPhase('live'),2000);
  return ()=>clearTimeout(timer);
 },[phase]);
 const title={
  ringing:'De Bingoshow belt je!',private:'Privé met de regie',live:'Live met Vlampie',
  declined:'Oproep geweigerd',returning:'Gesprek beëindigd',check:'Terug naar de show',done:'Terugkeer bevestigd!'
 }[phase];
 const Icon={ringing:PhoneCall,private:Headphones,live:Radio,declined:PhoneOff,returning:PhoneOff,check:Volume2,done:CheckCircle2}[phase];
 return <div className="voef-call">
  <div ref={titleRef} className="voef-title" tabIndex={-1} role="status"><Icon size={20} aria-hidden="true"/>{title}</div>
  {(ringing||phase==='check')&&<>
   <p>{ringing?'Voor Noor • Zonder microfoon of camera':'Ik zeg “Daar zijn we weer!”'}</p>
   <div className="voef-checks">
    <label><input type="checkbox" checked={heard} onChange={event=>setHeard(event.target.checked)}/>
     {ringing?'Ik heb nummer 31 in de uitzending gehoord.':'Ik hoor deze zin nu in de uitzending.'}</label>
    <label><input type="checkbox" checked={updated} onChange={event=>setUpdated(event.target.checked)}/>
     {ringing?'Onze kaarten zijn bijgewerkt tot en met 31.':'Ik zie en hoor de show weer. De kaarten zijn bij.'}</label>
   </div>
   {ringing?<div className="voef-actions">
    <button className="voef-btn voef-answer" type="button" disabled={!heard||!updated} onClick={()=>move('private')}><Phone size={17} aria-hidden="true"/>Opnemen</button>
    <button className="voef-btn" type="button" onClick={()=>move('declined')}><PhoneOff size={17} aria-hidden="true"/>Weigeren</button>
   </div>:<button className="voef-btn voef-gold" type="button" disabled={!heard||!updated} onClick={()=>{move('done');onDone?.();}}>Ja, ik ben terug bij de uitzending</button>}
  </>}
  {(phase==='private'||live)&&<>
   <div className="voef-wave" aria-hidden="true">{Array.from({length:15},(_,i)=><i key={i} style={{animationDelay:-i*.19+'s',height:(7+i*13%25)+'px'}}/>)}</div>
   <p>{live?'Ha Noor! Nu de regie je live zet, hoort iedereen je stem. Hier in de oefening hoort niemand je.':'Eerst praat je alleen met de regie. Hou je koptelefoon op. De trekking wacht op je.'}</p>
   <button className="voef-btn voef-stop" type="button" onClick={()=>move('returning')}><PhoneOff size={17} aria-hidden="true"/>Gesprek beëindigen</button>
  </>}
  {(phase==='returning'||phase==='declined')&&<>
   <p>{phase==='declined'?'Weigeren mag altijd! ':''}Open de uitzending weer en wacht tot je de gewone show ziet en hoort. Hier oefenen we zonder geluid.</p>
   <button className="voef-btn voef-gold" type="button" onClick={()=>move('check')}><Play size={16} aria-hidden="true"/>Uitzending met geluid openen</button>
  </>}
  {phase==='done'&&<>
   <p>Daar ben je weer! De regie controleert of de trekking verder kan.</p>
   <Opnieuw reset={()=>{move('ringing');onDone?.(false);}}/>
  </>}
 </div>;
}

export function OefenSpellen({id,onDone,reducedMotion=false}){
 if(id!=='bellen'&&id!=='rood'&&!Object.hasOwn(uitleg,id))return null;
 return <div className="voef" data-oefening={id} data-stil={reducedMotion} role="group" aria-label="Oefenmodus" key={id}>
  {id==='bellen'?<BelKaart onDone={onDone}/>:id==='rood'?<RodeKnop onDone={onDone}/>:<OefenSpel id={id} onDone={onDone} reducedMotion={reducedMotion}/>}
 </div>;
}
