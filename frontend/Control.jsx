import {preview} from './studio-environment.js';
import {bingoApi} from '../public/bingo-api.js';
import React,{useEffect,useState,useRef,createContext,useContext} from 'react';
import {motion,AnimatePresence} from 'motion/react';
import {PanelLeft,LayoutGrid,CalendarDays,Clapperboard,Radio,Camera,Mic2,Shapes,MessagesSquare,Ticket,ShoppingBag,Mail,Users,Settings,ChevronDown,ChevronRight,ArrowUpRight,ArrowRight,Plus,Clock3,Layers3,Play,X,Monitor,BookOpen,Gift,Hand,Timer,Coffee,Flag,Mic,PartyPopper,PanelTop,Globe2,Smartphone,Bell,Check,ArrowLeft,Search,SlidersHorizontal,MonitorPlay,Euro,AlertCircle,Volume2,LogOut,CheckCircle2,FileText,Expand,FlaskConical,Menu,LockKeyhole,UserRound,Ellipsis,ClipboardList,ExternalLink} from 'lucide-react';
import {store} from '../storage.js'
import {Modal} from './components.jsx'
import {readOrderDemo,ORDER_DEMO_EVENT,ORDER_DEMO_KEY} from './order-demo-store.js';
import {planIssues} from '../server/plan-model.js';
export const links=[
 ['Shows', [['overview','Overzicht',LayoutGrid],['shows','Shows',CalendarDays],['script','Draaiboek',Clapperboard],['prizes','Prijzen',Gift]]],
 ['Studio',[['live','Regiestudio',Radio],['showmomenten','Showmomenten',PartyPopper],['studio','Studio & camera’s',Camera],['characters','Presentator',Mic2],['library','Showelementen',Shapes],['audience','Publiek & bellen',MessagesSquare]]],
 ['Beheer',[['books','Bingoboekjes',Ticket],['orders','Bestellingen',ShoppingBag],['people','Deelnemers',Users],['mail','Communicatie',Mail]]]
];
export const navigation=[...links.flatMap(l=>l[1]),['vlampie-v5','Studiotechniek',SlidersHorizontal],['settings','Instellingen',Settings]];
export const familyApp=preview?'/spelen?demo=1&brand=vlampie':'/spelen';
const site='/bingo/';
const controlRoutes=new Set(['live','vlampie-v5']);
const dateFormat=(g,type='date')=>new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',...(type==='time'?{hour:'2-digit',minute:'2-digit'}:{day:'numeric',month:'long',year:'numeric'})}).format(new Date(g.date));
const cash=n=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(n/100);
const OrdersContext=createContext(null);
const demoOrders=()=>readOrderDemo().orders.filter(o=>o.show?.brandId==='vlampie');
function useOrders(section){
 const [orders,setOrders]=useState(()=>preview?demoOrders():null);
 useEffect(()=>{
  if(preview){
   const refresh=()=>setOrders(demoOrders());
   const external=e=>{if(!e.key||e.key===ORDER_DEMO_KEY)refresh()};
   window.addEventListener('storage',external);
   window.addEventListener(ORDER_DEMO_EVENT,refresh);
   return()=>{window.removeEventListener('storage',external);window.removeEventListener(ORDER_DEMO_EVENT,refresh)};
  }
  if(controlRoutes.has(section))return;
  let active=true,loading=false;
  async function refresh(){
   if(loading||document.hidden)return;
   loading=true;
   try{
    const {shows=[],orders=[]}=await bingoApi('/orders');
    const ids=new Set(shows.filter(show=>show.brandId==='vlampie').map(show=>show.id));
    if(active)setOrders(orders.filter(order=>ids.has(order.show?.id)));
   }catch{if(active)setOrders(null)}
   finally{loading=false}
  }
  void refresh();
  const timer=setInterval(refresh,30000);
  document.addEventListener('visibilitychange',refresh);
  return()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
 },[section]);
 return orders;
}
export function Chrome({s,section,title,go,run,choose,windowOpen,menu,setMenu,menuTrigger,sidebar,v5Available,children}){
 const ref=useRef(),field=useRef();
 const [mini,setMini]=useState(()=>store.getItem('vl-narrow')==='1'),[popover,setPopover]=useState(''),[query,setQuery]=useState('');
 const orders=useOrders(section),attention=(orders||[]).filter(o=>['requested','payment_reported'].includes(o.status));
 const focused=controlRoutes.has(section),live=section==='live';
 const toggle=v=>{setQuery('');setPopover(cur=>cur===v?'':v)};
 useEffect(()=>{setPopover('');document.title=title+' · Vlampie’s Oudejaarsbingo'},[section,title]);
 useEffect(()=>{const close=e=>{if(!ref.current?.contains(e.target))setPopover('')};const key=e=>{if(e.key==='Escape')setPopover('');if(!focused&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();toggle('find')}};document.addEventListener('pointerdown',close);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',key)}},[focused]);
 useEffect(()=>{if(popover==='find')field.current?.focus()},[popover])
 const goTo=to=>{go(to);setPopover('');setMenu(false)};
 const shortcuts=[...navigation.filter(([id])=>id!=='vlampie-v5'||preview||v5Available),['script/rounds','Rondes & patronen',Layers3],['script/check','Startcheck',CheckCircle2],['script/cast','Stem & uitspraak',Volume2]].filter(([id,label])=>(id+' '+label).toLowerCase().includes(query.trim().toLowerCase()));
 const prodTitle=s.game.title;
 const operator=preview?'Danny':s.operatorName||'Regie';
 const initials=preview?'DG':operator.split(/\s+/).slice(0,2).map(p=>p.charAt(0)).join('').toUpperCase();
 const profile=()=>toggle('profile');
 const nextLink=(id,label,Icon)=><a aria-label={label} title={label} key={id} href={'#/'+id} onClick={()=>setMenu(false)} aria-current={section===id?'page':undefined}><Icon/><span>{label}</span>{id==='orders'&&attention.length>0&&<em>{attention.length}</em>}</a>;
 return <div className={'vc-layout'+(mini?' vc-mini':'')+(menu?' vc-open':'')+(focused?' vc-full':'')+(live?' vc-onair':'')}>
 {!focused&&<><aside ref={sidebar} className="vc-side" id="mf-workspace-navigation" aria-label="Productiemenu">
  <a className="vc-logo" href="#/overview" aria-label="Vlampie’s Oudejaarsbingo · Overzicht" onClick={()=>setMenu(false)}><img src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo"/><img src="/assets/brand/vlampie.webp" alt=""/></a>
  <button className="vc-close" aria-label="Sluiten" onClick={()=>setMenu(false)}><X/></button>
  <nav aria-label="Hoofdnavigatie">{links.map(([group,items],i)=><section key={group}><h3>{['Productie','Uitzending','Beheer'][i]}</h3>{items.filter(([id])=>id!=='showmomenten'||preview||!s.demo&&s.production==='vlampie').map(row=>nextLink(...row))}</section>)}</nav>
  <footer>{nextLink('settings','Instellingen',Settings)}{preview&&<button onClick={()=>{setMenu(false);choose('prototype')}} title="Oefenomgeving en rollen"><FlaskConical/><span>Oefenomgeving</span><ChevronRight/></button>}</footer>
 </aside>{menu&&<button className="vc-dim" aria-label="Menu sluiten" onClick={()=>setMenu(false)}/>}</>}
 <div className="vc-work" inert={menu?true:undefined}>
 {focused?<header className="vc-blackbar">
   <button onClick={()=>go(live?'overview':'live')} aria-label={live?'Terug naar overzicht':'Terug naar regiestudio'}><ArrowLeft/></button><span className="vc-divider"/>
   <b>{title}</b><span className="vc-current">{prodTitle}</span><span className="vc-practice"><i/>{s.demo?'Repetitie':s.game.status==='running'?(s.game.state.paused?'Gepauzeerd':'Live'):'Regie'}</span>
   <div/>{(preview||!s.demo&&s.production==='vlampie')&&<button className="vx-open" title="Showmomenten" aria-label="Showmomenten" onClick={()=>go('showmomenten')}><PartyPopper/><span>Showmomenten</span></button>}{preview&&live&&s.demo&&<a className="vc-joined" href={familyApp+'&koppel=1&tab=show'} target="_blank" rel="noopener" aria-label="Koppel speelapp" title="Open de speelapp in een tweede tab en start een bingoronde"><Smartphone/><span>Koppel speelapp</span></a>}{(!live||preview||v5Available)&&<button onClick={()=>go(live?'vlampie-v5':'live')} title={live?'Studiotechniek':'Regiestudio'}>{live?<SlidersHorizontal/>:<Radio/>}<span>{live?'Studiotechniek':'Regiestudio'}</span></button>}
   <button title="Uitzendvenster" className="vc-pgm" onClick={()=>run(windowOpen)}><MonitorPlay/><span>Uitzendvenster</span><ArrowUpRight/></button>
 </header>:<header className="vc-head">
   <button className="vc-hamburger" ref={menuTrigger} onClick={()=>{if(matchMedia('(max-width:980px)').matches)setMenu(!menu);else {store.setItem('vl-narrow',mini?'0':'1');setMini(!mini)}}} aria-label="Navigatie in- of uitklappen" aria-controls="mf-workspace-navigation" aria-expanded={menu||!mini}><PanelLeft/><Menu/></button>
   <span className="vc-divider"/><strong>{title}</strong>
   <div className="vc-controls" ref={ref}>
   <a className="vc-out" href={site} target="_blank" rel="noopener" title="Showwebsite"><Globe2/><span>Showwebsite</span><ArrowUpRight/></a>
   <a className="vc-out vc-playapp" href={familyApp} target="_blank" rel="noopener" title="Speelapp"><Smartphone/><span>Speelapp</span><ArrowUpRight/></a>
   <span className="vc-divider"/>
   <button aria-label="Zoeken" title="Zoeken (Ctrl + K)" onClick={()=>toggle('find')}><Search/></button>
   <button aria-label={'Meldingen, '+attention.length+' openstaande acties'} title="Meldingen" onClick={()=>toggle('alerts')}><Bell/>{!!attention.length&&<i/>}</button>
   <button aria-label="Profiel en rollen" className="vc-account" onClick={profile}><b>{initials}</b><ChevronDown/></button>
   <AnimatePresence>{popover&&<motion.div key={popover} initial={{opacity:0,y:-4,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:-3}} transition={{duration:.16}} className="vc-menu">
    {popover==='find'?<><label><Search size={18}/><input ref={field} type="search" placeholder="Zoek een onderdeel…" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&shortcuts[0])goTo(shortcuts[0][0])}}/></label>{shortcuts.map(([id,n,I])=><button key={id} onClick={()=>goTo(id)}><I/>{n}<ChevronRight/></button>)}{!shortcuts.length&&<p>Geen onderdelen gevonden.</p>}</>:popover==='alerts'?<><strong>Openstaande acties</strong>{attention.map(o=><button key={o.id} onClick={()=>goTo('orders')}><ShoppingBag/><span>{o.customerName}<small>{o.status==='requested'?'Betaallink klaarzetten':'Betaling controleren'} · {cash(o.amountCents)}</small></span><ChevronRight/></button>)}{!orders?<p>Bestellingen zijn nu niet beschikbaar.</p>:!attention.length&&<p>Alle bestellingen zijn bijgewerkt.</p>}<button onClick={()=>goTo('orders')}>Alle bestellingen <ArrowRight/></button></>:<>
    <strong>{operator} <small>{preview?'Regisseur · Oefenomgeving':'Regie'}</small></strong>{preview&&<button onClick={()=>{setPopover('');choose('prototype')}}><FlaskConical/>Kies een rol<ChevronRight/></button>}<button onClick={()=>goTo('settings')}><Settings/>Instellingen<ChevronRight/></button><a href={site}><Globe2/>Showwebsite<ArrowUpRight/></a><a href={familyApp}><Smartphone/>Naar de speelapp<ArrowUpRight/></a><a href="/login"><LogOut/>Naar aanmelding<ArrowRight/></a></>}
   </motion.div>}</AnimatePresence>
   </div>
 </header>}
 <OrdersContext.Provider value={orders}>{children}</OrdersContext.Provider>
 {!focused&&<nav className="vc-tabs" aria-label="Snelkoppelingen">{[['overview','Overzicht',LayoutGrid],['script','Draaiboek',Clapperboard],['live','Regie',Radio],['orders','Bestellingen',ShoppingBag]].map(([id,label,I])=><a href={'#/'+id} key={id} aria-current={id===section?'page':undefined}><I/>{label}</a>)}<button onClick={()=>setMenu(true)}><Menu/>Menu</button></nav>}
 </div></div>
}
const kinds={countdown:[Timer,'Aftellen','blue'],welcome:[Mic,'Presentatie','violet'],explanation:[BookOpen,'Speluitleg','teal'],round:[Ticket,'Bingoronde','sun'],pause:[Coffee,'Pauze','red'],finale:[PartyPopper,'Finale','blue'],magic:[Shapes,'Magie','violet']};
function CueDuration({b}){const t=Number(b.duration||b.seconds||0);return t?<time>{String(Math.floor(t/60)).padStart(2,'0')}:{String(t%60).padStart(2,'0')}</time>:<time>{b.type==='round'?b.goals.length+' patronen':(b.text?Math.max(1,Math.ceil(b.text.trim().split(/\s+/).length/2.5))+' sec':'Op cue')}</time>}
function Header({title,action,to}){return <header className="vc-cardhead"><h2>{title}</h2><a href={'#/'+to}>{action}<ArrowRight/></a></header>}
export function Dashboard({s,engine,choose,run,go,windowOpen}){
 const g=s.game,orders=useContext(OrdersContext),[all,setAll]=useState(false);
 const rounds=g.plan.blocks.filter(b=>b.type==='round'),bookCount=g.books.filter(b=>!b.revokedAt).length;
 const people=new Set(g.books.filter(b=>b.admitted&&!b.revokedAt&&(b.name||b.accountId)).map(b=>b.profileId||b.name||b.accountId)).size;
 const status=g.cancelledAt?'Geannuleerd':g.status==='running'?(g.state.paused?'Gepauzeerd':s.demo?'In repetitie':'Live'):g.status==='finished'?'Afgelopen':'In voorbereiding';
 const tiles=[
 [Users,'Deelnemers',people,'people','blue'],[Ticket,'Bingoboekjes',bookCount,'books','violet'],[ShoppingBag,'Bestellingen',orders?.length??'—','orders','sun'],[Euro,'Ontvangen',orders?cash(orders.filter(o=>o.status==='fulfilled').reduce((n,o)=>n+o.amountCents,0)):'—','orders','teal']];
 const checks=[['Draaiboek',!planIssues(g.plan).length,'script'],['Bingoboekjes',bookCount>0,'books'],['Deelnemers',people>0,'people'],['Uitzendvenster',!!s.outputConnected,'output'],['Presentatorstem',!!s.apiStatus?.configured,'settings']];
 const count=checks.filter(c=>c[1]).length;
 const showMoment=i=>{engine.selectedCue=i;engine.emit();go('script/timeline')};
 return <div className="vc-dashboard">
 <section className="vc-mast">
   <img className="vc-star" src="/assets/brand/vlampie.webp" alt="Vlampie met bingobal 31" fetchPriority="high"/>
   <div className="vc-sparkles" aria-hidden>{[0,1,2,3,4,5,6].map(i=><i key={i}/>)}</div>
   <div className="vc-masttext"><button className="vc-status" title="Andere show kiezen" onClick={()=>go('shows')}><i/>{status}<ChevronDown size={14}/></button>
    <h1>{g.title}</h1>
    <div className="vc-date"><span><CalendarDays/>{dateFormat(g)}</span><b/><span><Clock3/>{dateFormat(g,'time')} uur</span><b/><span><Layers3/>{rounds.length} {rounds.length===1?'ronde':'rondes'}</span></div>
    <div className="vc-cta"><button className="vc-gold" onClick={()=>go('live')}><Radio/>Open regiestudio</button><button onClick={()=>go('script')}><Clapperboard/>Draaiboek</button></div>
   </div>
 </section>
 <div className="vc-metrics">{tiles.map(([I,n,value,link,color],i)=><motion.a key={n} className={'vc-metric vc-'+color} href={'#/'+link} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:.05+i*.04,duration:.32}}><span><I/></span><div><small>{n}</small><b>{value}</b></div><ChevronRight/></motion.a>)}</div>
 <div className="vc-cols">
   <section className="vc-panel vc-agenda"><Header title="Draaiboek" action="Alles bekijken" to="script"/>
    <div className="vc-agenda-rows">{g.plan.blocks.slice(0,all?undefined:6).map((b,i)=>{const [I,label,color]=kinds[b.type]||[Clapperboard,'Showmoment','blue'];return <button key={b.id} onClick={()=>showMoment(i)} className={'vc-cue vc-'+color}>
    <em>{String(i+1).padStart(2,'0')}</em><span><I/></span><div><b>{b.title}</b><small>{label}</small></div><CueDuration b={b}/><ChevronRight/></button>})}</div>
    {g.plan.blocks.length>6&&<button className="vc-more" onClick={()=>setAll(!all)}>{all?'Minder tonen':'Nog '+(g.plan.blocks.length-6)+' showmomenten'}<ChevronDown size={16} style={all?{rotate:'180deg'}:{}}/></button>}
   </section>
   <div className="vc-stack">
    <section className="vc-panel vc-preview"><Header title="Studiobeeld" action="Camera’s" to="studio"/>
     <button onClick={()=>run(windowOpen)} aria-label="Open uitzendvenster"><img src="/assets/brand/studio.webp" alt="Vlampie in de studio"/><span><Play size={22} fill="currentColor"/></span><small><i/>Voorbeeld</small><Expand size={18}/></button>
    </section>
    <section className="vc-panel vc-preflight"><Header title="Voorbereiding" action="Startcheck" to="script/check"/>
     <div className="vc-meter" role="progressbar" aria-label="Voorbereiding" aria-valuenow={count} aria-valuemax={checks.length}>{checks.map(([name],i)=><i key={name} data-on={i<count}/>)}</div>
     {checks.map(([name,ok,to])=><button key={name} onClick={()=>to==='output'?run(windowOpen):go(to)}>{ok?<CheckCircle2 size={17}/>:<span/>}{name}<small>{ok?'Gereed':to==='output'?'Openen':'Instellen'}</small><ChevronRight size={14}/></button>)}
    </section>
   </div>
 </div>
 </div>
}
