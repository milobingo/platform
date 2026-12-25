import React,{useEffect,useRef,useState} from 'react';
import {Modal} from './components.jsx';
import {drawBingoStage} from '../public/bingo-scenes.js';
import {Play,ArrowRight,CircleDot,Coins,Box,Flag,Clock,Disc,Download,Layers,Ticket,PhoneCall} from 'lucide-react';
import {isOudejaarsShow,VLAMPIE_V22_GAMES} from '../server/vlampie-v5-minigames.js';
import {oudejaarsExport,oefenExport,laatsteSpel} from './oudejaars-ue.js';
import {vlampieCallMoment} from './vlampie-call-plan.js';
import './oudejaarsregie.css';

const icons={plingo:CircleDot,wheel:Disc,race:Flag,stack:Layers,case:Box,pusher:Coins,midnight:Clock};
function download(data,label){
 const link=document.createElement('a');
 link.download=['Vlampie',label,data.gameCode,data.resultId].join('-')+'.json';
 link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

export function SpelExport({game,result,disabled=false}){
 const [error,setError]=useState('');
 if(!isOudejaarsShow(game)||result?.type!=='bingo'||result.entrants?.length<2)return null;
 const spec=VLAMPIE_V22_GAMES.find(g=>g.id===result.oudejaarsSpel);
 if(!spec)return <small>Gewone bekendmaking voor alle {result.entrants.length} finalisten.</small>;
 function save(){
  setError('');
  try{download(oudejaarsExport(game,result.id),result.acknowledged?'bevestigd':'voorbereiden');}
  catch(e){setError(e.message);}
 }
 return <div className="oj-export">
   <strong>{spec.name} · {result.entrants.length} finalisten</strong>
   <button type="button" className="oj-cta" disabled={disabled} onClick={save}><Download size={15}/>{result.acknowledged?'UE-bestand voor privéproef':'UE-bestand voor voorbereiding'}</button>
   <small>{result.acknowledged?'Uitslag bekendgemaakt. Gebruik dit bestand alleen in de privéstudio.':'Speel het beslisspel in de browser of maak de winnaar direct bekend.'}</small>
   {error&&<span role="alert">{error}</span>}
 </div>;
}

export function DirecteUitslag({game,result,engine,run,disabled=false}){
 if(!isOudejaarsShow(game)||!result?.oudejaarsSpel||result.acknowledged)return null;
 return <button type="button" className="oj-direct" disabled={disabled||engine.resultBusy||!!engine.showRuntime?.manual?.processing}
   onClick={()=>run(()=>engine.showRuntime.announceOudejaarsWinner(result.id))}>Bekendmaken zonder spel</button>;
}

export function OudejaarsActie({game}){
 if(!isOudejaarsShow(game)||game.status!=='running')return null;
 const call=vlampieCallMoment(game);
 const draw=/^v31-loting-([1-3])$/.exec(game.plan.blocks[game.state.blockIndex]?.id);
 if(!call&&!draw)return null;
 const Icon=call?PhoneCall:Ticket;
 return <a className="oj-cta" href={call?'#/audience':'#/showmomenten/loting/'+draw[1]}><Icon size={15}/>{call?call.title:'Loting '+draw[1]+' · Rode knop'} <ArrowRight size={14}/></a>;
}

function Proefspel({spec,close}){
 const ref=useRef(null);
 const [paused,setPaused]=useState(false),[done,setDone]=useState(false),[attempt,setAttempt]=useState(0);
 const age=useRef(0);
 useEffect(()=>{
  if(paused||done)return;
  const c=ref.current.getContext('2d');
  const entrants=['Noor','Sam','Daan','Luca'].map((name,i)=>({name,bookId:'proef-'+i,ticket:'003'+(i+1)}));
  const result={id:'proef-'+spec.id,minigame:null,oudejaarsSpel:spec.id,entrants,winner:entrants[2],prize:{title:'Oefenprijs'}};
  const gameStage={type:'minigame',duration:14,result};
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let previous=performance.now(),frame;
  const draw=now=>{
   age.current+=Math.max(0,Math.min(.2,(now-previous)/1000));
   previous=now;
   drawBingoStage(c,{scene:'minigame',brandId:'vlampie',age:age.current,preview:true,gameStage,reducedMotion});
   if(age.current<gameStage.duration)frame=requestAnimationFrame(draw);else setDone(true);
  };
  draw(previous);
  return ()=>cancelAnimationFrame(frame);
 },[spec,attempt,paused,done]);
 function restart(){age.current=0;setAttempt(x=>x+1);setDone(false);setPaused(false);}
 return <Modal title={'Oefenspel · '+spec.name} wide onClose={close}>
  <canvas ref={ref} width={1920} height={1080} style={{width:'100%',borderRadius:12}} aria-label={'Browserversie van '+spec.name}/>
  <div className="oj-actions"><span role="status">{done?'Oefenwinnaar Daan · 0033':'Browserproef · vier fictieve finalisten · 14 sec.'}</span>
   {!done&&<button className="oj-cta" onClick={()=>setPaused(v=>!v)}>{paused?'Hervat':'Pauze'}</button>}
   <button className="oj-cta" onClick={restart}>Opnieuw</button>
  </div>
 </Modal>;
}

export default function OudejaarsSpellen({game}){
 const [practice,setPractice]=useState(null);
 const current=game.results.find(r=>r.id===game.state.resultId),last=laatsteSpel(game);
 return <section className="oj-library">
  <header><small>OUDEJAARSBINGO · UNREAL ENGINE</small>
   <h2>Zeven spellen bij gelijkspel</h2>
   <p>De server kiest uit de spellen waar alle finalisten in passen. Het minst gespeelde komt eerst. Bij een gelijke stand in de finale gaat de Poort van Middernacht open. Boven 128 finalisten volgt een gewone bekendmaking.</p>
   <p>De uitslag staat vóór het spel vast. Met Speel beslisspel start de regie de browserversie. De bestanden voor Unreal zijn voor een aparte lokale proef.</p>
   {current&&<SpelExport game={game} result={current}/>}
   {last&&<SpelExport game={game} result={last}/>}
  </header>
  <div className="oj-games">{VLAMPIE_V22_GAMES.map((g,i)=>{
    const Icon=icons[g.id];
    return <article key={g.id}>
     <div><Icon size={32}/><span>0{i+1}</span></div>
     <h3>{g.name}</h3>
     <p>2–{g.maximumEntrants} finalisten · {g.durationSeconds.join('–')} sec.</p>
     <button className="oj-cta" type="button" onClick={()=>setPractice(g)} aria-label={'Speel proef van '+g.name}><Play size={15}/>Speel proef</button>
     <button className="oj-file" type="button" onClick={()=>download(oefenExport(g.id),'oefening')} aria-label={'Oefenbestand voor '+g.name}><Download size={15}/>UE-oefenbestand</button>
    </article>;
  })}</div>
  {practice&&<Proefspel spec={practice} close={()=>setPractice(null)}/>}
  <details><summary>Hoe gebruik ik de bestanden in de studio?</summary>
   <p>Bewaar de bestanden privé. Gebruik een aparte map voor de vier fictieve finalisten. Maak de map met <code>node scripts/vlampie-v5/oudejaars-ue.mjs oefenstudio --init</code>. Volg <code>--help</code> voor de twee mappen van de V22-studio. Start Unreal en wacht op V13 ONLINE. Vul je downloadnaam in voor bestand.json.</p>
   <code>node scripts/vlampie-v5/oudejaars-ue.mjs oefenstudio bestand.json --load</code><br/>
   <code>node scripts/vlampie-v5/oudejaars-ue.mjs oefenstudio bestand.json --preview-once</code>
   <p>Gebruik voor de show een andere map. Met <code>--load</code> laad je het spel buiten beeld. Download na de aankondiging de bevestigde uitslag voor één privéproef. Houd deze privéproef buiten de uitzending.</p>
  </details>
 </section>;
}
