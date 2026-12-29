import {executeDeckCommand} from './regiedeck-execution.js';
import './regiedeck-controller.css';
import React,{useEffect,useRef,useState} from 'react';
import {deckRequest} from './regiedeck-client.js';
import {Modal} from './components.jsx';


const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function useRegiedeckController({s,engine}){
 const [open,setOpen]=useState(false),[token,setToken]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const current=useRef({s}),last=useRef(null),locked=useRef(false);current.current={s};
 const tabletEnabled=open||s.game.v5Remote?.grant?.deck===1;
 const producer=engine.bridge?.latest?.producer,ownsProducer=producer?.id===engine.clientId&&producer?.instanceId===engine.bridge?.id&&producer?.gameId===s.game.id;
 useEffect(()=>{setToken('');setError('');last.current=null;},[s.game.id]);
 useEffect(()=>{
  last.current=null;if(s.demo||s.production!=='vlampie'||!ownsProducer||!tabletEnabled)return;
  const gameId=s.game.id,abort=new AbortController();let disposed=false,polling=false;
  const owned=data=>{const p=data?.deck?.primary,c=data?.control;return p?.id===engine.clientId&&p.instanceId===engine.bridge?.id&&p.until>data.serverTime&&c?.id===engine.clientId&&c.until>data.serverTime;};
  const poll=async()=>{
   if(polling||disposed)return;polling=true;
   try{
    const view=await deckRequest(gameId,undefined,{signal:abort.signal});if(disposed)return;last.current=view;
    if(!owned(view)||!view.grant?.deck||!view.connected||locked.current||current.current.s.working)return;
    const command=view.commands.find(c=>c.status==='queued');if(!command)return;
    locked.current=true;const primary=view.deck.primary,binding={clientId:engine.clientId,instanceId:engine.bridge.id,generation:primary.generation};
    const ensure=()=>{if(disposed||engine.game.id!==gameId||engine.clientId!==primary.id||engine.bridge?.id!==primary.instanceId)throw Error('De regietafel of show is gewijzigd.');};
    try{
     const claim=await deckRequest(gameId,{...binding,action:'claim',commandId:command.id,requestId:crypto.randomUUID()},{signal:abort.signal});
     if(claim.result?.command?.status!=='applying')return;
     await engine.refresh();ensure();engine.regieDeckExecution=['draw','start','cue.next'].includes(command.action)?{...command,gameId,epoch:engine.game.state.epoch,drawnCount:engine.game.state.drawn.length}:null;
     await executeDeckCommand(command,{engine,gameId,binding,ensure});
     const end=Date.now()+16500;
     for(;;){
      ensure();try{await deckRequest(gameId,{...binding,action:'ack',commandId:command.id,outcome:'applied',requestId:crypto.randomUUID()},{signal:abort.signal});break;}
      catch(cause){if(cause.code!=='deck_pending'||Date.now()>=end)throw cause;await delay(400);}
     }
    }catch(cause){
     if(!disposed){setError(cause.message);await deckRequest(gameId,{...binding,action:'ack',commandId:command.id,outcome:'failed',reason:cause.message,requestId:crypto.randomUUID()},{signal:abort.signal}).catch(()=>{});}
    }finally{engine.regieDeckExecution=null;locked.current=false;}
   }catch(cause){if(!disposed&&open)setError(cause.message);}finally{polling=false;}
  };
  void poll();const timer=setInterval(()=>void poll(),1200);
  return()=>{disposed=true;abort.abort();clearInterval(timer);};
 },[s.game.id,s.demo,s.production,ownsProducer,tabletEnabled,engine]);
 const grant=async()=>{
  if(locked.current||busy)return;setBusy(true);setError('');
  try{
   await engine.post('heartbeat');await engine.bridge.connect();const view=await deckRequest(s.game.id),p=view.deck?.primary;
   if(p?.id!==engine.clientId||p.instanceId!==engine.bridge.id)throw Error('Deze regietafel heeft de hoofdregie niet.');
   const result=await deckRequest(s.game.id,{action:'grant',clientId:engine.clientId,instanceId:engine.bridge.id,generation:p.generation,expectedRevision:view.revision,expectedStateVersion:view.stateVersion,requestId:crypto.randomUUID()});setToken(result.token);setOpen(true);
  }catch(cause){setError(cause.message);setOpen(true);}finally{setBusy(false);}
 };
 const revoke=async()=>{setBusy(true);try{const p=last.current?.deck?.primary;await deckRequest(s.game.id,{action:'revoke',clientId:engine.clientId,instanceId:engine.bridge.id,generation:p?.generation,requestId:crypto.randomUUID()});setToken('');}catch(cause){setError(cause.message);}finally{setBusy(false);}};
 return {open,setOpen,token,error,busy,grant,revoke};
}
export function RegiedeckConnect({controller,gameId}){
 return <div className="regiedeck-connect"><a href={'/regiedeck?game='+gameId} target="_blank" rel="noopener noreferrer">Tabletregiedeck</a><button type="button" disabled={controller.busy} onClick={controller.grant}>Geef tablet bediening</button>{controller.open&&<Modal title="Tablet koppelen aan deze regietafel" onClose={()=>controller.setOpen(false)}><p>Open het tabletregiedeck, meld dezelfde bevoegde eigenaar aan en vul deze eenmalige code in. De tabletoverdracht duurt maximaal twee uur. Houd deze regietab open; zij blijft de hoofdregie.</p>{controller.token&&<label>Eenmalige tabletcode<input aria-label="Eenmalige tabletcode" type="password" readOnly value={controller.token} autoComplete="off"/><button type="button" onClick={()=>navigator.clipboard.writeText(controller.token).catch(()=>{})}>Kopieer code</button></label>}{controller.error&&<p role="alert">{controller.error}</p>}<button type="button" disabled={controller.busy} onClick={controller.revoke}>Neem tabletbediening terug</button></Modal>}</div>;
}
