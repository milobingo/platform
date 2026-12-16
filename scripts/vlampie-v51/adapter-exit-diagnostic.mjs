/** Diagnose only an actual terminal request exception in the already issued
 * R2 binding. No I/O, retries, error replacement or message/URL/body access. */
const GAME='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6',ORIGIN='https://milo-staging.dgwebservices.nl',EXPIRY=1797448310363;
const REQUEST_FAILURES=new WeakMap();
const NAMES=new Set(['Error','AbortError','TimeoutError','TypeError','SyntaxError','RangeError']);
const CODES=new Set(['ABORT_ERR','ECONNREFUSED','ECONNRESET','ETIMEDOUT','EPIPE','ENOTFOUND','EAI_AGAIN','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET','conflict','native_waiting','engine_revoked','engine_expired','engine_generation','native_instance_in_use','forbidden','not_found','unauthorized']);
const ACTIONS=new Set(['heartbeat','poll','ack','presentation-ack','presentation-complete','preview-frame']);
const code=value=>CODES.has(value)?value:null;

/** Preserve the original thrown object and its original exception class. */
export async function observeV51AdapterRequest(action,operation,{now=Date.now}={}){
 const startedAt=now();
 try{return await operation();}catch(error){
  if(error&&typeof error==='object'&&!REQUEST_FAILURES.has(error)){
   const elapsed=now()-startedAt;REQUEST_FAILURES.set(error,{action:ACTIONS.has(action)?action:null,elapsedMs:Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=120000?Math.round(elapsed):null});
  }
  throw error;
 }
}

/** Trusted request provenance only; matching arbitrary error fields is not
 * sufficient to turn a native, ACK, revocation or unrelated failure into retry. */
export function observedV51HeartbeatTimeout(error){
 const request=error&&typeof error==='object'?REQUEST_FAILURES.get(error):null;
 return error instanceof DOMException&&error.name==='TimeoutError'&&error.upstreamStatus==null&&request?.action==='heartbeat'&&request.elapsedMs>=5000&&request.elapsedMs<=7000?{action:'heartbeat',elapsedMs:request.elapsedMs}:null;
}

export function v51AdapterExitDiagnostic(error,{config,grantExpiresAt,at=Date.now()}={}){
 if(config?.gameId!==GAME||config.environment!==ORIGIN||config.generation!==9||![0,EXPIRY].includes(grantExpiresAt)||!Number.isSafeInteger(at))return null;
 const request=error&&typeof error==='object'?REQUEST_FAILURES.get(error):null;
 return {version:1,profile:'vlampie-v51-r2-terminal-adapter-exception',gameId:GAME,generation:9,expiresAt:EXPIRY,at,
  originalRuntimeAdapterSha256:'b000580096a9ca38d55475b3138a10b94d2c839a5863ce31a08d5a370b0323d6',grantExpiryServerConfirmed:grantExpiresAt===EXPIRY,
  name:NAMES.has(error?.name)?error.name:'unknown',code:code(error?.code),causeCode:code(error?.cause?.code),
  upstreamAction:ACTIONS.has(error?.upstreamAction)?error.upstreamAction:request?.action??null,
  status:Number.isInteger(error?.upstreamStatus)&&error.upstreamStatus>=100&&error.upstreamStatus<=599?error.upstreamStatus:null,
  elapsedMs:request?.elapsedMs??null,terminal:true,messagePrinted:false,stackPrinted:false,bodyPrinted:false,credentialsPrinted:false,
  retryPolicyChanged:false,authorizationChanged:false,scopeExtended:false};
}
