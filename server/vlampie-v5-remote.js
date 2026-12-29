import {assertRegiedeckAccess,regiedeckProjection,validateRegiedeckCommand,regiedeckEvidence,REGIEDECK_ACTIONS} from './regiedeck-contract.js';
import {bookDigitallyEligible} from './book-eligibility.js';
import {platformIdentity,digest} from './player-identity.js';
import {BingoStore} from './bingo-store.js';
import {ChatStore} from './chat-store.js';
import {vlampieV5Configuration} from './vlampie-v5-policy.js';
import {assertVlampieV5ProfileAccess} from './vlampie-v5-fixture.js';
import {vlampieV5PublicState} from './vlampie-v5.js';
import {bookCanParticipate} from './bingo-model.js';
import {V5_REMOTE_ACTIONS,remoteStateKey,remoteProblem,remoteProducer,remoteGrant,readV5ControlBody} from './vlampie-v5-remote-model.js';
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
const cameras=['wide','desk','portrait','machine','led','audience'];
const publicCommand=command=>command?{id:command.id,action:command.action,payload:command.payload,status:['queued','applying'].includes(command.status)&&command.until<=Date.now()?'failed':command.status,at:command.at,until:command.until,finishedAt:command.finishedAt||null,reason:['queued','applying'].includes(command.status)&&command.until<=Date.now()?'Opdracht verlopen; vernieuw en kies bewust opnieuw':command.reason||'',generation:command.generation,...(command.evidence?{evidence:command.evidence}:{})}:null;
const publicGrant=grant=>grant?{id:grant.id,deviceId:grant.deviceId||null,expiresAt:grant.expiresAt,revokedAt:grant.revokedAt||null,generation:grant.generation,deck:grant.deck===1,lastSeenAt:grant.lastSeenAt||null}:null;
const grantReplay=()=>remoteProblem('Deze eenmalige code is al uitgegeven en kan niet opnieuw worden getoond. De bestaande overdracht blijft behouden. Kies Geef bediening voor een nieuwe code; daarmee vervang je bewust de vorige overdracht.','remote_grant_replay');
function screenProjection(game,role,now){
 const s=game.state,blocks=game.plan.blocks,current=blocks[s.blockIndex],next=blocks[s.blockIndex+1],state=vlampieV5PublicState(game),base={version:1,gameId:game.id,title:game.title,revision:game.revision,serverTime:now,role,state};
 if(role==='messages')return {...base,window:s.window?{status:s.window.status,endsAt:s.window.endsAt||null,claims:(s.window.claims||[]).map(entry=>({ticket:entry.ticket||'',name:entry.name||'',status:entry.status||entry.verdict||'ontvangen'}))}:null,chat:[],announcements:(game.events||[]).slice(-10).map(entry=>({at:entry.at,type:entry.type}))};
 if(role==='participants')return {...base,participants:game.books.filter(book=>bookCanParticipate(game,book)).map(book=>({id:book.id,name:book.name||'Nog niet gekoppeld',ticket:book.ticket,blocked:false})),total:game.books.filter(book=>bookCanParticipate(game,book)).length};
 if(role==='cue')return {...base,current:current?{id:current.id,title:current.title,text:current.text||'',note:current.note||current.direction||''}:null,next:next?{title:next.title,text:next.text||''}:null};
 if(role==='timeline')return {...base,blocks:blocks.map(block=>({id:block.id,title:block.title,type:block.type,duration:block.duration||0,current:block.id===current?.id}))};
 if(!['mobile','board','tech'].includes(role))throw remoteProblem('Dit meekijkscherm bestaat niet.','screen_role',404);
 return base;
}
export async function handleVlampieV5Remote(request,env={}){
 try{
  const identity=platformIdentity(request,env),url=new URL(request.url),deck=url.pathname==='/api/regiedeck',write=request.method==='POST',origin=request.headers.get('origin');
  if(!identity.user||!identity.admin)throw remoteProblem('Meld je als bevoegde regie aan.','owner_only',403);
  if(request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==url.origin||write&&(origin!==url.origin||request.headers.get('x-vlampie-v5')!=='1'))throw remoteProblem('Open deze bediening vanuit de showstudio.','origin',403);
  if(!['GET','POST'].includes(request.method))throw remoteProblem('Deze aanvraag is niet beschikbaar.','method',405);
  if(!env.DB?.prepare)throw remoteProblem('De privéopslag is niet beschikbaar.','storage',503);
  const config=vlampieV5Configuration(env,url.searchParams.get('game'));if(!deck&&(!config||url.origin!==config.environment||url.searchParams.get('game')!==config.gameId))throw remoteProblem('Deze werkruimte bestaat niet.','not_found',404);
  const store=new BingoStore(env.DB),gameId=url.searchParams.get('game'),found=await store.game(gameId);
  if(!found||found.owner_id!==identity.user)throw remoteProblem('Deze werkruimte bestaat niet.','not_found',404);
  const authorize=g=>deck?assertRegiedeckAccess(env,g,identity):assertVlampieV5ProfileAccess(env,g,identity);
  const game=found.data;authorize(game);if(deck&&url.origin!==new URL(env.APP_URL).origin)throw remoteProblem('Open het regiedeck op de stagingomgeving.','origin',403);const role=url.searchParams.get('role')||'mobile';
  if(!write){
   const state=screenProjection(game,role,Date.now());state.stateVersion=await digest(remoteStateKey(game));if(role==='participants'){const families=await store.families(),lookup=new Map(families.map(row=>[row.account_id,row.data]));state.participants=game.books.filter(book=>bookDigitallyEligible(game,book,lookup.get(book.accountId))).map(book=>{const family=lookup.get(book.accountId),until=family?.cooldowns?.[game.id]||0;return {id:book.id,name:book.name||'Nog niet gekoppeld',ticket:book.ticket,blocked:!!(family?.blocked||family?.blockedGames?.[game.id]),cooldownUntil:until};});state.total=state.participants.length;}
   if(role==='messages'){
    // Read the existing chat history without opening a room or joining a
    // member. Moderated deletions and the canonical last-100 history apply.
    const context=await new ChatStore(env.DB,{moderated:true}).read(game.id,identity.user);
    state.chat=(context?.messages||[]).filter(entry=>!entry.deleted).slice(-40).map(entry=>({id:entry.id,name:String(entry.name||'').slice(0,40),text:String(entry.text||'').slice(0,500),at:entry.at,status:entry.moderationState}));state.chatCursor=context?.cursor||0;
    const fresh=await store.game(game.id);if(!fresh)throw remoteProblem('Deze werkruimte bestaat niet.','not_found',404);authorize(fresh.data);
   }
   if(role!=='mobile')return json(state);
   const outputRow=await env.DB.prepare('SELECT document FROM studio_outputs WHERE owner_id = ?').bind(identity.user).first(),output=outputRow?JSON.parse(outputRow.document):null;let connected=false;try{remoteGrant(game,output);connected=true;}catch{}
   return json({...state,grant:publicGrant(game.v5Remote?.grant),connected,commands:(game.v5Remote?.commands||[]).slice(-12).map(publicCommand),actions:deck?REGIEDECK_ACTIONS:V5_REMOTE_ACTIONS,...(deck?{deck:regiedeckProjection(game,output,env,Date.now()),control:{id:game.state.control?.id||null,until:game.state.control?.until||0}}:{})});
  }
  const body=await readV5ControlBody(request);if(deck)body.deck=1;else delete body.deck;if(!uuid(body.requestId))throw remoteProblem('Bevestig de opdracht opnieuw.','request_id',400);
  const outputRow=await env.DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(identity.user).first(),output=outputRow?JSON.parse(outputRow.document):null;
  const ownerActions=['grant','revoke','claim','ack'],deviceActions=['redeem','heartbeat','command','return'];if(![...ownerActions,...deviceActions].includes(body.action))throw remoteProblem('Deze mobiele handeling bestaat niet.','action',400);
  if(body.action==='grant'){
   if(game.ops?.includes('v5-remote:'+body.requestId))throw grantReplay();
   remoteProducer(game,output,body);if(body.expectedRevision!==found.revision&&body.expectedStateVersion!==await digest(remoteStateKey(game)))throw remoteProblem('De show is gewijzigd. Vernieuw de stand.','remote_stale');
   const token=crypto.randomUUID()+'.'+crypto.randomUUID(),hash=await digest(token),id=crypto.randomUUID(),expiresAt=Date.now()+(deck?2*60*60*1000:300000);
   const changed=await store.mutate(gameId,{requestId:'v5-remote:'+body.requestId,outputGuard:async g=>{const row=await env.DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(identity.user).first();remoteProducer(g,row?JSON.parse(row.document):null,body);return {ownerId:identity.user,revision:row.revision};},authorize:async g=>{authorize(g);if(g.ops?.includes('v5-remote:'+body.requestId))throw grantReplay();if(g.revision!==found.revision&&body.expectedStateVersion!==await digest(remoteStateKey(g)))throw remoteProblem('Vernieuw de stand voor de overdracht.','remote_stale');}},(g,_f,now)=>{g.v5Remote={...g.v5Remote,grant:{id,hash,expiresAt,clientId:body.clientId,instanceId:body.instanceId,generation:body.generation,...(deck?{deck:1}:{}),deviceId:null,lastSeenAt:0},commands:(g.v5Remote?.commands||[]).map(entry=>['queued','applying'].includes(entry.status)?{...entry,status:'cancelled',reason:'Nieuwe overdracht'}:entry)};return {id};});
   if(changed.replayed)throw grantReplay();
   return json({version:1,gameId,revision:changed.game.revision,grant:publicGrant(changed.game.v5Remote.grant),token,oneTime:true});
  }
  const binding=await digest(JSON.stringify([body.action,body.commandId,body.deviceId,body.command,body.payload,body.expectedRevision,body.expectedStateVersion,body.outcome,body.confirmed===true,deck]));let tokenHash=null;if(deviceActions.includes(body.action)){if(!uuid(body.deviceId)||typeof body.token!=='string'||body.token.length>150)throw remoteProblem('Vul de eenmalige overdrachtscode in.','remote_token',403);tokenHash=await digest(body.token);}
  const result=await store.mutate(gameId,{lockedOutputState:deck,requestId:'v5-remote:'+body.requestId,binding,authorize:g=>{authorize(g);const grant=g.v5Remote?.grant;if(!!grant?.deck!==deck)throw remoteProblem('Deze overdracht hoort bij een andere bedieningsroute.','remote_grant');if(!grant||grant.revokedAt||grant.expiresAt<=Date.now())throw remoteProblem('De overdracht is verlopen of ingetrokken.','remote_grant');if(deviceActions.includes(body.action)&&(grant.hash!==tokenHash||grant.deviceId&&grant.deviceId!==body.deviceId))throw remoteProblem('Deze code hoort niet bij dit toestel.','remote_token',403);},outputGuard:async g=>{const row=await env.DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(identity.user).first();if(!row)throw remoteProblem('De regietafel is niet bereikbaar.','remote_producer');const current=JSON.parse(row.document);remoteProducer(g,current,ownerActions.includes(body.action)?body:g.v5Remote?.grant||{});return {ownerId:identity.user,revision:row.revision};}},async(g,_family,now)=>{
   const freshOutputRow=deck?await env.DB.prepare('SELECT document FROM studio_outputs WHERE owner_id = ?').bind(identity.user).first():null,activeOutput=deck?(freshOutputRow?JSON.parse(freshOutputRow.document):null):output;
   const grant=g.v5Remote?.grant;if(!grant||grant.revokedAt||grant.expiresAt<=now)throw remoteProblem('De overdracht is verlopen of ingetrokken.','remote_grant');remoteProducer(g,output,ownerActions.includes(body.action)?body:grant,now);
   if(deviceActions.includes(body.action)){if(grant.hash!==tokenHash||grant.deviceId&&grant.deviceId!==body.deviceId)throw remoteProblem('Deze code hoort niet bij dit toestel.','remote_token',403);if(body.action==='redeem'){if(grant.deviceId)throw remoteProblem('Deze overdrachtscode is al gebruikt.','remote_redeemed');grant.deviceId=body.deviceId;grant.lastSeenAt=now;return {redeemed:true};}if(grant.deviceId!==body.deviceId)throw remoteProblem('Koppel dit toestel eerst.','remote_unpaired',403);grant.lastSeenAt=now;}
   if(body.action==='revoke'||body.action==='return'){grant.revokedAt=now;for(const entry of g.v5Remote.commands||[])if(['queued','applying'].includes(entry.status)){entry.status='cancelled';entry.reason='Bediening teruggenomen';}return {revoked:true};}
   if(body.action==='heartbeat')return {connected:true};
   if(body.action==='command'){
    remoteGrant(g,output,now);if(!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<1||body.expectedRevision>g.revision||body.expectedRevision!==g.revision&&body.expectedStateVersion!==await digest(remoteStateKey(g)))throw remoteProblem('De spelstand is gewijzigd. Vernieuw vóór een nieuwe opdracht.','remote_stale');
    if(!(deck?REGIEDECK_ACTIONS:V5_REMOTE_ACTIONS).includes(body.command))throw remoteProblem('Deze handeling is niet overgedragen.','remote_action',403);
    if((g.v5Remote.commands||[]).some(entry=>['queued','applying'].includes(entry.status)&&entry.until>now))throw remoteProblem('Wacht op de bevestiging van de vorige opdracht.','remote_busy');
    const payload=deck?validateRegiedeckCommand(g,activeOutput,body.command,body.payload,body.confirmed,now):{};if(!deck&&body.command.startsWith('camera.')){if(!cameras.includes(body.payload?.camera))throw remoteProblem('Kies een beschikbare 2D-camera.','remote_camera',400);payload.camera=body.payload.camera;}
    const entry={id:body.requestId,grantId:grant.id,generation:grant.generation,clientId:grant.clientId,action:body.command,payload,at:now,until:now+12000,status:'queued',...(deck?{deck:1,confirmed:body.confirmed===true}:{}),stateKey:remoteStateKey(g),epoch:g.state.epoch,drawnCount:g.state.drawn.length};g.v5Remote.commands=[...(g.v5Remote.commands||[]).slice(-39),entry];return {command:publicCommand(entry)};
   }
   const command=g.v5Remote.commands?.find(entry=>entry.id===body.commandId);remoteGrant(g,output,now);if(!command||command.grantId!==grant.id||command.generation!==grant.generation)throw remoteProblem('Deze opdracht hoort niet bij de huidige overdracht.','remote_command');
   if(body.action==='claim'){if(command.status!=='queued'||command.until<=now)throw remoteProblem('Deze opdracht is al verwerkt of verlopen.','remote_command');if(command.stateKey!==remoteStateKey(g)){command.status='failed';command.reason='De spelstand is gewijzigd';return {command:publicCommand(command)};}if(deck)validateRegiedeckCommand(g,activeOutput,command.action,command.payload,command.confirmed,now);command.status='applying';command.until=now+20000;return {command:publicCommand(command)};}
   if(body.action==='ack'){if(command.status!=='applying')throw remoteProblem('Deze opdracht is niet meer in uitvoering.','remote_command');if(!['applied','failed'].includes(body.outcome))throw remoteProblem('Bevestig de werkelijke uitkomst.','remote_outcome',400);if(command.until<=now)throw remoteProblem('De opdracht is verlopen. Controleer het werkelijke resultaat.','remote_command');if(deck&&body.outcome==='applied')command.evidence=regiedeckEvidence(g,activeOutput,command,now);command.status=body.outcome;command.finishedAt=now;command.reason=body.outcome==='failed'?String(body.reason||'Niet door de regietafel bevestigd').slice(0,160):'';return {command:publicCommand(command)};}
  });
  return json({version:1,gameId,revision:result.game.revision,grant:publicGrant(result.game.v5Remote?.grant),result:result.result,...(result.replayed?{replayed:true}:{})});
 }catch(error){return json({error:{message:error.status?error.message:'De mobiele bediening kon niet worden bevestigd.',code:error.code||'remote_unavailable'}},error.status||503);}
}
