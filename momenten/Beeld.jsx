import React,{useEffect,useMemo,useState,useSyncExternalStore} from 'react'
import {createPortal} from 'react-dom'
import {Phone,PhoneOff,Gift,Hand,Check,MessageCircleHeart} from 'lucide-react'
import {obsFetch} from '../public/obs-access.js'
import {snapshot,observe} from './live.js'
import {store} from '../storage.js'
import {keyFor,read,themes,duration,approvedChat} from './model.js'
import {send,activeKey,rehearsal,inactive,chatKey} from './store.js'
import Onthulling from './Onthulling.jsx'
import './beeld.css'
import {preShowClock} from '../frontend/preshow-view.js'

const listen=notify=>{
 if(!rehearsal)return ()=>{}
 const run=()=>notify()
 window.addEventListener('storage',run);window.addEventListener('moment-change',run)
 return ()=>{window.removeEventListener('storage',run);window.removeEventListener('moment-change',run)}
}
export function useKey(k){return useSyncExternalStore(listen,()=>rehearsal?store.getItem(k):null,()=>null)}
const useConfirmed=id=>useSyncExternalStore(observe,()=>rehearsal?null:snapshot(id),()=>null)
export function useMoment(id){
 const active=useKey(activeKey)
 const showId=id||active
 const val=useKey(keyFor(showId)),confirmed=useConfirmed(showId)
 return useMemo(()=>rehearsal?{...read(val),showId}:confirmed||inactive,[val,showId,confirmed])
}
export function useClock(needed=true){
 const [now,set]=useState(Date.now)
 useEffect(()=>{if(!needed)return;set(Date.now());const t=setInterval(()=>set(Date.now()),300);return()=>clearInterval(t)},[needed])
 return now
}
export function useMessages(showId){
 const raw=useKey(chatKey('vlampie-family-demo',showId)),confirmed=useConfirmed(showId)
 return useMemo(()=>{
   if(!rehearsal)return confirmed?.messages||[]
   const room=raw?JSON.parse(raw):null
   const messages=room?.messages||[
     ['Lieke','Veel geluk allemaal!',8],['Sem','Onze stiften zijn er klaar voor! ⭐',7],['Fenna','Die knuffel ziet er mooi uit. 🎁',5],['Noor','Ik heb net nummer 24 afgestreept!',4],['Lieke','Wij zitten klaar met onze boekjes!',1]
   ].reverse().map(([name,text,i])=>({name,text,role:'player',id:'vlampie-family-demo-bericht-'+(i+1)}))
   const blocked=new Set((room?.members||[]).filter(member=>member.blocked||member.mutedUntil>Date.now()).map(x=>x.memberId))
   return messages.filter(x=>x.role==='player'&&!x.deleted&&!x.blocked&&!blocked.has(x.memberId)&&x.text).reverse()
 },[raw,confirmed])
}
export function Countdown({end}){
 const now=useClock(!!end),secs=Math.max(0,Math.ceil((end-Math.max(now,Date.now()))/1000))
 const units=[Math.floor(secs/60)%60,secs%60]
 if(secs>=3600)units.unshift(Math.floor(secs/3600))
 return <b>{units.map(n=>String(n).padStart(2,'0')).join(':')}</b>
}
export function LED({m,d=m.display}){
 const messages=useMessages(m.showId)
 const now=useClock(!!d?.until||d?.preShow?.countdown?.status==='running')+(m.serverTimeOffset||0)
 const [failedPicture,setFailedPicture]=useState(null)
 if(!d||d.until&&now>=d.until)return null
 const chat=approvedChat(m,m.messages||messages,d,now)
 if(d.type==='chat'&&!chat.length)return null
 const picture=d.image??m.art[d.id]
 const call=m.call
 if(d.type==='call'&&!call)return null
 return <div className={'vx-led vx-mode-'+d.type}>
 {d.type==='draw'?<Onthulling theme={d.theme} ticket={d.ticket} startedAt={d.startedAt} duration={duration} prize={d.prize} image={m.art[d.prizeId]} winner={d.winner} reducedMotion={window.matchMedia('(prefers-reduced-motion: reduce)').matches}/>:
 <>
 <div className="vx-stars" style={{backgroundImage:"url(/assets/brand/gala.webp)"}}/><img className="vx-watermark" src="/assets/brand/logo.webp" alt="Vlampie’s Oudejaarsbingo"/>
 {d.type==='screen'&&<div className={'vx-slate vx-'+d.screen}>
 <div><small>{({start:'De show begint zo',pauze:'We zijn zo terug',einde:'Tot volgend jaar'})[d.screen]}</small>
 <strong className={d.title.length>24?'vx-long':''}>{d.title}</strong><p>{d.line}</p>{d.preShow?.mode==='countdown'?<b>{preShowClock(d.preShow,now)}</b>:d.end&&<Countdown end={d.end}/>}</div>
 <img src="/assets/brand/vlampie.webp" alt=""/></div>}
 {d.type==='call'&&<div className="vx-slate"><div><small>Na ronde {call.round} · {themes[m.cues[call.round-1].theme]}</small>
 <strong>{call.status==='ringing'?'Wie neemt er op?':call.status==='closing'?'Daar gaan we!':call.status==='waiting'?'Even geduld…':call.status==='armed'?'Druk maar!':'Hoi, '+call.name+'!'}</strong>
 <p>{call.status==='ringing'?'Vlampie belt een speler…':['closing','waiting'].includes(call.status)?'De loting gaat beginnen.':'Wie start de gelukstrekking?'}</p></div><img src="/assets/brand/vlampie.webp" alt=""/></div>}
 {d.type==='prize'&&<div className="vx-slate"><div><small>In de prijzen</small><strong className={d.title.length>35?'vx-long':''}>{d.title}</strong><p>{d.description?.slice(0,80)}</p></div><div className="vx-pack">{picture&&picture!==failedPicture?<img src={picture} alt={d.title} onError={()=>setFailedPicture(picture)}/>:<Gift size="58%"/>}</div></div>}
 {d.type==='chat'&&<div className="vx-wall"><img src="/assets/brand/vlampie.webp" alt=""/><div><h3><MessageCircleHeart/> Groetjes uit de chat</h3>{chat.map(item=><div className="vx-bubble" key={item.id}><b>{item.name}</b><span>{item.text}</span></div>)}</div></div>}
 </>}
 </div>
}
export function Signal({id}){const m=useMoment(id);return <LED m={m}/>}

