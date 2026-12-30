import {isNativePresentationBroadcast} from './native-presentation-policy.js';
import {programMediaClock} from './vlampie-v5-program-media.js';
import {v51ActiveResultTimeline,v51ResultTimelineView} from './vlampie-v51-result-timeline.js';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v),hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const fail=(message,code='v51_result_timeline')=>{throw Object.assign(Error(message),{status:409,code});};
const fresh=(at,now,age)=>Number.isSafeInteger(at)&&at>now-age&&at<=now+200;
const lease=(until,now)=>Number.isSafeInteger(until)&&until>now;
export function v51NativeGeometry(observed){
 if(!observed||!Number.isSafeInteger(observed.frameCount)||observed.frameCount<30||observed.frameCount>3600||observed.frameRate!==30||!hash(observed.geometrySha256)||!hash(observed.nativeBuildSha256))fail('De werkelijk geladen native framegeometrie ontbreekt.');
 return {frameCount:observed.frameCount,frameRate:30,durationMs:Math.round(observed.frameCount/30*1000),geometrySha256:observed.geometrySha256,nativeBuildSha256:observed.nativeBuildSha256};
}
export function startV51NativeResult(game,state,body,env,now=Date.now()){
 if(!isNativePresentationBroadcast(env,game))fail('Deze presentatieroute is alleen voor de nieuwe besloten V5.1-show.');
 const s=game.state,r=game.results.find(r=>r.id===body.resultId),show=state.studio3d?.shows?.[game.id],p=show?.resultPresentations?.[body.resultId],producer=state.producer;
 if(!fresh(show?.engine?.lastSeen,now,10000)||!fresh(show?.compositor?.outputProof?.at,now,5000)||!lease(producer?.until,now)||!lease(state.output?.until,now)||!lease(show?.grants?.engine?.expiresAt,now)||!Number.isSafeInteger(show?.compositor?.outputProof?.frameCounter)||show.compositor.outputProof.frameCounter<0)fail('De native start mist actuele geldige lease- of framewaarnemingen.');
 if(game.status!=='running'||game.cancelledAt||!r||r.acknowledged||r.epoch!==s.epoch||s.resultId!==r.id||s.pending||s.callId||s.drawHold||s.window?.status==='open'||body.revealConfirmed!==true||p?.id!==body.v5PresentationId||p.mode!=='native'||p.nativeStatus!=='applied'||p.epoch!==s.epoch||producer?.id!==body.regieId||producer.instanceId!==body.instanceId||producer.generation!==body.generation||producer.gameId!==game.id||producer.until<=now||state.routing!==true||state.output?.audioReady!==true||state.output.generation!==producer.generation||state.output.until<=now||show.engine?.lastSeen<=now-10000||show.grants?.engine?.generation!==producer.generation||show.grants.engine.expiresAt<=now||show.programme.source!=='3d'||show.compositor?.outputProof?.kind!=='private-whip-rehearsal'||show.compositor?.outputProof?.source!=='3d'||show.compositor.outputProof.videoActive!==true||show.compositor.outputProof.audioOwner!=='existing-output'||show.compositor.outputProof.at<=now-5000)fail('Bereid het actuele native spel voor en controleer eerst werkelijk ontvangen 3D-programmabeeld.');
 const existing=v51ActiveResultTimeline(game);if(existing){if(existing.presentationId!==p.id||existing.generation!==producer.generation)fail('Deze presentatie hoort bij een andere regiegeneratie.');return {presentationStarted:true,timeline:existing};}
 const geometry=v51NativeGeometry(p.nativeGeometry);if(!game.vlampieV5Media)game.vlampieV5Media={version:1,assets:[],queue:[],clock:{version:1,elapsedMs:0,lastAt:now,running:false}};if(game.vlampieV5Media.version!==1)fail('De bestaande showklok is niet beschikbaar.');const clock=programMediaClock(game,now);
 game.v51ResultTimeline={version:1,gameId:game.id,resultId:r.id,presentationId:p.id,epoch:s.epoch,roundIndex:s.roundIndex,goalIndex:s.goalIndex,gameCode:p.gameCode,clockId:crypto.randomUUID(),startedClockMs:clock.elapsedMs,durationMs:geometry.durationMs,status:'playing',generation:producer.generation,startedAt:now,initialFrameCounter:show.compositor.outputProof.frameCounter||0,geometrySha256:geometry.geometrySha256};
 return {presentationStarted:true,timeline:game.v51ResultTimeline};
}
export function completeV51NativeResult(game,show,body,now=Date.now()){
 const t=v51ActiveResultTimeline(game),p=show.resultPresentations?.[body.resultId],o=body.observed,g=p?.nativeGeometry;
 if(!t||t.presentationId!==body.presentationId||p?.id!==t.presentationId||!g||!o||o.presentationId!==t.presentationId||o.resultId!==t.resultId||!uuid(o.captureId)||o.frame!==g.frameCount-1||o.frameCount!==g.frameCount||o.geometrySha256!==g.geometrySha256||o.nativeBuildSha256!==g.nativeBuildSha256||!Number.isSafeInteger(o.capturedAt)||o.capturedAt<now-5000||o.capturedAt>now+500||v51ResultTimelineView(game,programMediaClock(game,now),now).positionMs<t.durationMs-100)fail('De echte native eindframewaarneming hoort nog niet bij deze volledige presentatietijdlijn.','v51_result_native_incomplete');
 if(p.nativeComplete){if(p.nativeComplete.captureId!==o.captureId)fail('De native eindmelding hoort bij een andere opname.');return;}
 p.nativeComplete={...structuredClone(o),at:now};
}
export function assertV51ResultEnd(game,show,body,now=Date.now()){
 const t=v51ActiveResultTimeline(game),p=show.resultPresentations?.[body.resultId],n=p?.nativeComplete,e=body.nativeEndEvidence,proof=show.compositor?.outputProof;
 if(!fresh(proof?.at,now,5000)||!Number.isSafeInteger(proof?.frameCounter)||proof.frameCounter<0)fail('Het ontvangen eindbeeld mist een actuele framewaarneming.','v51_result_end_unconfirmed');
 if(!t||p?.id!==t.presentationId||!n||!e||e.version!==1||e.presentationId!==t.presentationId||e.resultId!==t.resultId||e.confirmed!==true||!['operator-confirmation','receiver-measurement'].includes(e.method)||!Number.isSafeInteger(e.receivedAt)||e.receivedAt<now-5000||e.receivedAt>now+500||e.receivedAt<n.at||proof?.kind!=='private-whip-rehearsal'||proof.source!=='3d'||proof.videoActive!==true||proof.audioOwner!=='existing-output'||proof.at<now-5000||proof.at<n.at||proof.frameCounter<=t.initialFrameCounter||v51ResultTimelineView(game,programMediaClock(game,now),now).positionMs<t.durationMs)fail('Controleer eerst het native eindbeeld én de onafhankelijke programmaontvangst. De officiële winnaar is nog niet bekendgemaakt.','v51_result_end_unconfirmed');
 if(e.method==='receiver-measurement'&&(!uuid(e.captureId)||e.captureId!==n.captureId||!Number.isSafeInteger(e.sourceAt)||e.sourceAt<n.capturedAt||e.sourceAt>e.receivedAt+500||!Number.isSafeInteger(e.frameCounter)||e.frameCounter<2||e.width!==1280||e.height!==720||!Number.isFinite(e.audioRms)||e.audioRms<=.0001||!Number.isSafeInteger(e.audioMeasuredAt)||e.audioMeasuredAt<t.startedAt||e.audioMeasuredAt>e.receivedAt+500||e.receivedAt-e.audioMeasuredAt>6000||!['videoTrackId','audioTrackId'].every(key=>typeof e[key]==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(e[key]))))fail('Het ontvangen eindbeeld en werkelijk gemeten programmgeluid zijn nog niet compleet.','v51_result_receiver_incomplete');
 return {version:1,method:e.method,nativeCompleteAt:n.at,receivedAt:e.receivedAt,...(e.method==='receiver-measurement'?{audioMeasuredAt:e.audioMeasuredAt,audioRms:e.audioRms}:{}),confirmedAt:now};
}

