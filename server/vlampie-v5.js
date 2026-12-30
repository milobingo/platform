import {v51PresenterConfiguration} from './vlampie-v51-presenter-scope.js';
import {isVlampieV51BroadcastShow} from './vlampie-v51-policy.js';
import {isP6BFixture} from './vlampie-p6b-fixture.js';
import {platformIdentity} from './player-identity.js';
import {officialBallBinding} from '../public/official-audio.js';
import {initialStudioShow,studioShow,studioStatus} from './studio-3d-model.js';
import {VLAMPIE_V22_GAMES} from './vlampie-v5-minigames.js';
import {publicVlampieV5Presentation} from './vlampie-v5-results.js';

import {VLAMPIE_V5_PROFILE,vlampieV5Configuration,vlampieV5Configurations,isVlampieV5BroadcastShow,assertVlampieV5Show} from './vlampie-v5-policy.js';
export {VLAMPIE_V5_PROFILE,vlampieV5Configuration,isVlampieV5Show,assertVlampieV5Show} from './vlampie-v5-policy.js';
const problem=(message='Deze werkruimte is niet beschikbaar.',status=404,code='vlampie_v5_unavailable')=>Object.assign(Error(message),{status,code});
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});

export function vlampieV5PublicState(game){
 const s=game.state||{},officialBall=officialBallBinding(game),round=game.plan?.blocks?.filter(block=>block.type==='round')[s.roundIndex],goal=round?.goals?.[s.goalIndex],pattern=game.plan?.patterns?.find(entry=>entry.id===goal?.patternId);
 const hold=game.cancelledAt?'cancelled':game.status==='finished'?'ended':s.drawHold||s.callId?'call':s.window?.status==='open'?'bingo-window':s.resultId||s.phase==='result'?'result':s.phase==='minigame'?'minigame':s.paused?'pause':null;
 return {roundIndex:Number.isInteger(s.roundIndex)?s.roundIndex:-1,goalIndex:Number.isInteger(s.goalIndex)?s.goalIndex:0,epoch:typeof s.epoch==='string'?s.epoch:'',phase:String(s.phase||'lobby'),paused:s.paused===true,drawn:[...(s.drawn||[])],lastNumber:officialBall?.number??s.drawn?.at(-1)??null,officialBall,pending:!!s.pending,hold,pattern:pattern?{id:pattern.id,title:String(pattern.title||'').slice(0,100),variant:pattern.variant||'fixed',cells:[...(pattern.cells||[])],freeCenter:pattern.freeCenter!==false}:null};
}
export async function handleVlampieV5(request,env={}){
 try{
  const identity=platformIdentity(request,env),url=new URL(request.url),origin=request.headers.get('origin');
  if(!identity.user||!identity.admin)throw problem('Alleen de bevoegde regie kan deze werkruimte openen.',403,'owner_only');
  if(request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==url.origin)throw problem('Open deze werkruimte vanuit de showstudio.',403,'origin');
  if(request.method!=='GET')throw problem('Gebruik voor spelacties de bestaande regiehandelingen.',405,'method');
  const config=vlampieV5Configuration(env,url.searchParams.get('game')),gameId=url.searchParams.get('game');
  if(!config||identity.user!==config.ownerId||gameId!==config.gameId||url.origin!==config.environment)throw problem();
  if(!env.DB?.prepare)throw problem('De studio-opslag is niet beschikbaar.',503,'storage');
  const row=await env.DB.prepare('SELECT owner_id,revision,document FROM bingo_games WHERE id = ?').bind(gameId).first();
  if(!row||row.owner_id!==identity.user)throw problem();
  const game=JSON.parse(row.document);game.revision=row.revision;assertVlampieV5Show(env,game,identity.user);game.studioProfile=VLAMPIE_V5_PROFILE;
  const outputRow=await env.DB.prepare('SELECT document FROM studio_outputs WHERE owner_id = ?').bind(identity.user).first(),output=outputRow?JSON.parse(outputRow.document):{},now=Date.now(),control=game.state.control;
  const show=studioShow(output,gameId)||initialStudioShow(),privateBroadcast=isVlampieV5BroadcastShow(env,game),presenter=v51PresenterConfiguration(env,game);
  return json({version:1,available:true,profile:VLAMPIE_V5_PROFILE,brandId:'vlampie',scope:'private-rehearsal',...(privateBroadcast?{broadcastRehearsal:{version:1,gameId,expiresAt:config.expiresAt}}:{}),gameId,gameRevision:row.revision,serverTime:now,show:{title:game.title,status:game.status},control:{id:control?.id||null,until:control?.until||0,active:!!control&&control.until>now&&control.id===url.searchParams.get('regieId')},state:vlampieV5PublicState(game),minigames:VLAMPIE_V22_GAMES,resultPresentation:publicVlampieV5Presentation(game,show),capabilities:{draw:true,studio:true,sourceTake3D:privateBroadcast,external:false,privateBroadcast,manualPreparedCallAdapter:true,broadcastAdapter:true},integrations:{calls:{profile:presenter?'vlampie-v51-presenter-v1':'vlampie-v5-prepared-v1',mode:presenter?.allowAI?'prepared-or-ai':'prepared',allowAI:presenter?.allowAI===true,...(presenter?.cacheOnly?{cacheOnly:true}:{}),...(presenter?{presenters:[...presenter.presenters]}:{}),manualOnly:true,externalEnabled:privateBroadcast,reason:presenter?.cacheOnly?'Besloten P6B-belspraak met vooraf beoordeelde opnames; alleen voorbereide gesprekken zonder betaalde generatie.':presenter?'Besloten V5.1-belspraak met vooraf beoordeelde opnames en optioneel GPT-Live. Alleen fictieve gezinnen, één livegesprek en één programmamix; live zetten blijft een bewuste regieactie.':privateBroadcast?'Alleen voorbereide gesprekken met de toegelaten fictieve gezinnen, via de eigen besloten LiveKit-verbinding. Live zetten blijft een bewuste regieactie.':'De serveradapter is beschikbaar voor geïsoleerde proeven. Echte oproepen blijven in deze besloten repetitie geblokkeerd.'},broadcast:{profile:'duindorp-v22',adapter:true,externalEnabled:privateBroadcast,distributionEnabled:privateBroadcast,privateOnly:true,expiresAt:privateBroadcast?config.expiresAt:null,reason:privateBroadcast?'Besloten 720p30-repetitie via de eigen uitzendserver, met één bestaande programmamix en intrekbare ontvangerlinks van maximaal vijf minuten.':'De bestaande WHIP-, HLS- en castadapter ondersteunt dit besloten profiel. Echte provideracties en publieke tv-toegang blijven voor de technische fixture geblokkeerd.'}},studio:studioStatus(game,output,show,config.environment,now)});
 }catch(error){return json({error:{code:error.code||'vlampie_v5_unavailable',message:error.status?error.message:'Deze werkruimte is tijdelijk niet beschikbaar.'}},error.status||503);}
}

