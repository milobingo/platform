/** A bounded recovery of an already authenticated R2 heartbeat only. No I/O. */
const GAME='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6';
const ORIGIN='https://milo-staging.dgwebservices.nl';
export const isV51R2HeartbeatBinding=config=>config?.gameId===GAME&&config.environment===ORIGIN;
export function nativeHeartbeatRecovery(config,error,{now,grantExpiresAt,startedAt=null,attempts=0}={}){
 if(!isV51R2HeartbeatBinding(config)||error?.upstreamStatus!==502||error.upstreamAction!=='heartbeat'||!Number.isSafeInteger(now)||!Number.isSafeInteger(grantExpiresAt)||grantExpiresAt<=now)return null;
 const first=startedAt??now,delay=Math.min(4000,1000*2**Math.min(2,attempts));
 if(!Number.isSafeInteger(first)||first>now||now-first>=30000||now+delay>=first+30000||now+delay>=grantExpiresAt)return null;
 return {startedAt:first,retryAfterMs:delay,nextAttemptAt:now+delay};
}
