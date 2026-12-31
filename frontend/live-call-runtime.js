import {preview} from './studio-environment.js';
import {LiveCallConnection,requestLiveCall,liveCallActive} from './live-call-api.js';
import {LiveKitMedia} from './livekit-media.js';
import {LiveCallOutput} from './live-call-output.js';
import {WindowsPresenterMouth} from './windows-presenter-mouth.js';
import {installeerBelkoppeling} from './windows-gesprek.mjs';
import {makeLiveCall,transitionLiveCall,returnLiveCall,callContext} from '../server/live-call-model.js';
import {CHARACTERS} from '../server/characters.js';
import {isOudejaarsShow} from '../server/vlampie-v5-minigames.js';
import {scheduleCallCue,reserveCallCue,skipCallCue,completeCallCue} from '../server/call-cues.js';

const noop=()=>{};
const currentEntries=game=>(game?.participation||[]).filter(e=>game?.brandId==='milo'?e.child===true&&e.callConsentEnabled===true&&e.callConsentAt:e.callConsentAt&&!['none','withdrawn','declined','done'].includes(e.callStatus));
/** Persistent operator/output controller. Media exists only for selected calls. */
export class LiveCallRuntime{
 constructor(engine,{Connection=LiveCallConnection,Media=LiveKitMedia,Output=LiveCallOutput,request=requestLiveCall,timers=true}={}){
  Object.assign(this,{engine,Media,Output,request});this.listeners=new Set();this.busy=false;this.error='';this.settings=null;this.disposed=false;this.generation=0;this.lastGame=this.demo?'demo:'+engine.game.id:this.gameId;this.mediaState={phase:'disconnected',connected:false,micReady:false};
  this.connection=new Connection({role:engine.isOutput?'output':'host',getGameId:()=>this.gameId,getClientId:()=>engine.isOutput?engine.bridge.id:engine.clientId,onChange:c=>this.onCall(c)});
  this._snapshot=this.state();this.pagehide=()=>{if(!this.demo)this.connection.leave();void this.media?.disconnect();this.output?.stop();};globalThis.window?.addEventListener?.('pagehide',this.pagehide);
  if(timers){this.timer=setInterval(()=>void this.tick(),1200);this.timer?.unref?.();}
 }
 get demo(){return !this.engine.isOutput&&this.engine.demo;}
 get gameId(){return this.engine.isOutput?this.engine.remoteStage?.gameId||'':this.engine.demo?'':this.engine.game.id;}
 get call(){return this.demo?this.demoCall||null:this.connection.call;}
 get active(){return liveCallActive(this.call);}
 get matchesGame(){return !this.call||this.call.gameId===this.gameId||this.demo;}
 get showCancelled(){return !!(this.engine.isOutput?this.engine.remoteStage?.cancelledAt:this.engine.game?.cancelledAt);}
 get onAir(){return !this.showCancelled&&this.matchesGame&&this.call?.phase==='live';}
 get held(){return this.onAir;}
 get drawHeld(){return !!this.engine.game?.state.drawHold||!!this.call?.drawHeld;}
 subscribe=fn=>{this.listeners.add(fn);return()=>this.listeners.delete(fn);};
 getSnapshot=()=>this._snapshot;
 state(){return {call:this.call,cues:this.demo?this.engine.game.callCues||[]:this.connection.cues||this.engine.game.callCues||[],queue:this.queue(),busy:this.busy,error:this.error,settings:this.settings,media:this.mediaState,output:this.output?.state?.()||null,mode:this.demo?'demo':'real',mismatchedGame:!this.matchesGame,drawHeld:this.drawHeld,held:this.onAir,now:Date.now()};}
 queue(){if(!this.demo)return currentEntries(this.engine.game);return (this.engine.game.books||[]).filter(b=>b.profileId).filter((b,i,a)=>a.findIndex(x=>x.profileId===b.profileId)===i).map(b=>({id:'demo-entry-'+b.profileId,profileId:b.profileId,accountId:b.accountId,name:b.name,familyName:b.accountId==='demo-0'?'Oefengezin 1':'Oefengezin 2',child:true,parentConsent:true,callConsentEnabled:true,callConsentAt:1,callPresenceAt:Date.now(),technicalReadyAt:Date.now(),micChecked:true,connectionChecked:true,headphones:true,callStatus:'accepted'}));}
 emit(){if(this.disposed)return;this._snapshot=this.state();for(const fn of this.listeners)fn();this.engine.emit();if(!this.engine.isOutput)this.engine.bridge?.sendLocal();}
 acceptResponse(data){if(data?.game&&!this.engine.isOutput&&this.engine.acceptGame(data.game))this.engine.syncGame();this.emit();return data;}
 async perform(fn){if(this.showCancelled)throw Error('Deze show is geannuleerd. Er wordt geen belverbinding meer geopend.');if(this.busy)throw Error('Wacht tot de huidige belstap is bevestigd.');this.busy=true;this.error='';this.emit();try{return await fn();}catch(e){this.error=e.message;this.engine.fail(e.message);throw e;}finally{this.busy=false;this.emit();}}
 haltCancelled(){
  const key=this.gameId+':'+(this.engine.isOutput?this.engine.remoteStage?.cancelledAt:this.engine.game?.cancelledAt);if(!this.showCancelled||this.cancelledKey===key)return;this.cancelledKey=key;
  this.generation++;this.connection.epoch++;this.connection.commands++;this.connection.call=null;this.previousPhase=null;this.previousCall=null;this.restore=null;this.connectingLive=null;
  void Promise.resolve(this.media?.disconnect()).catch(()=>{});void Promise.resolve(this.output?.stop()).catch(()=>{});
  if(!this.engine.isOutput){this.engine.director.callHold=false;this.engine.director.paused=true;this.engine.director.drawBlocked=true;}
  this._snapshot=this.state();for(const listener of this.listeners)listener();
 }
 ensureMedia(){if(this.media)return this.media;this.media=new this.Media({role:this.engine.isOutput?'output':'host',api:this.connection,getCall:()=>this.call,getGameId:()=>this.gameId,onState:s=>{this.mediaState=s;this.emit();},onFailure:e=>this.mediaFailed(e)});return this.media;}
 async mediaFailed(error){if(this.disposed||!this.active||['returning','returned'].includes(this.call.phase))return;
  // Backend room revocation can arrive just before the staged -> live poll.
  if(this.call.phase==='staged'&&error.target==='backstage'){try{await this.connection.poll();if(this.call?.phase==='live'||this.call?.switchingLive)return;}catch{}}
  this.error=error.message;this.emit();if(!this.demo)try{this.acceptResponse(await this.connection.action('fail',{reason:error.message}));}catch{this.engine.fail('De belverbinding is weggevallen. De trekking blijft geblokkeerd.');}
 }
 async tick(){if(this.disposed||this.ticking)return;this.ticking=true;try{
  if(this.showCancelled){this.haltCancelled();return;}
  const gameKey=this.demo?'demo:'+this.engine.game.id:this.gameId;
  if(gameKey!==this.lastGame){this.lastGame=gameKey;this.generation++;await this.media?.disconnect();if(!this.demo&&this.connection.call?.gameId!==this.gameId){this.connection.epoch++;this.connection.call=null;}this.restore=null;}
  if(!this.demo&&this.gameId){await this.connection.poll();if(this.active&&this.matchesGame&&Date.now()-(this.lastHeartbeat||0)>4500){this.lastHeartbeat=Date.now();const s=this.media?.getState?.()||{};this.acceptResponse(await this.connection.heartbeat({connected:!!s.connected,micReady:!!s.micReady,audioReady:this.engine.isOutput?!!this.engine.bridge.audioReady&&!!s.audioReady:!!s.audioReady,target:s.target||null,voiceLevel:this.output?.meter?.()||0,playerTrackReceived:!this.engine.isOutput&&s.target==='backstage'&&s.remoteCount>0}));}}
  if(this.engine.isOutput&&this.output){void this.output.sync(this.matchesGame?this.call:null).catch(e=>this.mediaFailed(e));this.output.tick();}
  if(this.matchesGame&&!this.engine.isOutput&&this.media?.state?.target==='backstage'&&this.call?.phase==='live'&&!this.connectingLive)await this.connectLiveMonitor();
  this.emit();
 }catch(e){this.error=e.message;if(this.onAir&&Date.now()-this.connection.lastOK>6500){void this.output?.stop();await this.media?.disconnect();this.engine.director.drawBlocked=true;}this.emit();}finally{this.ticking=false;}}
 capture(){const e=this.engine;if(this.restore||e.showCues?.active||e.showCues?.holding)return;const d=e.director;this.restore={gameId:e.game.id,epoch:e.game.state.epoch,scene:d.scene,sceneAge:d.sceneAge,camera:e.camera,speakerId:e.speakerId,paused:d.paused};}
 onCall(c){if(this.disposed)return;if(this.showCancelled){this.haltCancelled();return;}const e=this.engine,previous=this.previousPhase,id=c?.id;
  if(!e.isOutput&&!this.matchesGame){e.director.drawBlocked=true;this.error='Er staat nog een belmoment open in een andere show. Open die show om de terugkeer af te ronden.';this.emit();return;}
  if(!e.isOutput){e.director.drawBlocked=this.drawHeld;if(c?.phase==='live'&&(previous!=='live'||this.previousCall!==id)){if(e.showCues?.active||e.showCues?.holding){e.showCues.reset?.();e.audio.stop?.();}this.capture();e.stopSpeech();e.magic=null;e.director.callHold=true;e.director.configure({liveCall:true});e.director.setScene('call',undefined,true);e.camera='host';e.speakerId=c.characterId||e.hostId;}
   else if(previous==='live'&&c?.phase!=='live'){e.director.callHold=false;e.director.configure({liveCall:false});const old=this.restore;if(old?.gameId===e.game.id&&old.epoch===e.game.state.epoch){e.director.setScene(old.scene,undefined,true);e.director.sceneAge=old.sceneAge;e.camera=old.camera;e.speakerId=old.speakerId;e.director.paused=old.paused;}else e.director.pause();this.restore=null;}
  }
  this.previousPhase=c?.phase;this.previousCall=id;
  if(!c||['returning','returned','completed'].includes(c.phase)){void this.media?.disconnect();void this.output?.sync(c);}
  else if(e.isOutput&&this.output)void this.output.sync(this.matchesGame?c:null);
  this.emit();
 }
 async invite(entryId){if(this.demo)return;return this.perform(async()=>{await this.engine.post('call-status',{entryId,status:'invited'});this.emit();});}
 async schedule(body={}){return this.perform(async()=>{if(this.engine.game.brandId!=='milo')throw Error('Deze belkaart hoort bij Milo.');if(this.demo){const game=this.engine.game;game.participation=this.queue();const cue=scheduleCallCue(game,{...body,requestId:body.requestId||crypto.randomUUID()});this.emit();return cue;}const response=await this.connection.action('cue-schedule',body);this.acceptResponse(response);await this.refreshGame();return response.cue;});}
 async updateCue(cueId,body={}){return this.perform(async()=>{if(this.demo){const cue=this.engine.game.callCues?.find(c=>c.id===cueId);if(!cue||cue.source!=='manual'||cue.callId||['completed','skipped'].includes(cue.status))throw Error('Deze controlekaart kan niet meer worden aangepast.');const entry=this.queue().find(e=>e.id===cue.entryId);cue.context=callContext(body.context,entry,this.engine.game);if(body.characterId)cue.characterId=body.characterId;if(body.mode)cue.mode=body.mode;this.emit();return cue;}const response=await this.connection.action('cue-context',{cueId,...body});this.acceptResponse(response);await this.refreshGame();return response.cue;});}
 async skipCue(cueId,reason){return this.perform(async()=>{if(this.demo){const cue=skipCallCue(this.engine.game,cueId,reason);this.emit();return cue;}const response=await this.connection.action('cue-skip',{cueId,reason});this.acceptResponse(response);await this.refreshGame();return response.cue;});}
 async ensureCallOutput(generation,gameId){
  const e=this.engine,assertCurrent=()=>{if(this.disposed||this.showCancelled||generation!==this.generation||gameId!==this.gameId)throw Error('De belvoorbereiding is geannuleerd.');if(this.drawHeld||this.active)throw Error('Rond eerst het bestaande belmoment en de terugkeer af.');};
  await e.bridge.connect();assertCurrent();
  if(!e.bridge.connected)throw Error('Het uitzendgeluid is nog niet actief. Activeer beeld en geluid in de bestaande OBS-bron of het gekozen uitzendvenster.');
  // This explicit call action may select the already active programme output.
  // It never activates a second output window or changes a live/private call.
  if(!e.bridge.routing&&e.game.brandId==='milo'){await e.routeOutput(true);assertCurrent();}
  if(!e.bridge.connected)throw Error('De verbinding met het uitzendgeluid is onderbroken. Herstel de bestaande OBS-bron of het gekozen uitzendvenster.');
  if(!e.bridge.routing)throw Error('Het uitzendvenster is verbonden, maar het geluid speelt nog in de regie. Schakel ‘Audio via uitzendvenster’ in bij Geavanceerd → Audiodesk.');
 }
 async inviteCue(cueId,{mode='prepared',characterId=this.engine.hostId}={}){const generation=this.generation,gameId=this.gameId;return this.perform(async()=>{
  if(this.drawHeld||this.active)throw Error('Rond eerst het bestaande belmoment en de terugkeer af.');
  const e=this.engine;if(e.game.state.pending||e.director.pending||e.director.flow?.kind==='draw'||e.game.state.window?.status==='open'||e.game.state.resultId||e.voicePhase!=='idle'||e.magic||e.showCues?.active||e.showCues?.holding)throw Error('Wacht tot de trekking, bingocontrole en het actieve showmoment zijn afgerond.');
  if(this.demo){e.game.participation=this.queue().filter(entry=>!preview?.hasCalled(e.game,entry));const {cue,entry}=reserveCallCue({...e.game,production:{...e.game.production,calls:{...e.game.production?.calls,enabled:true}}},cueId);if(!entry){this.emit();return cue;}await preview?.reserveCaller(e.game,entry);const character=CHARACTERS[characterId]||CHARACTERS.milo;this.capture();this.demoCall={...makeLiveCall(e.game,entry,{clientId:e.clientId,outputId:'demo-output',character:{...character,realtimeVoice:character.voice},presenter:character,context:cue.context||{callName:entry.name},maxSeconds:mode==='prepared'?45:90}),simulated:true,source:cue.source,cueId:cue.id,resumeTarget:cue.resumeTarget,mode};cue.callId=this.demoCall.id;cue.status='invited';cue.invitedAt=Date.now();e.game.state.drawHold={id:this.demoCall.id,callId:this.demoCall.id,checkpoint:this.demoCall.checkpoint,reason:'Simulatie belmoment'};e.runner.autoDraw=false;e.runner.age=0;transitionLiveCall(this.demoCall,'ring','host',{});this.onCall(this.demoCall);return;}
  await this.ensureCallOutput(generation,gameId);
  this.capture();const response=await this.connection.action('cue-invite',{cueId,mode,characterId});this.acceptResponse(response);if(generation!==this.generation||gameId!==this.gameId){if(gameId===this.gameId&&this.active)this.acceptResponse(await this.connection.action('cancel'));throw Error('Het belmoment is geannuleerd. De trekking blijft geblokkeerd tot de terugkeer is gecontroleerd.');}await this.refreshGame();if(this.active){e.runner.autoDraw=false;e.runner.age=0;if(this.call.source==='winner'&&this.call.mode==='prepared')void this.connection.action('prepare-winner-greeting').catch(()=>{e.notify('De precieze winnaarbegroeting is nog niet beschikbaar. Het voorbereide felicitatiefragment blijft klaarstaan.');});}return response;
 });}
 async prepare(entryId,context={},maxSeconds=90,characterId=this.engine.hostId,options={}){const generation=this.generation,gameId=this.gameId;return this.perform(async()=>{
  const e=this.engine;if(this.drawHeld||this.active)throw Error('Rond eerst het bestaande belmoment en de terugkeer af.');if(e.game.state.pending||e.director.pending||e.director.flow?.kind==='draw'||e.game.state.window?.status==='open'||e.game.state.resultId)throw Error('Rond eerst de lopende trekking, het meldvenster en de uitslag af.');
  this.capture();e.runner.autoDraw=false;e.runner.age=0;
  if(this.demo){const entry=this.queue().find(q=>q.id===entryId);if(!entry)throw Error('Kies eerst een oefenkind.');await preview?.reserveCaller(e.game,entry);const character=CHARACTERS[characterId]||CHARACTERS.milo;this.demoCall={...makeLiveCall(e.game,entry,{clientId:e.clientId,outputId:'demo-output',character:{...character,realtimeVoice:character.voice},presenter:character,context,maxSeconds:Number(maxSeconds)}),simulated:true};e.game.state.drawHold={id:this.demoCall.id,callId:this.demoCall.id,checkpoint:this.demoCall.checkpoint,reason:'Simulatie belmoment'};this.onCall(this.demoCall);return;}
  await this.ensureCallOutput(generation,gameId);
  this.acceptResponse(await this.connection.action('prepare',{entryId,context,maxSeconds:Number(maxSeconds),characterId,...(this.settings?.presenter?.available?{mode:options.mode||'prepared',...(options.secondPresenterId?{secondPresenterId:options.secondPresenterId}:{})}:{})}));if(generation!==this.generation||gameId!==this.gameId){if(gameId===this.gameId&&this.active)this.acceptResponse(await this.connection.action('cancel'));throw Error('De belvoorbereiding is geannuleerd. De trekking blijft geblokkeerd tot de terugkeer is gecontroleerd.');}await this.refreshGame();
 });}
 async usePreparedFallback(){return this.action('request-prepared-fallback');}
 async action(action,extra={}){return this.perform(async()=>{
  const currentCall=this.call;
  if(!this.matchesGame)throw Error('Open eerst de show die bij dit belmoment hoort.');if(!this.active)throw Error('Bereid eerst een belmoment voor.');
  if(action==='go-live'){
   if(this.engine.voicePhase!=='idle'||this.engine.magic||this.engine.showCues?.active||this.engine.showCues?.holding)throw Error('Laat het entertainmentmoment eerst afronden, of stop de huidige uitspraak of cue voordat je live gaat.');
   if(this.engine.showRuntime?.manual)this.engine.showRuntime.returnToShow();
  }
  if(this.demo){this.demoAction(action,extra);if(action==='resume-draw'&&this.engine.resumeAfterCall)await this.engine.resumeAfterCall(currentCall?.resumeTarget||'draw',currentCall);return;}
  this.acceptResponse(await this.connection.action(action,extra));
  if(action==='go-live')await this.connectLiveMonitor();
  if(action==='resume-draw'){await this.refreshGame();this.engine.runner.autoDraw=false;this.engine.runner.age=0;if(this.engine.resumeAfterCall)await this.engine.resumeAfterCall(currentCall?.resumeTarget||'draw',currentCall);else{if(this.engine.game.state.paused)await this.engine.pause(false);this.engine.notify('Terugkeer bevestigd. De trekking is vrijgegeven; kies de volgende bal of zet automatisch trekken bewust aan.');}}
 });}
 demoAction(action,extra){const c=this.demoCall;if(!c)throw Error('Bereid eerst een oefenbelmoment voor.');const now=Date.now();
  if(action==='simulate'){
   const outcome=extra.outcome;
   if(outcome==='answer'){transitionLiveCall(c,'answer','player',{clientId:'demo-player',checkpointId:c.checkpoint.id,heardLastNumber:c.checkpoint.lastNumber,cardsUpdated:true},now);c.media.host={connected:true,micReady:true,playerTrackReceived:true};c.media.player={connected:true,micReady:true};this.mediaState={phase:'simulated',target:'backstage',connected:true,micReady:true,simulated:true};}
   else if(outcome==='agree-live'){transitionLiveCall(c,'agree-live','player',{agreed:true},now);}
   else if(outcome==='returned'){c.resourcesClosed=true;transitionLiveCall(c,'player-returned','player',{confirmed:true},now);}
   else returnLiveCall(c,['declined','missed'].includes(outcome)?outcome:'failed',outcome==='mic-denied'?'Simulatie: microfoontoestemming ontbreekt.':'Simulatie: '+outcome,now);
  }else if(action==='context'){if(!['preparing','ringing','backstage','staged'].includes(c.phase))throw Error('De gastkaart staat vast zodra het live gesprek begint.');const entry=this.queue().find(e=>e.id===c.entryId);c.context=callContext(extra.context,entry,this.engine.game);if(c.phase==='staged')c.phase='backstage';c.checks.soundChecked=false;c.checks.explanationGiven=false;}
  else if(action==='thank')returnLiveCall(c,'ended','Simulatie: voorbereid bedankje en terugkeer.',now);
  else transitionLiveCall(c,action,'host',extra,now);
  if(this.demo&&c.mode==='prepared'&&c.phase==='live'&&!c.magicReadyAt)c.magicReadyAt=now;
  c.version=(c.version||0)+1;
  if(c.phase==='completed'){if(this.engine.game.state.drawHold?.callId===c.id)this.engine.game.state.drawHold=null;completeCallCue(this.engine.game,c,now);this.engine.runner.autoDraw=false;this.engine.runner.age=0;this.engine.director.drawBlocked=false;}
  this.onCall(c);
 }
 async emergencyRecover(reason){
  const call=this.call;if(!this.matchesGame||!call||call.phase==='completed')throw Error('Er is geen vastgelopen belmoment in deze show.');
  this.generation++;void this.output?.stop();void this.media?.disconnect();
  return this.perform(async()=>{const response=this.acceptResponse(await this.connection.action('emergency-recover',{expectedVersion:call.version,reason,confirmed:true}));await this.refreshGame();this.engine.runner.autoDraw=false;this.engine.runner.age=0;if(response.recovered&&this.engine.resumeAfterCall)await this.engine.resumeAfterCall(call.resumeTarget||'draw',call);else if(response.blockedBy)this.engine.notify(response.blockedBy);return response;});
 }
 async openActiveShow(){const id=this.call?.gameId;if(this.demo||!this.active||!id||this.engine.isOutput)throw Error('Er staat geen andere actieve belshow klaar.');return this.perform(async()=>{await this.engine.recoverCallGame(id);this.lastGame=id;this.error='';this.onCall(this.call);});}
 async refreshGame(){if(this.demo||this.engine.isOutput)return;const id=this.gameId,data=await this.engine.fetchLiveCallGame?.(id);if(data)this.acceptResponse(data);else{const {bingoApi}=await import('../public/bingo-api.js');this.acceptResponse(await bingoApi('/games/'+id));}}
 async connectLiveMonitor(){if(this.showCancelled)throw Error('Deze show is geannuleerd.');if(!this.matchesGame)throw Error('Open eerst de show die bij dit belmoment hoort.');if(this.connectingLive)return this.connectingLive;const generation=this.generation;this.connectingLive=(async()=>{await this.media?.disconnect();if(this.showCancelled||generation!==this.generation)return;await this.ensureMedia().connect('live');if(this.showCancelled||generation!==this.generation)await this.media?.disconnect();})().finally(()=>{this.connectingLive=null;});return this.connectingLive;}
 async startAudio(){if(!this.matchesGame)throw Error('Open eerst de show die bij dit belmoment hoort.');await this.ensureMedia().startAudio();}
 async publishReturnCue(){
  if(this.returnCuePublishing)return this.returnCuePublishing;
  const operation=(async()=>{
   const call=this.call,cue=call?.returnState?.cue;
   if(!this.matchesGame||!cue||!['returning','returned'].includes(call?.phase)||!call.resourcesClosed)throw Error('Sluit eerst de gespreksaudio af.');
   if(this.demo)throw Error('Een simulatie levert geen publicatiebewijs.');
   const bridge=this.engine.bridge,previous=bridge.command?.id,generation=bridge.generation;
   this.engine.speak(cue.text,this.engine.hostId,...(cue.requiresCurrentCue?['ai',false,{preparedOnly:true}]:[]));
   if(cue.requiresCurrentCue){
    const deadline=Date.now()+120000;let voiceId;
    while(Date.now()<deadline){
     if(!this.matchesGame||this.call?.id!==call.id||this.call.returnState?.cue?.id!==cue.id||!['returning','returned'].includes(this.call.phase)||bridge.generation!==generation)throw Error('De terugkeercue of regiekoppeling is gewijzigd. De trekking blijft vaststaan.');
     const voice=bridge.command,ack=bridge.latest?.output?.voiceAck;
     if(voice?.id!==previous&&voice?.text===cue.text)voiceId??=voice.id;
     if(voiceId&&voice?.id!==voiceId)throw Error('De terugkeercue is onderbroken.');
     if(voiceId&&ack?.id===voiceId&&ack.status==='ended')return this.action('return-cue-published',{cueId:cue.id,voiceId});
     if(this.engine.failedSpeech?.text===cue.text||voiceId&&ack?.id===voiceId&&['error','stopped'].includes(ack.status))throw Error('De actuele terugkeercue is niet hoorbaar afgerond.');
     await new Promise(resolve=>setTimeout(resolve,150));
    }
    throw Error('Het uitzendvenster bevestigt het einde van de terugkeercue niet. De trekking blijft vaststaan.');
   }
   const voiceId=bridge.command?.id;if(!voiceId)throw Error('Kies eerst de echte uitzendroute.');return this.action('return-cue-published',{cueId:cue.id,voiceId});
  })();this.returnCuePublishing=operation;
  try{return await operation;}finally{if(this.returnCuePublishing===operation)this.returnCuePublishing=null;}
 }

