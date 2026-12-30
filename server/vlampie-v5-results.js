import {v51NativeGeometry,assertV51ResultEnd} from './vlampie-v51-result.js';
import {v51ResultTimelineView} from './vlampie-v51-result-timeline.js';
import {programMediaClock} from './vlampie-v5-program-media.js';
import {isNativePresentationFixture} from './native-presentation-fixture.js';
import {vlampieV22Profile,VLAMPIE_V22_GAMES} from './vlampie-v5-minigames.js';
import {officialBallBinding} from '../public/official-audio.js';
import {isNativePresentationBroadcast} from './native-presentation-policy.js';
import {isVlampieV5BroadcastShow,vlampieV5Configuration} from './vlampie-v5-policy.js';

export const V51_NATIVE_PREPARATION_RETRIES=2;
const fail=(message,code='v5_result',status=409)=>{throw Object.assign(Error(message),{status,code});};
const current=(game,resultId)=>{
 if(!vlampieV22Profile(game))fail('Deze uitslag hoort niet bij het toegelaten Duindorp-profiel.','studio_profile',403);
 const result=game.results?.find(result=>result.id===resultId);
 if(!result||game.state.resultId!==resultId||result.acknowledged||result.epoch!==game.state.epoch||result.roundIndex!==game.state.roundIndex||result.goalIndex!==game.state.goalIndex||game.state.window?.status==='open'||game.state.pending||game.state.callId||game.state.drawHold)fail('Deze definitieve uitslag staat niet klaar voor presentatie. Vernieuw de actuele show.','v5_result_stale');
 return result;
};
export function prepareVlampieV5Result(game,show,resultId,now=Date.now()){
 const result=current(game,resultId),prior=show.resultPresentations?.[resultId];if(prior)return prior;
 if(!result.winner?.bookId||!Array.isArray(result.entrants)||!result.entrants.length||result.entrants.length>4000||!result.entrants.some(entry=>entry.bookId===result.winner.bookId))fail('De officiële finalisten en winnaar zijn niet volledig vastgelegd.','v5_result_invalid');
 const seen=new Set(),entrants=result.entrants.map(entry=>{if(typeof entry.bookId!=='string'||seen.has(entry.bookId))fail('De officiële finalisten bevatten geen unieke kaartidentiteiten.','v5_result_invalid');seen.add(entry.bookId);return {id:crypto.randomUUID(),label:String(entry.name||'Deelnemer').slice(0,100),ticket:String(entry.ticket||'').slice(0,20)};});
 const winnerId=entrants[result.entrants.findIndex(entry=>entry.bookId===result.winner.bookId)].id,entry=VLAMPIE_V22_GAMES.find(entry=>entry.id===result.minigame),fits=entry&&entrants.length>=entry.minimumEntrants&&entrants.length<=entry.maximumEntrants;
 const connected=show.engine?.lastSeen>now-10000,approved=!!fits&&connected&&show.engine.capabilities?.minigames?.some(capability=>capability.id===entry.id),rehearsalOnly=!approved&&!!fits&&connected&&game.privateBroadcast===true&&show.engine.capabilities?.rehearsalMinigames?.some(capability=>capability.id===entry.id),native=approved||rehearsalOnly,seed=crypto.getRandomValues(new Uint32Array(1))[0];
 const preparation={version:1,id:crypto.randomUUID(),profile:'duindorp-v22',gameId:game.id,resultId,roundIndex:result.roundIndex,goalIndex:result.goalIndex,epoch:result.epoch,gameCode:fits?entry.id:null,durationSeconds:fits?({plingo:60,race:55,stack:75,wheel:40,case:60,pusher:75,midnight:30}[entry.id]):null,mode:native?'native':'announcement',...(rehearsalOnly?{rehearsalOnly:true}:{}),fallbackReason:native?null:!fits?'Geen ingeschakeld V22-spel past bij alle officiële finalisten.':'De gekoppelde studio meldt geen werkende uitvoering voor dit beslisspel.',entrants,winnerId,seed,preparedAt:now,nativeStatus:'prepared',receivedAt:null,appliedAt:null,error:null};
 show.resultPresentations={...(show.resultPresentations||{}),[resultId]:preparation};return preparation;
}
/** Conscious recovery of a preparation that never reached native playback.
 * This changes presentation readiness only; the original draw, mapping, seed
 * and official outcome stay byte-for-byte unchanged. No timeline is started. */
