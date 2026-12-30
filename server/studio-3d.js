import {completeV51NativeResult} from './vlampie-v51-result.js';
import {isNativePresentationBroadcast} from './native-presentation-policy.js';
import {receiveV51Preview,readV51Preview} from './vlampie-v51-preview.js';
import {platformIdentity} from './player-identity.js';
import {brandId} from './show-brands.js';
import {isVlampieV5Show,isVlampieV5BroadcastShow,vlampieV5Configuration,VLAMPIE_V5_PROFILE} from './vlampie-v5-policy.js';
import {prepareVlampieV5Result,recoverV51NativePresentation,fallbackVlampieV5Presentation,privateVlampieV5Presentation,acknowledgeVlampieV5Presentation} from './vlampie-v5-results.js';
import {initialStudioShow,studioShow,studioEnvironment,studioOnline,studioProblem,studioHash,studioLog,studioGrant,studioTokenBinding,verifyStudioGrant,validateStudioCapabilities,validateStudioCommand,studioStatus,studio3dProjection,studioVersion,studioCameraMove,settleStudioCameraMove,VLAMPIE_GRAND_MOVES,validateStudioOutputProof,validStudioUuid} from './studio-3d-model.js';

const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const cleanError=error=>json({error:{code:error.code||'studio_unavailable',message:error.status?error.message:'De 3D-studio kon deze stap niet bevestigen. De spelstand blijft behouden.'}},error.status||503);
const emptyOutput=()=>({producer:null,output:null,snapshot:null,seq:0,events:[],voice:null,mixer:{voice:100,music:25,effects:50},routing:false});
async function readGame(env,id,owner){
 if(!validStudioUuid(id))throw studioProblem('Kies een geldige show.',400,'game_id');
 const row=await env.DB.prepare('SELECT owner_id,revision,document FROM bingo_games WHERE id = ?').bind(id).first();
 if(!row||row.owner_id!==owner)throw studioProblem('Deze show is niet beschikbaar voor deze regie.',403,'game_forbidden');
 const game=JSON.parse(row.document);game.revision=row.revision;
 if(brandId(game)!=='milo'){
  if(!isVlampieV5Show(env,game,owner))throw studioProblem('Deze studio is niet beschikbaar voor deze show.',403,'brand_forbidden');
  game.studioProfile=VLAMPIE_V5_PROFILE;
  // Derived only from the protected staging binding, never a stored plan flag.
  game.privateBroadcast=isVlampieV5BroadcastShow(env,game);if(game.privateBroadcast)game.privateBroadcastExpiresAt=vlampieV5Configuration(env,game.id).expiresAt;
 }
 return {row,game};
}
function sameOrigin(request,write){
 const url=new URL(request.url),origin=request.headers.get('origin');
 if(request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==url.origin||write&&(origin!==url.origin||request.headers.get('x-milo-studio-3d')!=='1'))throw studioProblem('Open deze bediening vanuit het showdossier.',403,'origin');
}
async function readBody(request){
 const advertised=request.headers.get('content-length');if(advertised&&/^\d+$/.test(advertised)&&Number(advertised)>40000)throw studioProblem('De studio-aanvraag is te groot.',413,'body_size');
 const reader=request.body?.getReader(),chunks=[];let size=0,timer,abort;
 if(reader){
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{void reader.cancel().catch(()=>{});reject(studioProblem('De studio-aanvraag duurde te lang.',408,'body_timeout'));},10000);});
  const cancelled=new Promise((_,reject)=>{abort=()=>{void reader.cancel().catch(()=>{});reject(studioProblem('De studio-aanvraag is geannuleerd.',408,'cancelled'));};request.signal.addEventListener('abort',abort,{once:true});if(request.signal.aborted)abort();});
  try{for(;;){const item=await Promise.race([reader.read(),deadline,cancelled]);if(item.done)break;size+=item.value.length;if(size>40000){void reader.cancel().catch(()=>{});throw studioProblem('De studio-aanvraag is te groot.',413,'body_size');}chunks.push(item.value);}}
  finally{clearTimeout(timer);request.signal.removeEventListener('abort',abort);reader.releaseLock();}
 }
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 let body;try{body=JSON.parse(new TextDecoder().decode(bytes)||'{}');}catch{throw studioProblem('De studio-aanvraag is ongeldig.',400,'body_invalid');}
 if(!body||typeof body!=='object'||Array.isArray(body))throw studioProblem('De studio-aanvraag is ongeldig.',400,'body_invalid');return body;
}
function requireProducer(body,state,game,now){
 const p=state.producer;
 if(!p||p.id!==body.clientId||p.instanceId!==body.instanceId||p.gameId!==game.id||p.generation!==body.generation||p.until<=now)throw studioProblem('Dit venster kijkt mee. Neem eerst bewust de bestaande regie over.',409,'producer_required');
 if(game.status==='running'&&(game.state.control?.id!==body.clientId||game.state.control.until<=now))throw studioProblem('Dit venster heeft de spelregie niet. Neem eerst bewust de regie over.',409,'control_required');
 if(game.cancelledAt||game.status==='finished')throw studioProblem('Deze show is beëindigd. De opgeslagen stand blijft beschikbaar.',409,'show_finished');
}
function ensureShow(state,id){
 state.studio3d??={version:1,shows:{}};state.studio3d.shows??={};
 if(!state.studio3d.shows[id]){
  if(Object.keys(state.studio3d.shows).length>=100)throw studioProblem('De studio-opslag is vol. Neem contact op met de beheerder.',409,'studio_capacity');
  state.studio3d.shows[id]=initialStudioShow();
 }
 return state.studio3d.shows[id];
}
async function writeState(env,owner,row,state,gameRow,gameId){
 const update=env.DB.prepare('UPDATE studio_outputs SET revision = ?,document = ? WHERE owner_id = ? AND revision = ? AND EXISTS (SELECT 1 FROM bingo_games WHERE id = ? AND owner_id = ? AND revision = ?) RETURNING revision').bind(row.revision+1,JSON.stringify(state),owner,row.revision,gameId,owner,gameRow.revision);
 const result=await env.DB.batch([env.DB.prepare('UPDATE bingo_games SET revision = revision WHERE id = ? AND owner_id = ? AND revision = ? RETURNING revision').bind(gameId,owner,gameRow.revision),update]);
 return !!(result[0]?.results?.length&&result[1]?.results?.length);
}
// Only this game/output presentation path opts into locked-state admission.
// Both rows are locked before fresh reads, authority checks or receipt replay.
async function studioWriteAttempt(env,gameId,operation){
 if(env.DB.kind==='postgres'&&typeof env.DB.withGameOutputGuard==='function')return env.DB.withGameOutputGuard(gameId,operation,{lockedState:true});
 return operation();
}
function expireCommands(show,now){
 for(const command of show.commands||[]){
  if(['applied','failed'].includes(command.status)||command.expiresAt>now)continue;
  command.status='failed';command.error='De studio bevestigde deze opdracht niet binnen de geldigheidsduur.';studioLog(show,'connection',command.type,'failed',command.error,now);
 }
 const transition=show.programme.transition;
 if(transition&&!['confirmed','failed'].includes(transition.status)&&transition.expiresAt<=now){transition.status='failed';transition.error='De overgang is niet op tijd bevestigd. De vorige uitzendbron blijft gekozen.';}
}
function command(show,game,state,type,payload,now,{role='engine',transitionId=null,cueId=null}={}){
 // Grand camera routes can last 24 seconds and a guest route 40 seconds.
 // Their native completion, rather than mere receipt, must fit the ACK lease.
 const lifetimeMs=['camera.move','actor.action'].includes(type)?50000:20000;
 const entry={id:crypto.randomUUID(),sequence:(show.commandSequence||0)+1,type,payload,role,gameId:game.id,generation:state.producer.generation,version:studioVersion(game,show),createdAt:now,expiresAt:now+lifetimeMs,epoch:game.state.epoch||'',roundIndex:game.state.roundIndex,status:'queued',...(transitionId?{transitionId}:{}),...(cueId?{cueId}:{})};show.commandSequence=entry.sequence;
 show.commands=[...(show.commands||[]).filter(entry=>entry.expiresAt>now-120000),entry].slice(-100);studioLog(show,type.startsWith('camera')||type==='source.take'?'camera':'show',type,'queued','',now);return entry;
}
function stopPendingPresentation(show,now){
 for(const entry of show.commands||[]){
  if(entry.role!=='engine'||['applied','failed'].includes(entry.status))continue;
  entry.status='failed';entry.error='Afgebroken door de bewuste stopactie van de regie.';studioLog(show,'show',entry.type,'failed',entry.error,now);
  if(entry.transitionId&&show.programme.transition?.id===entry.transitionId){
   const transition=show.programme.transition;transition.status='failed';transition.nativeStatus='failed';transition.error=entry.error;
   for(const related of show.commands)if(related.transitionId===entry.transitionId&&!['applied','failed'].includes(related.status)){related.status='failed';related.error=entry.error;}
  }
 }
}
function requireEngine(show,now,generation){if(!studioOnline(show.engine,now)||show.grants?.engine?.generation!==generation||show.grants.engine.expiresAt<=now||!show.engine.capabilities)throw studioProblem('Unreal is niet verbonden. Blijf in 2D of koppel de studio opnieuw.',409,'engine_offline');}
function takeSource(show,game,state,body,now,{cueId=null}={}){
 if(game.studioProfile===VLAMPIE_V5_PROFILE&&body.source!=='2d'&&game.privateBroadcast!==true)throw studioProblem('De besloten V5-proef houdt de bestaande 2D-uitgang op programma. Unreal kijkt alleen mee.',409,'vlampie_v5_programme_2d');
 if(!['2d','3d'].includes(body.source)||!['cut','blend'].includes(body.transition)||!Number.isInteger(body.durationMs)||body.durationMs<0||body.durationMs>5000)throw studioProblem('Kies een geldige uitzendbron en overgang.',400,'source_payload');
 if(!studioOnline(show.compositor,now)||show.grants?.compositor?.generation!==state.producer.generation||show.grants.compositor.expiresAt<=now)throw studioProblem('De OBS-bronbediening is niet verbonden. De huidige uitzendbron blijft actief.',409,'compositor_offline');
 if(show.programme.transition&&!['confirmed','failed'].includes(show.programme.transition.status)&&show.programme.transition.expiresAt>now)throw studioProblem('Wacht tot de vorige bronwissel is bevestigd of mislukt.',409,'transition_busy');
 let camera=null,framing=null;if(body.source==='3d'){requireEngine(show,now,state.producer.generation);camera=body.camera||show.preview.camera||show.nativeCamera;framing=body.framing??(camera===show.preview.camera?show.preview.framing:null);validateStudioCommand('camera.take',{camera,transition:body.transition,durationMs:body.durationMs,...(framing?{framing}:{})},show.engine.capabilities);}
 const id=crypto.randomUUID();show.programme.transition={id,targetSource:body.source,camera,status:body.source==='3d'?'applying':'waiting-output',nativeStatus:body.source==='3d'?'pending':'not-required',outputStatus:'pending',createdAt:now,expiresAt:now+20000,error:null};
 if(body.source==='3d')command(show,game,state,'camera.take',{camera,transition:body.transition,durationMs:body.durationMs,...(framing?{framing}:{})},now,{transitionId:id,cueId});
 command(show,game,state,'source.take',{source:body.source,camera,transition:body.transition,durationMs:body.durationMs},now,{role:'compositor',transitionId:id,cueId});
 return {transitionId:id};
}
function expireCueCommands(show,game,now,recovering){
 const key=String(game.plan?.blocks?.[game.state.blockIndex]?.id||'');
 for(const entry of show.commands||[]){
  if(!entry.cueId||['applied','failed'].includes(entry.status)||entry.cueId===key&&!recovering)continue;
  entry.status='failed';entry.error=recovering?'Studio herverbonden: oude showcues worden niet opnieuw afgespeeld.':'Het draaiboek is verdergegaan; deze oude studio-opdracht is vervallen.';studioLog(show,'show',entry.type,'failed',entry.error,now);
  if(entry.transitionId&&show.programme.transition?.id===entry.transitionId){show.programme.transition.status='failed';show.programme.transition.error=entry.error;}
 }
}
function automaticCueCommands(show,game,state,now,{recovering=false}={}){
 if(!show.enabled||game.cancelledAt||game.status==='finished'||!studioOnline(show.engine,now)||!show.engine.capabilities)return;
 const block=game.plan?.blocks?.[game.state.blockIndex],key=block?String(block.id):null;
 // A first connection restores the current pose. Only subsequent official
 // cue entries can trigger a momentary action, never an old snapshot.
 if(recovering||!Object.hasOwn(show,'lastCueKey')){show.lastCueKey=key;return;}
 if(show.lastCueKey===key)return;show.lastCueKey=key;
 const cue=block?.studio3d;if(!cue)return;
 show.revision++;const actor=show.engine.capabilities.actors.find(entry=>entry.id===(game.studioProfile===VLAMPIE_V5_PROFILE?'vlampie':'milo'))?.id||null;
 const configured=[];
 if(cue.camera)configured.push(['camera.take',{camera:cue.camera,transition:cue.transition||'cut',durationMs:cue.transitionMs||0}]);
 if(cue.light)configured.push(['light.preset',{preset:cue.light}]);
 if(cue.action)configured.push(['actor.action',{actor,action:cue.action}]);
 if(cue.expression)configured.push(['actor.expression',{actor,expression:cue.expression}]);
 if(cue.effect)configured.push(['effect.play',{effect:cue.effect}]);
 for(const [type,payload] of configured){try{const valid=validateStudioCommand(type,payload,show.engine.capabilities);if(type==='camera.take'&&show.programme.source==='3d')takeSource(show,game,state,{source:'3d',...valid},now,{cueId:key});else command(show,game,state,type,valid,now,{cueId:key});}catch(error){studioLog(show,'show','cue:'+block.id+':'+type,'failed',error.message,now);}}
}
export async function handleStudio3D(request,env={}){
 try{
  const {user,admin}=platformIdentity(request,env);if(!user||!admin)throw studioProblem('Alleen de bevoegde regie kan deze werkruimte openen.',403,'owner_only');
  sameOrigin(request,request.method==='POST');if(!env.DB?.prepare)throw studioProblem('De studio-opslag is niet beschikbaar.',503,'storage');
  const environment=studioEnvironment(env),url=new URL(request.url),gameId=url.searchParams.get('game');
  const {game}=await readGame(env,gameId,user);let row=await env.DB.prepare('SELECT * FROM studio_outputs WHERE owner_id = ?').bind(user).first(),state=row?JSON.parse(row.document):emptyOutput();
  if(request.method==='GET'){if(url.searchParams.get('preview')==='1'){const show=studioShow(state,gameId),grant=show.grants?.engine;return json(readV51Preview({env,game,state,show,grant}));}return json(studioStatus(game,state,studioShow(state,gameId),environment));}
  if(request.method!=='POST')throw studioProblem('Deze studiostap wordt niet ondersteund.',405,'method');
  const body=await readBody(request);if(!validStudioUuid(body.requestId))throw studioProblem('Bevestig de studiostap opnieuw.',400,'request_id');
  const requestBinding=studioHash(JSON.stringify(Object.fromEntries(Object.entries(body).sort(([a],[b])=>a.localeCompare(b)))));
  await env.DB.prepare('INSERT INTO studio_outputs (owner_id,revision,document) VALUES (?,0,?) ON CONFLICT(owner_id) DO NOTHING').bind(user,JSON.stringify(emptyOutput())).run();
  const executeAttempt=async()=>{
   const {row:gameRow,game}=await readGame(env,gameId,user);row=await env.DB.prepare('SELECT * FROM studio_outputs WHERE owner_id = ?').bind(user).first();state=JSON.parse(row.document);const now=Date.now();requireProducer(body,state,game,now);
   const show=ensureShow(state,gameId),receipt=(show.receipts||[]).find(entry=>entry.id===body.requestId);
   if(receipt){if(receipt.binding!==requestBinding)throw studioProblem('Deze opdracht is al met andere invoer gebruikt.',409,'request_conflict');return json({state:studioStatus(game,state,show,environment,now),result:receipt.result,replayed:true});}
   expireCommands(show,now);settleStudioCameraMove(show,game,now);let result={};show.revision++;
   if(body.action==='configure'){
    if(typeof body.enabled!=='boolean')throw studioProblem('Kies of 3D voor deze show aanstaat.',400,'configuration');
    if(!body.enabled&&show.programme.transition&&!['confirmed','failed'].includes(show.programme.transition.status))throw studioProblem('Wacht tot de bronwissel is bevestigd of mislukt voordat je 3D uitzet.',409,'transition_busy');
    if(!body.enabled&&show.programme.source!=='2d')throw studioProblem('Schakel eerst bevestigd terug naar 2D voordat je 3D uitzet.',409,'source_active');
    show.enabled=body.enabled;if(!body.enabled){show.grants={};show.engine=null;show.compositor=null;}studioLog(show,'connection','configure',body.enabled?'enabled':'disabled','',now);
   }else{
    if(!show.enabled)throw studioProblem('Zet 3D eerst bewust aan voor deze show.',409,'studio_disabled');
    if(body.action==='pair'){
     const created=studioGrant(user,gameId,state.producer.generation,body.role,environment,now);if(game.privateBroadcast)created.grant.expiresAt=Math.min(created.grant.expiresAt,game.privateBroadcastExpiresAt);show.grants[body.role]=created.grant;show[body.role]=null;result={token:created.token,expiresAt:created.grant.expiresAt,role:body.role};studioLog(show,'connection','pair',body.role,'',now);
    }else if(body.action==='revoke'){
     if(!['engine','compositor'].includes(body.role))throw studioProblem('Kies een geldige koppeling.',400,'grant_role');
     if(Object.hasOwn(body,'expectedGrantId')&&(!validStudioUuid(body.expectedGrantId)||show.grants?.[body.role]?.id!==body.expectedGrantId))throw studioProblem('De studiokoppeling is intussen gewijzigd. De nieuwe koppeling blijft behouden.',409,'grant_changed');
     delete show.grants[body.role];show[body.role]=null;studioLog(show,'connection','revoke',body.role,'',now);
    }else if(body.action==='prepare-result'){
     if(game.studioProfile!==VLAMPIE_V5_PROFILE)throw studioProblem('Deze uitslagvoorbereiding hoort bij de besloten Vlampie-proef.',403,'studio_profile');
     const prep=prepareVlampieV5Result(game,show,body.resultId,now);result={presentationId:prep.id,resultId:prep.resultId};studioLog(show,'show','result.prepare','prepared','',now);
    }else if(body.action==='recover-native-result'){
     const prep=recoverV51NativePresentation(game,show,body,{env,operator:user,generation:state.producer.generation},now);result={presentationId:prep.id,resultId:prep.resultId,recovered:true,...(prep.id!==body.presentationId?{previousPresentationId:body.presentationId}:{})};studioLog(show,'show','result.recover-native','prepared',body.reason,now);
    }else if(body.action==='fallback-result'){
     if(game.studioProfile!==VLAMPIE_V5_PROFILE)throw studioProblem('Deze uitslagvoorbereiding hoort bij de besloten Vlampie-proef.',403,'studio_profile');
     const prep=fallbackVlampieV5Presentation(game,show,body.resultId,body.presentationId);result={presentationId:prep.id,resultId:prep.resultId};studioLog(show,'show','result.fallback','prepared','',now);
    }else if(body.action==='source-take')result=takeSource(show,game,state,body,now);
    else if(body.action==='command'){
     requireEngine(show,now,state.producer.generation);let payload=validateStudioCommand(body.type,body.payload,show.engine.capabilities);
     if(body.type.startsWith('camera.move.')){
      if(game.studioProfile!==VLAMPIE_V5_PROFILE)throw studioProblem('Deze Grand-bediening hoort bij Duindorp V22.',403,'studio_profile');
      if(body.type==='camera.move.take'){const prepared=show.preview.move;if(!prepared||prepared.id!==payload.moveId)throw studioProblem('De voorbereide beweging is intussen gewijzigd. Bereid het shot opnieuw voor.',409,'move_changed');payload={...payload,move:prepared.move,durationMs:prepared.durationMs};}
      else if(body.type!=='camera.move.prepare'&&show.cameraMove?.id!==payload.moveId)throw studioProblem('Deze bediening hoort bij een eerdere beweging.',409,'move_changed');
      if(['camera.move.take','camera.move.resume'].includes(body.type)){const s=game.state;if(s.paused||s.drawHold||s.callId||s.window?.status==='open'||s.resultId||s.phase==='result'||s.phase==='minigame')throw studioProblem('De Grand-beweging wacht tot de bestaande showblokkade is opgeheven.',409,'move_held');}
      if(body.type==='camera.move.resume'&&show.cameraMove.status!=='paused')throw studioProblem('Alleen de gepauzeerde beweging kan bewust hervatten.',409,'move_state');
      if(body.type==='camera.move.take'&&show.cameraMove?.id===payload.moveId)throw studioProblem('Deze beweging is al genomen. Hervat of bereid een nieuwe beweging voor.',409,'move_started');
     }
     // Stopping cannot wait behind a forty-second accepted entrance. The next
     // engine packet carries this newer stop; native freezes older motions.
     if(body.type==='actor.stop')stopPendingPresentation(show,now);
     if(body.type==='camera.take'&&show.programme.source==='3d')result=takeSource(show,game,state,{source:'3d',...payload},now);
     else{const queued=command(show,game,state,body.type,payload,now);result={commandId:queued.id};}
    }else throw studioProblem('Deze studiostap bestaat niet.',400,'action');
   }
   // Pairing secrets are shown once and never stored as operation receipts.
   const savedResult=body.action==='pair'?{expiresAt:result.expiresAt,role:result.role,oneTime:true}:result;
   show.receipts=[...(show.receipts||[]),{id:body.requestId,binding:requestBinding,result:savedResult}].slice(-150);
   if(await writeState(env,user,row,state,gameRow,gameId))return json({state:studioStatus(game,state,show,environment,now),result,...(body.action==='pair'?result:{})});
   return null;
  };
  for(let attempt=0;attempt<8;attempt++){
   try{const response=await studioWriteAttempt(env,gameId,executeAttempt);if(response)return response;}
   catch(error){if(!['40001','40P01'].includes(error?.code))throw error;}
  }
  throw studioProblem('De studio wordt tegelijk bijgewerkt. Probeer opnieuw.',409,'conflict');
 }catch(error){return cleanError(error);}
}
function validVersion(value){return value&&Number.isSafeInteger(value.game)&&value.game>=1&&Number.isSafeInteger(value.studio)&&value.studio>=0&&Object.keys(value).every(key=>['game','studio'].includes(key));}
function confirmCommand(show,game,state,body,grant,now){
 const entry=show.commands.find(value=>value.id===body.commandId);
 if(!entry||entry.role!==grant.role||entry.gameId!==game.id||entry.generation!==grant.generation)throw studioProblem('Deze bevestiging hoort niet bij deze studio-opdracht.',409,'ack_binding');
 if(entry.epoch!==(game.state.epoch||'')||entry.roundIndex!==game.state.roundIndex)throw studioProblem('De spelronde is veranderd. Deze oude studio-opdracht is niet toegepast.',409,'command_epoch');
 if(entry.sequence<(show[grant.role]?.lastAppliedCommandSequence||0))throw studioProblem('Een nieuwere studio-opdracht is al toegepast.',409,'command_order');
 if(entry.expiresAt<=now)throw studioProblem('Deze opdracht is verlopen. Herhaal een bewuste nieuwe actie.',409,'command_expired');
 if(!['accepted','applied','failed'].includes(body.status))throw studioProblem('De opdrachtstatus is ongeldig.',400,'ack_status');
 if(grant.role==='compositor'){
  if(!validStudioUuid(body.claimId))throw studioProblem('De OBS-opdracht heeft geen geldige procesreservering.',400,'command_claim');
  if(entry.claimId&&entry.claimId!==body.claimId)throw studioProblem('Een ander OBS-proces heeft deze overgang al gereserveerd.',409,'command_claimed');
  if(body.status==='accepted')entry.claimId=body.claimId;
  else if(!entry.claimId)throw studioProblem('Reserveer de OBS-overgang voordat de uitvoer wordt gewijzigd.',409,'command_unclaimed');
 }
 if(body.appliedVersion&&(!validVersion(body.appliedVersion)||body.appliedVersion.game<entry.version.game||body.appliedVersion.studio<entry.version.studio||body.appliedVersion.game>(game.revision||1)||body.appliedVersion.studio>show.revision))throw studioProblem('De toegepaste studioversie is achterhaald of onbekend.',409,'ack_version');
 if(entry.status==='applied'||entry.status==='failed'){if(entry.status!==body.status)throw studioProblem('Deze opdracht is al definitief afgehandeld.',409,'ack_final');return;}
 const transition=entry.transitionId&&show.programme.transition?.id===entry.transitionId?show.programme.transition:null;
 if(entry.transitionId&&(!transition||transition.status==='failed'||transition.expiresAt<=now))throw studioProblem('Deze overgang is niet meer actief.',409,'transition_stale');
 if(grant.role==='compositor'){
  if(entry.type!=='source.take'||!transition||!['applied','not-required'].includes(transition.nativeStatus))throw studioProblem('Het studioshot is nog niet door Unreal bevestigd.',409,'native_pending');
  if(body.status==='applied'){
   const proof=body.proof;
   validateStudioOutputProof(proof,{privateBroadcast:game.privateBroadcast===true,source:entry.payload.source,now});if(proof.kind==='private-whip-rehearsal'&&proof.receivedAt<entry.createdAt)throw studioProblem('De ontvanger zag dit beeld vóór de huidige bronwissel. Wacht op een nieuw ontvangen frame.',409,'output_proof');
   // Native application and actual compositor observation remain distinct.
   // Only the scoped compositor can commit the new programme source.
   show.compositor.outputProof={...structuredClone(proof),at:now};
   show.programme.source=entry.payload.source;show.programme.camera=entry.payload.camera;show.programme.confirmedAt=now;transition.status='confirmed';transition.outputStatus='applied';transition.outputProof={kind:proof.kind,scene:proof.scene,at:now};
  }else if(body.status==='failed'){transition.status='failed';transition.outputStatus='failed';transition.error='OBS heeft de bronwissel niet bevestigd. Controleer het laatst zichtbare programmabeeld.';}else{transition.outputStatus='accepted';}
 }else if(body.status==='applied'){
  if(!validVersion(body.appliedVersion))throw studioProblem('Unreal moet de werkelijk toegepaste versie bevestigen.',400,'ack_version');
  show.presentation??=initialStudioShow().presentation;
  const presentation=show.presentation;
  if(entry.type==='light.preset'){presentation.light.preset=entry.payload.preset;presentation.light.overrideCueId=game.plan?.blocks?.[game.state.blockIndex]?.id||null;}
  if(entry.type==='light.intensity')presentation.light.intensity=entry.payload.value;
  if(entry.type==='light.mode'){presentation.light.mode=entry.payload.mode;if(entry.payload.mode==='auto')presentation.light.overrideCueId=null;}
  if(entry.type==='guest.door')presentation.door=entry.payload.state;
  if(entry.type==='decor.visibility')presentation.decor[entry.payload.target]=entry.payload.visible;
  if(['actor.look','actor.expression','actor.caption'].includes(entry.type)){const actor=Object.hasOwn(presentation.actors,entry.payload.actor)?presentation.actors[entry.payload.actor]:(presentation.actors[entry.payload.actor]={});actor[entry.type.split('.')[1]]=entry.payload.target??entry.payload.expression??entry.payload.text;}
  if(entry.type==='actor.stop')presentation.actors[entry.payload.actor]={};
  if(['camera.prepare','camera.framing'].includes(entry.type))show.preview={camera:entry.payload.camera,...(entry.payload.framing?{framing:structuredClone(entry.payload.framing)}:{})};
  if(entry.type==='camera.reset'){show.preview={camera:'wide'};show.nativeFraming=null;show.nativeCamera='wide';if(show.cameraMove)show.cameraMove={...studioCameraMove(show,now),status:'cancelled'};}
  if(entry.type==='camera.move.prepare')show.preview.move={id:entry.payload.moveId,move:entry.payload.move,positionMs:0,durationMs:VLAMPIE_GRAND_MOVES[entry.payload.move]};
  if(entry.type==='camera.move.take'){show.cameraMove={id:entry.payload.moveId,move:entry.payload.move,status:'running',positionMs:0,durationMs:entry.payload.durationMs,startedAt:now};delete show.preview.move;}
  if(entry.type==='camera.move.pause'&&show.cameraMove?.id===entry.payload.moveId)show.cameraMove={...studioCameraMove(show,now),status:'paused',pauseReason:'operator'};
  if(entry.type==='camera.move.resume'&&show.cameraMove?.id===entry.payload.moveId)show.cameraMove={...studioCameraMove(show,now),status:'running',startedAt:now,pauseReason:null};
  if(entry.type==='camera.move.cancel'&&show.cameraMove?.id===entry.payload.moveId)show.cameraMove={...studioCameraMove(show,now),status:'cancelled'};
  if(body.observed?.camera!==undefined){if(typeof body.observed.camera!=='string'||!show.engine.capabilities.cameras.some(value=>value.id===body.observed.camera))throw studioProblem('De toegepaste camera is niet bekend in deze build.',400,'camera_observation');show.nativeCamera=body.observed.camera;}
  if(entry.type==='camera.take'){show.nativeCamera=entry.payload.camera;show.nativeFraming=entry.payload.framing?structuredClone(entry.payload.framing):null;if(transition){transition.nativeStatus='applied';transition.status='waiting-output';}}
  show.engine.appliedVersion={...body.appliedVersion};
 }else if(body.status==='failed'&&transition){transition.nativeStatus='failed';transition.status='failed';transition.error='Unreal heeft het voorbereide shot niet toegepast. De vorige uitzendbron blijft gekozen.';}
 else if(body.status==='accepted'&&transition){transition.nativeStatus='accepted';transition.status='applying';}
 entry.status=body.status;entry.acknowledgedAt=now;if(body.status==='applied')show[grant.role].lastAppliedCommandSequence=entry.sequence;
 if(body.status==='failed')entry.error=typeof body.error==='string'?body.error.replace(/[\p{Cc}]/gu,' ').slice(0,200):'De studio kon deze opdracht niet toepassen.';
 studioLog(show,entry.type.startsWith('camera')||entry.type==='source.take'?'camera':'show',entry.type,body.status,entry.error,now);
}
// Deliberately usable without an owner cookie. This endpoint accepts only the
// expiring show-bound engine/compositor grant and cannot reach any game write.
export async function handleStudio3DEngine(request,env={}){
 try{
  if(request.method!=='POST')throw studioProblem('Gebruik een beveiligde studio-aanvraag.',405,'method');
  const environment=studioEnvironment(env),origin=request.headers.get('origin');if(origin&&origin!==environment)throw studioProblem('De studiokoppeling hoort bij een andere omgeving.',403,'origin');
  if(new URL(request.url).origin!==environment)throw studioProblem('De studiokoppeling hoort bij een andere omgeving.',403,'environment');
  if(!env.DB?.prepare)throw studioProblem('De studio-opslag is niet beschikbaar.',503,'storage');
  const authorization=request.headers.get('authorization')||'';if(!authorization.startsWith('Bearer '))throw studioProblem('Koppel de studio eerst met deze show.',401,'grant_required');
  const token=authorization.slice(7),binding=studioTokenBinding(token);
  if(new URL(request.url).searchParams.get('preview')==='1'){
   const revalidate=async()=>{const {game}=await readGame(env,binding.g,binding.o),row=await env.DB.prepare('SELECT * FROM studio_outputs WHERE owner_id = ?').bind(binding.o).first();if(!row)throw studioProblem('De studiokoppeling is niet meer beschikbaar.',401,'grant_expired');const state=JSON.parse(row.document),show=studioShow(state,game.id),grant=verifyStudioGrant(token,show,state,environment);return {env,game,state,show,grant};};
   const context=await revalidate();return json(await receiveV51Preview(request,{...context,revalidate}));
  }
  const body=await readBody(request);
  if(!validStudioUuid(body.engineId)||!Number.isSafeInteger(body.sequence)||body.sequence<1||!['poll','heartbeat','ack','presentation','presentation-ack','presentation-complete'].includes(body.action))throw studioProblem('De studio-aanvraag heeft geen geldige identiteit of volgorde.',400,'engine_request');
  if(env.DB.kind==='postgres'&&typeof env.DB.withGameOutputGuard==='function'){
   // The public token locator alone must never admit an unauthenticated row
   // lock. This cheap preflight is repeated authoritatively after admission.
   const row=await env.DB.prepare('SELECT document FROM studio_outputs WHERE owner_id = ?').bind(binding.o).first();
   if(!row)throw studioProblem('De studiokoppeling is niet meer beschikbaar.',401,'grant_expired');
   const state=JSON.parse(row.document);verifyStudioGrant(token,studioShow(state,binding.g),state,environment);
  }
  const executeAttempt=async()=>{
   const {row:gameRow,game}=await readGame(env,binding.g,binding.o),row=await env.DB.prepare('SELECT * FROM studio_outputs WHERE owner_id = ?').bind(binding.o).first();if(!row)throw studioProblem('De studiokoppeling is niet meer beschikbaar.',401,'grant_expired');
   const state=JSON.parse(row.document),show=studioShow(state,game.id),now=Date.now(),grant=verifyStudioGrant(token,show,state,environment,now),peer=show[grant.role],recovering=grant.role==='engine'&&!studioOnline(peer,now);
   // Game-control takeover and output-producer claim are separate guarded CAS
   // operations. Reject the old machine authority during that interval too.
   // An expired lease with the same controller may still restore its snapshot.
   if(game.status==='running'&&game.state.control?.id!==state.producer?.id)throw studioProblem('De spelregie is overgenomen. Verbind de studio opnieuw met de actieve regie.',409,'producer_control_changed');
   if(peer?.id&&peer.id!==body.engineId)throw studioProblem('Een andere machine gebruikt deze koppeling. Maak een nieuwe koppeling.',409,'engine_busy');
   if(body.sequence<=(peer?.lastSequence||0))throw studioProblem('Deze studio-aanvraag is achterhaald.',409,'engine_sequence');
   expireCommands(show,now);settleStudioCameraMove(show,game,now,{recovering});
   expireCueCommands(show,game,now,recovering);
   for(const entry of show.commands||[])if(!['applied','failed'].includes(entry.status)&&(entry.epoch!==(game.state.epoch||'')||entry.roundIndex!==game.state.roundIndex)){entry.status='failed';entry.error='De officiële spelronde is veranderd.';if(entry.transitionId&&entry.transitionId===show.programme.transition?.id){show.programme.transition.status='failed';show.programme.transition.error=entry.error;}}
   show[grant.role]={...(peer||{}),id:body.engineId,lastSeen:now,lastSequence:body.sequence};
   if(body.build!==undefined){if(typeof body.build!=='string'||body.build.length>160||/[\p{Cc}]/u.test(body.build))throw studioProblem('De buildidentiteit is ongeldig.',400,'build');show[grant.role].build=body.build;}
   if(body.capabilities!==undefined){if(grant.role!=='engine')throw studioProblem('Alleen Unreal meldt de studiofuncties.',403,'role');const capabilities=validateStudioCapabilities(body.capabilities,environment);if(game.studioProfile===VLAMPIE_V5_PROFILE&&capabilities.actors.some(actor=>actor.id==='milo'))throw studioProblem('Koppel de Duindorp V22-build met Vlampie aan deze besloten proefshow.',409,'studio_profile');show.engine.capabilities=capabilities;}
   if(body.appliedVersion!==undefined){if(!validVersion(body.appliedVersion)||body.appliedVersion.game>(game.revision||1)||body.appliedVersion.studio>show.revision)throw studioProblem('De toegepaste versie is onbekend.',409,'applied_version');const previous=peer?.appliedVersion;if(previous&&(body.appliedVersion.game<previous.game||body.appliedVersion.studio<previous.studio))throw studioProblem('De toegepaste versie loopt achteruit.',409,'applied_version');show[grant.role].appliedVersion={...body.appliedVersion};}
   if(body.outputProof!==undefined){
    const proof=body.outputProof;if(grant.role!=='compositor')throw studioProblem('Alleen de OBS-koppeling kan uitvoer waarnemen.',403,'role');
    validateStudioOutputProof(proof,{privateBroadcast:game.privateBroadcast===true,now,heartbeat:true});
    show.compositor.outputProof={...structuredClone(proof),at:now};
   }
   if(body.action==='ack')confirmCommand(show,game,state,body,grant,now);
   let privatePresentation=null;
   if(['presentation','presentation-ack','presentation-complete'].includes(body.action)){
    if(game.studioProfile!==VLAMPIE_V5_PROFILE||grant.role!=='engine')throw studioProblem('Alleen de gekoppelde Duindorp-studio kan deze private voorbereiding ophalen.',403,'studio_profile');
    if(body.action==='presentation')privatePresentation=privateVlampieV5Presentation(game,show,body.resultId);
    else if(body.action==='presentation-complete'){if(!isNativePresentationBroadcast(env,game))throw studioProblem('Deze eindmelding hoort alleen bij de nieuwe besloten V5.1-show.',403,'studio_profile');completeV51NativeResult(game,show,body,now);}
    else acknowledgeVlampieV5Presentation(game,show,body,now);
   }
   // A compositor poll cannot consume the native cue-entry baseline.
   if(grant.role==='engine')automaticCueCommands(show,game,state,now,{recovering});
   if(await writeState(env,binding.o,row,state,gameRow,game.id)){
    const transition=show.programme.transition,snapshot=studio3dProjection(game,state,show,environment),commands=game.cancelledAt||game.status==='finished'||show.commands.some(entry=>entry.role===grant.role&&entry.status==='accepted'&&entry.expiresAt>now)?[]:show.commands.filter(entry=>entry.role===grant.role&&entry.generation===grant.generation&&entry.expiresAt>now&&entry.status==='queued'&&(!entry.transitionId||transition?.id===entry.transitionId&&transition.status!=='failed')&&(grant.role!=='compositor'||['applied','not-required'].includes(transition?.nativeStatus))).slice(0,1).map(({id,sequence,type,payload,gameId,generation,version,createdAt,expiresAt,cueId})=>({id,sequence,type,payload,gameId,generation,version,createdAt,expiresAt,...(cueId?{cueId}:{})}));
    const confirmed=body.action==='ack'?show.commands.find(entry=>entry.id===body.commandId):null;
    return json({version:1,gameId:game.id,environment,generation:grant.generation,serverTime:now,snapshot,commands,grant:{role:grant.role,expiresAt:grant.expiresAt},...(privatePresentation?{privatePresentation}:{}),...(grant.role==='engine'&&game.studioProfile===VLAMPIE_V5_PROFILE&&show.resultPresentations?.[game.state.resultId]?.mode==='native'&&show.resultPresentations[game.state.resultId].nativeStatus==='prepared'?{presentationRequest:{id:show.resultPresentations[game.state.resultId].id,resultId:game.state.resultId}}:{}),...(body.action==='presentation-ack'?{presentationAck:{presentationId:body.presentationId,resultId:body.resultId,status:body.status}}:{}),...(confirmed?{ack:{commandId:confirmed.id,status:confirmed.status,...(grant.role==='compositor'?{claimId:confirmed.claimId}:{})}}:{})});
   }
   return null;
  };
  for(let attempt=0;attempt<8;attempt++){
   try{const response=await studioWriteAttempt(env,binding.g,executeAttempt);if(response)return response;}
   catch(error){if(!['40001','40P01'].includes(error?.code))throw error;}
  }
  throw studioProblem('De studio wordt tegelijk bijgewerkt. Probeer opnieuw.',409,'conflict');
 }catch(error){return cleanError(error);}
}
