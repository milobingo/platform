'use client';
import {useEffect,useRef,useState} from 'react'
import {motion,MotionConfig,AnimatePresence} from 'motion/react'
import {ArrowRight,Smartphone,ArrowUpRight,CalendarDays,Play,Ticket,Check,Plus,Menu,X,Printer,MonitorPlay,ShoppingBag,LockKeyhole} from 'lucide-react'
import '../welcome.css'

const orderSteps=[
 [Ticket,'Kies je boekjes','Bestel voor iedereen die meespeelt een eigen boekje. Elk boekje bevat vier kaarten.','Bestellen','orders'],
 [Printer,'Leg je stift klaar','Print je boekje of kies voor ophalen. Je vindt de kaarten ook terug in de speelapp.','Mijn boekjes','books'],
 [MonitorPlay,'Speel samen mee','Kijk naar Vlampie en streep de nummers af. Heb je het patroon vol? Druk op de gouden bingoknop.','Naar de speelapp','show']
]
const orderFaq=[
 ['Hoe doe ik met mijn gezin mee?','Maak één gezinsaccount aan. Voeg daarna iedere speler toe en koppel aan elke speler een eigen boekje. Boven de kaart kun je van speler wisselen.'],
 ['Hoeveel rondes spelen we?','Je speelt drie rondes en een finale. Vlampie vertelt bij elk spel welk patroon je moet vullen. De speelapp toont het patroon bij de kaart.'],
 ['Wanneer krijg ik mijn boekje?','Na je bestelling krijg je een betaalverzoek. Zodra de organisatie de betaling heeft bevestigd, staat het boekje bij Mijn boekjes. Ook als je het laat klaarleggen. In deze oefenversie verloopt dit zonder echte betaling.'],
 ['Kan ik op de televisie meekijken?','Open het tv-venster in de speelapp voor een apart studiobeeld. Houd de speelapp bij de hand om je kaart te volgen en bingo te melden. Het tv-venster toont hier een voorbeeld.'],
 ['Wat als ik bingo heb?','Kies de juiste speler en druk direct op BINGO! De regie controleert de kaart. Bij meerdere geldige bingo’s kan een beslisspel de winnaar bepalen.']
]
export default function Website({show, rehearsal=false}){
 const [gameId,setGameId]=useState('');
 const menuButton=useRef(null), previewButton=useRef(null), dialog=useRef(null);
 const url=rehearsal?'/spelen?demo=1&brand=vlampie&tab=':'/spelen?'+(gameId?'spel='+gameId+'&':'')+'tab=';
 useEffect(()=>{
  if(rehearsal)return;
  const id=new URLSearchParams(location.search).get('spel');
  if(id&&/^[a-f0-9-]{36}$/.test(id))setGameId(id);
 },[rehearsal]);
 const [active,setActive]=useState(0),[menu,setMenu]=useState(false),[preview,setPreview]=useState(false);
 const config=show?.config||show?.ordering;
 // Without an identified show, the public page must not promise a checkout.
 // The authenticated player app resolves the sales policy for the selected show.
 const physical=show?.physicalOnly===true||config?.physicalOnly===true;
 const online=!physical&&(rehearsal||config?.enabled===true&&show?.available!==false);
 const salesText=physical?'Boekjes zijn alleen te koop bij de container op het strand.':'Bij strandverkoop koop je een gedrukt boekje bij de container op het strand. In de speelapp zie je de verkoopvorm voor jouw show.';
 const steps=online?orderSteps:[
  [Ticket,'Haal je boekje',salesText,'Mijn boekjes','books'],
  [Smartphone,'Koppel je boekje','Kies een speler en scan de QR-code. Je kunt ook de acht tekens op het boekje invoeren.','Boekje koppelen','books'],
  orderSteps[2]
 ];
 const faq=online?orderFaq:orderFaq.map((entry,i)=>i===2?['Waar krijg ik mijn boekje?',salesText+' Neem voor iedere speler een eigen boekje mee.']:entry);
 const price=config?.unitPriceCents==null?'':new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(config.unitPriceCents/100);
 const d=new Date(show?.date??NaN);
 const zone=rehearsal?{}:{timeZone:'Europe/Amsterdam'};
 const when=show?.date?d.toLocaleDateString('nl-NL',{day:'numeric',month:'long',year:'numeric',...zone}):'31 december',time=show?.date?d.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit',...zone}):'';
 useEffect(()=>{
  if(!menu&&!preview)return;
  const onKey=e=>{
   if(e.key==='Escape'){
    if(preview)setPreview(false);
    else {setMenu(false);menuButton.current?.focus();}
   }else if(preview&&e.key==='Tab'){
    const first=dialog.current?.querySelector('button'), last=dialog.current?.querySelector('a');
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
    if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
   }
  };
  if(menu)document.querySelector('#vw-navigation a')?.focus({preventScroll:true});
  const trigger=previewButton.current;
  const overflow=document.body.style.overflow;
  if(preview)document.body.style.overflow='hidden';
  window.addEventListener('keydown',onKey);
  return ()=>{
   window.removeEventListener('keydown',onKey);
   if(preview){
    document.body.style.overflow=overflow;
    trigger?.focus({preventScroll:true});
   }
  };
 },[menu,preview]);
 return <MotionConfig reducedMotion="user"><div className="vw-site">
 <div className="vw-intro" id="boven">
 <header><a href="#boven"><img src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo"/></a>
 <nav id="vw-navigation" aria-label="Hoofdnavigatie" data-open={menu} onClick={()=>setMenu(false)}><a href="#boven">Home</a><a href="#meespelen">Zo werkt het</a><a href="#boekjes">Bingoboekjes</a><a href="#vragen">Veelgestelde vragen</a></nav>
 <a href={url+'show'} className="vw-toapp"><Smartphone/>Speelapp<ArrowUpRight/></a><button ref={menuButton} aria-controls="vw-navigation" aria-expanded={menu} aria-label="Menu" className="vw-menu" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button></header>
 <main>
  <motion.div initial={{opacity:0,y:15}} animate={{opacity:1,y:0}} transition={{duration:.48}} className="vw-title">
   <div className="vw-date"><CalendarDays/>{when}{time&&<><i/>{time} uur</>}</div>
   <h1>Vlampie’s<br/><em>Oudejaarsbingo</em></h1>
   <p>Vier rondes, mooie prijzen en een spetterende finale. Sluit het jaar af met Vlampie en speel met je hele gezin vanuit huis.</p>
   <div className="vw-actions"><a className="vw-gold" href={url+(online?'orders':'books')}><Ticket/>{!online?'Mijn boekjes':config?'Boekjes bestellen':'Bekijk de boekjes'}</a><button ref={previewButton} aria-haspopup="dialog" onClick={()=>{setMenu(false);setPreview(true)}}><Play size={17} fill="currentColor"/>Bekijk de studio</button></div>
   {rehearsal&&<small>Oefenversie · Bestellen en meespelen met voorbeeldgegevens</small>}
  </motion.div>
  <motion.img initial={{opacity:0,y:25}} animate={{opacity:1,y:0}} transition={{duration:.65,delay:.1}} className="vw-mascot" src="/assets/brand/vlampie.webp" alt="Vlampie houdt nummer 31 omhoog"/>
 </main></div>
 <section id="meespelen" className="vw-content"><span className="vw-label">Samen aan tafel</span><h2>Zo speel je mee</h2>
  <div className="vw-steps">{steps.map(([I,n,t,action,tab],i)=><motion.article key={n} initial={{opacity:0,y:20}} whileInView={{opacity:1,y:0}} viewport={{once:true}} transition={{delay:i*.08}}><div><I/><b>0{i+1}</b></div><h3>{n}</h3><p>{t}</p><a href={url+tab}>{action} <ArrowRight/></a></motion.article>)}</div>
 </section>
 <section className="vw-content vw-book" id="boekjes">
 <div><img loading="lazy" src="/assets/vlampie-print/fold-color-1.webp" alt="Voorzijde van het vouwboekje"/><img loading="lazy" src="/assets/vlampie-print/fold-color-2.webp" alt="Binnenzijde met vier bingokaarten"/></div>
 <article><span className="vw-label">Eén boekje per speler</span><h2>Vier keer kans op bingo</h2><p>Met één boekje speel je alle rondes mee, inclusief de finale. {online?'Kies bij je bestelling hoe je het wilt ontvangen.':'Bewaar je boekje om mee te spelen.'}</p>
 <ul>{['Vier unieke bingokaarten',online?'Zelf printen of laten klaarleggen':'QR-code en persoonlijke boekjescode','Ook in de speelapp beschikbaar'].map(t=><li key={t}><Check/>{t}</li>)}</ul>
 {!online?<a className="vw-gold" href={url+'books'}><Smartphone/>Boekje koppelen</a>:<a className="vw-gold" href={url+'orders'}><ShoppingBag/>{price?'Bestel voor '+price+' per boekje':'Bekijk de boekjes'}</a>}</article></section>
 <section className="vw-content vw-questions" id="vragen"><span className="vw-label">Goed om te weten</span><h2>Veelgestelde vragen</h2>
 {faq.map(([q,a],i)=><article key={q}><button aria-expanded={active===i} onClick={()=>setActive(active===i?-1:i)}>{q}{active===i?<X/>:<Plus/>}</button><AnimatePresence>{active===i&&<motion.div initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}}><p>{rehearsal?a:a.replace(/ (?:In deze oefenversie|Het tv-venster toont hier).*$/,'')}</p></motion.div>}</AnimatePresence></article>)}</section>
 <footer><div><img src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo"/><a href={gameId?'/spelregels?spel='+gameId:'/spelregels/'}>Spelregels</a><a href={url+'family'}>Mijn gezin</a><a href={'/spelen?aanmelden=1&nieuw=1&brand=vlampie'+(gameId?'&spel='+gameId:'')}>Gezin aanmelden</a><a href="/login/"><LockKeyhole size={15}/>Regie</a></div></footer>
 {preview&&<div className="vw-cover" onClick={()=>setPreview(false)}><section ref={dialog} role="dialog" aria-modal="true" aria-label="Studiovoorbeeld" onClick={e=>e.stopPropagation()}><button autoFocus onClick={()=>setPreview(false)} aria-label="Sluiten"><X/></button><img src="/assets/brand/studio.webp" alt="Studio met de bingomolen, Vlampie en de prijzen"/><a className="vw-gold" href={url+'show'}>Probeer de speelapp <ArrowRight/></a></section></div>}
 </div></MotionConfig>
}
