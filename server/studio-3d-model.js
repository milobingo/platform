import {v51ResultTimelineView} from './vlampie-v51-result-timeline.js';
import {programMediaClock} from './vlampie-v5-program-media.js';
import {isNativePresentationFixture} from './native-presentation-fixture.js';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {officialBallBinding} from '../public/official-audio.js';
import {publicVlampieV5Presentation} from './vlampie-v5-results.js';
import {programMediaPresenter} from './vlampie-v5-program-media.js';
import {presenterBinding,presenterSourceKey} from './vlampie-v5-presenter-model.js';

export const STUDIO_3D_SCHEMA=1;
export const STUDIO_3D_COMMANDS=Object.freeze(['camera.prepare','camera.framing','camera.take','camera.move','camera.move.prepare','camera.move.take','camera.move.pause','camera.move.resume','camera.move.cancel','camera.reset','light.preset','light.intensity','light.pulse','light.mode','actor.action','actor.look','actor.expression','actor.caption','actor.stop','decor.visibility','guest.door','effect.play','scene.cue']);
export const VLAMPIE_GRAND_MOVES=Object.freeze({'grand-opening':30000,'grand-intro':45000,'grand-finale':20000});
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
const id=value=>typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,79}$/.test(value);
export const studioProblem=(message,status=409,code='studio_3d')=>Object.assign(Error(message),{status,code});
export const studioHash=value=>createHash('sha256').update(value).digest('hex');
export function studioEnvironment(env){try{return new URL(env.APP_URL).origin;}catch{throw studioProblem('De studio-omgeving is niet ingesteld.',503,'studio_environment');}}
export function initialStudioShow(){return {version:1,revision:0,enabled:false,programme:{source:'2d',camera:null,confirmedAt:null,transition:null},preview:{camera:null},nativeCamera:null,presentation:{light:{mode:'auto',preset:null,intensity:1,overrideCueId:null},actors:{},decor:{},door:'closed'},grants:{},engine:null,compositor:null,commands:[],receipts:[],log:[]};}
export function studioShow(state,gameId){return state?.studio3d?.shows?.[gameId]||initialStudioShow();}
export function studioOnline(peer,now=Date.now()){return !!peer&&peer.lastSeen>now-10000;}
export function validateStudioOutputProof(proof,{privateBroadcast=false,source=null,now=Date.now(),heartbeat=false}={}){
 const base=['kind','source','scene','videoActive','audioOwner'],privateKind=proof?.kind==='private-whip-rehearsal',fields=privateKind?[...base,'width','height','fps','frameCounter','receivedAt','videoTrackId','audioTrackId']:base;
 if(!proof||(!privateKind&&proof.kind!=='obs-websocket')||privateKind&&!privateBroadcast||!['2d','3d'].includes(proof.source)||source&&proof.source!==source||typeof proof.scene!=='string'||!proof.scene.trim()||proof.scene.length>100||/[\p{Cc}]/u.test(proof.scene)||typeof proof.videoActive!=='boolean'||(!heartbeat&&(proof.videoActive!==true||proof.audioOwner!=='existing-output'))||heartbeat&&!['existing-output','invalid','none'].includes(proof.audioOwner)||Object.keys(proof).some(key=>!fields.includes(key)))throw studioProblem('De echte programmaontvanger heeft dit beeld en de bestaande uitzendmix nog niet bevestigd.',409,'output_proof');
 if(privateKind&&(proof.width!==1280||proof.height!==720||proof.fps!==30||!Number.isSafeInteger(proof.frameCounter)||proof.frameCounter<1||!Number.isSafeInteger(proof.receivedAt)||proof.receivedAt<=now-5000||proof.receivedAt>now+1000||!['videoTrackId','audioTrackId'].every(key=>typeof proof[key]==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(proof[key]))))throw studioProblem('De besloten 720p30-ontvangstmeting is verlopen of onvolledig.',409,'output_proof');
 return structuredClone(proof);
}
export function studioLog(show,kind,command,state,error='',now=Date.now()){
 show.log=[...(show.log||[]),{id:crypto.randomUUID(),at:now,kind,command,state,...(error?{error:String(error).replace(/[\p{Cc}]/gu,' ').slice(0,200)}:{})}].slice(-150);
}
export function validateStudioCapabilities(input,environment){
 if(!input||typeof input!=='object'||Array.isArray(input))throw studioProblem('De studio gaf geen geldige functiecatalogus.',400,'capabilities');
 const result={};for(const kind of ['cameras','moves','lights','actions','actors','expressions','decor','scenes','effects','functions','minigames','rehearsalMinigames']){
  const values=input[kind]??[];if(!Array.isArray(values)||values.length>80)throw studioProblem('De functiecatalogus is te groot.',400,'capabilities');
  const seen=new Set();result[kind]=values.map(entry=>{if(!entry||!id(entry.id)||typeof entry.label!=='string'||!entry.label.trim()||entry.label.length>100||/[\p{Cc}]/u.test(entry.label)||seen.has(entry.id))throw studioProblem('De functiecatalogus bevat een ongeldige functie.',400,'capabilities');seen.add(entry.id);return {id:entry.id,label:entry.label};});
 }
 for(const field of ['preview','programme']){
  const feed=input[field]||{kind:'none'};if(!['none','still','video'].includes(feed.kind))throw studioProblem('De monitorstatus is ongeldig.',400,'capabilities');
  if(feed.kind==='none'){result[field]={kind:'none'};continue;}
  let url;try{url=new URL(feed.url,environment);}catch{}
  if(!url||url.origin!==environment||!/^\/studio-3d\/monitor\/[a-zA-Z0-9_./-]+$/.test(url.pathname)||url.pathname.includes('..')||url.search||url.hash||url.username||url.password)throw studioProblem('Gebruik een beveiligde monitorfeed binnen deze omgeving.',400,'monitor_origin');
  result[field]={kind:feed.kind,url:url.pathname};
 }
 return result;
}
const exact=(payload,fields)=>{if(!payload||typeof payload!=='object'||Array.isArray(payload)||Object.keys(payload).some(key=>!fields.includes(key)))throw studioProblem('De studio-opdracht bevat ongeldige velden.',400,'command_payload');};
const member=(capabilities,kind,value)=>{if(!id(value)||!capabilities?.[kind]?.some(entry=>entry.id===value))throw studioProblem('Deze functie is niet beschikbaar in de gekoppelde Unreal-build.',409,'capability_missing');return value;};
export function validateStudioFraming(value){
 exact(value,['offset','fov']);exact(value.offset,['x','y','z']);
 if(Object.keys(value).length!==2||Object.keys(value.offset).length!==3||!['x','y','z'].every(key=>Number.isFinite(value.offset[key])&&Math.abs(value.offset[key])<=150)||!Number.isFinite(value.fov)||value.fov<15||value.fov>100)throw studioProblem('Gebruik een camera-offset van maximaal 150 cm en een beeldhoek van 15–100 graden.',400,'command_payload');
 return {offset:{x:value.offset.x,y:value.offset.y,z:value.offset.z},fov:value.fov};
}
export function validateStudioCommand(type,payload,capabilities){
 if(!STUDIO_3D_COMMANDS.includes(type))throw studioProblem('Deze functie hoort niet bij de beperkte studiocatalogus.',400,'command_type');
 member(capabilities,'functions',type);
 switch(type){
  case 'camera.prepare':case 'camera.framing':exact(payload,['camera','framing']);if(type==='camera.framing'&&payload.framing===undefined)throw studioProblem('Kies een geldige camerakadrering.',400,'command_payload');if(payload.framing!==undefined)member(capabilities,'functions','camera.framing');return {camera:member(capabilities,'cameras',payload.camera),...(payload.framing!==undefined?{framing:validateStudioFraming(payload.framing)}:{})};
  case 'camera.take':exact(payload,['camera','transition','durationMs','framing']);if(payload.framing!==undefined)member(capabilities,'functions','camera.framing');if(!['cut','blend'].includes(payload.transition)||!Number.isInteger(payload.durationMs)||payload.durationMs<0||payload.durationMs>5000)throw studioProblem('Kies een geldige cameraovergang.',400,'command_payload');return {camera:member(capabilities,'cameras',payload.camera),transition:payload.transition,durationMs:payload.durationMs,...(payload.framing!==undefined?{framing:validateStudioFraming(payload.framing)}:{})};
  case 'camera.move':exact(payload,['move']);return {move:member(capabilities,'moves',payload.move)};
  case 'camera.move.prepare':exact(payload,['move','moveId']);if(!uuid(payload.moveId)||!Object.hasOwn(VLAMPIE_GRAND_MOVES,payload.move))throw studioProblem('Kies een geldige Grand-beweging met een nieuwe identiteit.',400,'command_payload');return {move:member(capabilities,'moves',payload.move),moveId:payload.moveId};
  case 'camera.move.take':case 'camera.move.pause':case 'camera.move.resume':case 'camera.move.cancel':exact(payload,['moveId']);if(!uuid(payload.moveId))throw studioProblem('Deze bediening hoort niet bij de voorbereide Grand-beweging.',400,'command_payload');return {moveId:payload.moveId};
  case 'camera.reset':case 'light.pulse':exact(payload,[]);return {};
  case 'light.preset':exact(payload,['preset']);return {preset:member(capabilities,'lights',payload.preset)};
  case 'light.intensity':exact(payload,['value']);if(typeof payload.value!=='number'||!Number.isFinite(payload.value)||payload.value<0||payload.value>1)throw studioProblem('De lichtintensiteit ligt tussen 0 en 1.',400,'command_payload');return {value:payload.value};
  case 'light.mode':exact(payload,['mode']);if(!['auto','manual'].includes(payload.mode))throw studioProblem('Kies automatisch of handmatig licht.',400,'command_payload');return {mode:payload.mode};
  case 'actor.action':exact(payload,['actor','action']);return {actor:member(capabilities,'actors',payload.actor),action:member(capabilities,'actions',payload.action)};
  case 'actor.look':exact(payload,['actor','target']);if(!['camera','machine','desk','guest','audience'].includes(payload.target))throw studioProblem('Kies een geldige blikrichting.',400,'command_payload');return {actor:member(capabilities,'actors',payload.actor),target:payload.target};
  case 'actor.expression':exact(payload,['actor','expression']);return {actor:member(capabilities,'actors',payload.actor),expression:member(capabilities,'expressions',payload.expression)};
  case 'actor.caption':exact(payload,['actor','text']);if(typeof payload.text!=='string'||payload.text.length>500||/[\p{Cc}]/u.test(payload.text))throw studioProblem('Gebruik een caption van maximaal 500 tekens.',400,'command_payload');return {actor:member(capabilities,'actors',payload.actor),text:payload.text};
  case 'actor.stop':exact(payload,['actor']);return {actor:member(capabilities,'actors',payload.actor)};
  case 'decor.visibility':exact(payload,['target','visible']);if(typeof payload.visible!=='boolean')throw studioProblem('Kies de zichtbaarheid van het decor.',400,'command_payload');return {target:member(capabilities,'decor',payload.target),visible:payload.visible};
  case 'guest.door':exact(payload,['state']);if(!['open','closed'].includes(payload.state))throw studioProblem('Kies open of dicht.',400,'command_payload');member(capabilities,'decor','guest-door');return {state:payload.state};
  case 'effect.play':exact(payload,['effect']);return {effect:member(capabilities,'effects',payload.effect)};
  case 'scene.cue':exact(payload,['cue']);if(!['opening','rules','round-change','pause','call','finale','end'].includes(payload.cue))throw studioProblem('Ballen, controle en winnaars volgen uitsluitend de officiële spelstand.',400,'official_scene');return {cue:member(capabilities,'scenes',payload.cue)};
 }
}
export function studioGrant(ownerId,gameId,generation,role,environment,now=Date.now()){
 if(!['engine','compositor'].includes(role))throw studioProblem('Kies een studio- of uitvoerkoppeling.',400,'grant_role');
 const grantId=crypto.randomUUID(),token=Buffer.from(JSON.stringify({v:1,o:ownerId,g:gameId,i:grantId})).toString('base64url')+'.'+randomBytes(32).toString('base64url');
 return {token,grant:{id:grantId,hash:studioHash(token),gameId,generation,role,environment,createdAt:now,expiresAt:now+4*60*60*1000}};
}
export function studioTokenBinding(token){
 if(typeof token!=='string'||token.length>1024||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]{43}$/.test(token))throw studioProblem('De studiokoppeling is niet geldig.',401,'grant_invalid');
 let value;try{value=JSON.parse(Buffer.from(token.split('.')[0],'base64url').toString('utf8'));}catch{}
 if(value?.v!==1||typeof value.o!=='string'||value.o.length<1||value.o.length>100||!uuid(value.g)||!uuid(value.i)||Object.keys(value).some(key=>!['v','o','g','i'].includes(key)))throw studioProblem('De studiokoppeling is niet geldig.',401,'grant_invalid');return value;
}
export function verifyStudioGrant(token,show,state,environment,now=Date.now()){
 const binding=studioTokenBinding(token),grant=Object.values(show.grants||{}).find(value=>value.id===binding.i),hash=studioHash(token);
 if(!grant||grant.hash?.length!==64||!timingSafeEqual(Buffer.from(grant.hash),Buffer.from(hash))||grant.gameId!==binding.g||grant.environment!==environment||grant.expiresAt<=now||grant.generation!==state.producer?.generation||state.producer?.gameId!==binding.g||show.enabled!==true)throw studioProblem('De studiokoppeling is verlopen of ingetrokken. Koppel opnieuw vanuit deze show.',401,'grant_expired');
 return grant;
}
export function studioVersion(game,show){return {game:game.revision||1,studio:show.revision||0};}
export function studioCameraMove(show,now=Date.now()){
 const move=show.cameraMove;if(!move)return null;
 const positionMs=Math.min(move.durationMs,Math.max(0,move.positionMs+(move.status==='running'?Math.max(0,now-move.startedAt):0)));
 return {id:move.id,move:move.move,status:move.status==='running'&&positionMs>=move.durationMs?'finished':move.status,positionMs:Math.round(positionMs),durationMs:move.durationMs,...(move.pauseReason?{pauseReason:move.pauseReason}:{})};
}
export function settleStudioCameraMove(show,game,now=Date.now(),{recovering=false}={}){
 if(!show.cameraMove||show.cameraMove.status!=='running')return;
 const s=game.state||{},held=!!(game.cancelledAt||game.status==='finished'||s.paused||s.drawHold||s.callId||s.window?.status==='open'||s.resultId||s.phase==='result'||s.phase==='minigame');
 const at=recovering?Math.max(show.cameraMove.startedAt,Math.min(now,(show.engine?.lastSeen||show.cameraMove.startedAt)+10000)):now,view=studioCameraMove(show,at);
 if(view.status==='finished'||held||recovering){show.cameraMove={...view,status:view.status==='finished'?'finished':'paused',pauseReason:recovering?'studio-reconnected':held?'show-hold':null};}
}
export function studio3dProjection(game,state,show,environment){
 const s=game.state||{},official=officialBallBinding(game),drawn=[...new Set((s.drawn||[]).filter(n=>Number.isInteger(n)&&n>=1&&n<=75))];
 const block=game.plan?.blocks?.[s.blockIndex],cueConfig=block?.studio3d;
 const currentCue=block?{id:String(block.id||''),type:String(block.type||''),...(cueConfig?{studio3d:Object.fromEntries(['camera','light','action','expression','effect','transition','transitionMs'].filter(key=>key==='transitionMs'?Number.isInteger(cueConfig[key])&&cueConfig[key]>=0&&cueConfig[key]<=5000:typeof cueConfig[key]==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,79}$/.test(cueConfig[key])).map(key=>[key,cueConfig[key]]))}:{})}:null;
 const round=game.plan?.blocks?.filter(block=>block.type==='round')[s.roundIndex],goal=round?.goals?.[s.goalIndex],pattern=game.plan?.patterns?.find(entry=>entry.id===goal?.patternId);
 const hold=game.cancelledAt?'cancelled':game.status==='finished'?'ended':s.drawHold||s.callId?'call':s.window?.status==='open'?'bingo-window':s.resultId||s.phase==='result'?'result':s.phase==='minigame'?'minigame':s.paused?'pause':null;
 const scene=game.cancelledAt||game.status==='finished'?'end':hold==='call'?'call':hold==='bingo-window'?'checking':hold==='result'?(game.studioProfile==='duindorp-v22'?'checking':'winner'):hold==='minigame'?'minigame':hold==='pause'?'pause':s.pending?'spin':game.status==='running'?'drawing':'standby';
 const now=Date.now(),v5=game.studioProfile==='duindorp-v22';
 const ordinarySpeaking=!hold&&state.producer?.gameId===game.id&&state.snapshot?.gameId===game.id&&state.routing===true&&state.output?.audioReady===true&&state.output.until>now&&state.output.generation===state.producer?.generation&&state.output?.voiceAck?.status==='playing'&&state.output?.voiceAck?.id===state.voice?.id;
 const liveCallSpeaking=isNativePresentationFixture(game)&&hold==='call'&&state.snapshot?.liveCall?.phase==='live'&&state.snapshot.liveCall.id===(s.drawHold?.callId||s.callId)&&state.snapshot.liveCall.gameId===game.id;
 const currentV5Output=v5&&(!hold||liveCallSpeaking)&&state.producer?.gameId===game.id&&state.producer.until>now&&state.snapshot?.gameId===game.id&&state.routing===true&&state.output?.audioReady===true&&state.output.until>now&&state.output.at>now-1500&&state.output.generation===state.producer.generation&&state.output.seq>0;
 const activeMedia=currentV5Output?game.vlampieV5Media?.queue?.find(cue=>cue.id===game.vlampieV5Media?.programme?.activeCueId):null;
 const presenterDraft=activeMedia&&game.v5Presenter?.drafts?.find(draft=>draft.sceneId===activeMedia.presenterSceneId),presenterScene=activeMedia&&game.plan.blocks.find(scene=>scene.id===activeMedia.presenterSceneId);
 const approvedPresenter=presenterDraft&&presenterScene&&presenterDraft.sourceKey===presenterSourceKey(presenterScene)&&presenterDraft.approval?.binding===studioHash(presenterBinding(presenterDraft));
 const preparedPresenter=approvedPresenter&&programMediaPresenter(game,activeMedia,{id:state.output.id,generation:state.output.generation},{playing:true});
 const speaking=v5?!!currentV5Output&&(ordinarySpeaking||!!preparedPresenter||liveCallSpeaking&&Number(state.output?.meters?.voice)>.01):ordinarySpeaking;
 const mouth=speaking?Math.max(0,Math.min(1,Number(v5?state.output?.meters?.voice:state.output?.meters?.voice??state.snapshot?.mouth)||0)):0;
 const callPresentation=game.v51CallPresentation,callMagic=liveCallSpeaking&&callPresentation?.version===1&&callPresentation.callId===state.snapshot.liveCall.id&&typeof callPresentation.magicId==='string'&&['stars','bubbles'].includes(callPresentation.choice)&&callPresentation.effectId==='call-'+callPresentation.choice&&!callPresentation.endedAt&&Number.isSafeInteger(callPresentation.startedAt)&&callPresentation.startedAt<=now&&now-callPresentation.startedAt<callPresentation.durationMs&&callPresentation.durationMs===(callPresentation.choice==='stars'?9000:6000)?{version:1,callId:callPresentation.callId,magicId:callPresentation.magicId,choice:callPresentation.choice,startedAt:callPresentation.startedAt,durationMs:callPresentation.durationMs,elapsedMs:now-callPresentation.startedAt,boundToLiveCall:true}:null;
 const timeline=game.v51ResultTimeline?.generation===state.producer?.generation?v51ResultTimelineView(game,programMediaClock(game),now):null,activeResult=timeline&&game.results.find(r=>r.id===timeline.resultId);
 const announced=activeResult||(game.studioProfile==='duindorp-v22'&&s.resultId?null:[...(game.results||[])].reverse().find(result=>result.acknowledged===true));
 const entrant=value=>({name:String(value?.name||'').slice(0,100),ticket:String(value?.ticket||'').slice(0,100)});
 const result=announced?{id:announced.id,type:announced.type,roundIndex:announced.roundIndex,goalIndex:announced.goalIndex,minigame:announced.minigame||null,pattern:{id:announced.pattern?.id||null,title:String(announced.pattern?.title||'').slice(0,100)},prize:{title:String(announced.prize?.title||'').slice(0,100)},winner:entrant(announced.winner),entrants:(announced.entrants||[]).map(entrant),acknowledged:announced.acknowledged===true,...(activeResult?{presentationAuthorized:true,presentationId:timeline.presentationId,clockId:timeline.clockId}:{}),acknowledgedAt:announced.acknowledgedAt||null,presenting:game.studioProfile==='duindorp-v22'?state.producer?.gameId===game.id&&announced.roundIndex===s.roundIndex&&announced.goalIndex===s.goalIndex&&announced.epoch===s.epoch&&show.resultPresentations?.[announced.id]?.resultId===announced.id&&show.resultPresentations[announced.id].epoch===s.epoch&&show.resultPresentations[announced.id].mode==='native'&&show.resultPresentations[announced.id].nativeStatus==='applied':state.producer?.gameId===game.id&&['winner','minigame'].includes(state.show?.scene)&&state.show?.gameStage?.result?.id===announced.id&&announced.roundIndex===s.roundIndex&&announced.goalIndex===s.goalIndex}:null;
 const presentationSceneMap={opening:'opening',rules:'intro','round-change':'intro',intro:'intro',prize:'prize',gallery:'gallery',beach:'beach',call:'caller',finale:'finale',end:'wait'};
 const presentationScene=v5&&state.producer?.gameId===game.id&&state.snapshot?.gameId===game.id?(state.show?.scene==='winner'&&result?.acknowledged&&result.roundIndex===s.roundIndex&&result.goalIndex===s.goalIndex&&state.show?.gameStage?.result?.id===result.id?'bingo':presentationSceneMap[state.show?.scene]||null):null;
 const currentPrize=v5?game.plan?.prizes?.find(entry=>entry.id===goal?.prizeId):null;
 const presentation=show.presentation||initialStudioShow().presentation;
 const privateBroadcast=v5&&game.privateBroadcast===true&&show.grants?.engine?.id&&show.engine?.id?{version:1,id:show.grants.engine.id,gameId:game.id,engineId:show.engine.id,generation:state.producer?.generation||0,mode:'private-rehearsal',expiresAt:Math.min(game.privateBroadcastExpiresAt,show.grants.engine.expiresAt)}:null;
 const restoredLight={...presentation.light};if(restoredLight.mode==='auto'&&restoredLight.overrideCueId!==(block?.id||null)){restoredLight.overrideCueId=null;restoredLight.preset=typeof cueConfig?.light==='string'?cueConfig.light:null;}
 return {schemaVersion:1,...(game.studioProfile==='duindorp-v22'?{profile:'duindorp-v22',brandId:'vlampie',scope:'private-rehearsal'}:{}),gameId:game.id,environment,generation:state.producer?.generation||0,...(privateBroadcast?{privateBroadcast}:{}),version:studioVersion(game,show),roundIndex:Number.isInteger(s.roundIndex)?s.roundIndex:-1,goalIndex:Number.isInteger(s.goalIndex)?s.goalIndex:0,epoch:typeof s.epoch==='string'?s.epoch:'',drawn,lastNumber:official?.number??drawn.at(-1)??null,commitId:official?.commitId??null,phase:String(s.phase||'lobby'),hold,scene,pattern:pattern?{id:pattern.id,title:String(pattern.title||'').slice(0,100),cells:(pattern.cells||[]).filter(n=>Number.isInteger(n)&&n>=0&&n<25),freeCenter:pattern.freeCenter!==false,variant:['fixed','rows','doubleRows'].includes(pattern.variant)?pattern.variant:'fixed'}:null,programme:{source:show.programme.source,camera:show.nativeCamera,...(show.nativeFraming?{framing:validateStudioFraming(show.nativeFraming)}:{})},preview:{camera:show.preview.camera,...(show.preview.framing?{framing:validateStudioFraming(show.preview.framing)}:{}),...(show.preview.move?{move:structuredClone(show.preview.move)}:{})},...(v5?{cameraMove:studioCameraMove(show,now)}:{}),audio:{owner:'existing-output',speaking,mouth},...(isNativePresentationFixture(game)?{callMagic,...(timeline?{resultTimeline:timeline}:{})}:{}),result,...(v5?{presentationScene,prize:currentPrize?{title:String(currentPrize.title||'').slice(0,100),sponsor:String(currentPrize.sponsor||'').slice(0,100),model:['cup','ticket','box'].includes(currentPrize.model)?currentPrize.model:'box'}:null}:{}),studio:{light:restoredLight,actors:presentation.actors,decor:presentation.decor,door:presentation.door},currentCue,replayEffects:false};
}
export function studioStatus(game,state,show,environment,now=Date.now()){
 const transition=show.programme.transition?structuredClone(show.programme.transition):null;
 if(transition&&!['confirmed','failed'].includes(transition.status)&&transition.expiresAt<=now){transition.status='failed';transition.error='De overgang is niet op tijd bevestigd. De vorige uitzendbron blijft gekozen.';}
 const peer=(value,role)=>value?{connected:studioOnline(value,now)&&show.grants?.[role]?.generation===state.producer?.generation&&show.grants?.[role]?.expiresAt>now,build:value.build||'',lastSeen:value.lastSeen||0,appliedVersion:value.appliedVersion||null,...(value.outputProof?{outputProof:value.outputProof}:{}),capabilities:value.capabilities||null}:null;
 return {version:1,...(game.studioProfile==='duindorp-v22'?{profile:'duindorp-v22',brandId:'vlampie',scope:'private-rehearsal',resultPresentation:publicVlampieV5Presentation(game,show)}:{}),gameId:game.id,available:true,enabled:show.enabled===true,producer:state.producer?{id:state.producer.id,instanceId:state.producer.instanceId,generation:state.producer.generation,until:state.producer.until}:null,programme:{...show.programme,transition,outputStatus:!studioOnline(show.compositor,now)||show.grants?.compositor?.generation!==state.producer?.generation||show.grants?.compositor?.expiresAt<=now?'disconnected':!show.compositor.outputProof||show.compositor.outputProof.at<=now-10000?'unknown':show.compositor.outputProof.source===show.programme.source&&show.compositor.outputProof.videoActive&&show.compositor.outputProof.audioOwner==='existing-output'?'verified':'mismatch'},preview:show.preview,...(game.studioProfile==='duindorp-v22'?{cameraMove:studioCameraMove(show,now)}:{}),engine:peer(show.engine,'engine'),compositor:peer(show.compositor,'compositor'),snapshot:studio3dProjection(game,state,show,environment),commands:(show.commands||[]).map(({id,sequence,type,payload,status,nativeStatus,outputStatus,error,createdAt,expiresAt})=>({id,sequence,type,payload,status,nativeStatus,outputStatus,error,createdAt,expiresAt})),log:show.log||[],grants:Object.fromEntries(Object.entries(show.grants||{}).map(([role,grant])=>[role,{id:grant.id,expiresAt:grant.expiresAt,generation:grant.generation}]))};
}
export const validStudioUuid=uuid;
