import {bingoApi} from '../public/bingo-api.js';
import {fresh} from './model.js';

// Browser-only subscription per authenticated show. No sample state or writes to
// local storage. All mutations are confirmed by the show owner’s server.
const sessions=new Map();
const gameId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
const path=id=>'/games/'+id+'/moments';
const listeners=new Set();
export function observe(notify){listeners.add(notify);return ()=>listeners.delete(notify);}
export function snapshot(id){return sessions.get(id)?.value||null;}
const notify=()=>{for(const listener of listeners)listener();};
function publish(session,data){
 if(sessions.get(session.id)!==session)return;
 if(!data?.moment||!Number.isFinite(data.serverTime))throw Error('De showmomenten zijn niet bevestigd.');
 if(data.serverTime<session.time)return;
 session.time=data.serverTime;
 const raw=JSON.stringify(data.moment);
 if(raw===session.raw)return;
 session.raw=raw;
 session.value={...fresh(),messages:[],...data.moment,showId:session.id,serverTimeOffset:data.serverTime-Date.now(),ready:true};
 notify();
}
export function connect(id,regieId){
 if(!gameId(id))return;
 const s={id,regieId,time:0,version:0};
 sessions.set(id,s);
 let timer;
 const poll=async()=>{
  const version=s.version;
  try{
   const data=await bingoApi(path(id));
   if(version===s.version)publish(s,data);
  }catch(e){
   if(sessions.get(id)!==s||version!==s.version)return;
   s.raw=null;
   s.value={...fresh(),messages:[],error:e.message,ready:false};
   notify();
  }finally{
   if(sessions.get(id)===s)timer=setTimeout(poll,s.value?.error?4000:1100);
  }
 };
 void poll();
 return ()=>{
  clearTimeout(timer);
  if(sessions.get(id)===s){sessions.delete(id);notify();}
 };
}

export async function uploadPrizePng(data){
 if(!data)return '';
 if(!data.startsWith('data:image/png;base64,'))throw Error('Kies een PNG-bestand.');
 const image=await (await fetch(data)).blob();
 if(image.size>3*1024*1024)throw Error('De verwerkte afbeelding is groter dan 3 MB.');
 const response=await fetch('/api/planner/images',{method:'POST',credentials:'same-origin',cache:'no-store',
  headers:{'Content-Type':'image/png','X-Vlampie-Planner':'1'},body:image});
 const result=await response.json();
 if(!response.ok||!/^\/api\/planner\/images\/[a-f0-9-]{36}$/.test(result.image))throw Error(result.error?.message||'PNG opslaan is mislukt.');
 return result.image;
}

export async function execute(id,input){
 const session=sessions.get(id);
 if(!session?.regieId||!session.value?.ready)throw Error('Wacht op de actuele show in de regie.');
 // Do not submit a full game, client-supplied winner or unmoderated chat content.
 const {game,prize,message,...action}=input;
 if(action.type==='art')action.value=await uploadPrizePng(action.value);
 if(action.type==='display'){
  const d=action.value;
  if(d?.type==='draw')action.value={type:'draw',round:d.round};
  if(d?.type==='prize')action.value={type:'prize',id:d.id};
 }
 if(sessions.get(id)!==session)throw Error('De gekozen show is gewijzigd.');
 const result=await bingoApi(path(id),{method:'POST',body:{regieId:session.regieId,action}});
 session.version++;
 publish(session,result);
 return result;
}
export const readButton=(id,clientId)=>bingoApi(path(id)+'?clientId='+encodeURIComponent(clientId));
export const pressButton=(id,clientId,{nonce,round,sequence})=>bingoApi(path(id),{
 method:'POST',body:{action:{type:'press',nonce,round,sequence,clientId}}
});
