import {assertRegiedeckAccess} from './regiedeck-contract.js';
import {BingoError} from './bingo-model.js';
import {assertVlampieV5ProfileAccess} from './vlampie-v5-fixture.js';

export const V5_REMOTE_ACTIONS=Object.freeze(['pause','resume','draw','repeat','camera.prepare','camera.take','applause','confetti']);
export const remoteStateKey=game=>JSON.stringify([game.status,game.cancelledAt||null,game.state.epoch,game.state.blockIndex,game.state.roundIndex,game.state.goalIndex,game.state.phase,game.state.paused,game.state.drawn,game.state.pending?.token||null,game.state.window?.id||null,game.state.window?.status||null,game.state.resultId||null,game.state.callId||null,game.state.drawHold||null,game.showMoments?.preShow?.revision||0,game.preparationRevision||0]);
export const remoteProblem=(message,code='remote_unavailable',status=409)=>new BingoError(message,status,code);
export function remoteProducer(game,output,binding,now=Date.now()){
 const p=output?.producer,c=game.state.control;
 if(!(game.status==='running'||game.status==='draft'&&binding.deck===1)||game.cancelledAt||p?.gameId!==game.id||p.id!==binding.clientId||p.instanceId!==binding.instanceId||p.generation!==binding.generation||p.until<=now||c?.id!==p.id||c.until<=now)throw remoteProblem('De actieve regietafel moet deze show bedienen. Verbind de regie opnieuw.','remote_producer');
 return p;
}
export function remoteGrant(game,output,now=Date.now()){
 const grant=game.v5Remote?.grant;
 if(!grant||grant.revokedAt||grant.expiresAt<=now||!grant.deviceId||grant.lastSeenAt<now-7000)throw remoteProblem('De mobiele bediening is verlopen, ingetrokken of niet bereikbaar. Vraag een nieuwe overdracht.','remote_grant');
 remoteProducer(game,output,grant,now);return grant;
}
export async function assertRemoteGameMutation(game,{env,body,action,requestId,now=Date.now(),replay=false}={}){
 if(!body.remoteCommandId)return null;
 if(game.v5Remote?.grant?.deck===1)assertRegiedeckAccess(env,game,{user:game.ownerId,admin:true});else assertVlampieV5ProfileAccess(env,game,{user:game.ownerId,admin:true});
 const row=await env.DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(game.ownerId).first(),output=row?JSON.parse(row.document):null,grant=remoteGrant(game,output,now),command=(game.v5Remote?.commands||[]).find(entry=>entry.id===body.remoteCommandId);
 if(!command||command.grantId!==grant.id||command.status!=='applying'||command.until<=now||command.generation!==grant.generation||command.clientId!==body.regieId)throw remoteProblem('Deze mobiele opdracht is niet meer actief. Vernieuw eerst de bevestigde stand.','remote_command');
 const suffix=action==='pause'?command.action:action;
 if(requestId!==command.id+'-'+suffix)throw remoteProblem('De mobiele opdracht heeft geen stabiele identiteit.','remote_request');
 const permitted=command.action==='draw'?['reserve','commit'].includes(action):['pause','emergency'].includes(command.action)?action==='pause'&&body.paused===true:command.action==='resume'?action==='pause'&&body.paused===false:false;
 if(!permitted)throw remoteProblem('Deze handeling is niet aan de mobiele regie overgedragen.','remote_action',403);
 if(!replay){
  if(action==='commit'){
   if(!game.ops?.some(id=>id.endsWith(':'+command.id+'-reserve'))||game.state.pending?.token!==body.token||game.state.epoch!==command.epoch||game.state.drawn.length!==command.drawnCount)throw remoteProblem('De gereserveerde mobiele trekking is niet meer geldig.','remote_stale');
  }else if(remoteStateKey(game)!==command.stateKey)throw remoteProblem('De show is intussen gewijzigd. Vernieuw eerst de stand.','remote_stale');
 }
 return {ownerId:game.ownerId,revision:row.revision};
}

export async function readV5ControlBody(request,limit=12000){
 const advertised=request.headers.get('content-length');if(advertised&&(!/^\d+$/.test(advertised)||Number(advertised)>limit))throw remoteProblem('De opdracht is te groot.','body_size',413);const reader=request.body?.getReader();if(!reader)throw remoteProblem('De opdracht is leeg.','body',400);const chunks=[];let total=0,timer;
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{void reader.cancel().catch(()=>{});reject(remoteProblem('De opdracht duurde te lang. Probeer opnieuw.','body_timeout',408));},10000);});
 try{for(;;){const part=await Promise.race([reader.read(),deadline]);if(part.done)break;total+=part.value.length;if(total>limit){void reader.cancel().catch(()=>{});throw remoteProblem('De opdracht is te groot.','body_size',413);}chunks.push(part.value);}}finally{clearTimeout(timer);reader.releaseLock();}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{throw remoteProblem('De opdracht is ongeldig.','body',400);}if(!body||typeof body!=='object'||Array.isArray(body))throw remoteProblem('De opdracht is ongeldig.','body',400);return body;
}
