import {FamilySignal} from '../momenten/Beeld.jsx'
import React,{useEffect,useRef,useState} from 'react';
import {motion} from 'motion/react';
import {Radio,Gift,Star,Volume2,VolumeX,Maximize2,Minimize2,Pause,Play,Tv,MessageCircle,Check,History,ChevronDown,Ticket,Sparkles,Info,Users,BookOpen,WandSparkles,Mic} from 'lucide-react';

const preview=typeof __VLAMPIE_DEV__!=='undefined'&&__VLAMPIE_DEV__;
const letters='BINGO';
function showTime(game) {
 const date=new Date(game.date);
 if(!Number.isFinite(date.getTime())) return 'Tijd volgt';
 return date.toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
}
const icons={show:Radio,books:Ticket,family:Users,participate:Mic,prizes:Gift};
export function Topbar({tab,go,account,modal,connection,live,demo}){
 const nav=[['show','Spelen'],['books','Boekjes'],['family','Gezin'],['participate','Meedoen'],['prizes','Prijzen']];
 const name=account.ownerName||'Familie';
 return <header className="vs-header">
   <button className="vs-logo" onClick={()=>go('show')} aria-label="Naar de uitzending"><img src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo"/></button>
   <nav className="vs-tabs" aria-label="Familie-app">{nav.map(([key,title])=>{const Icon=icons[key];return <button key={key} aria-current={tab===key?'page':undefined} onClick={()=>go(key)}>{tab===key&&<motion.span className="vs-active-tab" layoutId="vs-tab" transition={{type:'spring',stiffness:560,damping:42}}/>}<Icon size={20}/><span>{title}</span></button>})}</nav>
   <div className="vs-utilities">
    <span className="vs-demo-tag">{connection==='offline'?'Offline':demo?'Demo':connection!=='online'?'Verbinden…':live?'Live':'Verbonden'}</span>
    <button className="vs-chat-btn" onClick={()=>modal('chat')} aria-label="Showchat openen"><MessageCircle size={20}/><span>Chat</span></button>
    <button className="vs-account-btn" onClick={()=>modal('account')} aria-label="Account en instellingen"><span>{name.split(' ').map(w=>w[0]).slice(0,2).join('')}</span><strong>{name}</strong><ChevronDown size={16}/></button>
   </div>
 </header>
}
function sayBall(number){
 if(!number)return;
 const speech=window.speechSynthesis;
 try{const c=new AudioContext(),t=c.currentTime;
   [659,988].forEach((f,i)=>{const a=c.createOscillator(),v=c.createGain();a.frequency.value=f;a.connect(v).connect(c.destination);v.gain.setValueAtTime(.0001,t);v.gain.linearRampToValueAtTime(.10,t+i*.13+.02);v.gain.exponentialRampToValueAtTime(.0001,t+i*.13+.35);a.start(t+i*.13);a.stop(t+i*.13+.38)});setTimeout(()=>c.close(),850);
 }catch{}
 if(!speech)return;
 try{speech.cancel();const line=new SpeechSynthesisUtterance('Nummer '+number);line.lang='nl-NL';line.rate=.95;speech.speak(line);}catch{}
}
const full=async(el)=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await el.requestFullscreen();}catch{}}
function Studio({game,latest,prefs,setModal,expanded,setExpanded,demo,stream,minimized,hideMini}){
 const [paused,setPaused]=useState(false),[sound,setSound]=useState(false);
 const ref=useRef(null),live=game.status==='running',round=(game.state.roundIndex||0)+1;
 useEffect(()=>{const on=()=>{if(!document.fullscreenElement)setExpanded(false)};document.addEventListener('fullscreenchange',on);return()=>document.removeEventListener('fullscreenchange',on)},[]);
 useEffect(()=>{if(demo&&sound&&!paused)sayBall(latest);return()=>{if(sound)window.speechSynthesis?.cancel()}},[latest,sound,paused]);
 if(stream)return <section className={'vs-monitor vs-stream'+(expanded?' expanded':'')} ref={ref} aria-label="Studio-uitzending">
   <div className="vs-stage"><div className="fam-video">{stream}</div></div>
   {minimized?<button className="vs-close-mini" aria-label="Minispeler verbergen" onClick={hideMini}>✕</button>:
    <div className="vs-stream-actions">
     <button aria-label="Kijken op televisie" onClick={()=>setModal('tv')}><Tv size={18}/></button>
     <button aria-label={expanded?'Volledig scherm sluiten':'Volledig scherm'} onClick={()=>{setExpanded(!expanded);if(!expanded||document.fullscreenElement)full(ref.current)}}>{expanded?<Minimize2 size={18}/>:<Maximize2 size={18}/>}</button>
    </div>}
  </section>;
 return <section ref={ref} className={'vs-monitor'+(paused?' paused':'')+(expanded?' expanded':'')} aria-label="Studio-uitzending">
  <div className="vs-stage">{preview&&<FamilySignal tv={new URLSearchParams(location.search).get("tv")==="1"}/>}
  <img className="vs-background" src="/assets/brand/studio.webp" alt="Vlampie presenteert de Oudejaarsbingo" fetchPriority="high"/>
  <div className="vs-glow"/>

  <div className="vs-ribbon"><span className={live&&!paused?'on-air':''}><i/>{live?(paused?'Pauze':demo||stream?'Live':'Wachten op beeld'):game.cancelledAt?'Geannuleerd':game.status==='finished'?'Afgelopen':'Binnenkort'}</span>{live?<strong>Ronde {round} <small>/ {game.rounds?.length||4}</small></strong>:<strong>{preview?'31 december • 14.00 uur':showTime(game)}</strong>}</div>
  </div>
  {live&&latest&&<button className="vs-latest" aria-label={'Laatste bal '+latest+', bekijk de nummers'} onClick={()=>setModal('balls')}>
   <span>Laatste bal</span>
   <motion.div key={latest} initial={{opacity:0,scale:.82}} animate={{opacity:1,scale:1}} transition={{type:'spring',stiffness:310,damping:15}} className="vs-ball"><b>{latest}</b></motion.div>
  </button>}
  {prefs.captions&&latest&&<span className="vs-cc">Vlampie • Nummer {latest}!</span>}
  {demo&&paused&&<button className="vs-paused" onClick={()=>setPaused(false)}><Play size={22} fill="currentColor"/> Verder kijken</button>}
  <div className="vs-player-buttons">
   {demo&&<><button title={paused?'Afspelen':'Pauzeren'} aria-label={paused?'Verder kijken':'Uitzending pauzeren'} onClick={()=>setPaused(!paused)}>{paused?<Play fill="currentColor"/>:<Pause fill="currentColor"/>}</button>
   <button title={sound?'Geluid uit':'Nummer voorlezen'} aria-pressed={sound} aria-label={sound?'Demogeluid uit':'Demogeluid aan'} onClick={()=>setSound(!sound)}>{sound?<Volume2/>:<VolumeX/>}</button></>}
   <span/>
   {!expanded&&<button aria-label="Kijken op televisie" title="Kijken op televisie" onClick={()=>setModal('tv')}><Tv/></button>}
   <button title="Volledig scherm" aria-label={expanded?'Volledig scherm sluiten':'Volledig scherm'} onClick={()=>{setExpanded(!expanded);if(!expanded||document.fullscreenElement)full(ref.current)}}>{expanded?<Minimize2/>:<Maximize2/>}</button>
  </div>
 </section>
}
export function Board({drawn=[]}){
 return <div className="vs-board" aria-label="Alle bingonummers" role="grid" aria-readonly="true" aria-rowcount={5} aria-colcount={15}>{Array.from({length:5},(_,row)=><div className="vs-number-row" key={row} role="row" aria-rowindex={row+1}><b aria-hidden="true">{letters[row]}</b>{Array.from({length:15},(_,j)=>{const n=row*15+j+1,hit=drawn.includes(n);return <span key={n} role="gridcell" data-number={n} aria-colindex={j+1} aria-label={'Nummer '+n+(drawn.at(-1)===n?', laatst getrokken':hit?', getrokken':', nog niet getrokken')} aria-selected={hit} className={drawn.at(-1)===n?'last':hit?'hit':''}>{n}</span>})}</div>)}</div>
}
export function FamilyPlay({game,marks,toggle,bingo,claimBlocked,remaining,drawn,showModal,go,prefs,onPractice,chooseGame,bookId,setBookId,demo=preview,stream,minimized,miniHidden,hideMini,noSelection,claimHint}){
 const [expanded,setExpanded]=useState(false);
 useEffect(()=>{const esc=e=>{if(e.key==='Escape')setExpanded(false)};document.addEventListener('keydown',esc);return()=>document.removeEventListener('keydown',esc)},[]);
 if(!game&&noSelection)return <div className="vs-loading"><img src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo"/><p>Er is nog geen show beschikbaar.</p><button className="vs-gold" onClick={()=>go('books')}>Naar je boekjes</button></div>;
 if(!game)return <div className="vs-loading"><img src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo"/><span>Je speelkaart wordt klaargezet…</span></div>;
 const latest=drawn.at(-1),recent=drawn.slice(-6,-1).reverse(),goal=game.state.goal,round=Math.max(0,game.state.roundIndex||0),books=game.books.filter(b=>b.admitted&&!b.revokedAt),book=books.find(b=>b.id===bookId)||books[0],cells=book?.cards?.[round]||[],checked=marks[game.id+':'+round+':'+book?.id]||[],pattern=goal?.pattern?.cells||[];
 const done=pattern.length>0&&pattern.every(i=>cells[i]===0||checked.includes(i));
 const live=game.status==='running';
 const studio=<Studio {...{game,latest,prefs,expanded,setExpanded,demo,stream,minimized,hideMini}} setModal={showModal}/>;
 if(new URLSearchParams(location.search).get('tv')==='1')return <main className="vs-tv">{studio}<Board drawn={drawn}/></main>;
 return <main className={minimized?'vs-stream-mini':'vs-play'} hidden={minimized&&miniHidden}>
  {studio}
  {!minimized&&<>
  {live?<section className="vs-draws" aria-label="Getrokken nummers">
   <div className="vs-results"><strong>Vorige ballen</strong>
    <div className="vs-recent">{recent.map(n=><b key={n}>{n}</b>)}</div>
    <button onClick={()=>showModal('balls')} aria-label="Alle getrokken nummers en rondehistorie"><span>{drawn.length} / 75</span><History/></button>
   </div>
   <Board drawn={drawn}/>
   {!demo&&<span className="fam-sr-only" role="status">{latest?'Laatste officiële bal: '+latest:'Nog geen bevestigde nummers'}</span>}
  </section>:<section className="vs-draws vs-coming"><h2>{preview?'De show begint op 31 december om 14.00 uur':game.cancelledAt?'Deze show is geannuleerd.':game.status==='finished'?'Deze show is afgelopen.':showTime(game)}</h2><p>{preview?'Bekijk de repetitie of zet je boekjes alvast klaar.':game.title}</p>{preview?<button className="vs-gold" onClick={chooseGame}>Naar de repetitie</button>:<button className="vs-gold" onClick={()=>go(game.status==='finished'?'prizes':'books')}>{game.status==='finished'?'Bekijk de prijzen':'Bekijk je boekjes'}</button>}</section>}
  <section className="vs-ticket" aria-label="Jouw speelkaart">
   <div className="vs-card-top"><div><h1>Mijn bingokaart</h1>{book&&<small>Boekje #{book.ticket}</small>}</div><button title="Spelregels" onClick={()=>showModal('rules')} aria-label="Spelregels bekijken"><Info size={20}/></button></div>
   {book?<><div className="vs-players" aria-label="Kies een bingokaart">{books.map((b,i)=><button key={b.id} aria-pressed={b.id===book.id} onClick={()=>setBookId(b.id)}><b aria-hidden="true">{b.name?.[0]}</b><span>{b.name}{books.filter(x=>x.profileId===b.profileId).length>1?' #'+b.ticket:''}</span>{b.id===book.id&&<Check size={17} strokeWidth={3}/>}</button>)}</div>
   <div className="vs-card"><div className="vs-letters">{letters.split('').map(v=><b key={v}>{v}</b>)}</div>
    <div className="vs-cells">{cells.map((n,i)=>{const marked=!n||checked.includes(i),goalCell=pattern.includes(i);
     return <motion.button key={book.id+':'+i} type="button" className={(marked?'marked ':'')+(goalCell?'target ':'')+(n===0?'free':'')} aria-label={n?'Nummer '+n+(marked?', afgestreept':''):'Vrij vak'} disabled={n===0} aria-pressed={marked} whileTap={{scale:.88}} onClick={()=>toggle(book.id,i)}>{n||<Star fill="currentColor" strokeWidth={1.7}/>} {n>0&&marked&&<Check className="vs-tick" strokeWidth={4}/>}</motion.button>})}</div>
   </div></>:<div className="vs-coming"><Ticket size={42}/><h2>Je hebt nog geen kaart.</h2><button className="vs-gold" onClick={()=>go('books')}>Naar je boekjes</button></div>}
   {goal&&<button className="vs-goal" title={goal.round+' · Stap '+goal.step+' van '+goal.total} onClick={()=>showModal('rules')}>
    <span className="vs-goal-pattern">{Array.from({length:25},(_,i)=><i key={i} className={pattern.includes(i)?'yes':''}/>)}</span>
    <span><small>Speel voor</small><strong>{goal.pattern.title}</strong></span>
    <span className="vs-gift"><Gift/><span><small>Prijs</small><strong>{goal.prize.title}</strong></span></span>
   </button>}
   {live?<button className={'vs-call'+(done?' complete':'')+(claimHint?' has-hint':'')} disabled={claimBlocked||!book} aria-label={claimHint||'Bingo melden'} onClick={()=>bingo(book.id)}><Sparkles/><b>{claimHint||'BINGO!'}</b><Sparkles/>{remaining>0&&<span>{remaining}s</span>}</button>:<button className="vs-call" onClick={preview?chooseGame:onPractice}>Oefen een ronde</button>}
   <div className="vs-below"><button onClick={onPractice}><WandSparkles size={16}/>Oefenbingo</button><button onClick={()=>showModal('rules')}><BookOpen size={16}/>Spelregels</button></div>
  </section></>}
 </main>
}