export function recoverV51NativePresentation(game,show,body,{env,operator,generation},now=Date.now()){
 if(!isNativePresentationBroadcast(env,game)||game.status!=='running'||game.cancelledAt)fail('Dit herstel hoort alleen bij de actieve besloten V5.1-show.','v51_result_recovery_scope',403);
 const allowed=['action','requestId','clientId','instanceId','generation','resultId','presentationId','confirmed','reason'];
 if(body.confirmed!==true||typeof body.reason!=='string'||!body.reason.trim()||body.reason.length>200||/[\p{Cc}]/u.test(body.reason)||Object.keys(body).some(key=>!allowed.includes(key)))fail('Bevestig het herstel van dezelfde uitslag met een korte reden.','v51_result_recovery_confirmation',400);
 const result=current(game,body.resultId),prep=show.resultPresentations?.[result.id];
 const failed=prep?.mode==='native'&&prep.nativeStatus==='failed',announcement=prep?.mode==='announcement'&&prep.nativeStatus==='prepared'&&!prep.receivedAt;
 if(!prep||typeof prep.id!=='string'||prep.id!==body.presentationId||prep.gameId!==game.id||prep.resultId!==result.id||!failed&&!announcement||prep.appliedAt!=null||prep.nativeGeometry||prep.nativeComplete||prep.timeline||prep.released||game.v51ResultTimeline?.resultId===result.id||prep.epoch!==result.epoch||prep.roundIndex!==result.roundIndex||prep.goalIndex!==result.goalIndex||prep.gameCode!==result.minigame)fail('Deze uitslag is al native voorbereid of gestart. Herstel kan haar niet opnieuw afspelen.','v51_result_recovery_state');
 const entry=VLAMPIE_V22_GAMES.find(entry=>entry.id===result.minigame),winnerIndex=result.entrants?.findIndex(entrant=>entrant.bookId===result.winner?.bookId);
 if(!entry||winnerIndex<0||!Number.isSafeInteger(prep.seed)||prep.seed<0||prep.seed>0xffffffff||!Array.isArray(prep.entrants)||prep.entrants.length!==result.entrants.length||prep.entrants.some((entrant,index)=>entrant.label!==String(result.entrants[index].name||'Deelnemer').slice(0,100)||entrant.ticket!==String(result.entrants[index].ticket||'').slice(0,20))||prep.winnerId!==prep.entrants[winnerIndex]?.id||result.entrants.length<entry.minimumEntrants||result.entrants.length>entry.maximumEntrants)fail('De vastgelegde voorbereiding komt niet overeen met de officiële uitslag.','v51_result_recovery_binding');
 const engine=show.engine,grant=show.grants?.engine,approved=engine?.capabilities?.minigames?.some(capability=>capability.id===entry.id),rehearsal=engine?.capabilities?.rehearsalMinigames?.some(capability=>capability.id===entry.id);
 if(!engine?.id||!Number.isSafeInteger(engine.lastSeen)||engine.lastSeen<=now-10000||engine.lastSeen>now+1000||grant?.generation!==generation||!Number.isSafeInteger(grant.expiresAt)||grant.expiresAt<=now||!approved&&!rehearsal)fail('Herstel eerst de echte Unreal-koppeling met dit beslisspel. De 2D-bekendmaking blijft beschikbaar.','v51_result_recovery_engine');
 if(failed){
  const priorTimeline=game.v51ResultTimeline,announcedPrior=priorTimeline?.version===1&&priorTimeline.gameId===game.id&&priorTimeline.status==='announced'&&priorTimeline.resultId!==result.id&&priorTimeline.presentationId!==prep.id&&game.results.some(previous=>previous.id===priorTimeline.resultId&&previous.acknowledged===true&&previous.epoch===priorTimeline.epoch&&previous.roundIndex===priorTimeline.roundIndex&&previous.goalIndex===priorTimeline.goalIndex);
  const attempts=prep.failedPreparations||[],compositor=show.compositor,compositorGrant=show.grants?.compositor,proof=compositor?.outputProof,transition=show.programme?.transition,fresh=value=>Number.isSafeInteger(value)&&value>now-10000&&value<=now+1000;
  if(!Array.isArray(attempts)||attempts.length>=V51_NATIVE_PREPARATION_RETRIES)fail('Het maximum aantal nieuwe native voorbereidingen is bereikt. Gebruik de gewone 2D-bekendmaking.','v51_result_recovery_limit');
  if(prep.receivedAt!=null&&(!Number.isSafeInteger(prep.receivedAt)||prep.receivedAt<prep.preparedAt||prep.receivedAt>now+1000)||priorTimeline&&!announcedPrior||show.programme?.source!=='2d'||transition&&!['confirmed','failed'].includes(transition.status)||!compositor?.id||!fresh(compositor.lastSeen)||compositorGrant?.generation!==generation||!Number.isSafeInteger(compositorGrant.expiresAt)||compositorGrant.expiresAt<=now||!fresh(proof?.at)||proof.source!=='2d'||proof.videoActive!==true||proof.audioOwner!=='existing-output')fail('Herstel pas nadat het actuele 2D-programmabeeld door de uitzendbrug is bevestigd.','v51_result_recovery_output');
  // Keep the entire failed attempt, without recursively copying its archive.
  // The new native request has a new ID; every old ACK remains invalid.
  const previous=structuredClone(prep);delete previous.failedPreparations;
  const next={...structuredClone(prep),id:crypto.randomUUID(),preparedAt:now,nativeStatus:'prepared',receivedAt:null,appliedAt:null,error:null,fallbackReason:null,failedPreparations:[...structuredClone(attempts),{at:now,operator,generation,reason:body.reason.trim(),engineId:engine.id,presentation:previous}]};
  if(approved)delete next.rehearsalOnly;else next.rehearsalOnly=true;
  show.resultPresentations[result.id]=next;return next;
 }
 const previous={mode:prep.mode,fallbackReason:prep.fallbackReason,preparedAt:prep.preparedAt};
 prep.recoveries=[...(prep.recoveries||[]),{at:now,operator,generation,reason:body.reason.trim(),previous,engineId:engine.id}].slice(-10);
 prep.mode='native';prep.fallbackReason=null;prep.error=null;if(approved)delete prep.rehearsalOnly;else prep.rehearsalOnly=true;
 return prep;
}
export function publicVlampieV5Presentation(game,show){
 if(!vlampieV22Profile(game))return null;
 const resultId=game.state.resultId||[...(game.results||[])].reverse().find(result=>result.acknowledged&&show.resultPresentations?.[result.id])?.id,preparation=show.resultPresentations?.[resultId];if(!preparation)return null;
 return {id:preparation.id,resultId:preparation.resultId,gameCode:preparation.gameCode,mode:preparation.mode,...(preparation.rehearsalOnly?{rehearsalOnly:true}:{}),fallbackReason:preparation.fallbackReason,entrantCount:preparation.entrants.length,nativeStatus:preparation.nativeStatus,preparedAt:preparation.preparedAt,receivedAt:preparation.receivedAt,appliedAt:preparation.appliedAt,error:preparation.error,...(isNativePresentationFixture(game)?{preparationRetryCount:preparation.failedPreparations?.length||0,preparationRetryLimit:V51_NATIVE_PREPARATION_RETRIES,nativeGeometry:preparation.nativeGeometry||null,nativeComplete:preparation.nativeComplete||null,timeline:v51ResultTimelineView(game,programMediaClock(game))}:{}),released:game.results.some(result=>result.id===preparation.resultId&&result.acknowledged===true)};
}
export function privateVlampieV5Presentation(game,show,resultId){
 current(game,resultId);const prep=show.resultPresentations?.[resultId];if(!prep)fail('Bereid deze uitslag eerst bewust voor vanuit de regie.','v5_result_unprepared');
 return Object.fromEntries(['version','id','profile','gameId','resultId','roundIndex','goalIndex','epoch','gameCode','durationSeconds','mode','fallbackReason','entrants','winnerId','seed','preparedAt',...(prep.rehearsalOnly?['rehearsalOnly']:[])].map(key=>[key,structuredClone(prep[key])]));
}
export function acknowledgeVlampieV5Presentation(game,show,body,now=Date.now()){
 current(game,body.resultId);const prep=show.resultPresentations?.[body.resultId];
 if(!prep||prep.id!==body.presentationId||!['accepted','applied','failed'].includes(body.status))fail('Deze presentatieterugmelding hoort niet bij de voorbereide uitslag.','v5_presentation_ack');
 if(body.error!==undefined&&(typeof body.error!=='string'||body.error.length>200||/[\p{Cc}]/u.test(body.error)))fail('De presentatiefoutmelding is ongeldig.','v5_presentation_ack',400);
 if(prep.mode!=='native')fail('Deze uitslag gebruikt de gewone 2D-bekendmaking. De engine mag geen native toepassing bevestigen.','v5_presentation_fallback');
 if(prep.nativeStatus===body.status)return;
 if(['applied','failed'].includes(prep.nativeStatus))fail('Deze native presentatiestap heeft al een definitieve terugmelding.','v5_presentation_final');
 if(body.status==='applied'&&prep.nativeStatus!=='accepted')fail('Bevestig eerst de ontvangst, daarna de daadwerkelijke toepassing.','v5_presentation_order');
 if(body.status==='applied'&&isNativePresentationFixture(game))prep.nativeGeometry=v51NativeGeometry(body.observed);
 prep.nativeStatus=body.status;if(body.status==='accepted')prep.receivedAt=now;if(body.status==='applied')prep.appliedAt=now;if(body.status==='failed')prep.error=body.error||'De studio kon deze presentatie niet toepassen.';
}
export function fallbackVlampieV5Presentation(game,show,resultId,presentationId){
 current(game,resultId);const prep=show.resultPresentations?.[resultId];if(!prep||prep.id!==presentationId)fail('Bereid de actuele uitslag eerst voor.','v5_result_unprepared');
 prep.mode='announcement';prep.fallbackReason='De regie kiest bewust de gewone 2D-bekendmaking.';return prep;
}
export function assertVlampieV5ResultRelease(game,show,body){
 const result=game.results?.find(result=>result.id===body.resultId);
 if(result?.acknowledged)return;
 current(game,body.resultId);const prep=show.resultPresentations?.[body.resultId];
 if(!prep||prep.id!==body.v5PresentationId||body.revealConfirmed!==true)fail('Bereid de uitslag eerst voor en bevestig het officiële onthullingsmoment.','v5_result_unprepared');
 if(prep.mode==='native'&&prep.nativeStatus!=='applied')fail('De native presentatie is nog niet toegepast. Kies zo nodig de gewone 2D-bekendmaking.','v5_presentation_waiting');
 if(prep.mode==='native'&&isNativePresentationFixture(game))assertV51ResultEnd(game,show,body);
 if(prep.mode==='announcement'&&body.fallbackConfirmed!==true)fail('Bevestig dat de gewone 2D-bekendmaking klaarstaat.','v5_fallback_confirmation');
}