// Providers are deliberately outside the first rehearsal. A matching game is
// blocked even if the caller omits the V5 UI header and calls a legacy route.
export async function assertVlampieV5ExternalRequest(request,env={}){
 const url=new URL(request.url),path=url.pathname,write=!['GET','HEAD'].includes(request.method),configs=vlampieV5Configurations(env);
 if(!write||!configs.length)return;
 const provider=/^\/api\/(?:openai|show-design|live-calls|livekit|calls|broadcast|mail)(?:\/|$)/.test(path),commerce=/^\/api\/bingo\/games\/[^/]+\/(?:orders(?:\/|$)|raffle$)/.test(path);
 if(!provider&&!commerce)return;
 let scoped=configs.find(config=>url.searchParams.get('game')===config.gameId||url.searchParams.get('gameId')===config.gameId||path.startsWith('/api/bingo/games/'+config.gameId+'/')||path.startsWith('/api/broadcast/'+config.gameId+'/'));
 const explicitV5=request.headers.get('x-vlampie-v5')==='1';
 let body;
 if(provider&&request.body){
  const length=request.headers.get('content-length');if(length&&Number(length)>400000)throw problem('De proefaanvraag is te groot.',413,'body_size');
  // Legacy call handlers also accept JSON without a Content-Type header.
  // Inspect the bounded payload independently of that client-supplied header.
  {
   const copy=request.clone(),reader=copy.body.getReader(),chunks=[];let size=0,timer;
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{void reader.cancel().catch(()=>{});reject(problem('De proefaanvraag duurde te lang.',408,'body_timeout'));},10000);});
   try{for(;;){const item=await Promise.race([reader.read(),deadline]);if(item.done)break;size+=item.value.length;if(size>400000){void reader.cancel().catch(()=>{});throw problem('De proefaanvraag is te groot.',413,'body_size');}chunks.push(item.value);}}
   finally{clearTimeout(timer);reader.releaseLock();}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{}scoped=scoped||configs.find(config=>body?.gameId===config.gameId||body?.game===config.gameId||body?.sourceGameId===config.gameId||body?.targetGameId===config.gameId);
  }
 }
 // Only the two new V5.1 fixtures have this additional capability. The
 // ordinary speech handler still checks owner, exact text/voice cache key,
 // cancellation and the protected central credential. Reads never generate.
 if(scoped?.mode==='private-broadcast'&&['/api/openai/show-audio','/api/openai/speech','/api/live-calls/realtime','/api/live-calls/realtime-stop','/api/live-calls/whisper'].includes(path)){
  const row=await env.DB?.prepare('SELECT document FROM bingo_games WHERE id = ?').bind(scoped.gameId).first(),game=row&&JSON.parse(row.document);
  if(isP6BFixture(game)&&isVlampieV5BroadcastShow(env,game)&&(path==='/api/openai/show-audio'||path==='/api/openai/speech'&&body?.cacheOnly===true))return;
  if(isVlampieV51BroadcastShow(env,game)){
   if(path!=='/api/openai/speech'||body?.cacheOnly===true||body?.preparationIntent==='show-audio-button-v1'&&/^[a-f0-9]{64}$/.test(body?.expectedKey||''))return;
  }
 }
 if(scoped&&path==='/api/show-design'&&['create-local','merge-preview','merge','restore-merge','edit-scene','apply-scene','restore','delete','cancel'].includes(body?.action))return;
 if(scoped?.mode==='private-broadcast'&&new RegExp('^/api/broadcast/'+scoped.gameId+'/(control|token|cast)$').test(path))return;
 // Calls use the existing consent/child/output guards. Only the separate,
 // expiring private broadcast fixture can reach these; realtime/AI, provider
 // settings and all other external side effects remain closed.
 if(scoped?.mode==='private-broadcast'&&['/api/live-calls','/api/live-calls/token','/api/livekit/preflight'].includes(path)&&body?.action!=='realtime'){
  const row=await env.DB?.prepare('SELECT document FROM bingo_games WHERE id = ?').bind(scoped.gameId).first(),game=row&&JSON.parse(row.document);
  if(isVlampieV5BroadcastShow(env,game))return;
 }
 if(scoped||explicitV5)throw problem('Deze besloten V5-proef verstuurt geen berichten, betalingen of AI-aanvragen. Alleen de afzonderlijk toegelaten private uitzend- en belproef kan worden gebruikt.',403,'vlampie_v5_external_disabled');
}