 async connectPrivate({listenOnly=false}={}){if(!this.matchesGame)throw Error('Open eerst de show die bij dit belmoment hoort.');return this.perform(async()=>{if(this.demo){this.mediaState={phase:'simulated',target:'backstage',connected:true,micReady:true,simulated:true};if(this.call)this.call.media.host={connected:true,micReady:true,playerTrackReceived:true};this.emit();return;}await this.ensureMedia().connect('backstage');if(!listenOnly)await this.media.setPrivateMic(true);});}
 async privateMic(enabled){if(!this.matchesGame)throw Error('Open eerst de show die bij dit belmoment hoort.');if(this.demo){this.mediaState={...this.mediaState,micMuted:!enabled,simulated:true};this.emit();return;}await this.ensureMedia().setPrivateMic(enabled);this.emit();}
 async stop(){this.generation++;if(!this.active||['returning','returned'].includes(this.call.phase))return;void this.media?.disconnect();void this.output?.stop();if(this.demo){this.demoAction('cancel',{});return;}try{this.acceptResponse(await this.connection.action('cancel'));}catch(e){this.error=e.message;this.emit();throw e;}}
 cancel(){return this.stop();}
 async loadSettings(){
  const {game,isOutput}=this.engine,id=this.gameId,host=!isOutput&&!this.demo&&game?.brandId==='vlampie'&&!!id;
  const rehearsal=host&&game.vlampieV5?.profile==='duindorp-v22'&&game.technicalFixture?.broadcastTag==='vlampie-v5-private-broadcast-v1';
  const practice=host&&game.testOnly===true&&game.repetitie?.version===1;
  const show=practice||host&&game.date==='2026-12-31T10:00:00.000Z'&&!game.testOnly&&isOudejaarsShow(game);
  const current=()=>!this.disposed&&id===this.gameId;
  let settings;
  if(show||rehearsal||this.settings?.gameId){this.settings=null;this.emit();}
  if(show||rehearsal){
   const data=await this.connection.poll();
   if(!current())return null;
   if(rehearsal){
    settings=data?.privateConfiguration;
    if(settings?.gameId!==id||settings.scope!=='private-broadcast-rehearsal'||settings.source!=='private-rehearsal-self-hosted')throw Error('De beschermde besloten belverbinding is niet bevestigd.');
    this.engine.vlampieV51Presenter=settings.presenter?.available===true;
   }else if(practice||data?.callConfiguration!=null){
    const value=data?.callConfiguration,scope=practice?'vlampie-oudejaar-repetitie':'vlampie-oudejaar';
    if(value?.gameId!==id||value.scope!==scope||value.source!=='show-self-hosted')throw Error('De belverbinding voor deze show is niet bevestigd.');
    settings={gameId:id,scope:value.scope,source:value.source,configured:value.configured===true,
     connectionTest:{tested:value.connectionTest?.tested===true,testedAt:value.connectionTest?.testedAt??null}};
   }
  }
  if(!settings)settings=await this.request('/api/livekit/settings');
  if(!current())return null;
  this.settings=settings;
  this.emit();
  return settings;
 }
 bindWindowsPresenter(options){
  if(this.disposed||!this.engine.isOutput||!this.onAir||!this.output||this.output.windowsMouth)
   throw Error('Kies één actief livegesprek in het uitzendvenster.');
  const mouth=new WindowsPresenterMouth(this.output,options);
  this.output.windowsMouth=mouth;
  mouth.start();
  return ()=>mouth.close();
 }
 mountOutput(root){
  if(!this.engine.isOutput)return noop;
  this.outputRoot=root;
  if(!this.output)this.output=new this.Output({engine:this.engine,media:this.ensureMedia(),api:this.connection,onChange:()=>this.emit()});
  this.output.mount(root);
  this.detachWindows??=installeerBelkoppeling(this);
  void this.output.sync(this.call);
  return ()=>{this.detachWindows?.();this.detachWindows=null;};
 }
 stagePatch(base){if(!this.onAir)return base;const liveBase={...base,showCue:null,movement:null,magic:null};if(this.output)return this.output.stagePatch(liveBase);const c=this.call,level=this.demo?0:Math.max(0,Math.min(1,Number(c.voiceLevel)||0)),speaking=level>.035;return {...liveBase,hostId:c.characterId,speakerId:c.characterId,camera:'host',speaking,mouth:Math.min(.95,level*1.25),motion:speaking?'speak':'listen',paused:false,caption:this.demo?'SIMULATIE · Hoi '+c.context.callName+'!':'',liveCall:{id:c.id,gameId:c.gameId,name:c.context.callName,phase:c.phase,mode:c.mode,characterId:c.characterId,simulated:this.demo},show:{...base.show,scene:'call',liveCall:true,paused:false}};}
 dispose(){if(this.disposed)return;this.disposed=true;this.detachWindows?.();this.detachWindows=null;clearInterval(this.timer);globalThis.window?.removeEventListener?.('pagehide',this.pagehide);this.connection.dispose();this.media?.dispose();this.output?.dispose();this.listeners.clear();}
}
export const createLiveCallRuntime=(engine,options)=>new LiveCallRuntime(engine,options);
