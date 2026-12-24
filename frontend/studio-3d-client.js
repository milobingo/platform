import {preview as rehearsalServices} from './studio-environment.js';
/** The visualisation client shares the existing producer. It never owns audio. */
export async function studio3DRequest(gameId,{body,signal,fetcher=globalThis.fetch}={}){
 const response=await fetcher('/api/studio-3d?game='+encodeURIComponent(gameId),{
  method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',
  signal:signal||AbortSignal.timeout(12000),
  headers:{'X-Milo-Studio-3D':'1',...(body?{'Content-Type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{}),
 });
 let data;try{data=await response.json();}catch{throw Error('De studio gaf geen bruikbaar antwoord. Vernieuw de verbinding.');}
 if(!response.ok)throw Object.assign(Error(data.error?.message||data.error||'De studioactie is niet bevestigd.'),{status:response.status,code:data.error?.code});
 return data;
}

export function studio3DControl(status,engine,now=Date.now()){
 const producer=status?.producer,control=engine.game?.state?.control;
 return !!producer&&producer.id===engine.clientId&&producer.instanceId===engine.bridge?.id&&producer.until>now&&
  (engine.game?.status!=='running'||control?.id===engine.clientId&&control.until>now);
}

export function studio3DBinding(status,engine,action,fields={},requestId=crypto.randomUUID()){
 return {...fields,action,clientId:engine.clientId,instanceId:engine.bridge?.id,generation:status?.producer?.generation??0,requestId};
}

export const STUDIO_TRANSITION_LABELS=Object.freeze({
 'waiting-engine':'Wachten op studioverbinding',applying:'Wordt in de studio toegepast',
 'waiting-output':'Studio toegepast · wachten op OBS',confirmed:(rehearsalServices?'Lokale beeldkeuze bevestigd':'Uitgezonden beeld bevestigd'),failed:'Overgang mislukt',
});

/** A monitor URL is authenticated through this platform, never an arbitrary URL. */
export function studioMonitorFeed(value,origin=globalThis.location?.origin){
 if(!value||!['still','video'].includes(value.kind)||typeof value.url!=='string')return null;
 try{const parsed=new URL(value.url,origin);if(parsed.origin!==origin||parsed.username||parsed.password||!['https:','http:'].includes(parsed.protocol))return null;return {kind:value.kind,url:parsed.href};}catch{return null;}
}

export function studioCommandState(command){
 const state=command?.status;return state==='applied'?'Toegepast':state==='accepted'?'Geaccepteerd · nog bezig':state==='failed'?'Mislukt':state==='unsupported'?'Niet beschikbaar':state==='expired'?'Verlopen':state==='queued'?'Wacht op studio':state||'Nog niet bevestigd';
}

export function studioKeyAction(event,{canControl,busy,modal}={}){
 if(!canControl||busy||modal||event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return null;
 if(['INPUT','TEXTAREA','SELECT','BUTTON','A'].includes(event.target?.tagName)||event.target?.isContentEditable||event.target?.closest?.('[role="dialog"],dialog,[inert]'))return null;
 if(event.code==='Space')return 'pause';
 if(event.key?.toLowerCase()==='n')return 'draw';
 if(event.key?.toLowerCase()==='t')return 'take';
 return null;
}
