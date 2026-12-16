/** Exact R3 variant, prepared offline. Original R2 implementation remains unchanged. */
import {resolve} from 'node:path';
import {readV51PrivateJson} from './rehearsal-private-json.mjs';
import {readV51HlsWarmup,readV51HlsDecoderStarted,v51HlsRehearsalConfig} from './rehearsal-r3-hls.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
/** Wait only for an existing real HLS decoder's fresh read-only warmup proof.
 * It never starts media, changes a show or acknowledges native presentation. */
function observer(config,{readPrivate=readV51PrivateJson,readWarmup=readV51HlsWarmup,now=Date.now,sleep=wait,signal}={},qualifyingSpeech=false){
 const pointerFile=config.hlsFirstNativeObservationFile;
 check(typeof pointerFile==='string'&&pointerFile.startsWith('/')&&resolve(pointerFile)===pointerFile,'v51_first_native_path');
 return async({binding,resultId,commit,epoch,notBefore})=>{
  check(binding.gameId===config.gameId&&binding.generation===config.generation&&binding.expiresAt===config.expiresAt&&Number.isSafeInteger(notBefore)&&notBefore<=now()&&(qualifyingSpeech?typeof commit?.token==='string'&&Number.isSafeInteger(commit.number)&&commit.number>=1&&commit.number<=75&&commit.at===notBefore&&typeof epoch==='string':typeof resultId==='string'),'v51_first_native_binding');
  const deadline=Math.min(config.expiresAt,now()+60000);
  while(now()<deadline){
   check(!signal?.aborted&&now()<config.expiresAt,'v51_first_native_expired');
   try{
    const pointer=await readPrivate(pointerFile);check(pointer.version===1&&pointer.gameId===config.gameId&&pointer.generation===config.generation&&pointer.expiresAt===config.expiresAt&&[pointer.configFile,pointer.progressFile].every(file=>typeof file==='string'&&file.startsWith('/')&&resolve(file)===file),'v51_first_native_pointer');
    const hls=v51HlsRehearsalConfig(await readPrivate(pointer.configFile),{now:now()});check(hls.origin===config.origin&&hls.ownerId===config.ownerId&&hls.gameId===config.gameId&&hls.marker===config.marker&&hls.generation===config.generation&&hls.expiresAt===config.expiresAt,'v51_first_native_hls_binding');
    return await readWarmup(hls,pointer.progressFile,{notBefore,now:now()});
   }catch(error){if(error.code!=='ENOENT'&&!['v51_hls_warmup_unconfirmed','v51_hls_decoders_not_started'].includes(error.safeCode))throw error;}
   await sleep(Math.min(250,deadline-now()));
  }
  check(false,'v51_first_native_hls_timeout');
 };
}
export const createV51FirstNativeTakeObserver=(config,options)=>observer(config,options);
export function createV51FirstQualifyingSpeechObserver(config,options={}){
 const readWarmup=options.readWarmup||readV51HlsDecoderStarted;
 return observer(config,{...options,readWarmup},true);
}
