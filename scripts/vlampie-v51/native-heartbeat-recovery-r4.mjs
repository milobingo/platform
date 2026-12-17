/** Bounded recovery of the same actually issued R4 heartbeat. No I/O. */
import {nativeR4ScopeBinding,nativeR4IssuedBinding} from './native-r4-scope.mjs';
export const isV51R2HeartbeatBinding=config=>nativeR4IssuedBinding(config);
export function nativeHeartbeatRecovery(config,error,{now,grantExpiresAt,startedAt=null,attempts=0}={}){
 if(!nativeR4ScopeBinding(config,{now,grantExpiresAt})||error?.upstreamStatus!==502||error.upstreamAction!=='heartbeat'||!Number.isSafeInteger(now)||!Number.isSafeInteger(grantExpiresAt)||grantExpiresAt<=now)return null;
 const first=startedAt??now,delay=Math.min(4000,1000*2**Math.min(2,attempts));
 if(!Number.isSafeInteger(first)||first>now||now-first>=30000||now+delay>=first+30000||now+delay>=grantExpiresAt)return null;
 return {startedAt:first,retryAfterMs:delay,nextAttemptAt:now+delay};
}
