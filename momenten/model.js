// Repetitie op fictieve gegevens. De regie bewaart wijzigingen per show in één transactie.
import {bookCanParticipate} from '../server/bingo-model.js'

export const themes={vuurwerk:'Vuurwerktrekking',machine:'Geluksmachine',geluksvuur:'Geluksvuur'}
export const duration=12000
export const keyFor=id=>'vl-showmomenten-v1:'+id
export const fresh=()=>({
 cues:Object.keys(themes).map((theme,i)=>({id:'loting-'+(i+1),theme,enabled:true,prizeId:'',round:i+1})),
 history:[],call:null,results:{},display:null,pending:0,art:{},approved:[],reviewed:{},screens:{
 start:{title:'Welkom bij de bingo!',line:'Pak je boekje en stift. We beginnen zo.'},
 pauze:{title:'Even pauze',line:'Tijd voor een oliebol. Tot zo!'},
 einde:{title:'Bedankt voor het meespelen!',line:'Een gelukkig nieuwjaar van Vlampie!'}
 }
})
export const read=raw=>raw?JSON.parse(raw):fresh()
export const personId=b=>JSON.stringify([b.accountId,b.profileId])
const validKey=id=>typeof id==='string'&&id.trim()&&id.length<=180&&!Object.hasOwn(Object.prototype,id)
const contact=/(?:https?:|www\.|@|\b[\p{L}\d-]+\.[a-z]{2,20}\b|(?:\d[.\s()+-]*){4}|[\u200b\u202a-\u202e])/iu
export const screenName=raw=>{
 const name=String(raw||'').trim().split(/\s+/)[0]
 return name&&!contact.test(name)&&/^[\p{L}\p{M}'’-]{1,24}$/u.test(name)?name:'Speler'
}
export function ledText(item){
 const text=String(item?.text||'').trim()
 if(!text||[...text].length>62||contact.test(text)||item.deleted||item.blocked||item.role!=='player')return null
 return {name:screenName(item.name),text}
}
export function approvedChat(m,messages,d=m.display,now=Date.now()){
 if(d?.type!=='chat'||(d.until&&d.until<=now))return []
 return d.ids.slice(0,3).flatMap(id=>{
   const reviewed=m.reviewed?.[id],current=ledText(messages.find(x=>x.id===id))
   return m.approved.includes(id)&&reviewed&&current&&current.text===reviewed.text&&current.name===reviewed.name
    ?[{id,...current}]:[]
 })
}
export function pool(game){
 const blocked=new Set(game.blockedAccounts||[])
 return (game.books||[]).filter(b=>b.profileId&&b.accountId&&bookCanParticipate(game,b)&&!b.blocked&&!b.blockedForShow&&
 !blocked.has(b.accountId)&&/^\d{4}$/.test(b.ticket)&&b.ticket!=='0000')
 .map(b=>({id:personId(b),name:screenName(b.name),ticket:b.ticket}))
}
function availablePeople(game){
 const participants=new Map((game.participation||[]).map(p=>[personId(p),p]))
 return [...new Map(pool(game).map(b=>[b.id,b])).values()].filter(person=>{
   const p=participants.get(person.id)
   // De oefenshow heeft zelf geen microfoons. Expliciete blokkades gaan altijd voor.
   return !p?.blocked&&!p?.revokedAt&&p?.available!==false&&p?.callPermission!==false&&
     p?.parentConsent!==false&&p?.callConsentAt!==null&&p?.connected!==false&&p?.deviceChecked!==false&&
     !['declined','blocked','withdrawn','cancelled'].includes(p?.callStatus)
 })
}
export function readyPeople(game,m){
 const used=new Set([...m.history.map(h=>h.id),...(game.callHistory||[]).filter(h=>!h.gameId||h.gameId===game.id).map(personId)])
 return availablePeople(game).filter(person=>!used.has(person.id))
}
export function canContinueCall(game,call){
 return !!call&&!game.cancellation&&!game.cancelledAt&&availablePeople(game).some(p=>p.id===call.id)
}
export function randomItem(items){
 if(!items.length)throw Error('Geen geschikte deelnemer beschikbaar.')
 const max=2**32-2**32%items.length,one=new Uint32Array(1)
 do{crypto.getRandomValues(one)}while(one[0]>=max)
 return items[one[0]%items.length]
}
export const rolling=(m,now=Date.now())=>m.display?.type==='draw'&&now<m.display.startedAt+duration
const check=(v,t)=>{if(!v)throw Error(t||'Deze actie is niet meer beschikbaar.')}
export function drawBlocked(game){
 const s=game.state||{}
 return !!(game.cancellation||game.cancelledAt||s.window?.status==='open'||s.pending||s.callId||s.drawHold||s.resultId||s.phase==='result')
}
function drawPool(game,round){
 check(!drawBlocked(game),'Rond eerst de lopende spelactie af.')
 if(game.plan)check(game.plan.blocks.filter(b=>b.type==='round')[round-1],'Deze ronde ontbreekt in het draaiboek.')
 const tickets=pool(game)
 check(tickets.length&&new Set(tickets.map(t=>t.ticket)).size===tickets.length,'Controleer de gekoppelde oefenloten.')
 return tickets
}
function editScreen(m,a){
 check(Object.hasOwn(m.screens,a.screen)&&typeof a.title==='string'&&a.title.trim()&&a.title.length<=36&&typeof a.line==='string'&&a.line.length<=75,'Controleer de teksten van dit scherm.')
 return {title:a.title.trim(),line:a.line.trim()}
}
function program(m,d,now){
 if(!d)return null
 if(d.type==='draw'){
   const result=m.results[d.round]
   check(result&&now>=result.startedAt+duration,'Deze loting is nog niet afgerond.')
   return {type:'draw',...result}
 }
 if(d.type==='chat'){
   check(Array.isArray(d.ids)&&d.ids.length>0&&d.ids.length<=3&&new Set(d.ids).size===d.ids.length&&
     d.ids.every(id=>m.approved.includes(id)&&m.reviewed?.[id]),'Controleer je berichtselectie opnieuw.')
   check(d.until>now&&d.until<=now+120000,'Kies een geldige zichtduur.')
   return {type:'chat',ids:[...d.ids],until:d.until}
 }
 if(d.type==='prize'){
   check(validKey(d.id)&&d.title,'Kies eerst een prijs.')
   return {type:'prize',id:d.id,title:d.title,description:d.description,image:m.art[d.id]||''}
 }
 check(d.type==='screen')
 const texts=editScreen(m,d)
 const end=d.screen!=='einde'&&Number.isFinite(d.end)&&d.end>now?d.end:null
 return {type:'screen',screen:d.screen,...texts,end}
}
export function change(m,a,now=Date.now(),pick=randomItem){
 const call=m.call,round=a.round??call?.round,cue=Number.isInteger(round)?m.cues[round-1]:null
 const finishCall=outcome=>{
   const attempt=m.history.find(h=>h.nonce===call.nonce)
   if(attempt)Object.assign(attempt,{outcome,endedAt:now})
   m.call=null
   if(m.display?.type==='call')m.display=null
 }
 if(a.type==='invite'){
   check(!call&&!rolling(m,now)&&cue?.enabled&&!m.results[round]&&(!m.pending||m.pending===round))
   drawPool(a.game,round)
   const people=readyPeople(a.game,m)
   check(people.length,'Geen nieuwe bellers beschikbaar.')
   const {id,name}=pick(people),nonce=crypto.randomUUID()
   m.history.push({id,name,nonce,round,at:now})
   m.call={id,name,nonce,round,status:'ringing',until:now+45000}
   m.display={type:'call',round}
 }else if(['accept','decline','end','arm','press','timeout'].includes(a.type)){
   check(call&&call.nonce===a.nonce&&round===call.round&&!['closing','waiting'].includes(call.status))
   if(['accept','decline','press'].includes(a.type)){
    check(a.id===call.id&&now<call.until&&validKey(a.device)&&(!call.device||a.device===call.device),'Dit gesprek hoort bij een ander venster of is afgelopen.')
   }
   if(a.type==='timeout')check(now>=call.until)
   if(a.type==='accept'){
     check(call.status==='ringing')
     Object.assign(call,{status:'talk',device:a.device,until:now+120000})
   }else if(a.type==='arm'){
     check(call.status==='talk'&&now<call.until)
     check(canContinueCall(a.game,call),'Deze speler is niet meer beschikbaar.')
     Object.assign(call,{status:'armed',sequence:crypto.randomUUID(),until:Math.min(call.until,now+45000)})
   }else if(a.type==='press'){
     check(call.status==='armed'&&call.sequence&&call.sequence===a.sequence)
     delete call.sequence
     Object.assign(call,{status:'closing',pressedAt:now,until:now+1200})
   }else finishCall(a.type)
 }else if(a.type==='reveal'||a.type==='manual'){
   check(cue?.enabled&&!m.results[round]&&!rolling(m,now)&&(!m.pending||m.pending===round))
   if(a.type==='manual')check(!call&&a.confirm===true&&['oefening','onbereikbaar','geen-beller','storing'].includes(a.reason))
   else check(call&&call.nonce===a.nonce&&round===call.round&&['closing','waiting'].includes(call.status)&&now>=call.until)
   const tickets=drawPool(a.game,round)
   const prize=a.game.plan?.prizes?.find(p=>p.id===a.prize?.id)??(!a.game.plan&&a.prize)
   check(prize?.id&&prize.title&&(!cue.prizeId||!a.game.plan?.prizes?.some(p=>p.id===cue.prizeId)||cue.prizeId===prize.id),'Kies een beschikbare prijs voor deze trekking.')
   const winner=pick(tickets)
   const result={id:crypto.randomUUID(),cueId:cue.id,after:a.game.plan?.blocks.filter(b=>b.type==='round')[round-1]?.id,round,theme:cue.theme,ticket:winner.ticket,winner:winner.name,prize:prize.title,prizeId:prize.id,caller:call?.name||'Regie',reason:a.reason,startedAt:now}
   if(call)finishCall('pressed')
   m.results[round]=result
   m.display={type:'draw',...result}
 }else if(a.type==='stopFailed'){
   check(call&&call.nonce===a.nonce&&call.status==='closing'&&!m.results[call.round]&&now>=call.until)
   // Een ontvangen druk blijft bestaan als het ophalen van de loten tijdelijk mislukt.
   call.status='waiting'
 }else if(a.type==='skip'){
   check(cue&&!m.results[round]&&!call&&!rolling(m,now)&&m.pending===round&&a.confirm===true);m.pending=0;cue.enabled=false;m.display=null
 }else if(a.type==='resume'){
   check(!call&&!rolling(m,now)&&m.results[round]&&(!m.pending||m.pending===round));m.pending=0;m.display=null
   m.results[round].confirmedAt??=now
 }else if(a.type==='configure'){
   check(cue&&!m.results[round]&&call?.round!==round&&m.pending!==round)
   check(Object.keys(a.data).every(k=>['theme','prizeId','enabled'].includes(k)))
   if('theme' in a.data)check(Object.hasOwn(themes,a.data.theme))
   if('enabled' in a.data)check(typeof a.data.enabled==='boolean')
   if('prizeId' in a.data)check(validKey(a.data.prizeId))
   Object.assign(cue,a.data)
 }else if(a.type==='hold'){
   check(cue&&(!m.pending||m.pending===round)&&(!call||call.round===round))
   if(!m.results[round]&&cue.enabled)m.pending=round
 }else if(a.type==='display'){
   check(!call&&!rolling(m,now),'Rond eerst de loting af.')
   const next=program(m,a.value,now)
   if(next?.type==='screen'&&a.save)m.screens[next.screen]=editScreen(m,next)
   m.display=next
 }else if(a.type==='screen'){
   m.screens[a.screen]=editScreen(m,a)
 }else if(a.type==='art'){
   check(validKey(a.id))
   if(a.value){
     check(/^data:image\/png;base64,[\w+/]+=*$/.test(a.value),'Kies een geldige PNG.')
     m.art[a.id]=a.value
   }else delete m.art[a.id]
 }else if(a.type==='approve'){
   check(validKey(a.id))
   m.reviewed??={}
   if(a.on){
     const text=ledText(a.message)
     check(text&&a.message.id===a.id,'Dit bericht kan niet op de LED-wand.')
     if(!m.approved.includes(a.id)){
       check(m.approved.length<3,'Kies maximaal drie berichten.')
       m.approved.push(a.id)
       m.reviewed[a.id]=text
     }
   }else{
     m.approved=m.approved.filter(id=>id!==a.id)
     delete m.reviewed[a.id]
     if(m.display?.type==='chat'){
       m.display.ids=m.display.ids.filter(id=>id!==a.id)
       if(!m.display.ids.length)m.display=null
     }
   }
 }else if(a.type==='remember'){
   check(!m.call&&!m.pending&&!rolling(m,now)&&!m.history.some(h=>h.id===a.id),'Deze speler is al gebeld of er is nog een loting bezig.')
   m.history.push({id:a.id,name:screenName(a.name),round:0,at:now})
 }else throw Error('Onbekende actie.')
 return m
}
