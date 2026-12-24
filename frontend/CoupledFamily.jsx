import React,{useEffect,useRef,useState} from 'react';
import {MotionConfig,AnimatePresence} from 'motion/react';
import {Radio,MessageCircle,Settings2,WifiOff,CheckCircle2,AlertCircle,Volume2,Monitor,BookOpen} from 'lucide-react';
import {Dialog,Chat} from './FamilyApp.jsx';
import {FamilyPlay} from './FamilyPlay.jsx';
import {readFamilyViewing,saveFamilyViewing} from './family-accessibility.js';

const channelName='vlampie-oefenregie-1';
const fixed='/spelen?demo=1&brand=vlampie&tab=show';
const room={brandId:'vlampie',id:'vlampie-family-demo'};
const profiles=[{name:'Noor',id:'noor-demo'},{name:'Sem',id:'sem-demo'}];
const moment=game=>[game?.id,game?.state?.epoch,game?.state?.roundIndex,game?.state?.claimContext?.goalId].join('|');
const labels={chat:'Showchat',balls:'Getrokken nummers',tv:'Tv-weergave',rules:'Dit speelpatroon',claim:'Bingo melden',account:'Repetitie met de regie',practice:'Bingo oefenen'};
const replies={valid:'Geldige bingo! De regie heeft je kaart gecontroleerd.',false:'Nog geen bingo. Je kaart is nog niet compleet.',late:'Deze bingo viel buiten de meldtermijn.'};
const camNames={audience:'Publiek',machine:'Molen',desk:'Desk',led:'Scorebord',wide:'Totaal',host:'Presentator',portrait:'Close-up',board:'Nummerbord',establish:'Panorama',duo:'Duo',guest:'Gast',magic:'Magie',crane:'Overzicht',dolly:'Rijdende camera'};
const isTelevision=new URLSearchParams(location.search).get('tv')==='1';
export default function CoupledFamily(){
 const channel=useRef(null),lastTick=useRef(0),previous=useRef(null),pending=useRef(null);
 const [data,setData]=useState(null),[connected,setConnected]=useState(false),[unavailable,setUnavailable]=useState(false),[now,setNow]=useState(Date.now);
 const [modal,setModal]=useState(''),[prefs,setPrefs]=useState(()=>readFamilyViewing('vlampie'));
 const [bookId,setBookId]=useState(''),[marks,setMarks]=useState({}),[claimed,setClaimed]=useState(null),[result,setResult]=useState(null),[busy,setBusy]=useState(false);
 const game=data?.game,gs=game?.state,windowState=gs?.window;
 const books=(game?.books||[]).filter(book=>book.admitted&&!book.revokedAt);
 const remaining=windowState?.status==='open'?Math.max(0,Math.ceil((windowState.endsAt-now)/1000)):0;
 const stalled=gs?.paused||!!gs?.drawHold||!['running','window'].includes(gs?.phase||'running');
 const close=()=>setModal('');
 const change=part=>setPrefs(saveFamilyViewing('vlampie',{...prefs,...part}));
 useEffect(()=>{
   let bc;
   try{bc=new BroadcastChannel(channelName);channel.current=bc;}catch{setUnavailable(true);return;}
   bc.onmessage=({data:d})=>{
     if(d?.type==='answer'){
       if(!pending.current||pending.current.id!==d.requestId)return;
       pending.current=null;setBusy(false);
       const status=d.claim?.status;
       setResult({success:status==='valid'&&!d.error,text:String(d.error?.message||d.error||replies[status]||'De regie heeft deze melding nog niet bevestigd.')});
       setModal('claim');return;
     }
     if(d?.type!=='state'||d.game?.brandId!=='vlampie'||d.game?.status!=='running'||!d.game?.state?.goal||!Array.isArray(d.game?.state?.drawn)||!Array.isArray(d.game?.books))return;
     const g=d.game,s=g.state,prev=previous.current;
     const drawn=s.drawn,oldDraw=prev?.state?.drawn||[];
     const clear=!prev||g.id!==prev.id||s.roundIndex!==prev.state.roundIndex||drawn.length<oldDraw.length||oldDraw.some((n,i)=>n!==drawn[i]);
     if(clear||oldDraw.length!==drawn.length||prev.books.map(b=>b.id).join()!==g.books.map(b=>b.id).join()){
       setMarks(old=>{
         const next=clear?{}:{...old};
         for(const b of g.books){
           const key=g.id+':'+s.roundIndex+':'+b.id,marked=new Set(next[key]||[]);
           const newDraws=new Set(next[key]?drawn.slice(oldDraw.length):drawn);
           (b.cards?.[s.roundIndex]||[]).forEach((n,i)=>{if(newDraws.has(n))marked.add(i)});
           next[key]=Array.from(marked);
         }return next;
       });
     }
     previous.current=g;lastTick.current=Date.now();setConnected(true);setData(d);
   };
   const timer=setInterval(()=>{
     const time=Date.now();setNow(time);
     if(time-lastTick.current>5500)setConnected(false);
     if(pending.current&&time-pending.current.ts>8500){pending.current=null;setBusy(false);setResult({success:false,text:'Geen antwoord van de regie. Controleer de melding in de regie voordat je opnieuw probeert.'});setModal('claim');}
   },500);
   return()=>{clearInterval(timer);bc.close();channel.current=null;pending.current=null};
 },[]);
 const mark=(id,i)=>{
   const key=game.id+':'+gs.roundIndex+':'+id;
   setMarks(old=>{const cells=new Set(old[key]||[]);cells.has(i)?cells.delete(i):cells.add(i);return {...old,[key]:[...cells]}});
 };
 const ask=(id,practice=false)=>{
   if(busy)return;
   setClaimed({id,epoch:gs.epoch,key:moment(game),label:gs.goal.pattern.title,books:books.map(({name,id,ticket})=>({name,id,ticket}))});
   setResult(null);setModal(practice?'practice':'claim');
 };
 const current=claimed?.key===moment(game)&&books.some(b=>b.id===claimed?.id);
 const blocked=busy||!current||!connected||stalled||!channel.current||Date.now()-lastTick.current>5500;
 const confirm=()=>{
   if(modal==='practice'){setResult({success:true,text:'De oefening is gelukt. Deze testmelding blijft op je eigen scherm.'});return;}
   if(blocked||pending.current)return;
   const requestId=crypto.randomUUID();pending.current={id:requestId,ts:Date.now()};setBusy(true);
   try{channel.current.postMessage({type:'claim',bookId:claimed.id,epoch:claimed.epoch,requestId});}
   catch{pending.current=null;setBusy(false);setResult({success:false,text:'De verbinding is verbroken. Open de regie opnieuw.'});}
 };
 const camera=typeof data?.camera==='string'?data.camera:'wide';
 return <MotionConfig reducedMotion={prefs.reducedMotion?'always':'user'}><div className="vs-shell vs-linked" data-reduced-motion={prefs.reducedMotion} data-shot={camera}>
   <header className="vs-header">
    <a className="vs-logo" href={fixed} title="Open de vaste oefenronde"><img src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo"/></a>
    <button className={'vs-link-status '+(connected?'active':'')} onClick={()=>setModal('account')} aria-label="Status van de koppeling met de regie">{connected?<Radio size={17}/>:<WifiOff size={17}/>}<span>{connected?'Regie gekoppeld':'Wacht op regie'}</span>{connected&&<small>{stalled?'Pauze':camNames[camera]||'Studio'} · {gs.drawn.length} {gs.drawn.length===1?'bal':'ballen'}</small>}</button>
    <div className="vs-utilities"><button className="vs-chat-btn" aria-label="Showchat" onClick={()=>setModal('chat')}><MessageCircle size={19}/><span>Chat</span></button><button className="vs-chat-btn" aria-label="Repetitie-instellingen" onClick={()=>setModal('account')}><Settings2 size={19}/></button></div>
   </header>
   {connected&&game?<FamilyPlay {...{game,marks,remaining,prefs,bookId,setBookId}} toggle={mark} bingo={id=>ask(id)} claimBlocked={stalled||busy} drawn={gs.drawn} showModal={setModal} go={()=>setModal('account')} onPractice={()=>ask(bookId||books[0]?.id,true)} chooseGame={()=>location.assign(fixed)}/>:
   <main className="vs-link-wait">
    <div><Radio size={35}/><h1>{unavailable?'Geen koppeling beschikbaar':game?'De repetitie is onderbroken':'Wachten op de eerste ronde'}</h1>
    <p>{unavailable?'Deze browser ondersteunt geen koppeling tussen tabbladen.':"Start in de regiestudio een ronde van Vlampie’s Oudejaarsbingo en laat beide tabbladen in dezelfde browser open. De kaart verschijnt automatisch."}</p>
    <a href={fixed}>Naar de vaste oefenronde</a>
    </div>
   </main>}
   <div className="family-app vs-dialogs" data-brand="vlampie"><AnimatePresence>{modal&&<Dialog title={labels[modal]||'Oefenregie'} eyebrow="VLAMPIE · REPETITIE" onClose={close}>
     {modal==='chat'&&<Chat game={room} profiles={profiles} brand="vlampie"/>}
     {modal==='balls'&&<><p>{gs.drawn.length} van de 75 nummers getrokken</p><div className="vs-history">{gs.drawn.map(n=><span key={n}>{n}</span>)}</div></>}
     {modal==='tv'&&<><p>Open een tweede spelersscherm met de nummers uit deze repetitie. De tv-weergave werkt binnen dezelfde browser.</p><a className="fam-button primary" href="/spelen?demo=1&brand=vlampie&koppel=1&tv=1" target="_blank" rel="noopener noreferrer"><Monitor size={18}/>Tv-weergave openen</a></>}
     {modal==='rules'&&<><h3>{gs.goal.pattern.title}</h3><p>De gouden rand geeft het speelpatroon aan. Tik op een vakje om het te markeren of de markering te verwijderen. De regie controleert de kaart aan de hand van de getrokken nummers.</p><p>Je speelt voor {gs.goal.prize.title}.</p><button className="fam-button primary" onClick={()=>ask(bookId||books[0]?.id,true)}>Melding oefenen</button></>}
     {modal==='account'&&<><h3>{connected?'Gekoppeld aan de oefenregie':'Nog geen actieve ronde'}</h3><p>Je ontvangt hier de kaarten en getrokken nummers van de regie. Het studiobeeld is een voorbeeld. Je bingomeldingen komen rechtstreeks in de lokale repetitie terecht.</p>
     {game&&<p>Ronde {gs.roundIndex+1} · {gs.drawn.length} {gs.drawn.length===1?'bal':'ballen'} · {camNames[camera]||'Studio'}<br/>Laatst bijgewerkt om {new Date(lastTick.current).toLocaleTimeString('nl-NL')}</p>}
     <section className="fam-view-preferences"><label><input type="checkbox" checked={prefs.reducedMotion} onChange={e=>change({reducedMotion:e.target.checked})}/><span>Rustige animaties</span></label><label><input type="checkbox" checked={prefs.captions} onChange={e=>change({captions:e.target.checked})}/><span>Laatste nummer ondertitelen</span></label></section>
     <a className="fam-button secondary" href={fixed}><BookOpen size={17}/>Naar de vaste oefenronde</a>
     <button className="fam-button primary" onClick={close}>Sluiten</button></>}
     {['claim','practice'].includes(modal)&&claimed&&<><p>{modal==='practice'?'Oefen zonder een melding naar de regie te sturen.':'Je stuurt de geselecteerde kaart naar de gekoppelde oefenregie.'}</p>
      <label>Kaart voor {claimed.label}<select value={claimed.id} disabled={busy||!!result} onChange={e=>setClaimed({...claimed,id:e.target.value})}>{claimed.books.map(b=><option key={b.id} value={b.id}>{b.name} · boekje #{b.ticket}</option>)}</select></label>
      {result?<div role="status" className={'fam-notice '+(result.success?'':'error')}>{result.success?<CheckCircle2/>:<AlertCircle/>}{result.text}</div>:<>
       {modal==='claim'&&blocked&&!busy&&<p role="alert">{!current?'Het speelpatroon is gewijzigd. Sluit en open de melding opnieuw.':!connected?'De verbinding met de regie is onderbroken.':'De regie heeft de trekking onderbroken.'}</p>}
       <button className="fam-button primary" onClick={confirm} disabled={modal==='claim'&&blocked}>{busy?'De regie controleert je melding…':modal==='practice'?'Oefenmelding bevestigen':'Ja, meld deze BINGO!'}</button></>}
       <button className="fam-button secondary" onClick={close}>{result?'Terug naar de show':'Sluiten'}</button>
     </>}
   </Dialog>}</AnimatePresence></div>
 </div></MotionConfig>
}
