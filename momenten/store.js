import {rundownStop,plannedLottery,rundownAdvanceError} from './rundown.js'
import {execute} from './live.js'
import {store,updateRecord} from '../storage.js'
import {keyFor,read,change} from './model.js'
export const rehearsal=typeof __VLAMPIE_DEV__!=='undefined'&&__VLAMPIE_DEV__
export const inactive={cues:[],history:[],results:{},screens:{},art:{},approved:[],display:null,call:null,pending:0}
export const activeKey='vl-moment-actief'
const firstShow='vl-moment-eerste'
export function chatKey(room='vlampie-family-demo',showId){
 const base='mf-prototype-chat:'+room
 if(!rehearsal||room!=='vlampie-family-demo')return base
 const show=showId||new URLSearchParams(location.search).get('oefenshow')||store.getItem(activeKey)
 // De familieapp kan al gestart zijn voordat de eerste regie opent.
 return !show||show===store.getItem(firstShow)?base:base+':'+show
}
let previousRaw,previousValue
export const current=id=>{
 if(!rehearsal||!id)return inactive
 const raw=store.getItem(keyFor(id))
 if(!previousValue||raw!==previousRaw){previousRaw=raw;previousValue=read(raw)}
 return previousValue
}
export async function send(id,a){
 if(!rehearsal)return execute(id,a)
 if(!id||(a.game&&a.game.id!==id))throw Error('Kies een lokale oefenshow.')
 return updateRecord(keyFor(id),raw=>JSON.stringify(change(read(raw),a)))
}
export function markShow(id){
 if(!rehearsal||!id)return
 if(!store.getItem(firstShow))store.setItem(firstShow,id)
 if(id!==store.getItem(activeKey)){
  store.setItem(activeKey,id)
  dispatchEvent(new CustomEvent('moment-change',{detail:activeKey}))
 }
}
export function pauseForDraw(engine,index){
 if(!rehearsal||!engine.demo||engine.game.brandId!=='vlampie')return true
 const r=engine.runner,game=engine.game
 // A custom script has its own guest and reveal. The old after-round
 // interruption would otherwise open a second lottery before the winner.
 if(r.active&&rundownStop(r.block))return !rundownAdvanceError(game,current(game.id),index,{rehearsal:true})
 if(momentBlocked(game.id))return false
 if(!r.active||r.index<0||r.block?.type!=='round'||index!==r.index+1)return true
 const round=r.plan.blocks.slice(0,index).filter(b=>b.type==='round').length
 if(!round||round>3||plannedLottery(game,round))return true
 const m=current(game.id)
 if(!m.cues[round-1].enabled||(m.results[round]&&!m.pending))return true
 if(!m.pending&&engine.waitingLottery!==round){
   engine.waitingLottery=round
   send(game.id,{type:'hold',round}).then(()=>{location.hash='#/showmomenten/loting/'+round},e=>engine.fail(e.message)).finally(()=>engine.waitingLottery=0)
 }
 return false
}
export function momentBlocked(id){
 const m=current(id)
 return !!(m.pending||m.call||m.display?.type==='draw')
}