export function assertV51ResultProducer(game,state,body,now=Date.now()){
 const t=v51ActiveResultTimeline(game);if(!t)return;const p=state.producer;
 if(!p||p.id!==body.regieId||p.instanceId!==body.instanceId||p.generation!==body.generation||p.gameId!==game.id||p.until<=now)fail('Neem eerst bewust de actuele regie over en controleer de resultaatpresentatie.','v51_result_producer');
 if(p.generation===t.generation)return;
 // A conscious takeover cannot replay/rebind an old native timeline. It may
 // finish that same official result through the existing explicit 2D fallback.
 // The normal output revision CAS and V5 result-release guards still apply.
 const s=game.state,show=state.studio3d?.shows?.[game.id],prep=show?.resultPresentations?.[body.resultId];
 if(game.status!=='running'||game.cancelledAt||s.pending||s.callId||s.drawHold||s.window?.status==='open'||body.resultId!==t.resultId||body.v5PresentationId!==t.presentationId||body.revealConfirmed!==true||body.fallbackConfirmed!==true||prep?.id!==t.presentationId||prep.resultId!==t.resultId||prep.epoch!==t.epoch||prep.mode!=='announcement'||prep.fallbackReason!=='De regie kiest bewust de gewone 2D-bekendmaking.'||show.programme?.source!=='2d')fail('Neem eerst bewust de actuele regie over en bevestig de gewone 2D-bekendmaking voor deze uitslag.','v51_result_producer');
}
