import {nativeR4ScopeBinding} from './native-r4-scope.mjs';
const uuid=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v||''),sha=v=>/^[a-f0-9]{64}$/.test(v||'');
/** Exactly the completed eighth fallback in the issued R4 scope. This selects
 * no artifact: the canonical board/camera/pause can recover without a winner. */
export function v51ClosedFallbackBoardRecovery(config,packet,journal,now=Date.now()){
 const s=packet?.snapshot,r=s?.result;
 if(!nativeR4ScopeBinding(config,{now,grantExpiresAt:packet?.grant?.expiresAt})||packet?.gameId!==config.gameId||packet.generation!==config.generation||packet.environment!==config.environment||packet.grant?.role!=='engine'||!uuid(s?.epoch)||s.roundIndex!==2||s.goalIndex!==1||s.phase!=='running'||s.hold!=='pause'||s.scene!=='pause'||s.programme?.source!=='2d'||s.resultTimeline!=null||s.callMagic!=null||packet.commands?.length||r?.type!=='bingo'||!uuid(r.id)||r.roundIndex!==2||r.goalIndex!==1||r.minigame!=='plingo'||r.acknowledged!==true||r.presenting!==false||!Number.isSafeInteger(r.acknowledgedAt)||r.acknowledgedAt>now||r.presentationAuthorized===true)return false;
 const loaded=Object.values(journal?.results||{}).filter(e=>e.status==='loaded'&&e.epoch===s.epoch);
 const current=loaded.find(e=>e.resultId===r.id),previous=loaded.find(e=>e!==current);
 return loaded.length===2&&!!current&&current.gameCode==='plingo'&&current.released===true&&!current.nativeCompleteReported&&sha(current.fingerprint)&&!!previous&&previous.gameCode==='midnight'&&previous.released===true&&previous.nativeCompleteReported===true&&sha(previous.fingerprint);
}
/** Mutates only the new local render packet, never the canonical snapshot or
 * historical journal. Geometry, winner, audio and one-shot effects stay absent. */
export function makeV51BoardOnlyRecovery(presentation){
 presentation.recovery=true;presentation.reveal=null;presentation.replayAudio=false;presentation.commands=[];
 delete presentation.resultPresentation;delete presentation.snapshot.result;delete presentation.snapshot.resultTimeline;delete presentation.snapshot.callMagic;
 presentation.snapshot.audio={owner:'existing-output',speaking:false,mouth:0};
 if(presentation.snapshot.rig){delete presentation.snapshot.rig.officialResult;delete presentation.snapshot.rig.scene;if(presentation.snapshot.rig.actor)presentation.snapshot.rig.actor.caption='';}
 return presentation;
}
