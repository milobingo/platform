import {useEffect,useRef,useState} from 'react';
import {Hand} from 'lucide-react';
import {pressButton,readButton} from './live.js';
import './beeld.css';

// Only mounted inside the existing, accepted LiveKit call, on its controlling device.
export function LiveButton({call,clientId}){
 const [button,setButton]=useState(null), [error,setError]=useState(''), [pressed,setPressed]=useState('');
 const pending=useRef(false);
 useEffect(()=>{
  if(!call.gameId||!clientId)return;
  let closed=false,timer;
  const poll=async()=>{
   try{
    const {moment}=await readButton(call.gameId,clientId);
    if(!closed)setButton(moment?.call?.liveCallId===call.id?moment.call:null);
   }catch{if(!closed)setButton(null);}
   finally{if(!closed)timer=setTimeout(poll,850);}
  };
  void poll();
  return ()=>{closed=true;clearTimeout(timer);};
 },[call.id,call.gameId,clientId]);
 if(!button||button.liveCallId!==call.id)return null;
 if(pressed===button.nonce||button.status==='waiting')return <p role="status">Je hebt gedrukt! De regie gaat verder met de loting.</p>;
 const armed=button.status==='armed'&&button.sequence&&button.until>Date.now();
 const press=async()=>{
  if(pending.current||!armed)return;
  pending.current=true;
  setError('');
  try{
   await pressButton(call.gameId,clientId,button);
   setPressed(button.nonce);
  }catch(e){setError(e.message);}
  finally{pending.current=false;}
 };
 return <div className="vx-invite vx-inline">
  <strong>{button.name}, jij mag de loting starten!</strong>
  <button className="vx-red" type="button" disabled={!armed} onClick={press}><Hand/>{armed?'Druk hier!':'Wacht even'}</button>
  {error&&<p role="alert">{error}</p>}
 </div>;
}
