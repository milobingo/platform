import React,{useEffect,useRef,useState} from 'react'
import {Ticket,PhoneCall,PhoneOff,Hand,MonitorPlay,Gift,MessagesSquare,Monitor,Radio,Smartphone,Play,Square,Maximize2,Upload,Trash2,Check,Phone,Clock3,Sparkles,Clapperboard,Plus,ChevronRight,Settings2,CheckCircle2,Flame} from 'lucide-react'
import {LED,Invitation,Countdown,useMoment,useClock,useMessages} from './Beeld.jsx'
import {themes,pool,readyPeople,rolling,duration,approvedChat,ledText,drawBlocked,canContinueCall} from './model.js'
import {markShow,send,current,rehearsal} from './store.js'
import {lotteryActionError,plannedLottery,plannedPrizeId,rundownStop} from './rundown.js'
import {connect} from './live.js'
import {decodePrize} from './png.js'
import './desk.css'
import PreShowControls from '../frontend/PreShowControls.jsx'
import {startReadiness} from '../frontend/start-readiness.js'
const tabs=[['loting','Lotingen',Ticket],['chat','Chat op LED',MessagesSquare],['schermen','Schermen',Monitor],['prijzen','Prijzen',Gift]]
const screenTypes={start:'Startscherm',pauze:'Pauzescherm',einde:'Eindscherm'}
const href=(t,r)=>'#/showmomenten/'+t+(r?'/'+r:'')
const prizeFor=(game,c)=>{
 const id=plannedPrizeId(game,c)
 return (id?game.plan.prizes.find(p=>p.id===id):game.plan.prizes[(c.round-1)%game.plan.prizes.length])||{id:'geen',title:'Kies een geldige prijs'}
}
export function LiveDriver({id,regieId}){
 useEffect(()=>connect(id,regieId),[id,regieId])
 return null
}
export function MomentDriver({s,engine}){
 const g=s.game,m=useMoment(g.id),c=m.call
 const revoked=c&&!['waiting','closing'].includes(c.status)&&!canContinueCall(g,c)
 useEffect(()=>{
   if(revoked&&!engine.isOutput)send(g.id,{type:'end',round:c.round,nonce:c.nonce}).catch(()=>{})
 },[g.id,revoked,c?.nonce])
 useEffect(()=>{if(!engine.isOutput&&g.id&&!s.loading&&g.brandId==='vlampie')markShow(g.id)},[g.id,s.loading])
 useEffect(()=>{
   if(!c||engine.isOutput||c.status==='waiting')return
   const timer=setTimeout(()=>{
    const closing=c.status==='closing'
    if(closing&&plannedLottery(g,c.round)){
     send(g.id,{type:'stopFailed',nonce:c.nonce}).catch(e=>engine.fail(e.message))
     return
    }
    send(g.id,{type:closing?'reveal':'timeout',nonce:c.nonce,game:g,round:c.round,prize:prizeFor(g,m.cues[c.round-1])}).catch(e=>{if(closing&&current(g.id).call?.nonce===c.nonce)send(g.id,{type:'stopFailed',nonce:c.nonce}).then(()=>engine.fail(e.message),()=>{})})
   },Math.max(0,c.until-Date.now()+40))
   return()=>clearTimeout(timer)
 },[g.id,c?.nonce,c?.status,c?.until])
 return null
}
export function CueLink({game,blocks,i,live=false}){
 const m=useMoment(game.id)
 if(blocks[i].type!=='round')return null
 const r=blocks.slice(0,i+1).filter(b=>b.type==='round').length,c=m.cues[r-1]
 if(!c?.enabled)return null
 return <a className={'vx-cue'+(live?' vx-dark':'')} href={href('loting',r)}><Ticket size={17}/><div><small>Na ronde {r} · {m.results[r]?'Getrokken':'Belmoment'}</small><strong>{themes[c.theme]}</strong></div><ChevronRight size={15}/></a>
}
export function Png({value,onChange}){
 const [err,setErr]=useState(''),[busy,setBusy]=useState(false)
 const upload=async e=>{
   const f=e.target.files[0];e.target.value='';if(!f)return
   setBusy(true);setErr('')
   try{
    const image=await decodePrize(f)
    await onChange(image)
   }catch(e){setErr(e.name==='Error'?e.message:'Deze afbeelding kan niet worden gelezen.')}finally{setBusy(false)}
 }
 return <div className="vx-png">{value&&<img src={value} alt="Prijsvoorbeeld"/>}<label><Upload size={17}/>{busy?'Verwerken…':value?'PNG vervangen':'PNG uploaden'}<input type="file" accept="image/png,.png" disabled={busy} onChange={upload}/></label>
 {value&&<button title="Afbeelding verwijderen" type="button" disabled={busy} onClick={()=>{setErr('');onChange('')}}><Trash2 size={16}/></button>}<small>PNG · maximaal 3 MB · transparantie blijft behouden</small>{err&&<p role="alert">{err}</p>}</div>
}
export function PrizeArt({id,prize}){
 const m=useMoment(id)
 return m.art[prize.id]||prize.image?<img src={m.art[prize.id]||prize.image} alt={prize.title}/>:<Gift size={25}/>
}
export function DrawCue({m,game,i}){
 const c=m.cues[i],result=m.results[i+1]
 return <a href={href('loting',i+1)} className={'vx-slot vx-t'+i}><span>Na ronde {i+1}</span><b>{themes[c.theme]}</b><small>{result?'Getrokken':c.enabled?prizeFor(game,c).title:'Niet ingepland'}</small></a>
}
function ScreenEdit({m,selected,setScreen,setDraft,draft,act,end,setEnd,game}){
 const change=(key,val)=>setDraft({...draft,[key]:val})
 return <><h2>Scherm instellen</h2><label>Moment<select value={selected} onChange={e=>{setScreen(e.target.value)}}>{Object.entries(screenTypes).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
 <label>Koptekst<input value={draft.title} maxLength={36} onChange={e=>change('title',e.target.value)}/></label>
 <label>Ondertitel<textarea value={draft.line} maxLength={75} rows={2} onChange={e=>change('line',e.target.value)}/></label>
 {selected!=='einde'&&<label>Terugtelklok<select value={end.mode} onChange={e=>{const mode=e.target.value;setEnd({mode,at:mode==='show'?Date.parse(game.date):Number(mode)?Date.now()+Number(mode)*60000:null})}}>{selected==='start'&&<option value="show" disabled={!(Date.parse(game.date)>Date.now())}>Tot de show begint</option>}{[0,1,3,5,10,15,30].map(n=><option key={n} value={n}>{n?n+' min':'Geen klok'}</option>)}</select></label>}
 <button className="vx-cta" disabled={!draft.title.trim()||!!m.call||rolling(m)} onClick={()=>act({type:'display',save:true,value:{type:'screen',screen:selected,...draft,end:end.mode==='show'?end.at:Number(end.mode)?Date.now()+Number(end.mode)*60000:null}})}><Radio/> Bewaar en toon</button>
 <p>Alleen het studiobeeld wisselt. Pauzeer of hervat de bingo apart in de regiestudio.</p></>
}
export default function ShowDesk(props){
 const m=useMoment(props.s.game.id)
 if(!rehearsal&&!m.ready)return <section className="vx-desk"><h1>Showmomenten</h1><p role={m.error?'alert':'status'}>{m.error||'Actuele showmomenten laden…'}</p><a href="#/shows">Naar de shows</a></section>
 return <MomentControls {...props}/>
}
function MomentControls({s,route,engine,choose}){
 const game=s.game,id=game.id,m=useMoment(id),call=m.call,now=useClock(!!(call||m.display?.type==='draw'||m.display?.until))
 const [,,n]=route.split('/'),tab=tabs.find(([v])=>route.split('/')[1]===v)?.[0]||'loting'
 const stop=rundownStop(game.plan.blocks[game.state?.blockIndex])
 const round=call?.round||m.pending||(rolling(m,now)?m.display.round:[1,2,3].includes(Number(n))?Number(n):stop&&stop.round<=3?stop.round:m.display?.type==='draw'?m.display.round:m.cues.find(c=>c.enabled&&!m.results[c.round])?.round||1)
 const cue=m.cues[round-1],r=m.results[round],tickets=pool(game),people=readyPeople(game,m),prizes=game.plan.prizes
 const [skip,setSkip]=useState(false)
 const [end,setEnd]=useState({mode:'0',at:null}),[reason,setReason]=useState(rehearsal?'oefening':'geen-beller')
 const [screen,setChoice]=useState('start'),[draft,setDraft]=useState(m.screens.start),[pId,setP]=useState(new URLSearchParams(location.search).get('prijs')||''),[test,setTest]=useState(false),[err,setErr]=useState(''),[secs,setSecs]=useState(30),[confirm,setConfirm]=useState(false)
 const messages=useMessages(id),approved=approvedChat(m,messages,{type:'chat',ids:m.approved}),ref=useRef()
 const selected=prizes.find(p=>p.id===route.split('/')[2])||prizes.find(p=>p.id===pId)||prizes[0]
 const active=m.display&&(!m.display.until||m.display.until>now)?m.display:null,locked=!!call||rolling(m,now)
 const prize=prizeFor(game,cue),hasRound=game.plan.blocks.filter(b=>b.type==='round').length>=round
 const inRound=game.status==='running'&&game.state?.roundIndex===round-1
 const planned=plannedLottery(game,round),scripted=planned&&game.status==='running'
 const live=engine.liveCalls?.call
 const clock=engine.serverNow?.()??now
 const control=rehearsal||s.serverStatusVerified&&s.runner?.active&&s.runner.index===game.state.blockIndex&&game.state.control?.id===engine.clientId&&game.state.control?.until>clock
 const atGuest=scripted&&stop?.kind==='bel-loting'&&stop.round===round
 const linkReady=rehearsal||live?.phase==='live'&&live.gameId===id&&live.transport==='livekit'&&
  live.id===game.state.drawHold?.callId&&live.media?.player?.connected&&live.media?.output?.connected&&
  live.media?.output?.audioReady&&(!call||call.liveCallId===live.id)
 const stageError=type=>planned&&(!control?'Hervat de regie in het bevoegde venster.':lotteryActionError(game,m,{type,round}))
 const linkBlocked=planned&&(stageError('invite')||!linkReady)
 const drawError=stageError('manual')||(planned&&(engine.liveCalls?.active||engine.liveCalls?.drawHeld)?'Rond eerst de terugkeer in de belregie af.':'')
 const canSkip=!call&&!r&&!locked&&(m.pending===round||scripted&&!drawError&&cue.enabled)
 const unavailable=prize.id==='geen'||(!rehearsal?(!inRound||!tickets.length||!cue.enabled||!!r||!!(m.pending&&m.pending!==round)||!prizes.length):!hasRound||!tickets.length||!cue.enabled||!!r||m.pending&&m.pending!==round||s.runner?.active&&!m.pending&&!planned||drawBlocked(game)||engine.liveCalls?.active||!prizes.length)
 const setScreen=v=>{setChoice(v);setDraft(m.screens[v]);setEnd({mode:'0',at:null})}
 useEffect(()=>{
   if(!rehearsal)return
   for(const a of m.approved)if(!approved.some(q=>q.id===a))send(id,{type:'approve',id:a,on:false}).catch(()=>{})
 },[id,m.approved,messages])
 const act=async a=>{
  setErr('')
  try{
   const error=lotteryActionError(game,m,a)
   if(error)throw Error(error)
   if(a.type==='skip'&&!m.pending)await send(id,{type:'hold',round:a.round})
   await send(id,a)
   return true
  }catch(e){setErr(e.message);return false}
 }
 useEffect(()=>{setTest(false);setConfirm(false);setSkip(false);setErr('')},[route,call?.nonce,id,round,stop?.kind])
 const configure=data=>act({type:'configure',round,data})
 const callAction=type=>act({type,nonce:call.nonce,round:call.round,game})
 const take=value=>act({type:'display',value})
 const preview=tab==='schermen'?{type:'screen',screen,...draft,end:end.at}:tab==='chat'?approved.length?{type:'chat',ids:approved.map(x=>x.id)}:null:tab==='prijzen'?selected&&{...selected,type:'prize',image:m.art[selected.id]||selected.image||''}:call||active?.type==='draw'&&active.round===round?active:r?{...r,type:'draw',startedAt:1}:{type:'draw',theme:cue.theme,prize:prize.title,prizeId:prize.id}
 const onAir=tab==='loting'&&preview===active&&!!active
 const url=!rehearsal?'/spelen?spel='+encodeURIComponent(id):'/spelen?demo=1&brand=vlampie&oefenshow='+encodeURIComponent(id)+(call?'&oproep='+call.nonce:'')
 const disableDisplay=!!call||rolling(m,now)
 return <div className="vx-desk">
 <header><div><div className="vx-over">Vlampie’s Oudejaarsbingo · {rehearsal?'Repetitie':game.title}</div><h1>Showmomenten</h1></div>
 <div className="vx-actions"><a href="#/live"><Radio/>Regiestudio</a><a href={url} target="_blank" rel="noopener"><Smartphone/>Speelapp</a><a href="/uitzending/" target="_blank" rel="noopener"><MonitorPlay/>Uitzending</a></div></header>
 <nav>{tabs.map(([v,t,Icon])=><a key={v} href={href(v)} aria-current={tab===v?'page':undefined}><Icon/>{t}</a>)}</nav>
 <div className="vx-cols">
 <div className="vx-lhs"><div className="vx-box vx-screen"><header><b><i className={onAir?'vx-red-dot':''}/>{onAir?'Programma':'Voorbeeld'}</b><span>16:9</span><button aria-label="Volledig scherm" onClick={()=>document.fullscreenElement?document.exitFullscreen():ref.current?.requestFullscreen?.()}><Maximize2/></button></header>
 <div className="vx-frame" ref={ref}>{preview?<LED m={m} d={preview}/>:<div className="vx-empty"><MessagesSquare/><strong>Kies een chatbericht</strong><span>Alleen goedgekeurde berichten komen op het scherm.</span></div>}</div>
 <footer><span><Radio/>{active?({screen:screenTypes[active.screen],draw:'Lotnummer · ronde '+active.round,chat:'Chat op LED',prize:'Prijs in beeld',call:'Belmoment'})[active.type]:'Studiocamera'}</span>
 {active?.until&&<Countdown end={active.until}/>}
 {active&&!disableDisplay&&<button onClick={()=>take(null)}><Square/>Terug naar camera</button>}</footer></div>
 {tab==='loting'&&<><div className="vx-slots">{m.cues.map((c,i)=><div className={round===i+1?'vx-picked':''} key={i}><DrawCue m={m} game={game} i={i}/></div>)}</div>
 <section className="vx-box vx-log"><h2><PhoneCall/> Belhistorie</h2>
 {m.history.length?m.history.map((h,i)=><div key={i}><strong>{h.name}</strong><span>{h.round?'Na ronde '+h.round:'Eerder gesprek'}</span><span>Niet opnieuw bellen</span></div>):<p>Iedere speler wordt hooguit één keer gebeld, ook bij weigeren of niet opnemen.</p>}</section></>}
 {tab==='schermen'&&<div className="vx-slots">{Object.entries(screenTypes).map(([key,title])=><div key={key} className={screen===key?'vx-picked':''}><button className="vx-slot" onClick={()=>setScreen(key)}><Monitor/><b>{title}</b><small>{m.screens[key].title}</small></button></div>)}</div>}
 {tab==='chat'&&<section className="vx-box vx-log"><h2><MessagesSquare/> Klaar voor LED · {approved.length}/3</h2><p>Controleer voornamen en tekst. Toon geen contactgegevens of boekjescodes.</p></section>}
 </div>
 <div className="vx-box vx-controls">
 {err&&<p role="alert">{err}</p>}
 {active?.type==='screen'&&active.screen==='pauze'&&game.status==='running'&&!game.state.paused&&<p role="alert">Het pauzescherm staat aan, maar het spel loopt door. Pauzeer de bingo apart in de regiestudio.</p>}
 {tab==='loting'&&<>
 <div className="vx-over">Trekking {round} van 3</div><h2>{themes[cue.theme]}</h2>
 <div className="vx-meta"><span><Ticket/> {tickets.length} {rehearsal?'oefenloten':'gekoppelde loten'}</span>{rehearsal&&<span><Phone/> {people.length} belbaar</span>}</div>
 {scripted&&<p role="status">{!control?'Hervat eerst de regie in het bevoegde venster.':
  atGuest?call?.status==='waiting'?'De druk is bewaard. Sluit het gesprek af, bevestig de terugkeer en kies Volgende cue voor de onthulling.':
  call?'Wacht op de rode knop. De regie start de onthulling pas na het gesprek.':
  'Koppel de live beller voor loting '+round+'. Geen gehoor? Ga met Volgende cue naar de onthulling voor een handmatige trekking.':
  drawError||(!cue.enabled?'De loting is overgeslagen. Ga terug naar de regiestudio.':r?'Bevestig de uitslag om met de show verder te gaan.':call?'De druk op de rode knop is ontvangen. Controleer de loten en hervat de loting.':'Trek handmatig met een reden of sla de loting bewust over.')}</p>}
 {call?<><div className="vx-contact"><div><b>{call.name}</b><span>{({ringing:'Vlampie belt…',talk:'In gesprek',armed:'Knop vrijgegeven',closing:'Gesprek afronden…',waiting:'Druk ontvangen'})[call.status]}</span></div><Countdown end={call.until}/></div>
 {call.status==='ringing'&&<p>Laat {call.name} opnemen in de speelapp of speel hier beide rollen.</p>}
 {call.status==='talk'&&<><div className="vx-script"><small>Autocue · Vlampie</small>“Hé {call.name}! {['Hoe gaat het met de bingo? Heb je al bijna een volle kaart? Jij mag het vuurwerk starten!','Zit iedereen bij jou klaar? Jij mag de geluksmachine laten draaien!','Wat wens jij iedereen voor het nieuwe jaar? Steek jij zo het geluksvuur aan?'][Object.keys(themes).indexOf(cue.theme)]} Zie je die rode knop? Als ik tot drie tel mag jij de loting starten. Eén, twee, drie!”</div>
 <button className="vx-cta" disabled={!!linkBlocked} onClick={()=>callAction('arm')}><Hand/>Rode knop vrijgeven</button></>}
 {call.status==='armed'&&<p>Alleen {call.name} kan nu op de knop drukken.</p>}
 {call.status==='waiting'&&<><p>De druk is bewaard. Controleer de loten en openstaande spelacties voor je de loting hervat.</p><button className="vx-cta" disabled={!!drawError||!!unavailable} onClick={()=>act({type:'reveal',nonce:call.nonce,game,round,prize})}>Loting hervatten</button></>}
 {rehearsal&&!['closing','waiting'].includes(call.status)&&<><button className="vx-soft" onClick={()=>setTest(!test)}><Smartphone/>{test?'Spelersbeeld sluiten':'Speel als '+call.name}</button>
 {test&&<Invitation inline id={id} call={call}/>}<button onClick={()=>callAction('end')}><PhoneOff/>Gesprek beëindigen</button></>}
 {!rehearsal&&<><a className="vx-text" href="#/audience">Naar de belbediening</a>
 {call.status!=='waiting'&&<button onClick={()=>callAction('end')}>Loting loskoppelen</button>}
 <p>Rond het gesprek af in de belbediening. De loting wacht tot de spelacties vrij zijn.</p></>}
 </>:r?<>{rolling(m,now)&&m.display.round===round?<div className="vx-contact">Onthulling bezig <Countdown end={r.startedAt+duration}/></div>:<>
 <div className="vx-result"><strong>Lot {r.ticket} · {r.winner}</strong><span>{r.prize}</span><small>Gestart door {r.caller}</small></div>
 <button disabled={disableDisplay} onClick={()=>take({...r,type:'draw',startedAt:1})}><Monitor/>Toon uitslag opnieuw</button>
 <button className="vx-cta" disabled={disableDisplay||!!drawError} onClick={async()=>{if(await act({type:'resume',round}))location.hash='#/live'}}><Play/>Verder met de show</button></>}</>:<>
 <label className="vx-check"><input type="checkbox" checked={cue.enabled} disabled={!!m.pending||scripted&&cue.enabled} onChange={e=>configure({enabled:e.target.checked})}/>Na ronde {round} in het draaiboek</label>
 <label>Onthulling<select value={cue.theme} disabled={!!m.pending} onChange={e=>configure({theme:e.target.value})}>{Object.entries(themes).map(([k,t])=><option key={k} value={k}>{t}</option>)}</select></label>
 <label>Prijs<select value={prize.id} disabled={!!m.pending} onChange={e=>configure({prizeId:e.target.value})}>{prizes.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
 {prizes.length>0&&<a href={href('prijzen',prize.id)} className="vx-text"><Upload/>Prijsafbeelding instellen</a>}
 {!rehearsal&&<><a href="#/audience" className="vx-text"><PhoneCall/>Open Publiek &amp; bellen</a>
 {!planned&&<p>Pauzeer de bijbehorende ronde en verbind een beschikbare speler via de belbediening. Koppel het gesprek zodra de speler live is.</p>}
 <button className="vx-cta" disabled={!!unavailable||locked||!!linkBlocked} onClick={()=>act({type:'invite',round})}>Koppel live beller</button></>}
 {rehearsal&&<button className="vx-cta" disabled={!!unavailable||!people.length||locked||!!linkBlocked} onClick={()=>act({type:'invite',round,game})}><PhoneCall/>Bel een deelnemer</button>}
 {rehearsal&&(unavailable?<p>{!hasRound?'Deze ronde ontbreekt in het draaiboek.':!prizes.length?'Voeg eerst een prijs toe.':!tickets.length?'Koppel eerst oefenboekjes aan spelers.':!cue.enabled?'Schakel dit moment in om te oefenen.':'Wacht op de geplande loting en rond eerst lopende acties af.'}</p>:<p>{people.length?'Oefenoproep met een willekeurige speler. Elke gekoppelde lotcode maakt evenveel kans.':'Geen nieuwe bellers. De regie kan zelf starten.'}</p>)}
 {confirm?<div className="vx-confirm"><p>Zelf één lot trekken zonder gesprek?</p><label>Reden<select value={reason} onChange={e=>setReason(e.target.value)}>{rehearsal&&<option value="oefening">Losse oefening</option>}<option value="onbereikbaar">Niet opgenomen of geweigerd</option><option value="geen-beller">Geen beschikbare beller</option><option value="storing">Verbindingsprobleem</option></select></label><button className="vx-cta" disabled={!!unavailable||locked||!!drawError} onClick={()=>act({type:'manual',confirm:true,round,game,prize,reason})}>Ja, start loting</button><button onClick={()=>setConfirm(false)}>Annuleren</button></div>:<button disabled={!!unavailable||locked||!!drawError||(!rehearsal&&drawBlocked(game))} onClick={()=>setConfirm(true)}>Zelf starten zonder beller</button>}
 </>}
 {canSkip&&!drawError&&(skip?<div className="vx-confirm"><p>Verdergaan zonder lotnummer voor deze ronde?</p><button onClick={async()=>{if(await act({type:'skip',round,confirm:true}))location.hash='#/live'}}>Ja, sla deze loting over</button><button onClick={()=>setSkip(false)}>Annuleren</button></div>:<button onClick={()=>setSkip(true)}>Loting overslaan…</button>)}
 {scripted&&<a className="vx-text" href="#/live"><Play/>Terug naar de regiestudio</a>}
 <a className="vx-text" href="#/script"><Clapperboard/>Draaiboek bekijken</a>
 </>}
 {tab==='schermen'&&<><PreShowControls s={s} engine={engine} readOnly={s.working||!s.serverStatusVerified} startBlocked={!startReadiness(s,engine.liveCalls?.getSnapshot?.()||{}).canStart} onStart={()=>engine.start().catch(error=>setErr(error.message))}/><ScreenEdit key={screen} {...{m,selected:screen,setScreen,setDraft,draft,act,end,setEnd,game}}/></>}
 {tab==='chat'&&<><h2>Chat op de LED-wand</h2><p>Keur maximaal drie korte berichten goed. Nieuwe chat komt eerst hier binnen.</p>
 <label>In beeld<select value={secs} onChange={e=>setSecs(+e.target.value)}>{[10,20,30,60,120].map(v=><option value={v} key={v}>{v} seconden</option>)}</select></label>
 <button className="vx-cta" disabled={disableDisplay||!approved.length} onClick={()=>take({type:'chat',ids:approved.map(x=>x.id),until:Date.now()+secs*1000})}><Radio/>Toon {approved.length||''} op LED</button>
 {active?.type==='chat'&&<button onClick={()=>take(null)}><Trash2/>Wis LED</button>}
 <div className="vx-chatlist">{messages.map(msg=>{const on=approved.some(q=>q.id===msg.id),long=!ledText(msg)
 return <button key={msg.id} aria-pressed={on} disabled={!on&&(long||approved.length>=3)} onClick={()=>act({type:'approve',id:msg.id,on:!on,message:msg})}><span><b>{msg.name}</b>{msg.text}{long&&<small>Niet geschikt voor de LED-wand</small>}</span>{on?<Check/>:<Plus/>}</button>})}</div></>}
 {tab==='prijzen'&&<><h2>Prijs in de studio</h2>
 {selected&&<><label>Prijs<select value={selected.id} onChange={e=>{setP(e.target.value);location.hash=href('prijzen',e.target.value)}}>{prizes.map(p=><option value={p.id} key={p.id}>{p.title}</option>)}</select></label>
 <Png value={m.art[selected.id]} onChange={value=>act({type:'art',id:selected.id,value})}/>
 <button className="vx-cta" disabled={disableDisplay} onClick={()=>take({type:'prize',id:selected.id,title:selected.title,description:selected.description})}><Radio/>Toon prijs in studio</button></>}
 <button onClick={()=>choose('prize')}><Plus/>Prijs toevoegen</button><a href="#/prizes" className="vx-text">Alle prijzen beheren</a></>}
 </div></div></div>
}
