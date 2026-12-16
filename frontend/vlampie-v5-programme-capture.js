/** Local capture of the already authorised output, never a new audio owner. */
import {programmeCanvasLease} from './vlampie-v5-canvas-render.js';
import {privatePublicationTransportPolicy} from '../public/private-publication-hold.js';
/** Selected operational fields only: no snapshot, name, URL or credential.
 * Freshness and every existing ownership/scope guard remain mandatory. */
export function privateProgrammeGuardDiagnostic(engine,now=Date.now()){
 const b=engine?.bridge,s=b?.latest,p=s?.producer,o=s?.output,g=s?.snapshot?.vlampieV5?.privateBroadcast;
 const tests=[['not-output',!!engine?.isOutput],['output-inactive',!!b?.active],['audio-not-ready',!!b?.audioReady],['audio-context-not-running',b?.context?.state==='running'],['private-scope-missing',g?.version===1],['target-show-mismatch',!!g&&g.gameId===b?.targetGameId],['producer-show-mismatch',!!g&&g.gameId===p?.gameId],['private-scope-expired',g?.expiresAt>now],['producer-lease-expired',p?.until>now],['output-owner-mismatch',!!o&&o.id===b?.id],['output-generation-mismatch',!!o&&o.generation===p?.generation],['output-lease-expired',o?.until>now],['output-sequence-missing',!!o?.seq],['routing-disabled',!!s?.routing],['publication-missing',!!s?.publishedAt],['publication-stale',now-s?.publishedAt<=8000]];
 const integer=v=>Number.isSafeInteger(v)?v:null,id=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v||'')?v:null;
 return {version:1,at:now,ready:tests.every(([,ok])=>ok),reason:tests.find(([,ok])=>!ok)?.[0]||'ready',checks:Object.fromEntries(tests.map(([reason,ok])=>[reason,ok])),gameId:id(b?.targetGameId),generation:integer(p?.generation),outputId:id(b?.id),scopeExpiresAt:integer(g?.expiresAt),producerUntil:integer(p?.until),outputUntil:integer(o?.until),outputSequence:integer(o?.seq),publishedAt:integer(s?.publishedAt),publishedAgeMs:integer(now-s?.publishedAt),bridgeContextState:['running','suspended','closed','interrupted'].includes(b?.context?.state)?b.context.state:null};
}
export function privateProgrammeBinding(engine,now=Date.now()){
 const b=engine?.bridge,s=b?.latest,p=s?.producer,grant=s?.snapshot?.vlampieV5?.privateBroadcast;
 if(!privateProgrammeGuardDiagnostic(engine,now).ready)return null;
 return {gameId:grant.gameId,generation:p.generation,outputId:b.id,expiresAt:grant.expiresAt};
}

export function bindPrivateProgrammeCapture(engine,root,{target=globalThis.window,now=()=>Date.now(),setTimer=setInterval,clearTimer=clearInterval}={}){
 const captures=new Set();let disposed=false;
 const time=()=>now()+(engine.bridge?.offset||0),binding=()=>privateProgrammeBinding(engine,time());
 const stop=(capture,reason='permission-withdrawn')=>{if(!captures.delete(capture))return;capture.stoppedAt=time();capture.stopReason=reason;capture.stopGuard=privateProgrammeGuardDiagnostic(engine,capture.stoppedAt);capture.renderLease?.release();for(const track of capture.stream.getTracks())track.stop();};
 const handle=async event=>{
  if(typeof event.detail?.resolve!=='function'||typeof event.detail?.reject!=='function')return;
  try{
   const before=binding();if(disposed||!before)throw Error('Alleen de actieve besloten uitzendproef kan haar bestaande programmamix delen.');
   const output=engine.liveCalls?.output;await output?.ensureAudio();
   const canvas=root?.querySelector?.('canvas'),stream=output?.composeProgramStream(canvas),after=binding();
   if(!stream||disposed||!after||JSON.stringify(before)!==JSON.stringify(after)){for(const track of stream?.getTracks?.()||[])track.stop();throw Error('De uitzendmachtiging is gewijzigd. Verbind de juiste show opnieuw.');}
   const renderLease=programmeCanvasLease(canvas);
   if(!renderLease){for(const track of stream.getTracks())track.stop();throw Error('Het gecontroleerde Vlampie-uitzendcanvas is nog niet beschikbaar.');}
   const capture={...after,stream,canvas,renderLease,createdAt:time(),stoppedAt:null,stopReason:null,stopGuard:null};
   const audioEnabled=new Map((stream.getAudioTracks?.()||[]).map(track=>[track,track.enabled!==false]));
   capture.transportState=()=>{
    const active=binding(),policy=privatePublicationTransportPolicy(engine.bridge,engine.bridge?.latest,time());
    const held=policy?.held===true&&typeof engine.bridge?.keepPublicationTransport==='function';
    if(disposed||!captures.has(capture)||engine.bridge.publicationHold&&!policy||!active&&!held||active&&JSON.stringify(active)!==JSON.stringify(after)||policy&&['gameId','generation','outputId','expiresAt'].some(key=>policy[key]!==after[key])){stop(capture);return {ready:false,held:false};}
    if(held)engine.bridge.keepPublicationTransport();else if(engine.bridge.publicationHold&&!engine.bridge.finishPublicationHold?.()){stop(capture);return {ready:false,held:false};}
    for(const [track,enabled]of audioEnabled)track.enabled=!held&&enabled;
    capture.transportHeld=held;return {ready:!held,held,reason:held?'publication-stale':null,deadlineAt:held?policy.deadlineAt:null};
   };
   capture.diagnostic=()=>({version:1,gameId:capture.gameId,generation:capture.generation,createdAt:capture.createdAt,stoppedAt:capture.stoppedAt,stopReason:capture.stopReason,guard:capture.stopGuard||privateProgrammeGuardDiagnostic(engine,time()),programMixDisposed:engine.liveCalls?.output?.audio?.disposed===true,tracks:capture.stream.getTracks().slice(0,4).map(t=>({kind:['audio','video'].includes(t.kind)?t.kind:null,readyState:['live','ended'].includes(t.readyState)?t.readyState:null}))});
   const current=()=>{const active=binding();if(disposed||!captures.has(capture)||!active||JSON.stringify(active)!==JSON.stringify(after)){stop(capture,'binding-changed');throw Error('De uitzendmachtiging is gewijzigd. Verbind de juiste show opnieuw.');}};
   capture.backgroundVideo=()=>{current();renderLease.background();};
   capture.foregroundVideo=async()=>{current();await renderLease.foreground();current();};
   capture.release=()=>stop(capture,'capture-released');
   captures.add(capture);event.detail.resolve(capture);
  }catch(error){event.detail.reject(error);}
 };
 target?.addEventListener('milo-private-programme-capture',handle);
 const timer=setTimer(()=>{for(const capture of captures)capture.transportState();},500);
 return ()=>{disposed=true;clearTimer(timer);target?.removeEventListener('milo-private-programme-capture',handle);for(const capture of captures)stop(capture,'capture-unmounted');};
}