// A browser source receives only the currently visible programme. The OBS
// capability must never be embedded in an image URL or sent to a planner API.
export function ObsSignal({moment}){
 const d=moment?.display
 const source=d?.type==='draw'?moment.art?.[d.prizeId]:d?.type==='prize'?d.image:null
 const [image,setImage]=useState(null)
 useEffect(()=>{
  if(!source||!/^\/api\/obs\/output\?momentImage=[a-f0-9-]{36}$/.test(source))return
  const controller=new AbortController()
  let url
  void obsFetch(source,{signal:controller.signal}).then(async response=>{
   if(!response.ok||response.headers.get('Content-Type')?.split(';')[0]!=='image/png')return
   const blob=await response.blob()
   if(controller.signal.aborted)return
   url=URL.createObjectURL(blob)
   setImage({source,url})
  }).catch(()=>{}) // The prize text and gift icon remain visible without art.
  return ()=>{
   controller.abort()
   if(url)URL.revokeObjectURL(url)
  }
 },[source])
 if(!d)return null
 const picture=image?.source===source?image?.url:''
 const art=d.type==='draw'?{[d.prizeId]:picture}:{}
 return <LED m={{...moment,art,display:{...d,image:picture}}}/>
}

// Een lokale knop hoort bij het oefenvenster dat heeft opgenomen. Bij vernieuwen
// hervat dat venster het bestaande gesprek. Een extra tab krijgt een eigen rol.
let deviceId
function currentDevice(){
 if(deviceId)return deviceId
 const key='vlampie-oefengesprek-venster'
 try{
   if(performance.getEntriesByType('navigation')[0]?.type==='reload')deviceId=sessionStorage.getItem(key)
   deviceId||=crypto.randomUUID()
   sessionStorage.setItem(key,deviceId)
 }catch{deviceId||=crypto.randomUUID()}
 return deviceId
}
export function Invitation({id,call,inline=false}){
 const [error,setError]=useState('')
 const now=useClock(!!call)
 if(!rehearsal||!call)return null
 const device=currentDevice()
 if(call.device&&device!==call.device)return inline?<p>Dit gesprek is in een ander venster opgenomen.</p>:null
 const pending=['closing','waiting'].includes(call.status)
 if(!pending&&now>=call.until)return null
 const action=type=>send(id,{type,nonce:call.nonce,id:call.id,device,sequence:call.sequence}).catch(e=>setError(e.message))
 return <section className={'vx-invite'+(inline?' vx-inline':'')} aria-label="Gesprek met Vlampie">
 <div className="vx-id"><img src="/assets/brand/vlampie.webp" alt=""/><div><small>Oefengesprek · {call.name}</small><strong>{call.status==='ringing'?'Vlampie belt!':pending?'Goed gedaan!':'Met Vlampie'}</strong></div></div>
 {call.status==='ringing'?<><p>Wil je even met Vlampie praten en de loting starten?</p><div className="vx-answer"><button onClick={()=>action('decline')}><PhoneOff/>Weigeren</button><button onClick={()=>action('accept')}><Phone/>Opnemen</button></div></>:pending?<p><Check/> Je hebt gedrukt. Kijk naar het scherm!</p>:<>
 <p>{call.status==='talk'?'Hoi '+call.name+'! Hoe gaat het met de bingo? Zo mag jij op de rode knop drukken.':'Druk nu op de rode knop en start de loting!'}</p>
 <button className="vx-red" disabled={call.status!=='armed'} onClick={()=>action('press')}><Hand/>{call.status==='armed'?'Druk hier!':'Wacht even'}</button>
 <button className="vx-hang" onClick={()=>action('decline')}><PhoneOff size={16}/> Ophangen</button></>}
 <small>Simulatie zonder microfoon {!pending&&<>· <Countdown end={call.until}/></>}</small>{error&&<p role="alert">{error}</p>}
 </section>
}
export function FamilySignal({tv}){
 const query=new URLSearchParams(location.search),active=useKey(activeKey),id=query.get('oefenshow')||active
 const m=useMoment(id),call=m.call,player=query.get('oproep')
 const owner=call&&player===call.nonce&&query.get('oefenshow')===id
 const now=useClock(!!owner)
 const invite=!tv&&owner&&(!call.device||currentDevice()===call.device)&&call.status!=='waiting'&&now<call.until
 return <><LED m={m}/>{invite&&createPortal(<div className="vx-shade"><Invitation id={id} call={call} key={call.nonce}/></div>,document.fullscreenElement||document.body)}</>
}
