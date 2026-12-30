import {BingoStore} from './bingo-store.js';
import {ordinaryPreShowMedia,preShowIntroCueId} from './preshow-media-scope.js';
import {confirmPreShowIntro} from './preshow.js';
import {platformIdentity} from './player-identity.js';
import {vlampieV5Configuration,assertVlampieV5Show} from './vlampie-v5-policy.js';
import {isVlampieV5Fixture,assertVlampieV5FixtureAccess} from './vlampie-v5-fixture.js';
import {vlampieV22Profile} from './vlampie-v5-minigames.js';
import {settleProgramMedia,acknowledgeProgramMedia,projectProgramMedia,prepareProgramMedia,controlProgramMedia} from './vlampie-v5-program-media.js';
import {assertV5PresenterMedia} from './vlampie-v5-presenter.js';
import {vlampieV5MediaHold} from './vlampie-v5-media-state.js';
import {activeV5Announcement} from './vlampie-v5-community-model.js';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const fail=(message,status=409,code='media_program')=>{throw Object.assign(Error(message),{status,code});};
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
async function bodyOf(request){
 const reader=request.body?.getReader();if(!reader)fail('De mediaterugmelding is leeg.',400,'body_invalid');const chunks=[];let size=0,timer;
 const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{void reader.cancel().catch(()=>{});reject(Object.assign(Error('De mediaterugmelding duurde te lang.'),{status:408,code:'body_timeout'}));},10000);});
 try{for(;;){const part=await Promise.race([reader.read(),timeout]);if(part.done)break;size+=part.value.length;if(size>12000){void reader.cancel().catch(()=>{});fail('De mediaterugmelding is te groot.',413,'body_size');}chunks.push(part.value);}}finally{clearTimeout(timer);reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{fail('De mediaterugmelding is ongeldig.',400,'body_invalid');}if(!body||typeof body!=='object'||Array.isArray(body))fail('De mediaterugmelding is ongeldig.',400,'body_invalid');return body;
}
export function assertProgramMediaGame(env,game,owner){if(ordinaryPreShowMedia(game,owner))return;assertVlampieV5Show(env,game,owner);assertVlampieV5FixtureAccess(env,game,{user:owner,admin:true});if(!isVlampieV5Fixture(game)||vlampieV22Profile(game)!=='duindorp-v22')fail('Deze besloten mediaproef is niet beschikbaar.',404,'vlampie_v5_unavailable');}
export async function requireProgramMediaOutput(env,game,body,now=Date.now()){
 assertProgramMediaGame(env,game,game.ownerId);
 if(!UUID.test(body.outputId||'')||!Number.isSafeInteger(body.generation)||body.generation<1)fail('De mediabrug mist haar huidige uitvoerbinding.',400,'media_program_binding');
 const row=await env.DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(game.ownerId).first(),state=row?JSON.parse(row.document):null,p=state?.producer,o=state?.output,access=env.OBS_ACCESS;
 if(!p||!o||p.gameId!==game.id||p.until<=now||p.generation!==body.generation||o.id!==body.outputId||o.until<=now||o.generation!==p.generation||!o.seq||!o.audioReady||!state.routing||state.snapshot?.gameId!==game.id||access&&(access.ownerId!==game.ownerId||access.gameId!==game.id||access.expiresAt<=now||o.obsAccessId!==access.id))fail('Gebruik het huidige, geactiveerde uitzendvenster van deze show.',409,'media_program_output');
 const voiceActive=!!state.voice&&state.voice.phase==='play'&&!(o.voiceAck?.id===state.voice.id&&['ended','stopped','error'].includes(o.voiceAck.status));
 return {id:o.id,generation:p.generation,producerId:p.id,producerInstanceId:p.instanceId,ownerId:game.ownerId,revision:row.revision,voiceActive};
}
export async function settleApprovedProgramMedia(game,output,now=Date.now()){
 for(const cue of game.vlampieV5Media?.queue||[])if(cue.target==='program'&&cue.presenterBinding&&!['aborted','skipped','ended'].includes(cue.status)){
  try{await assertV5PresenterMedia(game,cue);}catch(error){
   if(error.code!=='presenter_unapproved')throw error;
   if(cue.preparation)cue.preparation.status='stale';
   if(cue.schedule?.armed){cue.schedule.armed=false;cue.schedule.reason='approval-changed';cue.schedule.disarmedAt=now;}
   if(cue.autoIntent?.armed)Object.assign(cue.autoIntent,{armed:false,reason:'approval-changed',disarmedAt:now});
   if(cue.status==='playing'||cue.requestedStatus==='playing')Object.assign(cue,{status:'paused',requestedStatus:'paused',confirmed:false,holdReason:'approval-changed',updatedAt:now});
  }
 }
 settleProgramMedia(game,output,now);
 if(vlampieV5MediaHold(game))return;
 for(const cue of game.vlampieV5Media?.queue||[])if(cue.target==='program'&&cue.autoIntent?.armed){
  const intent=cue.autoIntent,scene=game.plan.blocks[game.state.blockIndex];
  if(intent.version!==1||!cue.presenterBinding||intent.epoch!==game.state.epoch||intent.sceneId!==scene?.id||intent.generation!==output.generation||intent.clientId!==output.producerId||intent.instanceId!==output.producerInstanceId||game.v5Presenter?.mode!=='auto'){
   Object.assign(intent,{armed:false,reason:'show-context-changed',disarmedAt:now});continue;
  }
  if(game.status!=='running'||game.state.pending||output.voiceActive||game.vlampieV5Media.queue.some(other=>other.target==='program'&&(other.status==='playing'||other.requestedStatus==='playing')))continue;
  if(intent.stage==='queued'){prepareProgramMedia(game,{cueId:cue.cueId},output,now);intent.stage='preparing';break;}
  if(intent.stage==='preparing'&&cue.preparation?.status==='ready'){controlProgramMedia(game,{action:'take',cueId:cue.cueId,preparationId:cue.preparation.id},output,now);break;}
  if(intent.stage!=='preparing'||['failed','stale'].includes(cue.preparation?.status))Object.assign(intent,{armed:false,reason:'preparation-not-ready',disarmedAt:now});
  else break;
 }
}
export async function handleVlampieV5ProgramMedia(request,env={}){
 try{
  const url=new URL(request.url),access=env.OBS_ACCESS,identity=access?{user:access.ownerId,admin:false}:platformIdentity(request,env),config=vlampieV5Configuration(env,url.searchParams.get('game')),gameId=url.searchParams.get('game'),origin=request.headers.get('origin');
  if(!identity.user)fail('Log in bij deze show.',401,'sign_in');if(!identity.admin&&!access)fail('Alleen de bestaande uitvoer of regie kan deze mediabrug gebruiken.',403,'owner_only');
  if(access&&access.gameId!==gameId)fail('Deze mediaproef is niet beschikbaar.',404,'vlampie_v5_unavailable');
  if(request.method!=='POST')fail('Gebruik de gebonden uitvoerpoll.',405,'method');if(request.headers.get('sec-fetch-site')==='cross-site'||origin!==url.origin||request.headers.get('x-vlampie-v5')!=='1')fail('Open de mediabrug vanuit deze show.',403,'origin');
  const body=await bodyOf(request);
  if(!['program-poll','program-ack'].includes(body.action)||!UUID.test(body.requestId||''))fail('Deze uitvoer kan uitsluitend poll of afspeelbewijs versturen.',400,'media_program_action');
  const store=new BingoStore(env.DB),authorize=async game=>{assertProgramMediaGame(env,game,identity.user);if(ordinaryPreShowMedia(game,identity.user)?game.origin!==url.origin:!config||identity.user!==config.ownerId||gameId!==config.gameId||url.origin!==config.environment)fail('Deze mediaproef is niet beschikbaar.',404,'vlampie_v5_unavailable');await requireProgramMediaOutput(env,game,body);},outputGuard=async game=>{const output=await requireProgramMediaOutput(env,game,body);return {ownerId:output.ownerId,revision:output.revision};};
  if(body.action==='program-poll'){
   const row=await store.game(gameId);if(!row)fail('Deze show bestaat niet.',404,'game_missing');await authorize(row.data);const output=await requireProgramMediaOutput(env,row.data,body),next=structuredClone(row.data);await settleApprovedProgramMedia(next,output);
   // The clock is projected from the last real transition. Stable polling must
   // not invalidate every family feed or consume operation receipts.
   if(JSON.stringify(next.vlampieV5Media)===JSON.stringify(row.data.vlampieV5Media))return Response.json({...projectProgramMedia(row.data,output),revision:row.revision,announcement:activeV5Announcement(row.data,'program'),result:null},{headers});
  }
  const result=await store.mutate(gameId,{requestId:body.requestId,binding:JSON.stringify({media:'program',...body}),lockedOutputState:true,authorize,outputGuard},async(game,_family,now)=>{const output=await requireProgramMediaOutput(env,game,body,now);await settleApprovedProgramMedia(game,output,now);if(body.action==='program-ack'){if(body.preparationId||body.observed?.state==='playing')await assertV5PresenterMedia(game,game.vlampieV5Media?.queue?.find(cue=>cue.cueId===body.cueId));const receipt=acknowledgeProgramMedia(game,body,output,now);
    if(body.cueId===preShowIntroCueId(game)&&!body.preparationId)confirmPreShowIntro(game,{intentId:game.showMoments.preShow.intro?.intentId,cueId:body.cueId,playbackId:body.playbackId,outputId:output.id,generation:output.generation,state:body.observed?.state},now);
    return receipt;}return null;});
  const output=await requireProgramMediaOutput(env,result.game,body);return Response.json({...projectProgramMedia(result.game,output),revision:result.game.revision,announcement:activeV5Announcement(result.game,'program'),result:result.result},{headers});
 }catch(error){return Response.json({error:{code:error.code||'media_program_unavailable',message:error.status?error.message:'Het programmamoment is niet bevestigd. De eigen mediablokkade blijft bewaard.'}},{status:Number(error.status)||503,headers});}
}
