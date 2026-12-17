import {observedV51HeartbeatTimeout} from './adapter-exit-diagnostic-r4.mjs';
import {nativeR4ScopeBinding} from './native-r4-scope.mjs';
/** Delay arithmetic alone grants no access and performs no I/O. */
export function boundedHeartbeatTimeoutDelay({now,grantExpiresAt,startedAt=null,retries=0}={}){
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(grantExpiresAt)||!Number.isInteger(retries)||retries<0||retries>=3)return null;
 const first=startedAt??now,delay=[1000,2000,4000][retries];
 if(!Number.isSafeInteger(first)||first>now||now-first>=30000||now+delay>=first+30000||now+delay>=grantExpiresAt)return null;
 return {startedAt:first,retryAfterMs:delay,nextAttemptAt:now+delay};
}
/** Only a proven six-second heartbeat timeout in the SAME actually issued R4
 * pairing may use this budget. Request deadlines, roles and leases stay intact. */
export function nativeHeartbeatTimeoutRecovery(config,error,{now,grantExpiresAt,startedAt=null,retries=0}={}){
 if(!Number.isSafeInteger(now)||!nativeR4ScopeBinding(config,{now,grantExpiresAt})||!observedV51HeartbeatTimeout(error))return null;
 return boundedHeartbeatTimeoutDelay({now,grantExpiresAt,startedAt,retries});
}
