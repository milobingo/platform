import {ordinaryPreShowMedia,preShowIntroCue,preShowMediaActive} from './preshow-media-scope.js';
import {v51ResultClockRunning} from './vlampie-v51-result-timeline.js';
import {vlampieV5MediaHold} from './vlampie-v5-media-state.js';
import {vlampieV22Profile} from './vlampie-v5-minigames.js';
const fail=(message,code='media_program',status=409)=>{throw Object.assign(Error(message),{status,code});};
const terminal=c=>['ended','skipped','aborted'].includes(c.status);
export function programMediaClock(game,now=Date.now()){
 const clock=game.vlampieV5Media?.clock||{elapsedMs:0,lastAt:now,running:false},running=game.status==='running'&&(!vlampieV5MediaHold(game)||v51ResultClockRunning(game));
 return {version:1,elapsedMs:Math.min(21600000,Math.max(0,clock.elapsedMs||0)+(clock.running&&running?Math.max(0,now-(clock.lastAt||now)):0)),at:now,running};
}
export function syncProgramMediaClock(before,game,now=Date.now()){
 const media=game.vlampieV5Media;if(media?.version!==1||!vlampieV22Profile(game))return;
 const source=before.vlampieV5Media?.clock,elapsed=source?programMediaClock(before,now).elapsedMs:0;
 media.clock={version:1,elapsedMs:elapsed,lastAt:now,running:game.status==='running'&&(!vlampieV5MediaHold(game)||v51ResultClockRunning(game))};
 if(vlampieV5MediaHold(game))disarmProgramMedia(game,vlampieV5MediaHold(game),now);
}
export function disarmProgramMedia(game,reason,now=Date.now()){
 for(const c of game.vlampieV5Media?.queue||[])if(c.target==='program'){
  if(c.schedule?.armed){c.schedule.armed=false;c.schedule.reason=reason;c.schedule.disarmedAt=now;}
  if(c.autoIntent?.armed){c.autoIntent.armed=false;c.autoIntent.reason=reason;c.autoIntent.disarmedAt=now;}
  if(c.requestedStatus==='playing'||c.status==='playing')Object.assign(c,{status:'paused',requestedStatus:'paused',confirmed:false,holdReason:reason,updatedAt:now});
 }
}
export function programMediaHoldsDraw(game){return !!vlampieV22Profile(game)&&(game.vlampieV5Media?.queue||[]).some(c=>c.target==='program'&&!terminal(c)&&(c.status==='playing'||c.requestedStatus==='playing'));}
const mediaOf=game=>game.vlampieV5Media;
const find=(game,cueId)=>{const c=mediaOf(game)?.queue?.find(c=>c.cueId===cueId&&c.target==='program');if(!c)fail('Dit programmamoment staat niet in de opgeslagen cuewachtrij.','media_program_cue',404);return c;};
const sameOutput=(binding,output)=>binding?.outputId===output.id&&binding?.generation===output.generation;
const assetOf=(game,c)=>mediaOf(game).assets.find(a=>a.id===c.assetId);
function safeToTake(game,output){
 if((game.status!=='running'&&!preShowMediaActive(game))||vlampieV5MediaHold(game)||game.state.pending)fail('Rond eerst de officiële trekking of spelblokkade af. De mediacue blijft klaargezet.','media_program_hold');
 if(output.voiceActive)fail('Laat de officiële uitspraak eerst eindigen voordat je media neemt.','media_program_voice');
}
function take(game,c,output,now){
 safeToTake(game,output);if((ordinaryPreShowMedia(game)||game.status==='draft')&&!preShowIntroCue(game,c))fail('De intro hoort niet bij deze voorfase.','preshow_media_scope');const media=mediaOf(game);
 if((ordinaryPreShowMedia(game)||game.status==='draft')&&game.showMoments?.preShow?.intro?.receipt&&c.requestedStatus!=='playing')fail('Bereid de intro bewust opnieuw voor na onderbreking. Een oude afspeelbevestiging wordt niet opnieuw gebruikt.','preshow_intro_reprepare');
 if(terminal(c))fail('Dit programmamoment is afgerond. Maak voor een bewuste herhaling een nieuwe cue.','media_terminal');
 if(media.programme?.previewCueId!==c.id)fail('Neem alleen het huidige voorbereide mediaslot. Bereid dit moment opnieuw voor.','media_program_slot');
 if(c.preparation?.status!=='ready'||!sameOutput(c.preparation,output))fail('Het huidige uitzendvenster moet dit bestand eerst werkelijk inladen.','media_program_unprepared');
 if(media.queue.some(other=>other.id!==c.id&&other.target==='program'&&!terminal(other)&&(other.status==='playing'||other.requestedStatus==='playing')))fail('Rond eerst het actieve programmamoment af.','media_playing');
 if(c.requestedStatus==='playing')return {cueId:c.cueId,playbackId:c.playbackId};
 Object.assign(c,{requestedStatus:'playing',playbackId:crypto.randomUUID(),confirmed:false,updatedAt:now,holdReason:null,outputBinding:{outputId:output.id,generation:output.generation},resumeOffset:c.status==='paused'?c.observed?.currentTime||0:0});
 media.programme={...media.programme,activeCueId:c.id};if(c.schedule)c.schedule.armed=false;if(c.autoIntent?.armed)Object.assign(c.autoIntent,{armed:false,stage:'taken',takenAt:now});return {cueId:c.cueId,playbackId:c.playbackId};
}
export function prepareProgramMedia(game,body,output,now=Date.now()){
 const c=find(game,body.cueId),media=mediaOf(game);if(terminal(c)||c.status==='playing'||c.requestedStatus==='playing')fail('Pauzeer of kies een nieuw programmamoment voordat je opnieuw voorbereidt.','media_program_active');
 if(media.queue.some(other=>other.target==='program'&&(other.status==='playing'||other.requestedStatus==='playing')))fail('Pauzeer het actieve programmamoment voordat je een nieuw bestand voorbereidt.','media_program_active');
 for(const other of media.queue)if(other.id!==c.id&&other.target==='program'){
  if(other.preparation)other.preparation.status='stale';
  if(other.schedule?.armed){other.schedule.armed=false;other.schedule.reason='replaced-by-preview';other.schedule.disarmedAt=now;}
  if(other.autoIntent?.armed){other.autoIntent.armed=false;other.autoIntent.reason='replaced-by-preview';other.autoIntent.disarmedAt=now;}
 }
 c.preparation={id:crypto.randomUUID(),status:'requested',outputId:output.id,generation:output.generation,preparedAt:now,readyAt:null,error:null};media.programme={...media.programme,previewCueId:c.id};return {cueId:c.cueId,preparationId:c.preparation.id};
}
export function controlProgramMedia(game,body,output,now=Date.now()){
 const c=find(game,body.cueId);if(body.preparationId!==c.preparation?.id)fail('De mediavoorbereiding is gewijzigd. Controleer het huidige uitzendvenster.','media_program_preparation');
 if(body.action==='take')return take(game,c,output,now);
 if(body.action==='schedule'){
  if(terminal(c)||c.status==='playing'||c.requestedStatus==='playing')fail('Plan alleen een voorbereid moment dat nog niet speelt of is afgerond.','media_program_active');
  safeToTake(game,output);const clock=programMediaClock(game,now);if(mediaOf(game).programme?.previewCueId!==c.id||c.preparation?.status!=='ready'||!sameOutput(c.preparation,output))fail('Laad dit bestand eerst in het huidige uitzendvenster.','media_program_unprepared');
  if(!Number.isSafeInteger(body.atMs)||body.atMs<clock.elapsedMs||body.atMs>21600000)fail('Plan dit moment op een toekomstige positie van de server-showklok.','media_program_time',400);
  c.schedule={atMs:body.atMs,armed:true,armedAt:now,reason:null};return {cueId:c.cueId,atMs:body.atMs};
 }
 fail('Deze programmabediening bestaat niet.','media_program_action',400);
}
export function settleProgramMedia(game,output,now=Date.now()){
 const media=mediaOf(game);if(media?.version!==1)return;
 if(vlampieV5MediaHold(game)){disarmProgramMedia(game,vlampieV5MediaHold(game),now);return;}
 for(const c of media.queue||[])if(c.target==='program'&&c.preparation&&!sameOutput(c.preparation,output)){
  c.preparation.status='stale';if(c.schedule?.armed){c.schedule.armed=false;c.schedule.reason='output-changed';}if(c.requestedStatus==='playing'||c.status==='playing')Object.assign(c,{status:'paused',requestedStatus:'paused',confirmed:false,holdReason:'output-changed',updatedAt:now});
 }
 const clock=programMediaClock(game,now),due=(media.queue||[]).filter(c=>c.target==='program'&&c.schedule?.armed&&c.schedule.atMs<=clock.elapsedMs).sort((a,b)=>a.schedule.atMs-b.schedule.atMs||a.createdAt-b.createdAt);
 if(!due.length)return;
 for(const c of due){if(clock.elapsedMs-c.schedule.atMs>2000||game.state.pending||output.voiceActive||media.queue.some(other=>other.target==='program'&&(other.status==='playing'||other.requestedStatus==='playing'))){c.schedule.armed=false;c.schedule.reason='missed-safe-moment';c.schedule.disarmedAt=now;continue;}take(game,c,output,now);break;}
}
function readyObservation(asset,o){
 if(!o||o.state!=='ready')return false;
 if(asset.kind==='image')return Number.isInteger(o.width)&&o.width>0&&Number.isInteger(o.height)&&o.height>0;
 if(asset.kind==='audio')return o.decoded===true&&Number.isFinite(o.duration)&&o.duration>0&&o.duration<=1800;
 return Number.isInteger(o.readyState)&&o.readyState>=2&&o.readyState<=4&&Number.isInteger(o.width)&&o.width>0&&Number.isInteger(o.height)&&o.height>0&&Number.isFinite(o.duration)&&o.duration>0&&o.duration<=1800;
}
export function acknowledgeProgramMedia(game,body,output,now=Date.now()){
 const c=find(game,body.cueId),asset=assetOf(game,c),o=body.observed;
 if(body.preparationId){
  if(body.preparationId!==c.preparation?.id||!sameOutput(c.preparation,output)||!['ready','failed'].includes(o?.state))fail('Deze laadmelding hoort niet bij de huidige voorbereiding.','media_program_ack');
  if(c.preparation.status==='ready'&&o.state==='failed')fail('Deze voorbereiding is al bevestigd. Bereid opnieuw voor bij een nieuwe fout.','media_program_ack');
  if(o.state==='ready'&&!readyObservation(asset,o))fail('De mediabrowser heeft nog geen geladen beeld of gedecodeerd geluid bevestigd.','media_program_ready');
  c.preparation.status=o.state;c.preparation.readyAt=o.state==='ready'?now:null;c.preparation.error=o.state==='failed'?String(o.error||'Media kon niet worden geladen.').slice(0,160):null;return {cueId:c.cueId,preparationId:c.preparation.id,status:c.preparation.status};
 }
 if(!body.playbackId||body.playbackId!==c.playbackId||!sameOutput(c.outputBinding,output)||!o||!['playing','paused','ended','failed'].includes(o.state)||!Number.isFinite(o.currentTime)||o.currentTime<0||o.currentTime>86400||o.duration!==null&&(!Number.isFinite(o.duration)||o.duration<0||o.duration>86400))fail('Deze afspeelmelding hoort niet bij het actieve programma.','media_program_ack');
 if(o.state==='playing'){
  safeToTake(game,output);if((ordinaryPreShowMedia(game)||game.status==='draft')&&!preShowIntroCue(game,c))fail('De intro hoort niet bij deze voorfase.','preshow_media_scope');if(terminal(c)||c.requestedStatus!=='playing')fail('Deze mediacue is niet voor afspelen vrijgegeven.','media_program_hold');if(asset.kind==='image'&&(o.painted!==true||!Number.isInteger(o.width)||o.width<1||!Number.isInteger(o.height)||o.height<1))fail('Bevestig het werkelijk getoonde mediabeeld.','media_program_ack');c.status='playing';
 }else if(o.state==='ended'){
  if(c.status!=='playing'||c.requestedStatus!=='playing')fail('Een eindmelding vereist eerst bevestigd afspelen.','media_program_ack');c.status='ended';c.requestedStatus=null;
 }else{c.status=o.state==='failed'?'aborted':'paused';c.requestedStatus='paused';}
 c.observed={state:o.state,currentTime:o.currentTime,duration:o.duration,at:now,source:'programme-output-media-event',outputId:output.id,generation:output.generation};c.confirmed=true;c.updatedAt=now;return {cueId:c.cueId,status:c.status};
}
export function programMediaPresenter(game,cue,output,{playing=false}={}){
 if(!cue?.presenterBinding||cue.target!=='program'||cue.preparation?.status!=='ready'||!sameOutput(cue.preparation,output)||assetOf(game,cue)?.kind!=='audio')return null;
 if(playing&&(cue.status!=='playing'||cue.requestedStatus!=='playing'||!cue.confirmed||cue.observed?.state!=='playing'||!sameOutput(cue.observed,output)||!sameOutput(cue.outputBinding,output)||vlampieV5MediaHold(game)))return null;
 const draft=game.v5Presenter?.drafts?.find(draft=>draft.sceneId===cue.presenterSceneId),scene=game.plan.blocks.find(scene=>scene.id===cue.presenterSceneId);
 if(!draft||!scene||draft.revision!==cue.presenterDraftRevision||draft.approval?.binding!==cue.presenterBinding||draft.assetId!==cue.assetId||draft.sourceKey!==JSON.stringify([scene.id,scene.text||'',scene.speakerId||'vlampie',scene.studio3d||null]))return null;
 return {characterId:'vlampie',text:String(draft.text).slice(0,10000),expression:['warm','proud','excited','calm'].includes(draft.emotion)?draft.emotion:'warm',sceneId:draft.sceneId};
}
export function projectProgramMedia(game,output,now=Date.now()){
 const media=mediaOf(game),hold=vlampieV5MediaHold(game),item=(c,preview=false)=>{
  if(!c||!c.preparation||!sameOutput(c.preparation,output)||terminal(c))return null;const asset=assetOf(game,c);if(!asset)return null;
  const presenter=programMediaPresenter(game,c,output);
  return {id:c.id,cueId:c.cueId,asset:{id:asset.id,kind:asset.kind,mime:asset.mime,url:`/api/vlampie-v5/media/assets/${asset.id}?game=${game.id}&outputId=${output.id}&generation=${output.generation}`},preparationId:c.preparation.id,preparationStatus:c.preparation.status,playbackRate:Number.isFinite(c.playbackRate)&&c.playbackRate>=.75&&c.playbackRate<=1.25?c.playbackRate:1,...(presenter?{presenter}:{}),...(!preview?{playbackId:c.playbackId,status:c.status,requestedStatus:hold?'paused':c.requestedStatus,startOffset:c.resumeOffset||0,confirmed:!!c.confirmed}:{})};
 };
 return {version:1,gameId:game.id,outputId:output.id,generation:output.generation,serverTime:now,clock:programMediaClock(game,now),hold,preview:item(media?.queue?.find(c=>c.id===media.programme?.previewCueId),true),program:item(media?.queue?.find(c=>c.id===media.programme?.activeCueId))};
}
