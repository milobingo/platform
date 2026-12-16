export {V51_R4_READ_CONSISTENCY} from './rehearsal-r4-readonly-database.mjs';
import {V51_R4_READ_CONSISTENCY} from './rehearsal-r4-readonly-database.mjs';
import {officialBallBinding,officialBallKey,sameOfficialBall} from '../../public/official-audio.js';
import {V51_R4,v51R4RuntimeScope as v51FullRuntimeScope} from './rehearsal-r4-binding.mjs';
import {rehearsalHash,rehearsalRequire as check} from './rehearsal-journal.mjs';
const R4=V51_R4.gameId;
/** Read-only private-store observation. A missing durable start is necessary;
 * this is never an audio ACK, playback receipt or new server permission. */
export function v51OfficialBallRecoveryObservation(gameRow,outputRow,{binding,commit,epoch},{now=Date.now()}={}){
 check(binding?.gameId===R4&&v51FullRuntimeScope(binding,{now})&&binding.expiresAt>now,'v51_ball_recovery_scope');const g=gameRow&&JSON.parse(gameRow.document),o=outputRow&&JSON.parse(outputRow.document),p=o?.producer,ball=g&&officialBallBinding(g),key=ball&&officialBallKey(ball);
 check(gameRow?.owner_id===binding.ownerId&&outputRow?.owner_id===binding.ownerId&&g?.id===binding.gameId&&g.ownerId===binding.ownerId&&g.technicalFixture?.marker===binding.marker&&g.status==='running'&&!g.cancelledAt&&g.state.paused===true&&g.state.epoch===epoch&&!g.state.pending&&!g.state.callId&&!g.state.drawHold&&!g.state.resultId&&g.state.window?.status!=='open'&&g.state.control?.id===binding.clientId&&g.state.control.until>now&&p?.id===binding.clientId&&p.instanceId===binding.instanceId&&p.generation===binding.generation&&p.gameId===binding.gameId&&p.until>now&&o.routing===true&&o.snapshot?.gameId===binding.gameId,'v51_ball_recovery_checkpoint');
 check(commit&&g.state.lastCommit?.token===commit.token&&g.state.lastCommit.number===commit.number&&g.state.lastCommit.at===commit.at&&g.state.lastCommit.index===commit.index&&g.state.drawn.length===commit.index&&g.state.drawn.at(-1)===commit.number&&sameOfficialBall(ball,{...ball,commitId:commit.token,number:commit.number,epoch})&&g.audioCues?.[key]&&!o.officialAudioStarted?.[key],'v51_ball_recovery_already_started_or_changed');
 return {version:1,gameId:binding.gameId,marker:binding.marker,ownerId:binding.ownerId,clientId:binding.clientId,instanceId:binding.instanceId,generation:binding.generation,expiresAt:binding.expiresAt,epoch,commitId:commit.token,number:commit.number,checkedAt:now,privateStore:true,transportReady:o.output?.until>now&&o.output.audioReady===true&&o.output.generation===binding.generation,officialAudioStarted:false,officialAudioKey:key,gameRevision:gameRow.revision,outputRevision:outputRow.revision,canonicalGameSha256:rehearsalHash(g),readOnly:true,playbackConfirmed:false};
}
export function v51OfficialBallRecoveryProof(value,{binding,commit,epoch},{now=Date.now()}={}){
 check(binding.gameId===R4&&v51FullRuntimeScope(binding,{now})&&binding.expiresAt>now&&value?.version===1&&['gameId','marker','ownerId','clientId','instanceId','generation','expiresAt'].every(key=>value[key]===binding[key])&&value.epoch===epoch&&value.commitId===commit.token&&value.number===commit.number&&value.privateStore===true&&value.transportReady===true&&value.officialAudioStarted===false&&value.readOnly===true&&value.playbackConfirmed===false&&Number.isSafeInteger(value.checkedAt)&&value.checkedAt>=now-1500&&value.checkedAt<=now+500&&/^[a-f0-9]{64}$/.test(value.canonicalGameSha256||''),'v51_ball_recovery_private_proof');return value;
}
export async function readV51OfficialBallRecovery(DB,input,{now=Date.now,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 check(typeof DB?.withGameOutputGuard==='function'&&DB.readConsistency===V51_R4_READ_CONSISTENCY,'v51_ball_recovery_readonly_deferrable_required');
 const read=async()=>v51OfficialBallRecoveryObservation(await DB.prepare('SELECT owner_id,revision,document FROM bingo_games WHERE id = ?').bind(input.binding.gameId).first(),await DB.prepare('SELECT owner_id,revision,document FROM studio_outputs WHERE owner_id = ?').bind(input.binding.ownerId).first(),input,{now:now()});
 for(let attempt=0;attempt<6;attempt++){
  // A safe read-only snapshot never takes game/output row locks. Transient
  // transaction errors still discard every authority/cue read together.
  // Discard that complete transaction and reread every authority/cue field;
  // neither an earlier absent-start observation nor a failed proof is reused.
  check(input.binding?.gameId===R4&&v51FullRuntimeScope(input.binding,{now:now()})&&input.binding.expiresAt>now(),'v51_ball_recovery_scope');
  try{return await DB.withGameOutputGuard(input.binding.gameId,read);}
  catch(error){if(!['40001','40P01'].includes(error?.code)||attempt===5)throw error;}
  await sleep(Math.min(32,2**attempt));
 }
}
