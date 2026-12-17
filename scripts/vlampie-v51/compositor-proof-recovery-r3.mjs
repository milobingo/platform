/** Separate R3 source-only variant; primary source SHA256 f6b56b5b00e81c745738b94b23395f8879cdd39dab290399142347d144d494a8. */
import {programmeTransportProblem} from '../vlampie-v5/private-programme-transport-r3.mjs';
import {v51R3RuntimeScope} from './rehearsal-r3-binding.mjs';
const refusal=error=>error?.safeCode==='programme_transport_http'&&error.status===409&&error.serverCode==='output_proof';
/** Only an explicitly rejected observational poll may be measured again.
 * Commands from the authority poll return through the ordinary command path.
 * No ACK, TAKE, native cue or audio operation is retried by this helper. */
export function createV51CompositorProofRecovery(config,{now=Date.now}={}){
 let startedAt=null,attempts=0;
 const authority=packet=>{if(packet?.gameId!==config.gameId||packet.environment!==config.origin||packet.generation!==config.generation||packet.grant?.role!=='compositor'||packet.grant.expiresAt!==config.expiresAt||packet.snapshot?.gameId!==config.gameId||packet.snapshot.environment!==config.origin||packet.snapshot.generation!==config.generation)throw programmeTransportProblem('programme_response_binding');};
 const guard=()=>{if(config?.marker!==undefined&&config.marker!==config.fixtureMarker||!v51R3RuntimeScope({...config,marker:config?.fixtureMarker},{now:now()}))throw programmeTransportProblem('programme_grant_expired');if(startedAt!==null&&(attempts>3||now()>=startedAt+15000))throw programmeTransportProblem('programme_poll_retries_exhausted',{status:409,serverCode:'output_proof'});};
 return {
  confirmed(packet){if(startedAt!==null){guard();authority(packet);}startedAt=null;attempts=0;},
  assertBeforePoll(proof){if(startedAt!==null){guard();if(!proof)throw programmeTransportProblem('programme_output_remeasure_unconfirmed',{status:409,serverCode:'output_proof'});return Math.min(startedAt+15000,config.expiresAt);}return undefined;},
  async recover(error,{send,remeasure,validatePacket}={}){
   if(!refusal(error))throw error;
   startedAt??=now();guard();
   const deadlineAt=Math.min(startedAt+15000,config.expiresAt);
   const bounded=async operation=>{guard();let timer;try{const result=await Promise.race([operation(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(programmeTransportProblem('programme_poll_retries_exhausted',{status:409,serverCode:'output_proof'})),Math.max(1,deadlineAt-now()));})]);guard();return result;}finally{clearTimeout(timer);}};
   for(;;){
    attempts++;guard();
    // Same ordinary grant is checked on the server again before touching any
    // received proof. This does not claim that a picture has been received.
    const current=await bounded(()=>send({action:'poll'},{deadlineAt}));authority(current);validatePacket(current);guard();
    if(current.commands?.length)return current;
    const proof=await bounded(remeasure);guard();
    if(!proof||proof.kind!=='private-whip-rehearsal'||!['2d','3d'].includes(proof.source)||proof.videoActive!==true||proof.audioOwner!=='existing-output'||!Number.isSafeInteger(proof.receivedAt)||proof.receivedAt<=now()-5000||proof.receivedAt>now()+1000)throw programmeTransportProblem('programme_output_remeasure_unconfirmed',{status:409,serverCode:'output_proof'});
    try{const packet=await bounded(()=>send({action:'poll',outputProof:proof},{deadlineAt}));authority(packet);validatePacket(packet);guard();this.confirmed(packet);return packet;}catch(next){if(!refusal(next))throw next;error=next;}
   }
  }
 };
}
