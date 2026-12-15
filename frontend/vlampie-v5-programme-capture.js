/** Local capture of the already authorised output, never a new audio owner. */
import {programmeCanvasLease} from './vlampie-v5-canvas-render.js';
export function privateProgrammeBinding(engine,now=Date.now()){
 const b=engine?.bridge,s=b?.latest,p=s?.producer,o=s?.output,grant=s?.snapshot?.vlampieV5?.privateBroadcast;
 if(!engine?.isOutput||!b?.active||!b.audioReady||b.context?.state!=='running'||grant?.version!==1||grant.gameId!==b.targetGameId||grant.gameId!==p?.gameId||grant.expiresAt<=now||p.until<=now||o?.id!==b.id||o.generation!==p.generation||o.until<=now||!o.seq||!s.routing||!s.publishedAt||now-s.publishedAt>8000)return null;
 return {gameId:grant.gameId,generation:p.generation,outputId:b.id,expiresAt:grant.expiresAt};
}

export function bindPrivateProgrammeCapture(engine,root,{target=globalThis.window,now=()=>Date.now(),setTimer=setInterval,clearTimer=clearInterval}={}){
 const captures=new Set();let disposed=false;
 const binding=()=>privateProgrammeBinding(engine,now()+(engine.bridge?.offset||0));
 const stop=capture=>{if(!captures.delete(capture))return;capture.renderLease?.release();for(const track of capture.stream.getTracks())track.stop();};
 const handle=async event=>{
  if(typeof event.detail?.resolve!=='function'||typeof event.detail?.reject!=='function')return;
  try{
   const before=binding();if(disposed||!before)throw Error('Alleen de actieve besloten uitzendproef kan haar bestaande programmamix delen.');
   const output=engine.liveCalls?.output;await output?.ensureAudio();
   const canvas=root?.querySelector?.('canvas'),stream=output?.composeProgramStream(canvas),after=binding();
   if(!stream||disposed||!after||JSON.stringify(before)!==JSON.stringify(after)){for(const track of stream?.getTracks?.()||[])track.stop();throw Error('De uitzendmachtiging is gewijzigd. Verbind de juiste show opnieuw.');}
   const renderLease=programmeCanvasLease(canvas);
   if(!renderLease){for(const track of stream.getTracks())track.stop();throw Error('Het gecontroleerde Vlampie-uitzendcanvas is nog niet beschikbaar.');}
   const capture={...after,stream,canvas,renderLease};
   const current=()=>{const active=binding();if(disposed||!captures.has(capture)||!active||JSON.stringify(active)!==JSON.stringify(after)){stop(capture);throw Error('De uitzendmachtiging is gewijzigd. Verbind de juiste show opnieuw.');}};
   capture.backgroundVideo=()=>{current();renderLease.background();};
   capture.foregroundVideo=async()=>{current();await renderLease.foreground();current();};
   capture.release=()=>stop(capture);
   captures.add(capture);event.detail.resolve(capture);
  }catch(error){event.detail.reject(error);}
 };
 target?.addEventListener('milo-private-programme-capture',handle);
 const timer=setTimer(()=>{const active=binding();for(const capture of captures)if(!active||active.gameId!==capture.gameId||active.generation!==capture.generation||active.outputId!==capture.outputId)stop(capture);},500);
 return ()=>{disposed=true;clearTimer(timer);target?.removeEventListener('milo-private-programme-capture',handle);for(const capture of captures)stop(capture);};
}
