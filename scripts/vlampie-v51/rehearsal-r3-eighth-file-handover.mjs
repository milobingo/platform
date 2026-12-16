/** Exact R3 variant, prepared offline. Original R2 implementation remains unchanged. */
import {randomUUID} from 'node:crypto';
import {lstat,realpath,open} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {rehearsalBinding} from './rehearsal-r3-show.mjs';
import {rehearsalHash,rehearsalRequire as check} from './rehearsal-journal.mjs';
import {readV51PrivateJson} from './rehearsal-private-json.mjs';
import {v51ExpectedInterruption,V51_EIGHTH_FAULT} from './rehearsal-r3-eighth-interruption.mjs';

/** Private DEV file handover to the explicitly supervising operator. No RPC,
 * provider/SSH/API credentials, process signal, grant or automatic recovery.
 * A request is single-use even if no response arrives: uncertainty blocks it. */
export async function createV51EighthFileHandover({config,directory,now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 check(v51ExpectedInterruption(config),'v51_eighth_file_scope');const binding=rehearsalBinding(config,{now:now()});
 check(typeof directory==='string'&&directory.startsWith('/')&&resolve(directory)===directory,'v51_eighth_file_directory');const st=await lstat(directory);check(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&!(st.mode&0o077)&&await realpath(directory)===directory,'v51_eighth_file_directory');
 return async function handover({phase,binding:current,checkpoint,resultId,presentationId,signal}){
  const live=()=>check(!signal?.aborted&&now()<binding.expiresAt,'v51_eighth_file_aborted');live();
  check(['stop','recover'].includes(phase)&&rehearsalHash(current)===rehearsalHash(binding)&&checkpoint?.gameId===binding.gameId&&checkpoint.generation===binding.generation&&checkpoint.expiresAt===binding.expiresAt&&checkpoint.resultId===resultId&&checkpoint.presentationId===presentationId&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(resultId||'')&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(presentationId||'')&&checkpoint.at>now()-1500&&checkpoint.at<=now()+500,'v51_eighth_file_binding');
  const request={version:1,profile:V51_EIGHTH_FAULT,requestId:randomUUID(),phase,binding,createdAt:now(),deadlineAt:Math.min(binding.expiresAt-1000,now()+(phase==='stop'?10000:450000)),resultId,presentationId,checkpoint:structuredClone(checkpoint),credentialsIncluded:false};check(request.deadlineAt>now(),'v51_eighth_file_expired');
  const requestFile=join(directory,phase+'-'+resultId+'.request.json'),receiptFile=join(directory,phase+'-'+resultId+'.receipt.json');
  // Exclusive file creation prevents an uncertain interrupted request from ever
  // initiating a second signal or restart. Preserve both files for the audit.
  const output=await open(requestFile,'wx',0o600);try{await output.writeFile(JSON.stringify(request)+'\n');await output.sync();}finally{await output.close();}const folder=await open(directory,'r');try{await folder.sync();}finally{await folder.close();}
  while(now()<request.deadlineAt){live();let envelope;try{envelope=await readV51PrivateJson(receiptFile,{maximumBytes:1024*1024});}catch(error){if(error.code!=='ENOENT')throw error;await sleep(Math.min(100,request.deadlineAt-now()));continue;}live();
   check(envelope?.version===1&&envelope.requestId===request.requestId&&envelope.requestSha256===rehearsalHash(request)&&envelope.phase===phase&&envelope.gameId===binding.gameId&&envelope.generation===binding.generation&&Number.isSafeInteger(envelope.at)&&envelope.at>=request.createdAt&&envelope.at<=now()+500&&envelope.at<=request.deadlineAt&&envelope.receipt?.phase===phase,'v51_eighth_file_receipt');return envelope.receipt;
  }
  check(false,'v51_eighth_file_timeout');
 };
}
