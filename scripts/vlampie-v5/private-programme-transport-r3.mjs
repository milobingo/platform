/** Separate R3 source-only variant; primary source SHA256 bd7855dd46086ad3ce6da2295a02eb44f6494f1368b3ed7a9afb2ddc9d97afd0. */
/** Bounded compositor polling. An uncertain ACK is never sent twice. No CLI. */
const ORIGIN='https://milo-staging.dgwebservices.nl';
const CODES=new Set(['programme_transport_aborted','programme_grant_expired','programme_poll_retries_exhausted','programme_transport_network','programme_transport_http','programme_response_json','programme_response_binding','programme_ack_binding','programme_transport_sequence','programme_transport_request','programme_runtime_failed','programme_output_remeasure_unconfirmed']);
const SERVER_CODES=new Set(['conflict','storage','studio_unavailable','grant_required','grant_expired','grant_revoked','grant_invalid','grant_binding','environment','origin','producer_control_changed','engine_busy','engine_sequence','role','studio_profile','applied_version','output_proof','output_evidence','ack_final','command_order','transition_stale','claim_required','claim_conflict']);
const STEPS=new Set(['initialise','load-grant','connect-compositor','launch-browser','open-output','await-output-audio','import-publisher','start-publisher-whip','open-receiver','connect-receiver','await-received-media','record-received-media','restore-programme','relay-running']);
const STATUSES=new Set([400,401,403,404,405,408,409,413,415,422,429,500,502,503,504]);
export function programmeTransportProblem(code,{status,serverCode}={}){return Object.assign(Error('De besloten programmaverbinding is niet bevestigd.'),{safeCode:CODES.has(code)?code:'programme_runtime_failed',...(STATUSES.has(status)?{status}:{}),...(SERVER_CODES.has(serverCode)?{serverCode}:{})});}
export function programmeFailureReport(error){return {ok:false,code:CODES.has(error?.safeCode)?error.safeCode:'programme_runtime_failed',status:STATUSES.has(error?.status)?error.status:null,serverCode:SERVER_CODES.has(error?.serverCode)?error.serverCode:null,...(STEPS.has(error?.safeStep)?{step:error.safeStep,errorClass:error.name==='TimeoutError'?'timeout':'runtime',elapsedMs:Number.isSafeInteger(error.elapsedMs)&&error.elapsedMs>=0&&error.elapsedMs<=7200000?error.elapsedMs:null}:{}),credentialsPrinted:false,gameStatePreserved:true};}
const delay=(ms,{signal}={})=>new Promise((resolve,reject)=>{if(signal?.aborted)return reject(programmeTransportProblem('programme_transport_aborted'));const stop=()=>{clearTimeout(timer);reject(programmeTransportProblem('programme_transport_aborted'));},timer=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve();},ms);signal?.addEventListener('abort',stop,{once:true});});

export async function sendPrivateProgrammePacket(fields,{engineId,token,expiresAt,nextSequence,signal,fetchImpl=fetch,now=Date.now,sleep=delay,deadlineAt}={}){
 if(!['poll','ack'].includes(fields?.action)||typeof nextSequence!=='function'||!Number.isSafeInteger(expiresAt))throw programmeTransportProblem('programme_transport_request');
 if(deadlineAt!==undefined&&(!Number.isSafeInteger(deadlineAt)||deadlineAt>Math.min(now()+15000,expiresAt)))throw programmeTransportProblem('programme_transport_request');
 const deadline=Math.min(now()+15000,expiresAt,deadlineAt??Infinity),poll=fields.action==='poll';let attempts=0,backoff=250,lastStatus,lastServerCode,lastSequence=0;
 const guard=()=>{if(signal?.aborted)throw programmeTransportProblem('programme_transport_aborted');if(now()>=expiresAt)throw programmeTransportProblem('programme_grant_expired');};
 for(;;){
  guard();if(now()>=deadline)throw programmeTransportProblem('programme_poll_retries_exhausted',{status:lastStatus,serverCode:lastServerCode});
  // Persist every attempt before sending. A lost response cannot reuse its sequence.
  const sequence=await nextSequence();if(!Number.isSafeInteger(sequence)||sequence<=lastSequence)throw programmeTransportProblem('programme_transport_sequence');lastSequence=sequence;guard();
  if(now()>=deadline)throw programmeTransportProblem('programme_poll_retries_exhausted',{status:lastStatus,serverCode:lastServerCode});
  const requestFields={...fields};if(attempts)delete requestFields.outputProof;attempts++;
  const timeout=AbortSignal.timeout(Math.max(1,Math.min(6000,deadline-now()))),requestSignal=signal?AbortSignal.any([signal,timeout]):timeout;
  let response,body,retry=false;
  try{
   response=await fetchImpl(ORIGIN+'/api/studio-3d/engine',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({...requestFields,engineId,sequence,build:'vlampie-private-whip-rehearsal-v1'}),signal:requestSignal});
   try{body=await response.json();}catch(error){
    guard();if(response.ok){if(error instanceof SyntaxError)throw programmeTransportProblem('programme_response_json');throw error;}
   }
  }catch(error){
   if(CODES.has(error?.safeCode))throw error;
   guard();if(!poll)throw programmeTransportProblem('programme_transport_network');response=null;retry=true;
  }
  if(response){
   guard();if(response.ok)return body;
   lastStatus=response.status;const serverCode=body?.code??body?.error?.code;lastServerCode=SERVER_CODES.has(serverCode)?serverCode:undefined;
   const semanticRefusal=SERVER_CODES.has(serverCode)&&!['conflict','storage','studio_unavailable'].includes(serverCode);
   retry=poll&&!semanticRefusal&&([429,502,503,504].includes(response.status)||response.status===409&&serverCode==='conflict');
   if(!retry)throw programmeTransportProblem('programme_transport_http',{status:lastStatus,serverCode:lastServerCode});
  }
  if(!retry)throw programmeTransportProblem('programme_transport_network');
  guard();const remaining=deadline-now();if(remaining<=0)throw programmeTransportProblem('programme_poll_retries_exhausted',{status:lastStatus,serverCode:lastServerCode});
  await sleep(Math.min(backoff,remaining),{signal});backoff=Math.min(backoff*2,2000);
 }
}
