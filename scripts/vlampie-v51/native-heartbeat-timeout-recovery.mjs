import {observedV51HeartbeatTimeout} from './adapter-exit-diagnostic.mjs';
const GAME='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6',ORIGIN='https://milo-staging.dgwebservices.nl',EXPIRY=1797448310363;
/** At most three retries of a proven six-second heartbeat timeout. This
 * changes neither the per-request deadline nor any authorisation or lease. */
export function nativeHeartbeatTimeoutRecovery(config,error,{now,grantExpiresAt,startedAt=null,retries=0}={}){
 if(config?.gameId!==GAME||config.environment!==ORIGIN||config.generation!==9||grantExpiresAt!==EXPIRY||!Number.isSafeInteger(now)||now>=EXPIRY||!Number.isInteger(retries)||retries<0||retries>=3||!observedV51HeartbeatTimeout(error))return null;
 const first=startedAt??now,delay=[1000,2000,4000][retries];
 if(!Number.isSafeInteger(first)||first>now||now-first>=30000||now+delay>=first+30000||now+delay>=grantExpiresAt)return null;
 return {startedAt:first,retryAfterMs:delay,nextAttemptAt:now+delay};
}
