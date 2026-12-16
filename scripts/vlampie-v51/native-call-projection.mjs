/** Public visual envelope only. No caller name, track, prompt or game authority. */
import {BROADCAST_READY_PLINGO_GAME,BROADCAST_READY_FULL_GAME,PRIVATE_FIXTURE_ORIGIN} from '../vlampie-v5/private-fixture-targets.mjs';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const KEYS=['version','callId','magicId','choice','startedAt','durationMs','elapsedMs','boundToLiveCall'];
export function isV51NativeBinding(binding){return binding?.environment===PRIVATE_FIXTURE_ORIGIN&&[BROADCAST_READY_PLINGO_GAME,BROADCAST_READY_FULL_GAME].includes(binding.gameId);}
export function validateNativeCallMagic(value,{binding,hold,now=Date.now()}={}){
 if(value===undefined||value===null)return null;
 const fail=()=>{throw Error('The public V5.1 call visual is unbound or stale.');};
 if(!isV51NativeBinding(binding)||hold!=='call'||!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==KEYS.length||Object.keys(value).some(key=>!KEYS.includes(key))||value.version!==1||!UUID.test(value.callId||'')||!UUID.test(value.magicId||'')||!['stars','bubbles'].includes(value.choice)||value.boundToLiveCall!==true)fail();
 const duration=value.choice==='stars'?9000:6000;
 if(!Number.isSafeInteger(value.startedAt)||!Number.isSafeInteger(value.elapsedMs)||value.durationMs!==duration||value.startedAt>now+200||value.elapsedMs<0||value.elapsedMs>=duration||Math.abs(value.elapsedMs-(now-value.startedAt))>1000)fail();
 return Object.fromEntries(KEYS.map(key=>[key,value[key]]));
}