// V5 cannot relay a host-only prepared result through the existing generic
// output envelope. The renderer gets confirmed balls and announced results.
export function vlampieV5ProgramProjection(inputSnapshot,inputShow,game,env={}){
 const ball=officialBallBinding(game),unreleased=game.results?.some(result=>result.id===game.state.resultId&&!result.acknowledged),pick=(input,fields)=>Object.fromEntries(fields.filter(key=>input&&Object.hasOwn(input,key)).map(key=>[key,structuredClone(input[key])]));
 const visualFields=['production','gameId','gameTitle','cancelledAt','audioPreparation','backgroundMusic','gameStatus','hostId','guestId','cohostId','speakerId','camera','movingCamera','cameraTransition','cameraDuration','motion','speaking','speechActive','voiceMode','outputRouting','mouth','caption','roundTitle','pattern','paused','magic','theme','scene','showCue','movement','gestureEnergy','idleMotion','lipSync','blink','effects','lightShow','lookAt','bingoPending','bingoElapsed','bingoDrawn','bingoNumber','sceneRevision','characterSettings'];
 const showFields=['brandId','scene','sceneRevision','transition','transitionMs','rules','rulePage','roundPatterns','goalIndex','patternPage','age','duration','flow','paused','preview','title','round','pattern','prize','pauseMinutes','countdown','drawnCount','lookAt','audience','reducedMotion','planKind','planTitle','patternCells','patternFreeCenter','patternVariant','prizeImage','prizeDescription','externalHold','drawBlocked','kind','endAfter'];
 const show=pick(inputShow,showFields),snapshot=pick(inputSnapshot,visualFields);show.brandId='vlampie';show.number=ball?.number??game.state.drawn.at(-1)??null;snapshot.production='vlampie';snapshot.vlampieV5={version:1,profile:'duindorp-v22',media:true};snapshot.gameId=game.id;snapshot.drawn=[...game.state.drawn];snapshot.lastNumber=show.number;snapshot.officialBall=ball;
 if(isVlampieV5BroadcastShow(env,game))snapshot.vlampieV5.privateBroadcast={version:1,gameId:game.id,expiresAt:vlampieV5Configuration(env,game.id).expiresAt};
 // Keep only the matching public live marker across the output sanitizer. The
 // native mouth/effect gate needs it; guest names, context and tracks do not.
 const liveCall=inputSnapshot?.liveCall,heldCall=game.state.drawHold?.callId||game.state.callId;
 if(isNativePresentationBroadcast(env,game)&&liveCall?.phase==='live'&&liveCall.gameId===game.id&&liveCall.id===heldCall&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(heldCall||''))snapshot.liveCall={id:heldCall,gameId:game.id,phase:'live'};
 const result=[...(game.results||[])].reverse().find(result=>result.acknowledged===true);
 if(!unreleased&&result&&inputShow?.gameStage?.result?.id===result.id){const entrant=entry=>({name:String(entry.name||'').slice(0,100),ticket:String(entry.ticket||'').slice(0,20)});show.gameStage={type:'winner',result:{id:result.id,minigame:result.minigame,winner:entrant(result.winner),entrants:result.entrants.map(entrant),prize:{title:String(result.prize?.title||'').slice(0,100)}}};show.winner=result.winner.name;}
 const timeline=isNativePresentationBroadcast(env,game)?v51ResultTimelineView(game,programMediaClock(game)):null;if(timeline)snapshot.vlampieV5.resultTimeline=timeline;
 if(unreleased){show.scene=timeline?'minigame':'checking';show.paused=timeline?!timeline.playing:show.paused;show.gameStage=null;show.winner='';snapshot.scene=timeline?'minigame':'checking';snapshot.paused=timeline?!timeline.playing:snapshot.paused;snapshot.caption='De officiële uitslag wordt voorbereid.';snapshot.speaking=false;snapshot.speechActive=false;snapshot.mouth=0;}
 else if(game.state.pending){snapshot.caption='De molen draait…';if(show.scene==='reveal')show.scene='draw';if(snapshot.scene==='reveal')snapshot.scene='draw';}
 snapshot.bingoNumber=show.number;snapshot.show=structuredClone(show);return {snapshot,show,unreleased};
}
