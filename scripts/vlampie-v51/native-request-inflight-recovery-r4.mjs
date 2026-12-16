import {nativeR4ScopeBinding} from './native-r4-scope.mjs';
/** Local sidecar rejects this exact code BEFORE sequence persistence/fetch.
 * Only a previously server-confirmed R4 heartbeat/poll may wait; ACK, preview,
 * authority errors and uncertain responses are never repeated here. */
export function nativeInflightBackoff(config,{action,status,code,retries,remainingMs,now,grantExpiresAt}={}){
 const delays=[50,100,200,400,800,1000,1000,1000,1000],delay=delays[retries];
 if(!nativeR4ScopeBinding(config,{now,grantExpiresAt})||!['heartbeat','poll'].includes(action)||status!==409||code!=='native_request_inflight'||!Number.isInteger(retries)||retries<0||delay===undefined||!Number.isFinite(remainingMs)||remainingMs<=delay||!Number.isSafeInteger(grantExpiresAt)||grantExpiresAt<=now+delay||config.expiresAt<=now+delay)return null;
 return delay;
}
