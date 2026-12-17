export const V51_REHEARSAL_OWNER='23258f80-b4b4-490b-84a3-81cf5ae0416e';
export const V51_REHEARSAL_TARGETS=Object.freeze({
 'd4d434d0-1339-475c-b207-36c41fbbb735':'1a01ef1f-20c2-4bab-bcdb-744dde6cd6c2',
 '25adab81-caf4-4f25-b6c0-2cc3a30ba93a':'c5b67543-005d-42cc-9b80-1c0c36305683',
 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6':'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0',
 'fe57ac30-6154-4f65-8c5a-59709715438b':'b2a9ee00-4733-4992-b3c3-497dc70d7112',
 '6927c706-5b2c-4170-8499-9d9a90af449e':'c8d8db91-117d-4ff4-89f0-7531a088f4e2',
 'c058d3c9-20ed-4746-80c7-8094a3187733':'9fe7da6c-adfd-48bc-81f7-ff1064065631',
});
export const V51_CAPABILITIES=Object.freeze(['presenter','gpt-live','rehearsal']);
// Only these freshly provisioned, hidden fixtures can opt into V5.1. The
// original technical shows and all R1–R4 identities keep their provider ban.
export function isVlampieV51Fixture(game){
 if(game?.ownerId!==V51_REHEARSAL_OWNER||!Object.hasOwn(V51_REHEARSAL_TARGETS,game?.id||''))return false;
 const fixture=game.technicalFixture;if(game.testOnly!==true||fixture?.tag!=='vlampie-v5-rehearsal-v1'||fixture.broadcastTag!=='vlampie-v5-private-broadcast-v1'||fixture.hidden!==true||fixture.gameId!==game.id||fixture.ownerId!==game.ownerId)return false;
 return fixture.marker===V51_REHEARSAL_TARGETS[game.id]&&fixture.broadcastReadyVersion===51&&Array.isArray(fixture.capabilities)&&fixture.capabilities.length===V51_CAPABILITIES.length&&fixture.capabilities.every((value,index)=>value===V51_CAPABILITIES[index]);
}
