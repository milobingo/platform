/** Transport continuity is not permission to play a stale show. Only these two
 * separately registered fixtures may keep their existing silent transport. */
const games=new Set(['fe57ac30-6154-4f65-8c5a-59709715438b','6927c706-5b2c-4170-8499-9d9a90af449e']);
const keys=['gameId','generation','outputId','expiresAt','producerId','instanceId','accessEpoch'];
export function privatePublicationTransportPolicy(bridge,state=bridge?.latest,now=Date.now()+(bridge?.offset||0)){
 const p=state?.producer,o=state?.output,g=state?.snapshot?.vlampieV5?.privateBroadcast,gameId=state?.snapshot?.gameId;
 if(!bridge?.isOutput||!bridge.obs||!bridge.active||!bridge.audioReady||bridge.disposed||bridge.isCancelled?.()||bridge.context?.state!=='running'||g?.version!==1||!games.has(gameId)||g.gameId!==gameId||bridge.targetGameId!==gameId||p?.gameId!==gameId||!p.id||!p.instanceId||!Number.isSafeInteger(p.generation)||p.generation<1||o?.id!==bridge.id||o.generation!==p.generation||o.audioReady!==true||!Number.isSafeInteger(o.seq)||o.seq<1||!state.routing||!Number.isSafeInteger(state.seq)||state.seq<1||!Number.isSafeInteger(state.publishedAt)||state.publishedAt<=0||!Number.isSafeInteger(g.expiresAt)||g.expiresAt<=now||!Number.isSafeInteger(p.until)||p.until<=now||!Number.isSafeInteger(o.until)||o.until<=now||bridge.receivedGeneration!==undefined&&bridge.receivedGeneration!==p.generation)return null;
 const binding={gameId,generation:p.generation,outputId:bridge.id,expiresAt:g.expiresAt,producerId:p.id,instanceId:p.instanceId,accessEpoch:bridge.accessEpoch||0},prior=bridge.publicationHold;
 if(prior&&(keys.some(key=>prior[key]!==binding[key])||prior.deadlineAt<=now))return null;
 const fresh=now-state.publishedAt<=8000,newPublication=!prior||state.seq>prior.publicationSequence&&state.publishedAt>prior.publishedAt;
 return {...binding,ready:fresh&&newPublication,held:!fresh||!newPublication,deadlineAt:prior?.deadlineAt??Math.min(g.expiresAt,p.until,o.until),publicationSequence:state.seq,publishedAt:state.publishedAt};
}
