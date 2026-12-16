/** Read-only source provenance first, then an explicitly issued NEW-show plan.
 * No R2 approval, journal, clip binding or completed action becomes an R4 one. */
import {createHash} from 'node:crypto';
import {trimV51CallOuterZeros} from './rehearsal-call-silence.mjs';
import {V51_CALL_LINES,V51_CALL_REACTIONS,V51_CALL_SCRIPT_VERSION,v51PreparedCallBudget} from '../../public/vlampie-v51-call-script.js';
import {waveDurationMs} from '../../server/voice-cache.js';
import {rehearsalRequire as check,rehearsalHash} from './rehearsal-journal.mjs';
import {V51_R4,v51R4RuntimeScope} from './rehearsal-r4-binding.mjs';
export const V51_R4_CALL_SOURCE=Object.freeze({gameId:'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6',marker:'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0',generation:9,expiresAt:1797448310363,originalBankCanonicalSha256:'c5d24d3a5f18b02bd41514938815111acdb29d3e2b8efe42fef9928bf1ad0488',trimProofCanonicalSha256:'50ab6aac9d34b32d5b96ceac1cdb78c545835464187503ba884ded56f2df420d'});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),lines={...V51_CALL_LINES,...V51_CALL_REACTIONS},characters=['vlampie','milo'],tuple=['characterId','callKey','textHash','characterRevision','speed'];
/** The two immutable source documents were measured during the real R2 run.
 * These hashes expose no media or account credential and authorize no API. */
export function v51R4CallSourceManifest(originalBank,trimProof){check(rehearsalHash(originalBank)===V51_R4_CALL_SOURCE.originalBankCanonicalSha256&&rehearsalHash(trimProof)===V51_R4_CALL_SOURCE.trimProofCanonicalSha256,'v51_r4_call_source_document');return {...V51_R4_CALL_SOURCE,sourceDocumentsUnchanged:true,approvalsInherited:0,completedCallsInherited:0};}
/** Pure byte verification. The callback may read preserved local source files;
 * this function deliberately claims no current download or new-show approval. */
export async function verifyV51R4CallSourcePcm({originalBank,trimProof,readOriginal,readTrimmed}){
 check(originalBank?.version===1&&originalBank.gameId===V51_R4_CALL_SOURCE.gameId&&originalBank.generation===9&&originalBank.scriptVersion===V51_CALL_SCRIPT_VERSION&&originalBank.providerRequests===0&&originalBank.entries?.length===24&&trimProof?.version===1&&trimProof.gameId===originalBank.gameId&&trimProof.generation===9&&trimProof.scriptVersion===V51_CALL_SCRIPT_VERSION&&trimProof.marginMs===300&&trimProof.providerRequests===0&&trimProof.nonzeroSpeechChanged===false&&trimProof.playbackSpeedChanged===false&&trimProof.entries?.length===24&&typeof readOriginal==='function'&&typeof readTrimmed==='function','v51_r4_call_source_scope');
 const entries=[];
 for(const characterId of characters)for(const [callKey,text]of Object.entries(lines)){
  const originals=originalBank.entries.filter(e=>e.characterId===characterId&&e.callKey===callKey),plans=trimProof.entries.filter(e=>e.characterId===characterId&&e.callKey===callKey);check(originals.length===1&&plans.length===1,'v51_r4_call_source_unique');const [o]=originals,[p]=plans;
  check(o.ready===true&&o.source==='provider-script-verified'&&o.text===text&&p.text===text&&o.textHash===hash(text)&&tuple.every(k=>p[k]===o[k])&&p.originalClip===o.clip&&p.originalSha256===o.sha256&&p.originalDurationMs===o.durationMs&&o.url==='/api/openai/clips/'+o.clip,'v51_r4_call_source_tuple');
  const original=Buffer.from(await readOriginal(o)),trimmed=Buffer.from(await readTrimmed(p)),result=trimV51CallOuterZeros(original,{marginMs:300});
  check(original.length===o.size&&hash(original)===o.sha256&&waveDurationMs(original)===o.durationMs&&trimmed.length===p.size&&hash(trimmed)===p.sha256&&waveDurationMs(trimmed)===p.durationMs&&result.bytes.equals(trimmed)&&rehearsalHash(result.proof)===rehearsalHash(p.trimProof),'v51_r4_call_source_pcm');
  entries.push({characterId,callKey,text,textHash:o.textHash,characterRevision:o.characterRevision,speed:o.speed,originalClip:o.clip,originalSha256:o.sha256,originalDurationMs:o.durationMs,sha256:p.sha256,durationMs:p.durationMs,size:p.size,trimProof:structuredClone(p.trimProof),sourceGameId:V51_R4_CALL_SOURCE.gameId,sourceGeneration:9,everyNonzeroSourceSamplePreserved:true});
 }
 const budgets=characters.map(characterId=>v51PreparedCallBudget(entries,{characterId,secondPresenterId:characterId==='vlampie'?'milo':'vlampie',maxSeconds:45}));check(budgets.every(b=>b.fits),'v51_r4_call_source_budget');
 return {version:1,sourceGameId:originalBank.gameId,sourceGeneration:9,scriptVersion:V51_CALL_SCRIPT_VERSION,originalBankCanonicalSha256:rehearsalHash(originalBank),trimProofCanonicalSha256:rehearsalHash(trimProof),entries,budgets,sourcePcmVerified:true,providerRequests:0,targetWrites:0,approvalsInherited:0,humanIntelligibilityReview:false};
}
export function planV51R4CallReuse({binding,source,originalBank,trimProof,currentBank},{now=Date.now()}={}){
 check(v51R4RuntimeScope(binding,{now,minimumRemainingMs:120000})&&binding.gameId===V51_R4.gameId,'v51_r4_call_reuse_unissued');const manifest=v51R4CallSourceManifest(originalBank,trimProof);
 check(source?.version===1&&source.sourcePcmVerified===true&&source.sourceGameId===manifest.gameId&&source.sourceGeneration===manifest.generation&&source.originalBankCanonicalSha256===manifest.originalBankCanonicalSha256&&source.trimProofCanonicalSha256===manifest.trimProofCanonicalSha256&&source.entries?.length===24&&source.approvalsInherited===0&&currentBank?.gameId===binding.gameId&&currentBank.callSpeech?.scriptVersion===V51_CALL_SCRIPT_VERSION&&currentBank.callSpeech.entries?.length===24,'v51_r4_call_reuse_source');
 for(const e of source.entries){const a=currentBank.callSpeech.entries.filter(a=>a.characterId===e.characterId&&a.callKey===e.callKey);check(a.length===1&&a[0].ready===true&&a[0].source==='provider-script-verified'&&a[0].clip===e.originalClip&&a[0].sha256===e.originalSha256&&tuple.every(k=>a[0][k]===e[k])&&a[0].text===e.text,'v51_r4_call_reuse_current_voice');}
 return {version:1,gameId:binding.gameId,generation:binding.generation,scriptVersion:V51_CALL_SCRIPT_VERSION,targetBindingSha256:rehearsalHash(Object.fromEntries(['version','gameId','marker','ownerId','origin','generation','expiresAt'].map(k=>[k,binding[k]]))),reuseSource:manifest,marginMs:300,providerRequests:0,nonzeroSpeechChanged:false,playbackSpeedChanged:false,entries:structuredClone(source.entries),requiresNewUploadAndBinding:true,requiresAll24NewFullPlaybacks:true,approvalsInherited:0,preparedJournalInherited:false};
}
