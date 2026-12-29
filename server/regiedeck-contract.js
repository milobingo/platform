import {assertVlampieV5FixtureAccess,isPrivateVlampieV5Record,assertVlampieV5ProfileAccess} from './vlampie-v5-fixture.js';
import {preShowState,PRESHOW_COMMANDS} from './preshow.js';
import {assertPreShowStartReady} from './preshow-media-scope.js';
import {studioShow,studioStatus,validateStudioCommand} from './studio-3d-model.js';

export const REGIEDECK_VERSION='2026.12.29.1';
export const REGIEDECK_ACTIONS=Object.freeze(['pause','resume','draw','preshow','start','cue.next','camera.prepare','camera.take','studio.command','source.take','media.queue','media.prepare','media.take','media.pause','media.abort','moment','emergency']);
const fail=(message,code='deck_action',status=409)=>{throw Object.assign(Error(message),{status,code});};
export function assertRegiedeckAccess(env,game,identity){
 let origin;try{origin=new URL(env.APP_URL).origin;}catch{}
 const local=origin&&/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)&&env.MILO_LOCAL_AUTH==='true';
 if(env.MAIL_ENVIRONMENT==='production'||!(origin==='https://milo-staging.dgwebservices.nl'||local)||game.brandId!=='vlampie'||game.ownerId!==identity.user||!identity.admin)fail('Dit regiedeck is alleen beschikbaar voor de eigenaar op staging.','not_found',404);
 assertVlampieV5FixtureAccess(env,game,identity);if(isPrivateVlampieV5Record(game))assertVlampieV5ProfileAccess(env,game,identity);
}
const safeCue=(block,index)=>block?{id:block.id,title:block.title,type:block.type,index,media:!!block.v5Media}:null;
export function regiedeckProjection(game,output,env,now){
 const native=isPrivateVlampieV5Record(game);if(native)assertVlampieV5ProfileAccess(env,game,{user:game.ownerId,admin:true});
 const studio=native?studioStatus({...game,studioProfile:'duindorp-v22'},output,studioShow(output,game.id),env.APP_URL,now):null;
 const media=game.vlampieV5Media,blocks=game.plan.blocks;
 return {primary:output?.producer?{id:output.producer.id,instanceId:output.producer.instanceId,generation:output.producer.generation,until:output.producer.until}:null,version:REGIEDECK_VERSION,preview2d:game.v5Remote?.preview2d?.generation===output?.producer?.generation?game.v5Remote.preview2d:null,output:output?.producer?.gameId===game.id?{camera:output.snapshot?.camera||null,connected:!!output.output&&output.output.until>now&&output.output.generation===output.producer.generation,rendered:!!output.output?.seq&&output.output.seq===output.seq,audioReady:output.output?.audioReady===true,audioPreparation:output.output?.audioPreparation||null,voice:output.output?.voiceAck?{status:output.output.voiceAck.status,error:output.output.voiceAck.error}:null,meters:output.output?.meters||null}:null,assets:(game.vlampieV5Media?.assets||[]).map(a=>({id:a.id,name:a.name,kind:a.kind})),showStatus:game.status,preShow:preShowState(game,now),studio,
  current:safeCue(blocks[game.state.blockIndex],game.state.blockIndex),next:safeCue(blocks[game.state.blockIndex+1],game.state.blockIndex+1),cues:blocks.map(safeCue),
  events:(game.events||[]).slice(-12).map(e=>({id:e.id,at:e.at,type:e.type,title:e.title||'',blockId:e.blockId||null})),
  books:game.books.length,claims:game.state.window?{id:game.state.window.id,status:game.state.window.status,endsAt:game.state.window.endsAt,claims:(game.state.window.claims||[]).map(c=>({name:c.name||'',ticket:c.ticket||'',status:c.status||c.verdict||'ontvangen'}))}:null,
  results:(game.results||[]).filter(r=>r.acknowledged===true).map(r=>({id:r.id,prize:r.prize?.title||r.prizeTitle||'',announcedAt:r.announcedAt||null})),
  media:(media?.queue||[]).filter(c=>c.target==='program').map(c=>({id:c.id,cueId:c.cueId,assetId:c.assetId,name:media.assets?.find(a=>a.id===c.assetId)?.name||c.cueId,kind:c.kind,status:c.status,requestedStatus:c.requestedStatus,confirmed:c.confirmed===true,preparation:c.preparation?{id:c.preparation.id,status:c.preparation.status}:null,observed:c.observed?{state:c.observed.state,currentTime:c.observed.currentTime,duration:c.observed.duration}:null})),
  moment:game.showMoments?{display:game.showMoments.display,approved:game.showMoments.approved,cues:(game.showMoments.cues||[]).map(c=>({theme:c.theme,prizeId:c.prizeId,enabled:c.enabled})),results:Object.fromEntries(Object.keys(game.showMoments.results||{}).map(key=>[key,{recorded:true}])),pending:game.showMoments.pending,call:game.showMoments.call?{status:game.showMoments.call.status,round:game.showMoments.call.round}:null}:null,
 };
}
export function validateRegiedeckCommand(game,output,name,input={},confirmed=false,now=Date.now()){
 if(!REGIEDECK_ACTIONS.includes(name))fail('Deze opdracht is niet aan het tablet overgedragen.','remote_action',403);
 if(game.cancelledAt||!['draft','running'].includes(game.status))fail('Deze show is afgesloten of geannuleerd.');
 if(['pause','resume','draw','cue.next','emergency'].includes(name)&&game.status!=='running')fail('Start eerst de officiële show.');
 const hold=game.state.drawHold||game.state.callId||game.state.window?.status==='open'||game.state.resultId||game.vlampieV5Media?.queue?.some(c=>c.target==='program'&&(c.status==='playing'||c.requestedStatus==='playing'));
 if(['draw','start','cue.next'].includes(name)&&confirmed!==true)fail('Bevestig deze onomkeerbare spelactie.','deck_confirmation');
 if(['draw','cue.next'].includes(name)&&(hold||game.state.pending||game.state.paused))fail('De officiële spelblokkade houdt deze actie tegen.','deck_hold');
 if(name==='start'){if(game.status!=='draft')fail('De officiële show is al gestart.');assertPreShowStartReady(game);return {};}
 if(name==='preshow'){
  const current=preShowState(game,now);if(!current.available||!PRESHOW_COMMANDS.includes(input.command)||input.expectedRevision!==current.revision)fail('De voorfase is gewijzigd. Vernieuw vóór je opnieuw kiest.','preshow_conflict');
  return {command:input.command,expectedRevision:input.expectedRevision};
 }
 if(name==='cue.next'){
  const index=game.state.blockIndex+1;if(!game.plan.blocks[index]||input.cueId!==game.plan.blocks[index].id)fail('De volgende cue is gewijzigd.');return {cueId:input.cueId,index};
 }
 if(name==='camera.prepare'||name==='camera.take'){
  if(!['wide','desk','portrait','machine','led','audience'].includes(input.camera))fail('Kies een beschikbare 2D-camera.');
  if(name==='camera.take'&&(game.v5Remote?.preview2d?.camera!==input.camera||game.v5Remote.preview2d.generation!==output?.producer?.generation))fail('De 2D-preview is gewijzigd.');return {camera:input.camera};
 }
 if(name==='media.queue'){
  const pre=preShowState(game,now),asset=game.vlampieV5Media?.assets?.find(a=>a.id===input.assetId);
  if(!pre.available||pre.mode!=='intro'||!pre.intro?.intentId||asset?.kind!=='video')fail('Kies een opgeslagen introvideo in de actuele introfase.');
  return {assetId:asset.id,cueId:'preshow-intro:'+pre.intro.intentId,target:'program'};
 }
 if(name==='emergency')return {fallback:isPrivateVlampieV5Record(game)&&studioShow(output,game.id).programme.source==='3d'};
 if(name==='studio.command'||name==='source.take'){
  const show=studioShow(output,game.id),status=studioStatus({...game,studioProfile:'duindorp-v22'},output,show,'https://milo-staging.dgwebservices.nl',now);
  if(!isPrivateVlampieV5Record(game)||(name!=='source.take'||input.source!=='2d')&&!status.engine?.connected)fail('Er is geen toegelaten, verbonden Windows-studio.','deck_native');
  if(name==='source.take'){
   if(!['2d','3d'].includes(input.source)||!status.compositor?.connected)fail('De uitzendbrug is niet verbonden.');
   if(input.source==='3d'&&input.camera!==undefined&&input.camera!==(show.preview?.camera||show.nativeCamera||null))fail('De native preview is gewijzigd. Bereid het shot opnieuw voor.','deck_preview');
   return {source:input.source,camera:show.preview?.camera||show.nativeCamera||null};
  }
  if(!['camera.prepare','camera.take','light.preset','decor.visibility','effect.play','scene.cue','actor.stop'].includes(input.type))fail('Deze native opdracht is niet vrijgegeven.','remote_action',403);
  if(input.type==='camera.take'&&input.payload?.camera!==show.preview?.camera)fail('De preview is gewijzigd. Bereid het shot opnieuw voor.','deck_preview');
  return {type:input.type,payload:validateStudioCommand(input.type,input.payload,show.engine.capabilities)};
 }
 if(name.startsWith('media.')){
  const cue=game.vlampieV5Media?.queue?.find(c=>c.cueId===input.cueId&&c.target==='program');if(!cue)fail('Kies een opgeslagen programmacue.');
  if(name==='media.take'&&(cue.preparation?.status!=='ready'||cue.preparation.id!==input.preparationId))fail('Deze media is nog niet door de huidige uitvoer ingeladen.','deck_media');
  return {cueId:cue.cueId,...(name==='media.take'?{preparationId:cue.preparation.id}:{})};
 }
 if(name==='moment'){
  const a=input.action;if(!a||!['manual','hold','resume','skip','reveal','approve','display','screen'].includes(a.type))fail('Deze showmomentactie is niet vrijgegeven.','remote_action',403);
  if(['manual','skip','reveal'].includes(a.type)&&confirmed!==true)fail('Bevestig deze definitieve lotingsactie.','deck_confirmation');
  if(JSON.stringify(a).length>3000)fail('Dit showmoment is te groot.');return {action:structuredClone(a)};
 }
 return {};
}
export function regiedeckEvidence(game,output,command,now=Date.now()){
 const name=command.action;
 const bingoReceipt=action=>game.ops?.includes(`${game.ownerId}:POST:/games/${game.id}/${action}:${command.id}${['start','activate'].includes(action)?'-'+action:action==='pause'?'-'+command.action:''}`);
 if(name==='camera.prepare'){game.v5Remote.preview2d={camera:command.payload.camera,generation:command.generation,at:now};return {system:'regietafel',id:command.id,status:'preview',at:now};}
 if(name==='camera.take'){if(output?.snapshot?.gameId!==game.id||output.snapshot.camera!==command.payload.camera||output.publishedAt<command.at||output.output?.generation!==command.generation||output.output?.until<=now||output.output?.seq!==output.seq)fail('Het uitzendvenster heeft dit 2D-shot nog niet terug gemeld.','deck_pending');return {system:'uitzendvenster',id:command.id,status:'rendered',at:now};}
 if(name==='media.queue'){if(!game.vlampieV5Media?.queue?.some(c=>c.cueId===command.payload.cueId&&c.assetId===command.payload.assetId))fail('De introcue is nog niet opgeslagen.','deck_pending');return {system:'spelserver',id:command.id,status:'queued',at:now};}
 if(name==='draw'){if(!game.ops?.some(id=>id.endsWith(':'+command.id+'-commit'))||game.state.drawn.length!==command.drawnCount+1||!game.state.lastCommit)fail('Nog geen nieuwe officiële bal bevestigd.','deck_pending');return {system:'spelserver',id:game.state.lastCommit.id||game.state.lastCommit.commitId||command.id,status:'committed',at:now};}
 if(['pause','resume','emergency'].includes(name)){if(name==='emergency'&&command.payload.fallback&&(studioShow(output,game.id).programme.source!=='2d'||studioShow(output,game.id).programme.transition?.id!==studioShow(output,game.id).receipts?.find(r=>r.id===command.id)?.result?.transitionId||studioShow(output,game.id).programme.transition?.status!=='confirmed'))fail('De terugvalbron is nog niet bevestigd.','deck_pending');if(!bingoReceipt('pause')||game.state.paused!==(name!=='resume'))fail('De serverpauze is nog niet bevestigd.','deck_pending');return {system:'spelserver',id:command.id,status:game.state.paused?'paused':'resumed',at:now};}
 if(name==='start'&&(!bingoReceipt('start')||game.status!=='running'))fail('De officiële showstart is nog niet bevestigd.','deck_pending');
 if(name==='cue.next'&&(!bingoReceipt('activate')||game.plan.blocks[game.state.blockIndex]?.id!==command.payload.cueId))fail('De cue is nog niet actief op de spelserver.','deck_pending');
 if(name==='preshow'){const pre=preShowState(game,now);if(!bingoReceipt('moments')||pre.revision<=command.payload.expectedRevision)fail('De voorfaseovergang is nog niet bevestigd.','deck_pending');return {system:'spelserver',id:command.id,status:pre.mode,at:now};}
 if(name==='studio.command'||name==='source.take'){
  const show=studioShow(output,game.id),receipt=show.receipts?.find(r=>r.id===command.id),entry=show.commands?.find(c=>c.id===receipt?.result?.commandId),transition=show.programme?.transition;
  if(name==='source.take'||command.payload.type==='camera.take'&&receipt?.result?.transitionId){
   const source=name==='source.take'?command.payload.source:'3d';
   if(!receipt||show.programme.source!==source||!transition||transition.id!==receipt.result.transitionId||transition.status!=='confirmed'||studioStatus({...game,studioProfile:'duindorp-v22'},output,show,'https://milo-staging.dgwebservices.nl',now).programme.outputStatus!=='verified')fail('De uitzendbrug heeft de bronwissel nog niet bevestigd.','deck_pending');
   return {system:'Windows + uitzendbrug',id:transition.id,status:'confirmed',at:now};
  }
  if(!entry||entry.status!=='applied'||entry.generation!==command.generation)fail('De Windows-adapter heeft de opdracht nog niet toegepast.','deck_pending');
  return {system:entry.type==='camera.take'?'Windows + uitzendbrug':'Windows-adapter',id:entry.id,status:'applied',at:now};
 }
 if(name.startsWith('media.')){
  const cue=game.vlampieV5Media?.queue?.find(c=>c.cueId===command.payload.cueId),state=name==='media.prepare'?cue?.preparation?.status:cue?.observed?.state;
  const expected={'media.prepare':'ready','media.take':'playing','media.pause':'paused','media.abort':'paused'}[name];
  const current=output?.output,validOutput=current&&current.until>now&&current.generation===command.generation;
  const preparationMatches=cue?.preparation?.outputId===current?.id&&cue?.preparation?.generation===command.generation;
  const observedMatches=cue?.confirmed===true&&cue.observed?.source==='programme-output-media-event'&&cue.observed.outputId===current?.id&&cue.observed.generation===command.generation&&cue.observed.at>=command.at;
  if(!validOutput||!preparationMatches||state!==expected||name!=='media.prepare'&&!observedMatches||name==='media.take'&&(cue?.preparation?.id!==command.payload.preparationId||cue.status!=='playing'))fail('Het uitzendvenster heeft de media nog niet bevestigd.','deck_pending');
  return {system:'uitzendvenster',id:cue.playbackId||cue.preparation?.id||command.id,status:state,at:now};
 }
 if(name==='moment'&&!bingoReceipt('moments'))fail('Het showmoment is nog niet op de spelserver opgeslagen.','deck_pending');
 return {system:'spelserver',id:command.id,status:'applied',at:now};
}
