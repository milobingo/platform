import {store as localStorage} from './storage.js';
// The same browser profile is the only transport. No credentials or external signal.
function localRelay(b){
 const now=Date.now(),key='mf-prototype-output';
 let s=JSON.parse(localStorage.getItem(key)||'{"generation":0,"seq":0}');
 if(b.action==='producer-claim'){
  const gen=s.generation+1;
  s={generation:gen,seq:0,producer:{id:b.clientId,instanceId:b.instanceId,generation:gen,gameId:b.gameId,until:now+12000}};
 }else if(b.action==='publish'){
  const gameId=b.gameId||b.snapshot?.gameId||null;
  s={...s,...b,producer:{...b.producer,gameId,until:now+12000},publishedAt:now};
 }else if(b.action==='output-heartbeat'){
  s.output={...b,id:b.clientId,generation:s.generation,until:now+7000};
 }
 if(b.action)localStorage.setItem(key,JSON.stringify(s));
 return {serverTime:now,state:s};
}
export function broadcastApi(path,method,b,url){
 if(path==='/api/output')return localRelay(b);
 if(path==='/api/obs/access'){
  const id=url.searchParams.get('gameId')||b.gameId,key='mf-proto-obs:'+id;
  if(b.action==='create')localStorage.setItem(key,String(Date.now()+604800000));
  if(b.action==='revoke')localStorage.removeItem(key);
  const expiresAt=Number(localStorage.getItem(key)),configured=expiresAt>Date.now();
  return {gameId:id,requestedGameId:id,currentAccessId:configured?'voorbeeld':null,activeGameId:configured?id:null,configured,expiresAt,token:'oefenbron'.padEnd(43,'0')+'.'+'voorbeeld'.padEnd(43,'0')};
 }
 const key='mf-proto-feed:'+path.split('/')[3];
 let state=JSON.parse(localStorage.getItem(key)||'{"enabled":false,"state":"ended","providerConfigured":true,"hls":{"available":false}}');
 if(method==='GET')return state;
 if(b.action==='prepare'){state.enabled=true;state.state='live'}
 if(b.action==='stop'){state.enabled=false;state.state='ended';state.hls={available:false}}
 if(b.action==='start-hls'||b.action==='stop-hls')state.hls={available:b.action==='start-hls'};
 localStorage.setItem(key,JSON.stringify(state));
 return {status:state,whip:{url:'https://voorbeeld.invalid/whip',bearerToken:'ALLEEN-VOOR-DE-DEMO'},encoder:{width:1280,height:720,fps:30,videoBitrate:3000000,audioBitrate:128000,keyframeSeconds:2}};
}
