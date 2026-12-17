/** One root-only, exact-fixture diagnostic. No speech bank, approvals, game,
 * provider settings or roles are written. Raw PCM and credentials never leave
 * the existing provider connection; only bounded statistics/transcript persist. */
import {hostname} from 'node:os';
import {constants} from 'node:fs';
import {open,mkdir,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readV51Runtime} from './fixture-host.mjs';
import {createStorageEnvironment} from '../../server/node-storage.js';
import {readSecret} from '../../server/secrets.js';
import {savedCharacter} from '../../server/character-settings.js';
import {liveVoice} from '../../server/characters.js';
import {voiceKey,characterCacheStyle} from '../../server/voice-cache.js';
import {nodeProviderFetch} from '../../server/node-provider-fetch.js';
import {synthesizeLiveScript,normalizedScript,LIVE_MODEL} from '../../server/gpt-live.js';
import {isVlampieV51BroadcastShow} from '../../server/vlampie-v51-policy.js';
import {v51FullRehearsalTarget,v51FullRuntimeScope,V51_FULL_REHEARSAL_SCOPES} from './rehearsal-targets.mjs';
const GAME='25adab81-caf4-4f25-b6c0-2cc3a30ba93a',OWNER='23258f80-b4b4-490b-84a3-81cf5ae0416e',TEXT='Nummer 58. 58!';
// R2 is recognized but cannot make a diagnostic provider connection until its
// actual one-time producer binding is explicitly recorded here after issuance.
const PRODUCERS=Object.freeze({[GAME]:Object.freeze({id:'0b47c705-c41c-423b-906d-4e78c7fcd108',instanceId:'f4b6369f-0de9-461a-aa48-0215c04b3842'}),'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6':null});
const check=(condition,code)=>{if(!condition)throw Object.assign(Error('De eenmalige V5.1-scriptdiagnose is niet bevestigd.'),{safeCode:code});};
export function assertV51Number58Scope({env,game,output},now=Date.now()){
 const target=v51FullRehearsalTarget(game?.id),scope=V51_FULL_REHEARSAL_SCOPES[game?.id],expected=PRODUCERS[game?.id];
 check(!!target&&!!scope&&!!expected&&isVlampieV51BroadcastShow(env,game)&&game.ownerId===OWNER&&game.status==='running'&&game.state.paused===true&&game.state.drawn.length===0&&game.results.length===0&&!game.state.pending&&!game.state.resultId&&!game.state.callId&&!game.state.drawHold&&game.technicalFixture.v51?.kind==='complete-show','v51_script_diagnostic_scope');
 const producer=output?.producer;check(v51FullRuntimeScope({...target,...scope})&&now<scope.expiresAt&&producer?.generation===scope.generation&&producer.id===expected.id&&producer.instanceId===expected.instanceId&&producer.until>now&&game.state.control?.id===producer.id&&game.state.control.until>now,'v51_script_diagnostic_producer');return {gameId:game.id,...scope,characterId:'vlampie',speed:1,text:TEXT};
}
export function createV51ScriptDiagnosticTee(fetcher,{now=Date.now}={}){
 const report={version:1,events:{},transcript:'',transcriptTruncated:false,pcm:{bytes:0,samples:0,positiveSamples:0,peak:0,sumSquares:0},providerConnections:0,rawPcmSaved:false,credentialsPrinted:false};
 const observe=event=>{let e;try{e=JSON.parse(event.data);}catch{return;}if(!['session.started','session.output_transcript.delta','session.output_audio.delta','session.closed','error'].includes(e.type))return;report.events[e.type]=(report.events[e.type]||0)+1;report.lastEventAt=now();if(e.type==='session.output_transcript.delta'){const delta=typeof e.delta==='string'?e.delta:'';if(report.transcript.length+delta.length>4096)report.transcriptTruncated=true;report.transcript=(report.transcript+delta).slice(0,4096);}if(e.type==='session.output_audio.delta'&&typeof e.delta==='string'){const bytes=Buffer.from(e.delta,'base64');if(bytes.length%2||report.pcm.bytes+bytes.length>6*1024*1024)return;report.pcm.bytes+=bytes.length;for(let i=0;i<bytes.length;i+=2){const n=bytes.readInt16LE(i)/32768;report.pcm.samples++;report.pcm.sumSquares+=n*n;report.pcm.peak=Math.max(report.pcm.peak,Math.abs(n));if(Math.abs(n)>200/32768)report.pcm.positiveSamples++;}}};
 const wrapped=async(url,options)=>{check(url==='https://api.openai.com/v1/live/sessions'&&options?.headers?.Upgrade==='websocket'&&++report.providerConnections===1,'v51_script_diagnostic_single_connection');const response=await fetcher(url,options);response.webSocket?.addEventListener('message',observe);return response;};
 return {fetcher:wrapped,report:()=>{const {sumSquares,...pcm}=report.pcm;return {...report,pcm:{...pcm,rms:pcm.samples?Math.sqrt(sumSquares/pcm.samples):0,seconds:pcm.samples/24000},expectedNormalized:normalizedScript(TEXT),actualNormalized:normalizedScript(report.transcript),normalizedExact:normalizedScript(TEXT)===normalizedScript(report.transcript)};}};
}
async function snapshot(env,gameId){const row=await env.DB.prepare('SELECT document FROM bingo_games WHERE id = ?').bind(gameId).first(),out=await env.DB.prepare('SELECT document FROM studio_outputs WHERE owner_id = ?').bind(OWNER).first();return {env,game:row&&JSON.parse(row.document),output:out&&JSON.parse(out.document)};}
export async function runV51Number58Diagnostic(gameId=GAME){
 const target=v51FullRehearsalTarget(gameId);check(!!target&&!!V51_FULL_REHEARSAL_SCOPES[gameId]&&!!PRODUCERS[gameId],'v51_script_diagnostic_scope');
 check(process.getuid?.()===0&&hostname()==='dg-nxttrack-01','v51_script_diagnostic_host');const runtime=await readV51Runtime(),storage=await createStorageEnvironment(runtime),env={...runtime,...storage,NATIVE_PROVIDER_SETTINGS:true,OPENAI_ENV_ONLY:true};
 try{
  const binding=assertV51Number58Scope(await snapshot(env,gameId)),character=await savedCharacter(env,OWNER,'vlampie'),credential=await readSecret(env);check(character.id==='vlampie'&&character.speechEngine==='gpt-live'&&!!credential.key&&!credential.disabled,'v51_script_diagnostic_settings');check(await voiceKey(OWNER,LIVE_MODEL,JSON.stringify(liveVoice(character)),characterCacheStyle(character),1,TEXT)==='e3c128445dbf610fb03bbff3a5c17de61e0acfe75b5222b7b69ed370809e1e99','v51_script_diagnostic_profile_changed');
  const directory=target.root+'/diagnostics';await mkdir(directory,{mode:0o700,recursive:true});for(let p=directory;;p=dirname(p)){const st=await lstat(p);check(st.isDirectory()&&st.uid===0&&!(st.mode&0o022)&&await realpath(p)===p,'v51_script_diagnostic_directory');if(p===target.root){check(!(st.mode&0o077),'v51_script_diagnostic_directory');break;}}
  const path=directory+'/number58-rawcanonical-20261216.json',file=await open(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600),report={version:1,...binding,intentAt:Date.now(),actualProviderDiagnostic:true,bankWrites:0,approvalWrites:0,gameWrites:0,existingCredentialsReused:true,rawPcmSaved:false};
  const save=async()=>{const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');await file.truncate(0);await file.write(bytes,0,bytes.length,0);await file.sync();};
  try{await save();const tee=createV51ScriptDiagnosticTee(nodeProviderFetch);try{const wave=await synthesizeLiveScript(credential.key,{...character,speed:1},TEXT,new Request(runtime.APP_URL,{signal:AbortSignal.timeout(60000)}),tee.fetcher,{scriptTimeoutMs:45000,closeTimeoutMs:6000});report.synthesized={acceptedByUnchangedExactCheck:true,waveBytes:wave.length};}catch(error){report.failure={code:error.code||error.safeCode||'unconfirmed',phase:error.phase||null,message:error.code?error.message:'De providerdiagnose is niet bevestigd.'};}report.measurement=tee.report();report.finishedAt=Date.now();assertV51Number58Scope(await snapshot(env,gameId));await save();console.log(JSON.stringify({version:1,gameId,diagnosticComplete:true,artifact:path,exactCheckPassed:!!report.synthesized,bankWrites:0,credentialsPrinted:false}));return {artifact:path,exactCheckPassed:!!report.synthesized};}finally{await file.close();}
 }finally{await storage.close();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{check(process.argv.length===2||process.argv.length===3,'v51_script_diagnostic_usage');await runV51Number58Diagnostic(process.argv[2]||GAME);}catch(error){console.error(JSON.stringify({version:1,diagnosticComplete:false,code:error.safeCode||'v51_script_diagnostic_unconfirmed',credentialsPrinted:false}));process.exitCode=1;}}
