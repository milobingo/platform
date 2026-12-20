/** Public visual envelope only. No caller name, track, prompt or game authority. */
import {BROADCAST_READY_PLINGO_GAME,BROADCAST_READY_FULL_GAME,BROADCAST_READY_FULL_R5_GAME,PRIVATE_FIXTURE_ORIGIN} from '../vlampie-v5/private-fixture-targets.mjs';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const KEYS=['version','callId','magicId','choice','startedAt','durationMs','elapsedMs','boundToLiveCall'];
// This only selects the V5.1 packet schema. The platform checks the fixture
// owner, marker, active permissions and expiry separately.
export function isV51NativeBinding(binding){return binding?.environment===PRIVATE_FIXTURE_ORIGIN&&[BROADCAST_READY_PLINGO_GAME,BROADCAST_READY_FULL_GAME,BROADCAST_READY_FULL_R5_GAME].includes(binding.gameId);}
export function validateNativeCallMagic(value,{binding,hold,now=Date.now()}={}){
 if(value===undefined||value===null)return null;
 const fail=()=>{throw Error('The public V5.1 call visual is unbound or stale.');};
 if(!isV51NativeBinding(binding)||hold!=='call'||!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==KEYS.length||Object.keys(value).some(key=>!KEYS.includes(key))||value.version!==1||!UUID.test(value.callId||'')||!UUID.test(value.magicId||'')||!['stars','bubbles'].includes(value.choice)||value.boundToLiveCall!==true)fail();
 const duration=value.choice==='stars'?9000:6000;
 if(!Number.isSafeInteger(value.startedAt)||!Number.isSafeInteger(value.elapsedMs)||value.durationMs!==duration||value.startedAt>now+200||value.elapsedMs<0||value.elapsedMs>=duration||Math.abs(value.elapsedMs-(now-value.startedAt))>1000)fail();
 return Object.fromEntries(KEYS.map(key=>[key,value[key]]));
}

const TIMELINE_KEYS=['version','presentationId','resultId','epoch','clockId','positionMs','durationMs','playing','sampledAt'];
export function validateNativeResultTimeline(value,{binding,now=Date.now()}={}){
 if(value===undefined||value===null)return null;
 if(!isV51NativeBinding(binding)||!value||Array.isArray(value)||Object.keys(value).length!==TIMELINE_KEYS.length||Object.keys(value).some(k=>!TIMELINE_KEYS.includes(k))||value.version!==1||!['presentationId','resultId','epoch','clockId'].every(k=>UUID.test(value[k]||''))||!Number.isSafeInteger(value.positionMs)||!Number.isSafeInteger(value.durationMs)||value.positionMs<0||value.positionMs>value.durationMs||value.durationMs<1000||value.durationMs>112000||value.durationMs%1000!==0||typeof value.playing!=='boolean'||!Number.isSafeInteger(value.sampledAt)||value.sampledAt>now+200)throw Error('The V5.1 result timeline is unbound or malformed.');
 return Object.fromEntries(TIMELINE_KEYS.map(k=>[k,value[k]]));
}
export function validateNativeResultObservation(value,{complete=false}={}){
 const keys=complete?['presentationId','resultId','captureId','frame','frameCount','geometrySha256','nativeBuildSha256','capturedAt']:['frameCount','frameRate','geometrySha256','nativeBuildSha256'];
 if(!value||Array.isArray(value)||Object.keys(value).length!==keys.length||Object.keys(value).some(k=>!keys.includes(k))||!Number.isSafeInteger(value.frameCount)||value.frameCount<30||value.frameCount>3360||!['geometrySha256','nativeBuildSha256'].every(k=>/^[a-f0-9]{64}$/.test(value[k]||''))||(complete?!['presentationId','resultId','captureId'].every(k=>UUID.test(value[k]||''))||value.frame!==value.frameCount-1||!Number.isSafeInteger(value.capturedAt)||value.capturedAt<1:value.frameRate!==30))throw Error('The V5.1 native result observation is incomplete.');
 return Object.fromEntries(keys.map(k=>[k,value[k]]));
}
