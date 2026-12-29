import React,{useEffect,useRef,useState} from 'react';
import {Clock3,Film,Monitor,Pause,Play,RotateCcw} from 'lucide-react';
import {useClock,useMoment} from '../momenten/Beeld.jsx';
import {send} from '../momenten/store.js';
import {preShowBlocksStart,preShowClock} from './preshow-view.js';
import './preshow.css';
import PreShowIntro from './PreShowIntro.jsx';

export default function PreShowControls({s,engine,readOnly=false,onStart,startBlocked=false}){
 const game=s.game,moment=useMoment(game.id),confirmed=moment.preShow;
 const now=useClock(confirmed?.countdown?.status==='running')+(moment.serverTimeOffset||0);
 const [introBusy,setIntroBusy]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState(''),pending=useRef(false),epoch=useRef(0);
 useEffect(()=>{epoch.current++;pending.current=false;setBusy('');setIntroBusy(false);setError('');return()=>{epoch.current++;};},[game.id]);
 if(game.brandId!=='vlampie'||game.status!=='draft'||game.startedAt||game.cancelledAt)return null;
 const controlReadOnly=readOnly||s.working||!moment.ready||confirmed?.available!==true;
 const disabled=controlReadOnly||!!busy||introBusy,introHeld=preShowBlocksStart(confirmed);
 const clock=confirmed?.countdown,status=clock?.status||'idle';
 const action=async command=>{
  if(disabled||pending.current)return;
  const version=epoch.current;pending.current=true;setBusy(command);setError('');
  try{await send(game.id,{type:'preshow',command,expectedRevision:confirmed.revision});}
  catch(cause){if(epoch.current===version)setError(cause.message||'De voorfase is niet bevestigd. Vernieuw de showstatus.');}
  finally{if(epoch.current===version){pending.current=false;setBusy('');}}
 };
 return <section className="pre-show" aria-label="Voor de bingo">
  <header><div><span>VOOR DE BINGO</span><h2>De uitzending voorbereiden</h2></div><strong className="pre-show-clock" aria-label="Aftelklok">{preShowClock(confirmed,now)}</strong></header>
  <p>Inschrijven en boekjes koppelen blijft open. Deze bediening start geen bingo of trekking.</p>
  {error&&<p className="pre-show-error" role="alert">{error}</p>}
  {!moment.ready&&<p role="status">{moment.error||'Actuele voorfase laden…'}</p>}
  <div className="pre-show-buttons">
   <button type="button" disabled={disabled} aria-pressed={confirmed?.active===true&&confirmed.mode==='wait'} onClick={()=>action('wait')}><Monitor size={17}/>WACHTBEELD</button>
   <button type="button" disabled={disabled||confirmed?.active===true&&confirmed.mode==='intro'} aria-pressed={confirmed?.active===true&&confirmed.mode==='intro'} onClick={()=>action('intro')}><Film size={17}/>INTROFILM</button>
   <div className="pre-show-timer" role="group" aria-label="Aftellen van vijf minuten">
    <button type="button" disabled={disabled||status!=='idle'} onClick={()=>action('countdown-start')}><Clock3 size={17}/>AFTELLEN 5 MIN</button>
    <button type="button" disabled={disabled||status!=='running'} onClick={()=>action('countdown-pause')}><Pause size={15}/>Pauze aftellen</button>
    <button type="button" disabled={disabled||status!=='paused'||clock.remainingMs<=0} onClick={()=>action('countdown-resume')}><Play size={15}/>Hervat aftellen</button>
    <button type="button" disabled={disabled} onClick={()=>action('countdown-reset')}><RotateCcw size={15}/>Reset aftellen</button>
   </div>
  </div>
  <p className="pre-show-state" role="status">{!confirmed?'De voorfase is nog niet bevestigd.':!confirmed.active?'Voorfase nog niet in beeld.':confirmed.mode==='intro'?'Introfase bevestigd. De afspeelstatus staat bij INTROFILM.':confirmed.mode==='wait'?'Wachtbeeld bevestigd.':status==='paused'?'Aftellen gepauzeerd.':status==='elapsed'||status==='running'&&preShowClock(confirmed,now)==='00:00'?'Aftellen afgelopen. De bingo wacht op START BINGO.':status==='running'?'Aftellen loopt. De bingo blijft in voorbereiding.':'Aftellen staat klaar op vijf minuten.'}</p>
  <PreShowIntro s={s} engine={engine} moment={moment} readOnly={controlReadOnly||!!busy} onBusy={setIntroBusy}/>
  {onStart&&<div className="pre-show-start"><button type="button" disabled={disabled||startBlocked||introHeld} onClick={onStart}><Play size={18}/>START BINGO</button><small>{introHeld?'Rond de introfilm af of kies bewust WACHTBEELD voordat je de bingo start.':'Deze afzonderlijke actie start de officiële show en het opgeslagen draaiboek.'}</small></div>}
 </section>;
}
