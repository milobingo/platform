import {bookLinkingOpen} from '../server/book-eligibility.js';
import FamilyCallConsent from './FamilyCallConsent.jsx';
import {familyEntry,familyRegistration} from './family-entry.js';
import {store as localStorage} from '../storage.js';
import {supportsV3} from '../server/bingo-model.js';
import {BookletDownload} from './BookletPrint.jsx';
import {safeV5Announcement} from '../public/vlampie-v5-announcement.js';
import React,{useCallback,useEffect,useId,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {AnimatePresence,motion,MotionConfig} from 'motion/react';
import {Sparkles,Play,Ticket,Users,Gift,Plus,ArrowRight,Mail,ChevronLeft,LogOut,Check,Download,Radio,Wifi,WifiOff,Clock,ShieldCheck,QrCode,MessageCircle,X,Info,Camera,RefreshCw,BookOpen,Star,Phone,Volume2} from 'lucide-react';
import {playerApi,authApi,dateLabel} from './player-api.js';
import {LiveChat} from '../public/live-chat.js';
import {applyBrand} from '../public/brand-ui.js';
import './family.css';
import {FamilyParticipation,MemoryCard,QrScanner,usePlayerCall} from './FamilyExtras.jsx';
import {YouTubeController} from './youtube-player.js';
import YouTubeBroadcast from './YouTubeBroadcast.jsx';
import FamilyLiveCall from './FamilyLiveCall.jsx';
import {selectFamilyGameId,familyBrandId,vlampieArt} from './family-brand.js';
import './family-show.css';
import {isFamilyDemo,familyDemoFetch,familyDemoPdf,resetFamilyDemo} from './family-demo.js';
import SpelerTour from './SpelerTour.jsx';
import {Topbar,FamilyPlay} from './FamilyPlay.jsx';
import './family-responsive.css';
import './family-header.css';
import {familyPrizeAwards} from './family-prizes.js';
import FamilyOrders,{isPhysicalOnly,physicalSalesNotice} from './FamilyOrders.jsx';
import {lockFamilyDialogScroll} from './family-dialog-scroll.js';
import './family-refinement.css';
import FamilyMailPreferences from './FamilyMailPreferences.jsx';
import {freezeClaimDialog,claimDialogCurrent,familyClaimState} from './family-claim.js';
import './family-live-controls.css';
import FamilyViewingPreferences from './FamilyViewingPreferences.jsx';
import {readFamilyViewing,saveFamilyViewing} from './family-accessibility.js';
import './family-accessibility.css';
import {FamilyPlayers,FamilyRegistration,PlayerEditor} from './FamilyProfiles.jsx';
import {FamilyLiveFeed} from './family-live-feed.js';
import {ProgramBroadcastController} from './program-broadcast-player.js';
import {programBroadcastRequest,programVisibleDrawn} from './program-broadcast-api.js';
import ProgramBroadcast,{ProgramTvBoard} from './ProgramBroadcast.jsx';
import FamilyBooks,{BookScanWizard,familyBooksAvailable} from './FamilyBooks.jsx';

const params=new URLSearchParams(location.search),demoMode=isFamilyDemo();
const preview=typeof __VLAMPIE_DEV__!=='undefined'&&__VLAMPIE_DEV__;
const requested=params.get('spel');
const previewGame=requested?.startsWith('vlampie-')?requested:['orders','purchases'].includes(params.get('tab'))?'vlampie-order-demo-show':'';
const initialGame=preview?previewGame:requested||'';
const ownShows=rows=>(rows||[]).filter(g=>familyBrandId(g)==='vlampie');
document.title="Vlampie’s Oudejaarsbingo · Familie-app";
const otpStorageKey=demoMode?'mf-family-demo-otp':'vlampie-otp',pendingStorageKey=demoMode?'mf-family-demo-pending-book':'vlampie-pending-book';
const getStored=(storage,key,fallback)=>{try{return JSON.parse(storage.getItem(key)||'null')??fallback;}catch{return fallback;}};
const putStored=(storage,key,value)=>{try{if(value===null)storage.removeItem(key);else storage.setItem(key,JSON.stringify(value));}catch{}};
const IconButton=({label,children,...props})=><button className="fam-icon-button" aria-label={label} title={label} {...props}>{children}</button>;
const Empty=({icon:Icon=Sparkles,title,children,action})=><div className="fam-empty"><span><Icon size={27}/></span><h3>{title}</h3><p>{children}</p>{action}</div>;
const Pattern=({pattern})=><div className="fam-pattern" aria-label={pattern?.title||'Speelpatroon'}>{Array.from({length:25},(_,i)=><i key={i} className={pattern?.cells?.includes(i)?'on':i===12?'free':''}>{i===12?'✦':''}</i>)}</div>;

export function Dialog({title,eyebrow='VLAMPIE’S OUDEJAARSBINGO',children,onClose}){
 const titleId=useId(),ref=useRef(null),returnTo=useRef(document.activeElement),closeRef=useRef(onClose);
 closeRef.current=onClose;
 useEffect(()=>{
   const view=window.visualViewport,layer=ref.current?.parentElement;
   if(!view||!layer)return;
   const update=()=>{if(view.scale!==1)return;layer.style.setProperty('--vis-top',view.offsetTop+'px');layer.style.setProperty('--vis-height',view.height+'px')};
   update();view.addEventListener('resize',update);view.addEventListener('scroll',update);
   return()=>{view.removeEventListener('resize',update);view.removeEventListener('scroll',update)};
 },[]);
 useEffect(()=>{const root=ref.current,unlock=lockFamilyDialogScroll();root?.querySelector('button,input,select')?.focus();const onKey=e=>{if(document.querySelector('dialog.vl-tour[open]'))return;if(e.key==='Escape'){e.preventDefault();closeRef.current();}if(e.key==='Tab'){const items=[...root.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]')];if(!items.length)return;if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0]?.focus();}}};root?.addEventListener('keydown',onKey);return()=>{root?.removeEventListener('keydown',onKey);unlock();if(!document.querySelector('[role="dialog"][aria-modal="true"]'))returnTo.current?.focus?.({preventScroll:true});};},[]);
 return <div className={'fam-modal-backdrop '+(title==='Showchat'?'vs-chat-layer':'')} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><motion.section ref={ref} initial={{opacity:0,y:18,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:12}} className="fam-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}><header className="fam-modal-heading"><div><span className="fam-eyebrow">{eyebrow}</span><h2 id={titleId}>{title}</h2></div><IconButton label="Sluiten" onClick={onClose}><X size={20}/></IconButton></header><div className="fam-modal-body">{children}</div></motion.section></div>;
}

export function Chat({game,profiles,brand='vlampie'}){
 const root=useRef(null),chat=useRef(null);
 useEffect(()=>{try{applyBrand({brandId:'vlampie'});}catch{}chat.current=new LiveChat({root:root.current,compact:true,quickReactions:true,...(demoMode?{fetcher:familyDemoFetch,streaming:false,simulated:true}:{})});return()=>{chat.current?.dispose();chat.current=null;};},[]);
 useEffect(()=>{try{applyBrand({brandId:'vlampie'});}catch{}chat.current?.setGame(game?.id||'',{profiles});},[game?.id,game?.brandId,profiles,brand]);
 return <section className="fam-panel fam-chat" aria-label="Showchat"><div ref={root}/></section>;
}

function FamilyAuthOptions({busy,run}){
 const [options,setOptions]=useState({});
 useEffect(()=>{if(demoMode)return;const controller=new AbortController();fetch('/api/auth/session',{cache:'no-store',signal:controller.signal}).then(r=>r.json()).then(setOptions).catch(()=>{});return()=>controller.abort();},[]);
 const google=()=>run(async()=>{
   const next=new URL(location.href);
   next.searchParams.delete('boek');
   const response=await fetch('/auth/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({next:next.pathname+next.search})});const data=await response.json();if(!response.ok)throw Error(data.error?.message||'Aanmelden met Google is nog niet beschikbaar.');location.assign(data.url);});
 return <>{options.configured&&<button className="fam-button secondary" disabled={busy} onClick={google}>Verder met Google</button>}{options.localAvailable&&<a className="fam-button secondary" href="/login?next=%2Fspelen">Lokaal oefenen met een ouderaccount</a>}</>;
}

function AuthScreen({stage,challenge,setChallenge,session,onReady,setStage,run,busy,error,notice,brand,selected}){
 const [email,setEmail]=useState(challenge?.email||(preview?'familie.jansen@voorbeeld.invalid':'')),[code,setCode]=useState(''),[now,setNow]=useState(Date.now());
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
 const request=()=>run(async()=>{const r=await authApi('/request-code',{email,gameId:selected||initialGame});const c={...r,email};setChallenge(c);putStored(sessionStorage,otpStorageKey,c);setStage('code');setCode('');});
 const art=vlampieArt;
 if(stage==='onboarding')return <FamilyRegistration profiles={session?.family?.profiles} demo={demoMode} busy={busy} error={error}
  onSave={body=>run(async()=>{await authApi('/onboarding',{brandId:brand,...body});await onReady(true);})}/>;
 return <div className="fam-auth-layout"><div className="fam-auth-world"><div className="fam-auth-orbit" aria-hidden="true"/><a className="fam-auth-brand" href={'/spelen?'+(demoMode?'demo=1&':'')+'brand='+brand+(selected?'&spel='+encodeURIComponent(selected):'')}><img className="fam-auth-logo" src={art.logo} alt={art.title}/><span>OUDEJAARSBINGO</span></a><div className="fam-auth-copy"><span className="fam-eyebrow"><Sparkles size={15}/> KOM ER GEZELLIG BIJ</span><h1>Samen het jaar uit.<br/><em>Met Vlampie!</em></h1><p>Speel vier rondes mee, streep je nummers af en roep zo hard als je kunt BINGO!</p><div><span><ShieldCheck size={16}/> Eén account voor het gezin</span><span><Ticket size={16}/> Ieder een eigen boekje</span></div></div><img className="fam-auth-milo" src={art.mascot} alt=""/><span className="fam-auth-star one" aria-hidden="true">✦</span><span className="fam-auth-star two" aria-hidden="true">✧</span><span className="fam-auth-ticket"><Star size={16}/> Samen op de eerste rij</span></div><main className="fam-auth-panel"><div className="fam-auth-card">
  {stage==='loading'?<><div className="fam-loader"/><h2>We zetten je plek klaar…</h2><p>Je account en boekjes worden opgehaald.</p></>:stage==='code'?<><button className="fam-back" onClick={()=>setStage('signin')}><ChevronLeft size={17}/> Ander e-mailadres</button><span className="fam-auth-symbol"><Mail/></span><span className="fam-eyebrow">EVEN JE E-MAIL KIJKEN</span>{preview?<><h2>Voer je testcode in.</h2><p>Gebruik <strong>123456</strong> voor dit voorbeeld. Er gaat geen e-mail naar {challenge?.email}.</p></>:<><h2>Je code is onderweg.</h2><p>Vul de zes cijfers in die we naar <strong>{challenge?.email}</strong> hebben gestuurd.</p></>}<form onSubmit={e=>{e.preventDefault();run(async()=>{await authApi('/verify-code',{challengeId:challenge?.challengeId,code:code.trim()});putStored(sessionStorage,otpStorageKey,null);setChallenge(null);await onReady();});}}><label>Jouw inlogcode<input className="fam-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))} placeholder="000000" autoFocus/></label><button className="fam-button primary" disabled={busy||now>=(challenge?.expiresAt||0)}>{busy?'Code controleren…':'Kom binnen'}<ArrowRight size={18}/></button></form><div className="fam-auth-resend"><button type="button" disabled={busy||now<(challenge?.resendAt||0)} onClick={request}>{now<(challenge?.resendAt||0)?`Opnieuw versturen over ${Math.ceil((challenge.resendAt-now)/1000)}s`:'Stuur een nieuwe code'}</button>{now>=(challenge?.expiresAt||0)&&<p>Deze code is verlopen. Vraag hierboven een nieuwe aan.</p>}</div></>:<><span className="fam-auth-symbol"><Ticket/></span><span className="fam-eyebrow">DE SHOW BEGINT SAMEN</span><h2>Welkom bij de bingo!</h2><p>{preview?'Probeer de inlogstappen met het voorbeeldadres. Je code verschijnt op het volgende scherm.':'Log in met je e-mailadres. Je ontvangt een code en hoeft geen wachtwoord te onthouden.'}</p><form onSubmit={e=>{e.preventDefault();request();}}><label>E-mailadres<input type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="jij@voorbeeld.nl" autoComplete="email"/></label><button className="fam-button primary" disabled={busy}>{busy?'Code versturen…':'Stuur mijn inlogcode'}<ArrowRight size={18}/></button></form>{preview?<><a href={'/spelen?demo=1&brand='+brand} className="fam-button secondary">Direct naar het voorbeeldgezin</a>
  <a className="fam-text-button" href={'/spelen?demo=1&aanmelden=1&nieuw=1&brand='+brand}>Aanmelden als nieuwe speler</a><a href="/" className="fam-text-button">Terug naar de regie</a></>:<FamilyAuthOptions busy={busy} run={run}/>}{selected&&<a className="fam-text-button" href={'/spelregels?spel='+encodeURIComponent(selected)} target="_blank" rel="noopener noreferrer">Lees de bindende spelregels vóór deelname</a>}<div className="fam-assurance"><ShieldCheck size={18}/><span>Een ouder of verzorger beheert de boekjes voor het hele gezin.</span></div></>}
  {(error||notice)&&<div className={'fam-notice '+(error?'error':'')} role={error?'alert':'status'}>{error||notice}</div>}
 {stage==='signin'&&<a href="/spelen?oefenen=1" className="fam-text-button" target="_blank" rel="noopener">? Oefen met Vlampie</a>}
 </div><p className="fam-auth-foot">Vlampie’s Oudejaarsbingo</p></main></div>;
}

// A shared practice link never mounts the session, scanner, call or live-game hooks.
// Existing QR links keep their normal path, even if a practice parameter is added.
export default function FamilyApp(){
 if(params.get('oefenen')==='1'&&!params.has('boek')&&!params.has('spel'))return <Oefenplek/>;
 return <Gezinsapp/>;
}
function Oefenplek(){
 const [step,choose]=useState('menu');
 if(step==='register')return <div className="family-app vs-auth" data-brand="vlampie">
  <FamilyRegistration demo onSave={()=>choose('welcome')}/>
 </div>;
 return <div className="vs-shell vl-practice-home">
  <section>
   <img src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo"/>
   <h1>Oefenmodus</h1>
   <p>Alleen voor de lol! Hier kun je rustig oefenen met verzonnen gegevens.</p>
   <button onClick={()=>choose('menu')}>Rondleiding met Vlampie</button>
   <button onClick={()=>choose('register')}>Een oefengezin invullen</button>
   <a href="/spelen">Naar de echte spelersapp</a>
  </section>
  {step&&<SpelerTour accountId="guest" start={step} screen="show" onClose={()=>choose('')} guest onRegister={()=>choose('register')}/>}
 </div>;
}
function Gezinsapp(){
 const [pending]=useState(()=>demoMode
   ? {gameId:initialGame,token:''}
   : familyEntry(params,getStored(sessionStorage,pendingStorageKey,null)));
 const [bookToken,setBookToken]=useState(pending.token),[selected,setSelected]=useState(pending.gameId);
 const [stage,setStage]=useState('loading'),[session,setSession]=useState(null),[games,setGames]=useState([]),[game,setGame]=useState(null),[challenge,setChallenge]=useState(()=>getStored(sessionStorage,otpStorageKey,null));
 const [requestedBookSection,setBookSection]=useState(bookToken?'cards':params.get('tab')==='orders'?'new':
   params.get('tab')==='purchases'||params.get('bestelling')?'orders':'cards');
 const selectedShow=games.find(show=>show.id===selected);
 const physicalOnly=isPhysicalOnly(selectedShow)||isPhysicalOnly(game);
 // Older links to the shop still belong to this exact show.
 const bookSection=physicalOnly&&requestedBookSection==='new'?'cards':requestedBookSection;
 const [tab,setTab]=useState(bookToken||params.get('bestelling')||['orders','purchases','books'].includes(params.get('tab'))?'books':['participate','family','prizes'].includes(params.get('tab'))?params.get('tab'):'show'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[modal,setModal]=useState(''),[connection,setConnection]=useState('connecting'),[now,setNow]=useState(Date.now()),[offset,setOffset]=useState(0),[brand,setBrand]=useState(()=>familyBrandId('vlampie'));
 const [help,setHelp]=useState('');
 const ticketKey=session?.accountId&&selected?'vl-lot:'+session.accountId+':'+selected:'';
 const [ticket,setTicket]=useState(null);
 const savedTicket=useMemo(()=>ticketKey?getStored(localStorage,ticketKey,''):'',[ticketKey]);
 const bookId=ticket?.key===ticketKey?ticket.id:savedTicket;
 const setBookId=id=>{
  if(!id){setTicket(null);return;}
  setTicket({key:ticketKey,id});
  if(ticketKey)putStored(localStorage,ticketKey,id);
 };
 const [historyRound,setHistoryRound]=useState(null);
 const [miniHidden,setMiniHidden]=useState(false);
 const [qrInvalid,setQrInvalid]=useState(!!pending.invalid);
 useEffect(()=>{
   if(stage!=='ready'||!selected||params.get('tv')==='1')return;
   const dest=new URL(location.href),target=tab==='books'?(bookSection==='orders'?'purchases':bookSection==='new'?'orders':'books'):tab;
   if(target==='show')dest.searchParams.delete('tab');else dest.searchParams.set('tab',target);
   if(target!=='purchases')dest.searchParams.delete('bestelling');
   if(preview&&dest.searchParams.has('brand'))dest.searchParams.set('brand','vlampie');
   if(dest.searchParams.get('spel')!==selected)dest.searchParams.set('spel',selected);
   if(dest.href!==location.href)history.replaceState({},'',dest);
 },[stage,tab,bookSection,selected]);
 useEffect(()=>{if(stage==='ready'&&(params.get('voorkeuren')||params.get('tab')==='account'))setModal('account');},[stage]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),4200);return()=>clearTimeout(t)},[notice]);
 const [viewing,setViewing]=useState(()=>({brandId:brand,value:readFamilyViewing(brand)}));
 const viewingPreferences=viewing.brandId===brand?viewing.value:readFamilyViewing(brand);
 const changeViewing=value=>setViewing({brandId:brand,value:saveFamilyViewing(brand,value)});
 const [viewedRound,setViewedRound]=useState(null),[marks,setMarks]=useState({}),[linkProfile,setLinkProfile]=useState(''),[code,setCode]=useState(''),[claimBookId,setClaimBookId]=useState(''),[claimMessage,setClaimMessage]=useState(''),[claimDialog,setClaimDialog]=useState(null),[practice,setPractice]=useState(false),[greetingProfile,setGreetingProfile]=useState('');
 const selectedRef=useRef(selected),sessionRef=useRef(session),gameRef=useRef(game),polling=useRef(false),mounted=useRef(true),operation=useRef(false);
 useEffect(()=>{selectedRef.current=selected;},[selected]);useEffect(()=>{sessionRef.current=session;},[session]);useEffect(()=>{gameRef.current=game;},[game]);
 const feed=useRef(null),brandHints=useRef(new Map());if(!feed.current)feed.current=new FamilyLiveFeed(playerApi);
 const profiles=session?.family?.profiles||[],family=session?.family||{};
 const familyBookFlow=familyBooksAvailable(game)&&!demoMode;
 const [profileEditor,setProfileEditor]=useState({});
 const prizeAwards=familyPrizeAwards(game?.results),myPrizeAwards=prizeAwards.filter(award=>award.mine),otherPrizeAwards=prizeAwards.filter(award=>!award.mine);
 const close=useCallback(()=>{globalThis.dispatchEvent(new Event('vlampie:close-book-workflow'));setModal('');setClaimMessage('');setClaimDialog(null);},[]);
 const run=useCallback(async(fn,success='')=>{if(operation.current)return;operation.current=true;setBusy(true);setError('');setNotice('');try{await fn();if(success)setNotice(success);}catch(e){if(mounted.current)setError(e.message||'Dit lukte nog niet. Probeer opnieuw.');}finally{operation.current=false;if(mounted.current)setBusy(false);}},[]);
 const youtube=useMemo(()=>new YouTubeController(),[]),programme=useMemo(()=>new ProgramBroadcastController(),[]);
 const [programConfig,setProgramConfig]=useState(null),[heardTvBall,setHeardTvBall]=useState(null);
 const programEnabled=!demoMode&&(game?.brandId==='milo'||game?.brandId==='vlampie'&&game?.callProfile==='vlampie-v5-prepared-v1'&&game?.programBroadcast?.privateRehearsal===true)&&game?.programBroadcast?.enabled===true;
 const broadcast=programEnabled?programme:youtube;
 const programPlayback=useSyncExternalStore(programme.subscribe,programme.getSnapshot);
 const remoteTv=programEnabled&&(programPlayback.castMayBeActive||programme.gameId===game?.id&&(programPlayback.castActive||programPlayback.airplayActive));
 const visibleDrawn=programVisibleDrawn(game,remoteTv,heardTvBall);
 useEffect(()=>{
  if(!programEnabled||stage!=='ready')return;
  const controller=new AbortController();let fetching=false;
  const refresh=async()=>{if(fetching||controller.signal.aborted)return;fetching=true;try{const config=await programBroadcastRequest(game.id,'status',{signal:controller.signal});if(!controller.signal.aborted)setProgramConfig({...config,gameId:game.id});}catch{}finally{fetching=false;}};
  void refresh();const timer=setInterval(()=>void refresh(),5000);return()=>{controller.abort();clearInterval(timer);};
 },[programEnabled,stage,game?.id]);
 const callState=usePlayerCall({game,accountId:session?.accountId,enabled:stage==='ready'&&!demoMode,onNotice:message=>setNotice(message),broadcast});
 useEffect(()=>()=>{youtube.dispose();programme.dispose();},[youtube,programme]);
 const acceptGame=useCallback((data,id,account=sessionRef.current?.accountId)=>{if(!mounted.current||selectedRef.current!==id||sessionRef.current?.accountId!==account)return;setGame(old=>old?.id===id&&(old.revision||0)>(data.game?.revision||0)?old:data.game);if(demoMode&&data.game){const snapshot=data.game,index=Math.max(0,snapshot.state.roundIndex||0);setMarks(old=>{let next=old;for(const book of snapshot.books||[]){const key=id+':'+index+':'+book.id;if(!Object.hasOwn(old,key)){if(next===old)next={...old};next[key]=(book.cards[index]||[]).flatMap((n,i)=>n!==0&&snapshot.state.drawn.includes(n)?[i]:[]);}}return next;});}if(data.family)setSession(old=>old?{...old,family:data.family}:old);if(data.serverTime){const receivedAt=Date.now();setOffset(data.serverTime-receivedAt);setNow(receivedAt);}},[]);
 const loadGame=useCallback(async(id)=>{if(!id){setGame(null);return;}const brandId=gameRef.current?.id===id?gameRef.current.brandId:brandHints.current.get(id)||familyBrandId('vlampie');const account=sessionRef.current?.accountId;const r=await feed.current.read(id,brandId);if(sessionRef.current?.accountId!==account)return;acceptGame(r,id,account);},[acceptGame]);
 const initialize=useCallback(async()=>{
  setError('');setConnection('connecting');const s=await authApi('/session');if(!mounted.current)return;
  if(!s.authenticated||(params.get('aanmelden')==='1'&&!['supabase','local','demo'].includes(s.method))){setSession(null);setStage(challenge?.expiresAt>Date.now()?'code':'signin');setConnection('online');return;}
  setSession(s);sessionRef.current=s;feed.current.setAccount(s.accountId);
  if(s.needsOnboarding){setStage('onboarding');return;}
  const list=ownShows((await playerApi('/games')).games);if(!mounted.current)return;setGames(list);for(const entry of list)brandHints.current.set(entry.id,familyBrandId(entry));
  if(s.authenticated&&params.has('aanmelden')){const clean=new URL(location.href);['aanmelden','nieuw','login'].forEach(k=>clean.searchParams.delete(k));history.replaceState({},'',clean);}
  const id=selectFamilyGameId(list,{requestedId:demoMode&&!list.some(g=>g.id===selectedRef.current)?'':selectedRef.current,brandHint:'vlampie'});selectedRef.current=id;setSelected(id);
  const stored=getStored(localStorage,'mf-player-marks:'+s.accountId,{});setMarks(stored);
  setLinkProfile(s.family.profiles[0]?.id||'');setGreetingProfile(s.family.profiles[0]?.id||'');setStage('ready');
  try{await loadGame(id);setConnection('online');}
  catch(e){
   if(e.status===401)throw e;
   if(!mounted.current||selectedRef.current!==id)return;
   setConnection('offline');setTab('books');
   setError(e.message||'Deze show kon niet worden geladen.');
  }
 },[challenge,loadGame]);
 const initializeRef=useRef(initialize);initializeRef.current=initialize;
 useEffect(()=>{mounted.current=true;initializeRef.current().catch(e=>{if(mounted.current){setError(e.message);setStage('signin');setConnection('offline');}});return()=>{mounted.current=false;};},[]);
 useEffect(()=>{const id=selectedRef.current;if(id)authApi('/brand?game='+encodeURIComponent(id)).then(r=>{if(mounted.current&&selectedRef.current===id)setBrand(familyBrandId(r.brandId));}).catch(()=>{});},[selected]);
 useEffect(()=>{
   if(bookToken&&selected)putStored(sessionStorage,pendingStorageKey,{gameId:selected,token:bookToken});
   else if(!demoMode&&(params.has('boek')||params.has('spel')))putStored(sessionStorage,pendingStorageKey,null);
 },[bookToken,selected]);
 useEffect(()=>{if(!game)return;const id=familyBrandId(game);setBrand(id);try{applyBrand({brandId:'vlampie'});}catch{}},[game?.id,game?.brandId]);
 useEffect(()=>{if(stage!=='ready')return;const tick=setInterval(()=>setNow(Date.now()),1000);let catalogAt=0,failures=0,nextAttempt=0;const refresh=async()=>{if(Date.now()<nextAttempt||polling.current||operation.current||!sessionRef.current)return;polling.current=true;try{const account=sessionRef.current.accountId;if(Date.now()-catalogAt>=30000){const [identity,list]=await Promise.all([playerApi('/me'),playerApi('/games')]);if(!mounted.current||sessionRef.current?.accountId!==account)return;setSession(old=>({...old,accountId:identity.accountId,family:identity.family,host:identity.host}));setGames(ownShows(list.games));for(const entry of list.games||[])brandHints.current.set(entry.id,familyBrandId(entry));catalogAt=Date.now();}await loadGame(selectedRef.current);failures=0;nextAttempt=0;setConnection('online');}catch(e){if(!mounted.current)return;nextAttempt=Date.now()+Math.min(30000,3000*2**Math.min(++failures,4));setConnection('offline');if(e.status===401){feed.current.clear();setStage('signin');setSession(null);sessionRef.current=null;setGame(null);}setError(e.message);}finally{polling.current=false;}};const reconnect=()=>{nextAttempt=0;void refresh();};const timer=setInterval(refresh,3000);addEventListener('online',reconnect);return()=>{clearInterval(timer);clearInterval(tick);removeEventListener('online',reconnect);};},[stage,loadGame]);

 useEffect(()=>{if(stage!=='ready'||!session?.accountId)return;putStored(localStorage,'mf-player-marks:'+session.accountId,marks);},[stage,marks,session?.accountId]);
 const changeGame=id=>run(async()=>{if(callState.active||callState.mediaActive)throw Error('Rond eerst je belmoment af voordat je van show wisselt.');if(bookToken&&id!==selected)throw Error('Koppel eerst het gescande boekje. Het hoort bij de geselecteerde show.');selectedRef.current=id;setSelected(id);setViewedRound(null);setHistoryRound(null);setBookId('');setCode('');setMiniHidden(false);setGame(null);setError('');const url=new URL(location.href);if(id)url.searchParams.set('brand',brandHints.current.get(id)||brand);if(id)url.searchParams.set('spel',id);else url.searchParams.delete('spel');history.replaceState({},'',url);await loadGame(id);});
 const serverNow=now+offset,v5Announcement=game?.callProfile==='vlampie-v5-prepared-v1'?safeV5Announcement(game.v5Announcement,'players',now+offset):null,w=game?.state?.window,remaining=w?.status==='open'?Math.max(0,Math.ceil((w.endsAt-serverNow)/1000)):0;
 const cooldown=Math.max(0,Math.ceil(((family.cooldowns?.[selected]||0)-serverNow)/1000)),emptyWait=Math.max(0,Math.ceil(((game?.production?.emptyRestriction?.until||0)-serverNow)/1000));
 const blocked=!!(family.blocked||family.blockedGames?.[selected]),admitted=(game?.books||[]).filter(b=>b.admitted&&!b.revokedAt);
 const canBingo=!!game&&game.status==='running'&&['running','window'].includes(game.state.phase)&&!!game.state.goal&&admitted.length>0&&!blocked&&!cooldown&&!emptyWait;
 const {title:brandName,logo}=vlampieArt;
 const round=Math.min((game?.rounds?.length||1)-1,Math.max(0,viewedRound??game?.state.roundIndex??0));
 const roundTitle=game?.rounds?.[round]?.title||'Ronde 1';
 const activeGoal=game?.state.goal,latest=visibleDrawn.at(-1);
 const clearScan=()=>{
   setBookToken('');setQrInvalid(false);
   putStored(sessionStorage,pendingStorageKey,null);
   const url=new URL(location.href);
   url.searchParams.delete('boek');
   history.replaceState({},'',url);
 };
 const link=async e=>{
   e.preventDefault();
   await run(async()=>{
     const body=familyRegistration({game,selected,profileId:linkProfile,profiles,token:bookToken,code});
     const r=await playerApi('/games/'+selected+'/register',{method:'POST',body});
     if(selectedRef.current!==selected||r.game?.id!==selected)throw Error('Controleer de gekozen show voordat je verdergaat.');
     acceptGame(r,selected);
     setCode('');clearScan();setModal('');setTab('books');
   },'Gekoppeld! Jouw boekje staat bij de juiste speler.');
 };
 const manageProfile=(operation='add',profile)=>{
  setError('');setProfileEditor({operation,profile,fromLink:modal==='link'});setModal('profile');
 };
 const cancelProfile=()=>{if(!busy){setError('');setModal(profileEditor.fromLink?'link':'');}};
 const saveProfile=body=>run(async()=>{
  const {family:updated,result}=await playerApi('/profiles',{method:'POST',body});
  setSession(old=>({...old,family:updated}));
  const select=id=>body.operation===undefined&&result?.id?result.id:updated.profiles.some(p=>p.id===id)?id:updated.profiles[0]?.id||'';
  setLinkProfile(select);setGreetingProfile(select);
  setModal(profileEditor.fromLink?'link':'');
 },profileEditor.fromLink?'':body.operation==='delete'?'Speler verwijderd.':body.operation==='update'?'Je wijzigingen zijn opgeslagen.':'De speler staat klaar.');
 const applyBookResponse=response=>acceptGame(response,selected,session?.accountId);
 const createBookProfile=async(body,{signal}={})=>{
  const account=sessionRef.current?.accountId,response=await playerApi('/profiles',{method:'POST',body,signal});
  if(signal?.aborted||!mounted.current||sessionRef.current?.accountId!==account)throw new DOMException('De gezinssessie is veranderd.','AbortError');
  setSession(old=>({...old,family:response.family}));sessionRef.current={...sessionRef.current,family:response.family};
  const profile=response.family?.profiles.find(profile=>profile.id===response.result?.id);if(!profile)throw Error('De nieuwe speler is nog niet bevestigd. Probeer opnieuw.');return profile;
 };
 const openBookWizard=event=>{setError('');if(callState.active||callState.mediaActive){setError('Rond eerst je belmoment af voordat je boekjes toevoegt.');return;}if(!familyBookFlow||!bookLinkingOpen(game)||game.familyBooks?.canRegister===false){setError('Boekjes toevoegen is voor deze show gesloten. Vraag de organisator om hulp.');return;}event?.currentTarget?.focus?.({preventScroll:true});setModal('bookwizard');};
 const toggleMark=(book,i,index=round)=>{const key=selected+':'+index+':'+book;setMarks(old=>{const values=new Set(old[key]||[]);values.has(i)?values.delete(i):values.add(i);return {...old,[key]:[...values]};});};
 const beginClaim=targetId=>{setClaimMessage('');setPractice(false);setClaimDialog(freezeClaimDialog(gameRef.current));setClaimBookId((typeof targetId==='string'&&targetId)||admitted.find(b=>b.id===bookId)?.id||admitted[0]?.id||'');setModal('bingo');};
 const submitClaim=()=>run(async()=>{if(practice){setClaimMessage('Oefening gelukt! Er is niets naar de host verstuurd en de show gaat gewoon door.');return;}if(!claimBookId)throw Error('Kies eerst het boekje dat bingo heeft.');let current=gameRef.current;
  if(!claimDialogCurrent(claimDialog,current))throw Error('De spelcontext is veranderd. Sluit dit scherm en kies opnieuw BINGO bij de actuele prijsstap.');
  const gameId=claimDialog.context.gameId;
  if(!current.state.window||current.state.window.status!=='open'||!current.state.window.announced){const r=await playerApi('/games/'+gameId+'/begin',{method:'POST',body:{claimContext:claimDialog.context}});current=r.game;acceptGame(r,gameId);gameRef.current=current;if(r.family)setSession(old=>({...old,family:r.family}));}
  if(!current.state.window?.id||!claimDialogCurrent(claimDialog,current))throw Error('De spelcontext is veranderd. Open de actuele bingomelding opnieuw.');
  const confirmed=freezeClaimDialog(current);setClaimDialog(confirmed);
  const r=await playerApi('/games/'+gameId+'/claim',{method:'POST',body:{bookId:claimBookId,windowId:current.state.window.id,claimContext:confirmed.context}});acceptGame(r,gameId);gameRef.current=r.game;if(r.family)setSession(old=>({...old,family:r.family}));setClaimMessage(r.claim?.status==='false'?'Deze kaart is nog niet compleet. De afkoelperiode geldt voor het hele account.':r.claim?.status==='late'?'Deze bingo valt buiten de geldige terugkijkmarge.':'Je bingo is ontvangen! Binnen het meldvenster kun je ook een ander boekje melden.');
 });
 const scanned=payload=>run(async()=>{if(callState.active||callState.mediaActive)throw Error('Rond eerst je belmoment af voordat je een ander boekje scant.');if(payload.code){clearScan();setCode(payload.code);setModal('link');return;}setQrInvalid(false);setCode('');setBookId('');setHistoryRound(null);if(gameRef.current?.id!==payload.gameId)setGame(null);selectedRef.current=payload.gameId;setSelected(payload.gameId);setViewedRound(null);setBookToken(payload.token);putStored(sessionStorage,pendingStorageKey,{gameId:payload.gameId,token:payload.token});const url=new URL(location.href);url.searchParams.set('spel',payload.gameId);url.searchParams.delete('boek');history.replaceState({},'',url);await loadGame(payload.gameId);setModal('link');},'QR gevonden. Kies de speler voor dit boekje.');
 const logout=()=>run(async()=>{globalThis.dispatchEvent(new Event('vlampie:close-book-workflow'));setHelp('');setTicket(null);feed.current.clear();if(demoMode){putStored(sessionStorage,otpStorageKey,null);location.href='/spelen?demo=1&aanmelden=1&brand='+brand;return;}await callState.stop().catch(()=>{});await authApi('/logout',{});putStored(sessionStorage,otpStorageKey,null);setChallenge(null);setGame(null);setGames([]);setSession(null);sessionRef.current=null;setModal('');setMarks({});setStage('signin');});
 const selectedClaim=familyClaimState(game,claimBookId,serverNow),dialogCurrent=practice||claimDialogCurrent(claimDialog,game),dialogGoal=practice?activeGoal:claimDialog?.goal,dialogBooks=practice?admitted:claimDialog?.books||[],markKey=selected+':'+round+':';
 const live=game?.status==='running';
 useEffect(()=>{if((callState.active||callState.mediaActive)&&['scanner','bookwizard'].includes(modal))close();},[callState.active,callState.mediaActive,modal,close]);
 useEffect(()=>{if(!['scanner','bookwizard'].includes(modal))return;const back=()=>close();addEventListener('popstate',back);return()=>removeEventListener('popstate',back);},[modal,close]);
 const callPhase=callState.call?.phase;
 const callMessage=callPhase==='live'?'Je bent live met Vlampie.':
   ['backstage','staged'].includes(callPhase)?'Je spreekt privé met de regie.':
   callPhase==='ringing'?'De studio belt je.':
   ['returning','returned'].includes(callPhase)?'Bevestig je terugkeer naar de uitzending.':'Je belmoment wordt voorbereid.';
 const upcoming=games.find(g=>familyBrandId(g)===brand&&g.status==='draft');
 const switchToLive=()=>{const v=games.find(g=>g.status==='running');if(demoMode&&v&&v.id!==selected&&!bookToken)changeGame(v.id);setTab('show')};
 const go=key=>{if(key==='show'&&!game){switchToLive();return}setTab(key);setError('');setNotice('')};
 const practiceNow=()=>{setPractice(true);setClaimBookId(admitted[0]?.id||'');setClaimMessage('');setModal('bingo')};
 const resetNow=()=>run(async()=>{if(!demoMode||!window.confirm('Herstel de voorbeeldfamilie en alle gedeelde testbestellingen?'))return;
   resetFamilyDemo();feed.current.clear();setGame(null);setBookSection('cards');history.replaceState({},'', '/spelen?demo=1&brand=vlampie');putStored(localStorage,'mf-player-marks:'+session.accountId,null);setMarks({});setModal('');setViewedRound(null);setTab('show');selectedRef.current='';setSelected('');await initializeRef.current();});
 const pickRound=historyRound??Math.max(0,game?.state.roundIndex||0),roundDraw=pickRound===game?.state.roundIndex?visibleDrawn:game?.state.history?.find(h=>h.roundIndex===pickRound)?.drawn||[];
 const bingoAction=(<div className="fam-bingo-action">
       <button className="vs-book-claim" aria-describedby="fam-bingo-help" disabled={!canBingo||busy} onClick={beginClaim}><span className="fam-bingo-orbit" aria-hidden="true"/><Sparkles size={19} aria-hidden="true"/><strong>BINGO!</strong></button>
       <p className="fam-bingo-helper" id="fam-bingo-help">{blocked?'Vraag de host om hulp met je account.':cooldown?`Afkoeling: nog ${cooldown} seconden.`:emptyWait?`Even wachten: nog ${emptyWait} seconden.`:remaining?`Meldvenster: nog ${remaining} seconden.`:admitted.length?'Patroon compleet? Druk op de bal.':'Koppel eerst een boekje aan je speler.'}</p>
       {!admitted.length&&<button type="button" className="fam-text-button" onClick={()=>setTab('books')}>Boekje koppelen <ArrowRight size={14}/></button>}
      </div>);
 const stream=programEnabled
   ? <ProgramBroadcast controller={programme} gameId={game.id} title={brandName+' live-uitzending'} config={programConfig?.gameId===game.id?programConfig:{enabled:true,state:game.status==='finished'?'ended':'waiting',hls:{available:false}}}/>
   : !demoMode&&game&&!game.cancelledAt&&!game.archivedAt&&(game.status==='running'||familyBrandId(game)==='vlampie'&&game.status==='draft')&&/^[a-zA-Z0-9_-]{11}$/.test(game.settings?.youtubeId||'')
     ? <YouTubeBroadcast controller={broadcast} captions={viewingPreferences.captions} videoId={game.settings.youtubeId} title={brandName+' live-uitzending'}/>
     : null;
 if(stage!=='ready')return <div className="family-app vs-auth"  data-brand="vlampie"><AuthScreen {...{stage,challenge,setChallenge,session,setStage,run,busy,error,notice,brand,selected}} onReady={async registered=>{await initialize();if(registered===true)setHelp('welcome');}}/></div>;
 return <MotionConfig reducedMotion={viewingPreferences.reducedMotion?'always':'user'}><div className={'vs-shell '+(tab==='show'?'is-playing':'is-browsing')} data-reduced-motion={viewingPreferences.reducedMotion}>
 <Topbar help={()=>setHelp('menu')} demo={demoMode} tab={tab} go={go} account={family} modal={setModal} connection={connection} live={live}/>
 <div className="vs-notices">
 {(error||notice)&&!modal&&<div className={'vs-toast '+(error?'error':'')} role={error?'alert':'status'}><Info size={19}/><span>{error||notice}</span><IconButton label="Sluiten" onClick={()=>{setError('');setNotice('')}}><X size={16}/></IconButton></div>}
 {v5Announcement&&<aside className="vs-toast" role="status"><MessageCircle/><strong>{v5Announcement.name||'De regie'}</strong> {v5Announcement.text}</aside>}
 {callState.active&&<aside className="vs-toast vs-call-status" role="status"><Phone size={20}/> <span>{callMessage}</span><button onClick={callState.open}>Open belmoment</button></aside>}
 {qrInvalid&&<aside className="vs-toast error" role="alert">Deze QR-code is niet compleet. Scan het boekje opnieuw.<button onClick={clearScan}>Sluiten</button></aside>}
 {game?.state?.drawHold&&<aside className="vs-toast" role="status"><ShieldCheck size={19}/><span>De nummertrekking staat stil tot de regie hervat.</span></aside>}
 {connection==='offline'&&!error&&<aside className="vs-toast" role="status"><WifiOff size={19}/><span>Verbinding wordt hersteld. Je ziet de laatst bevestigde nummers.</span></aside>}
 </div>
 {tab==='show'&&familyBookFlow&&bookLinkingOpen(game)&&!bookToken&&<aside className="vb-add-banner"><button type="button" className="fam-button primary" disabled={game.familyBooks.canRegister===false} onClick={openBookWizard}><QrCode size={18}/>Meerdere boekjes toevoegen</button></aside>}
 {remoteTv&&<div className="vs-tv-sync"><ProgramTvBoard game={game} onHeard={setHeardTvBall}/></div>}
 {(tab==='show'||stream||demoMode&&!preview&&game)&&<FamilyPlay game={game} demo={demoMode} stream={stream} noSelection={!selected}
   minimized={tab!=='show'} miniHidden={miniHidden||!stream} hideMini={()=>setMiniHidden(true)}
   claimHint={blocked?'Vraag de host om hulp met je account.':cooldown?'Afkoeling: '+cooldown+' seconden':emptyWait?'Even wachten: '+emptyWait+' seconden':null} {...{marks,bookId,setBookId,remaining,go}} toggle={(b,i)=>toggleMark(b,i,Math.max(0,game.state.roundIndex||0))} bingo={beginClaim} claimBlocked={busy||!canBingo} drawn={visibleDrawn} showModal={m=>{setHistoryRound(null);setModal(m)}} prefs={viewingPreferences} chooseGame={switchToLive} onPractice={practiceNow}/> }
 {tab!=='show'&&<div className="family-app vs-aux" data-brand="vlampie">
  <motion.main key={tab} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:.18}} className={'vs-tab-page fam-tab-'+tab}>
   <div className="vs-context"><div><Radio size={18}/><select aria-label="Kies een show" value={selected} disabled={!!bookToken||busy||callState.active||callState.mediaActive} onChange={e=>changeGame(e.target.value)}>
     {selected&&!games.some(g=>g.id===selected)&&<option value={selected}>{game?.title||'Geselecteerde show'}</option>}
     {games.map(g=><option key={g.id} value={g.id}>{preview?(g.status==='running'?'Live repetitie':'Oudejaarsbingo · 31 december'):g.title+' · '+dateLabel(g.date)}</option>)}</select></div><button onClick={switchToLive}><Play fill="currentColor" size={16}/>Terug naar de show</button></div>
    {tab==='books'&&<>{game?.status==='running'&&<section className="fam-book-live-console" aria-label="Bingo en officiële spelstand"><div><strong>{latest?'Laatste officiële bal: '+latest:'Nog geen bal getrokken'}</strong><button className="fam-text-button" onClick={()=>setHistoryRound(null)||setModal('balls')}>Alle nummers en rondehistorie</button></div>{bingoAction}</section>}<div className="fam-page-heading"><div><span className="fam-eyebrow">BINGOKAARTEN</span><h1>Mijn boekjes</h1><p>{physicalOnly?physicalSalesNotice:game?.status==='running'?'Ook tijdens de show kun je nog een boekje koppelen. Afgeronde prijsstappen blijven gesloten.':'Jullie kaarten, nieuwe bladen en bestellingen op één plek.'}</p></div>{bookSection==='cards'&&!familyBookFlow&&<button className="fam-button primary" disabled={!bookLinkingOpen(game)} onClick={()=>setModal('link')}><Plus size={18}/> Boekje koppelen</button>}</div><nav className="fam-books-subnav" data-physical-only={physicalOnly} aria-label="Boekjes en bestellingen">{[['cards','Mijn boekjes',Ticket],['new','Bingobladen bestellen',Plus],['orders','Mijn bestellingen',BookOpen]].filter(([id])=>!physicalOnly||id!=='new').map(([id,label,Icon])=><button key={id} type="button" className={bookSection===id?'active':''} aria-pressed={bookSection===id} onClick={()=>setBookSection(id)}><Icon size={17}/><span>{label}</span></button>)}</nav>{bookSection==='cards'&&<>{bookToken&&<div className="fam-notice"><QrCode size={20}/><span>QR-code gevonden! Kies de speler voor dit boekje.</span><button className="fam-text-button" onClick={()=>setModal('link')}>Koppelen <ArrowRight size={15}/></button></div>}{familyBookFlow?<FamilyBooks key={selected+':'+session.accountId} game={game} profiles={profiles} onScan={openBookWizard} onApply={applyBookResponse} onCreateProfile={createBookProfile} onRefresh={()=>loadGame(selected)} initialDistribute={params.get('verdelen')==='1'&&!bookToken} onOpen={book=>{setBookId(book.id);setTab('show');}}/>:<>{game?.books?.length>0?<><div className="fam-round-tabs" aria-label="Kies een ronde">{game.rounds.map((r,i)=><button key={r.id} className={round===i?'active':''} aria-pressed={round===i} onClick={()=>setViewedRound(i)}>{r.title}{i===game.state.roundIndex&&game.status==='running'&&<i/>}</button>)}</div><div className="fam-book-grid">{game.books.map((b,index)=><article className={'fam-book '+(b.revokedAt?'revoked':'')} key={b.id}><div className="fam-book-brand"><img src={logo} alt={brandName}/><span><Sparkles size={12}/> JOUW UNIEKE BINGOBOEKJE</span></div><div className="fam-book-top"><span className={'fam-avatar tone-'+index%4}>{b.name?.[0]||'?'}</span><div><h2>{b.name||'Speler'}</h2><span>Boekje #{b.ticket}</span></div><span className="fam-book-star">✦</span></div><div className="fam-card-heading"><span>{roundTitle}</span><small>{b.revokedAt?'Ingetrokken':b.admitted?'Geldig boekje':'Nog niet toegelaten'}</small></div><div className="fam-card-letters">{'BINGO'.split('').map((l,i)=><b key={i}>{l}</b>)}</div><div className="fam-card-numbers">{(b.cards?.[round]||[]).map((n,i)=>{const marked=n===0||(marks[markKey+b.id]||[]).includes(i);return <button key={i} className={(marked?'marked ':'')+(n===0?'free':'')} aria-pressed={marked} aria-label={n===0?'Vrij vak':'Nummer '+n+(marked?', afgestreept':'')} onClick={()=>n!==0&&toggleMark(b.id,i)}>{n===0?<Star size={19}/>:n}</button>;})}</div><p>{demoMode?'Voorbeeldboekje. De PDF toont het ontwerp met voorbeeldnummers.':'Zelf afstrepen mag. De originele kaart blijft leidend.'}</p>{!physicalOnly&&!b.revokedAt&&(supportsV3(game)?<BookletDownload gameId={game.id} resource="books" id={b.id} print={b.print} player demo={demoMode}/>:<div className="fam-book-actions"><a href={demoMode?familyDemoPdf('color',game.brandId):'/api/bingo/games/'+selected+'/books/'+b.id+'/pdf?mode=color&player=1'}><Download size={15}/> {demoMode?'Voorbeeld-PDF':'Kleur PDF'}</a><a href={demoMode?familyDemoPdf('mono',game.brandId):'/api/bingo/games/'+selected+'/books/'+b.id+'/pdf?mode=mono&player=1'}>Inktzuinig</a></div>)}</article>)}</div></>:<section className="fam-panel"><Empty icon={Ticket} title="Hier begint het meespelen." action={<button className="fam-button primary" disabled={!bookLinkingOpen(game)} onClick={()=>setModal('link')}>Koppel jullie eerste boekje <ArrowRight size={17}/></button>}>Scan de QR-code op papier of gebruik de acht tekens van de boekjescode. Ieder gezinslid krijgt zijn eigen boekje.</Empty></section>}<div className="fam-book-tip"><BookOpen size={21}/><p><strong>Op papier of digitaal.</strong> Tik de getrokken nummers aan op je kaart.{demoMode?' De PDF is een proefdruk.':''}</p>{(!preview||game?.status==='draft')&&<button type="button" onClick={()=>setModal('scanner')}><Camera size={17}/> Open QR-scanner</button>}
     {game?.status!=='draft'&&upcoming&&<button type="button" disabled={!!bookToken} onClick={()=>changeGame(upcoming.id)}>Kies de komende show</button>}</div></>}</>}{bookSection!=='cards'&&<FamilyOrders key={selected+':'+session?.accountId} game={game||selectedShow} games={games} profiles={profiles} mode={bookSection} demo={demoMode} initialOrderId={params.get('bestelling')||''} onGame={response=>{if(sessionRef.current?.accountId!==session?.accountId)return;if(response.game)acceptGame(response,selected,session?.accountId);if(response.family)setSession(old=>({...old,family:response.family}));}} onShowOrders={()=>setBookSection('orders')} onOpenBooks={id=>{setBookSection('cards');if(id!==selected)changeGame(id);else loadGame(id).catch(e=>setError(e.message));}}/>}</>}
    {tab==='family'&&<>{familyBookFlow&&<div className="vb-main-actions"><button type="button" className="fam-button primary" disabled={!bookLinkingOpen(game)||game.familyBooks.canRegister===false} onClick={openBookWizard}><QrCode size={18}/>Meerdere boekjes toevoegen</button></div>}<FamilyPlayers profiles={profiles} game={game} manage={manageProfile} link={id=>{setLinkProfile(id);setModal('link');}}/><section className="fam-family-account fam-panel"><span className="fam-auth-symbol"><ShieldCheck/></span><div><h2>Jij beheert de familieplek.</h2><p>{family.email||session?.email||'Aangemeld via de studio'}</p><small>De host ziet alleen de gegevens die nodig zijn om jullie te laten meespelen. Leeftijden en e-mailadressen verschijnen niet in de chat.</small></div><button className="fam-button secondary" onClick={()=>setModal('account')}>Mijn account</button></section><section className="fam-panel fam-family-extras"><div><span className="fam-eyebrow">EEN PLEKJE IN DE SHOW</span><h2>Even zwaaien naar de studio?</h2><p>Meld een begroeting aan of geef je op voor een echt belmoment. De host bepaalt wanneer jullie aan de beurt zijn.</p></div><button className="fam-button secondary" type="button" onClick={()=>setTab('participate')}>Groeten & belmomenten <ArrowRight size={17}/></button></section></>}
    {tab==='participate'&&<FamilyParticipation key={selected+':'+session?.accountId} demo={demoMode} game={game} profiles={profiles} onGame={value=>acceptGame({game:value},selected,session?.accountId)} onNotice={setNotice} callState={callState}/>}
    {tab==='prizes'&&<><div className="fam-page-heading"><div><span className="fam-eyebrow">UITSLAGEN</span><h1>Prijzen en uitslagen</h1><p>Bevestigde prijzen en uitslagen verschijnen hier na de onthulling in de show.</p></div><span className="fam-title-icon"><Gift size={32}/></span></div>{myPrizeAwards.length>0?<div className="fam-prize-grid fam-prize-list">{myPrizeAwards.map(award=><article className="fam-panel fam-prize" key={award.id} data-prize-kind={award.kind}>{award.prize.image?<img src={award.prize.image} alt={award.prize.title}/>:<span className="fam-prize-art"><Gift size={45}/><i>✦</i></span>}<span className="fam-eyebrow">{award.kind==='consolation'?'TROOSTPRIJS · VOOR JULLIE':'DOOR JULLIE GEWONNEN'}</span><h2>{award.prize.title}</h2><p>{award.winner.name} · boekje #{award.winner.ticket}</p><small>{award.prize.description}</small><div className="fam-prize-status">{award.delivered?<><Check size={17}/> {award.kind==='consolation'?'Troostprijs uitgereikt':'Prijs uitgereikt'}</>:<><Clock size={17}/> De host helpt je met het ontvangen</>}</div></article>)}</div>:<section className="fam-panel"><Empty icon={Gift} title="Hier bewaren we jullie geluksmomenten.">Nog geen bevestigde prijs voor jullie gezin. Speel gezellig mee en houd de kaart in de gaten.</Empty></section>}{otherPrizeAwards.length>0&&<section className="fam-panel fam-results"><span className="fam-eyebrow">IN DE STUDIO GEVIERD</span><h2>Ook gevierd in de show</h2>{otherPrizeAwards.map(award=><div key={award.id}><span className="fam-avatar small">{award.winner.name?.[0]}</span><span><strong>{award.winner.name}</strong><small>Boekje #{award.winner.ticket}</small></span><b>{award.prize.title}{award.kind==='consolation'&&<small className="fam-consolation-label">Troostprijs</small>}</b>{award.mine&&<Star size={17}/>}</div>)}</section>}<MemoryCard demo={preview} game={game} profiles={profiles} onNotice={setNotice}/></>}
 </motion.main></div>}
 <div className="family-app vs-dialogs" data-brand="vlampie">
  {help&&<SpelerTour key={session.accountId} accountId={session.accountId} start={help} screen={modal||(tab==='books'?bookSection:tab)}
    interrupted={!!(callState.active||callState.mediaActive||!demoMode&&game?.state?.window?.status==='open'&&game.state.window.announced)}
    onClose={()=>setHelp('')} reducedMotion={viewingPreferences.reducedMotion}/>}
  {!demoMode&&game?.id===selected&&<FamilyCallConsent key={session.accountId+':'+game.id} Dialog={Dialog} game={game} profiles={profiles} accountId={session.accountId} blocked={!!modal||!!help||!!bookToken||callState.active||callState.mediaActive||game.state?.window?.status==='open'} onApply={applyBookResponse} onRefresh={()=>loadGame(selected)} onNotice={setNotice} onWarning={setError}/>}
  <FamilyLiveCall game={game} callState={callState} broadcast={broadcast} onCards={()=>{callState.close();setTab('books');}} onAllNumbers={()=>{callState.close();setHistoryRound(null)||setModal('balls');}} onWatch={()=>{callState.close();setTab('show');}}/>
  <AnimatePresence>{modal&&<Dialog title={modal==='chat'?'Showchat':modal==='tv'?'Kijken op televisie':modal==='link'?'Een eigen boekje voor iedere speler.':modal==='profile'?(profileEditor.operation==='delete'?'Speler verwijderen?':profileEditor.operation==='update'?'Speler bewerken':'Speler toevoegen'):modal==='bingo'?(practice?'Even oefenen met BINGO!':'Heb je écht BINGO?'):modal==='balls'?'Alle getrokken nummers':modal==='scanner'?'Scan jullie bingoboekje.':modal==='bookwizard'?'Meerdere boekjes toevoegen':modal==='rules'?'Zo spelen we samen.':modal==='logout'?'Even uit de studio?':'Jouw familie-account'} eyebrow={(demoMode?'DEMO · ':'')+brandName.toUpperCase()} onClose={modal==='profile'?cancelProfile:close}>
   {error&&<div className="fam-notice error" role="alert">{error}</div>}
   <button type="button" className="vl-modal-help" onClick={()=>setHelp('screen')}>? Hulp bij dit scherm</button>
   {modal==='bookwizard'&&!help&&familyBookFlow&&<BookScanWizard key={selected+':'+session.accountId} game={game} profiles={profiles} onApply={applyBookResponse} onCreateProfile={createBookProfile} onRefresh={()=>loadGame(selected)} onClose={()=>{close();setBookSection('cards');setTab('books');}} onCalls={()=>{close();setTab('participate');}}/>}
   {modal==='scanner'&&!help&&<QrScanner demo={demoMode} onDetected={scanned} onManual={()=>setModal('link')}/>}
   {modal==='rules'&&<><p>{preview?'Speel mee voor de vier hoeken. Nummers op je kaart markeer je door erop te tikken. In de repetitie zijn de getrokken nummers alvast gemarkeerd.':'Tik de getrokken nummers aan op je kaart. De oorspronkelijke kaart en de bevestigde trekkingen bepalen of een bingo geldig is.'}</p><p>Heb je bingo? Druk op de gouden knop, kies je kaart en bevestig je melding. De getrokken nummers bepalen of je bingo geldig is.</p>{live&&<button className="fam-button secondary" onClick={practiceNow}>Oefen een bingomelding</button>}{game?.rulesPublication?.published&&<p>Bindende regels · versie {game.rulesPublication.version} · <a href={'/spelregels?spel='+encodeURIComponent(game.id)} target="_blank" rel="noopener noreferrer">Volledige gepubliceerde versie</a></p>}{game?.showRules?.length?game.showRules.map((r,i)=><article className="fam-extra-rule" key={r.id||i}><h3>{r.title}</h3><p>{r.text}</p></article>):<div className="fam-notice">De organisatie publiceert de bindende regels vóór deelname. Bij een bingomelding kies en bevestig je altijd zelf het juiste boekje.</div>}<div className="fam-notice"><ShieldCheck size={19}/><span>Je beheert de spelers en boekjes met één gezinsaccount. E-mailadressen en geboortedata verschijnen niet in de publieke chat. Groeten en belmomenten meld je alleen met toestemming aan.</span></div></>}
   {modal==='link'&&(!bookLinkingOpen(game)?<><p>Boekjes koppelen is voor deze show gesloten. Ga verder met de boekjes die al bij jullie gezin staan.</p><button type="button" className="fam-button primary" onClick={()=>{clearScan();setModal('');setTab('show');}}>Terug naar de show<ArrowRight size={17}/></button></>:<form onSubmit={link}>{preview?<><p>Kies een speler en gebruik een testcode tussen DEMO-9000 en DEMO-9999.</p>
    <button className="fam-text-button" type="button" onClick={()=>setCode('DEMO-'+String(9000+(game?.books?.length||0)))}>Vul een voorbeeldcode in</button></>:<p>Kies voor wie dit boekje is. Een gekoppeld boekje hoort daarna bij die speler.</p>}<label>Speler<select value={linkProfile} required onChange={e=>setLinkProfile(e.target.value)}><option value="">Kies een speler</option>{profiles.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label>{profiles.length<30&&<button className="fam-text-button" type="button" disabled={busy} onClick={()=>manageProfile()}><Plus size={16}/> Speler toevoegen</button>}{bookToken?<div className="fam-notice"><QrCode size={21}/><span>De QR-code staat klaar. Je hoeft geen code over te typen.</span></div>:<label>Boekjescode<input value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="ABCD-1234" maxLength={9} autoCapitalize="characters" autoComplete="off" required/></label>}<button className="fam-button primary" disabled={busy||!profiles.length||!bookLinkingOpen(game)}>{busy?'Even koppelen…':'Koppel dit boekje'}<ArrowRight size={17}/></button>{bookToken&&<button type="button" className="fam-text-button" onClick={clearScan}>Gescande code annuleren</button>}<button type="button" className="fam-text-button" onClick={()=>setModal('scanner')}><Camera size={16}/> QR-code met de camera scannen</button></form>)}
   {modal==='profile'&&<PlayerEditor {...profileEditor} players={profiles} game={game} demo={demoMode} busy={busy} onSave={saveProfile} onCancel={cancelProfile}/>}
   {modal==='bingo'&&<><div className="fam-bingo-modal-symbol"><Sparkles size={35}/></div><p>{practice?'Dit is een oefening. Er wordt niets naar de host gestuurd en er zijn geen sancties.':demoMode?'Dit is een demomelding met fictieve boekjes. Er wordt niets naar de echte regie of spelserver verstuurd.':'Controleer of jouw kaart het actieve patroon compleet heeft. Kies het juiste boekje; de server controleert de originele nummers.'}</p>{!dialogCurrent&&<div className="fam-notice error" role="alert">Deze melding hoort bij een eerdere spelcontext. Sluit dit scherm en open de actuele BINGO-knop.</div>}{dialogGoal&&<div className="fam-modal-pattern"><Pattern pattern={dialogGoal.pattern}/><strong>{dialogGoal.pattern.title}</strong></div>}{dialogBooks.length?<label>Namens welke speler en welk boekje?<select value={claimBookId} onChange={e=>{setClaimBookId(e.target.value);setClaimMessage('');}}>{dialogBooks.map(b=><option key={b.id} value={b.id}>{b.name} · boekje #{b.ticket}</option>)}</select></label>:practice?<div className="fam-notice">Je oefent zonder geldig boekje. Tijdens de show kies je hier je speler en boekje.</div>:<p>Koppel eerst een geldig boekje.</p>}{remaining>0&&<div className="fam-window-count"><Clock size={18}/><strong>{remaining}s</strong> om boekjes te melden</div>}{claimMessage&&<div className="fam-notice" role="status">{claimMessage}</div>}{selectedClaim&&<div className="fam-claim-state"><Check size={18}/>{({valid:'Geldige bingo ontvangen',false:'Deze kaart was nog niet compleet',late:'Buiten de terugkijkmarge'})[selectedClaim.status]||'Melding ontvangen'}</div>}<button className="fam-button primary" onClick={submitClaim} disabled={busy||!practice&&(!dialogCurrent||!claimBookId||!!selectedClaim||w?.status==='open'&&w.announced&&!remaining||blocked||cooldown>0||emptyWait>0)}>{busy?'Je melding bevestigen…':practice?'Probeer de oefenmelding':'Ja, meld deze BINGO!'}<Sparkles size={18}/></button><button className="fam-text-button" onClick={close}>{claimMessage?'Terug naar de show':'Nee, ik kijk nog even verder'}</button></>}
   {modal==='balls'&&<><nav className="fam-round-tabs" aria-label="Historiek per ronde">{(game?.rounds||[]).map((r,i)=><button key={r.id} onClick={()=>setHistoryRound(i)} aria-pressed={pickRound===i}>{r.title}</button>)}</nav><p>{roundDraw.length} van de 75 nummers getrokken</p><div className="vs-history">{roundDraw.map(n=><span key={n}>{n}</span>)}</div>{!roundDraw.length&&<p>Deze ronde is nog niet begonnen.</p>}</>}
   {modal==='account'&&<><div className="vs-account-actions"><button type="button" onClick={()=>{close();go('family');}}><Users size={17}/>Mijn gezin</button><a href="/bingo"><Sparkles size={17}/>Showwebsite</a>{preview&&<><a href="/"><Radio size={17}/>Regie openen</a><a href="/spelen?demo=1&brand=vlampie&aanmelden=1"><Mail size={17}/>Testlogin</a></>}{demoMode&&<button onClick={resetNow}><RefreshCw size={17}/>Demo herstellen</button>}</div><FamilyViewingPreferences preferences={viewingPreferences} onChange={changeViewing} controller={broadcast} demo={demoMode} callActive={callState.active||callState.mediaActive}/><FamilyMailPreferences brandId={brand} accountId={session?.accountId} demo={demoMode}/><div className="fam-account-summary"><span className="fam-avatar large">{(family.ownerName||profiles[0]?.name||'J')[0]}</span><div><h3>{family.ownerName||profiles[0]?.name||'Jouw gezin'}</h3><p>{family.email||session?.email||'Aangemeld via de studio'}</p></div></div><p>Dit account beheert {profiles.length} {profiles.length===1?'speler':'spelers'} en {game?.books?.length===1?'één gekoppeld boekje':(game?.books?.length||0)+' gekoppelde boekjes'} voor deze show.</p><button type="button" className="fam-button secondary" onClick={()=>setModal('rules')}><ShieldCheck size={17}/> Spelafspraken bekijken</button><button type="button" className="fam-button secondary" onClick={()=>{setModal('');setTab('participate');}}><Phone size={17}/> Groeten & belmomenten</button><button className="fam-button secondary" onClick={()=>setModal('logout')}><LogOut size={17}/> Uitloggen</button></>}
   {modal==='logout'&&<><p>{preview?'Je gaat terug naar de testlogin. De voorbeeldbestellingen blijven in deze browser bewaard.':'Je spelers en boekjes blijven veilig bewaard. Je kunt later met je e-mailadres opnieuw inloggen.'}</p><button className="fam-button primary" onClick={logout} disabled={busy}>{busy?'Uitloggen…':'Ja, uitloggen'}<LogOut size={17}/></button><button className="fam-text-button" onClick={close}>Ik blijf nog even</button></>}
   {modal==='chat'&&<Chat game={game} profiles={profiles} brand="vlampie"/>}
   {modal==='tv'&&<><p>Bekijk de uitzending schermvullend op dit apparaat of open de tv-weergave in een tweede venster. Je kunt je eigen kaart hier blijven gebruiken.</p>{demoMode&&<p>Voor deze repetitie werkt de tv-weergave lokaal. Er wordt geen verbinding met een echte Chromecast of AirPlay gemaakt.</p>}<a className="fam-button primary" href={demoMode?'/spelen?demo=1&brand=vlampie&tv=1':'/spelen?tv=1&spel='+encodeURIComponent(selected)} target="_blank" rel="noopener noreferrer"><Radio size={18}/>Tv-weergave openen</a><button type="button" className="fam-button secondary" onClick={close}>Terug naar mijn kaart</button></>}
  </Dialog>}</AnimatePresence></div>
 </div></MotionConfig>;
}
