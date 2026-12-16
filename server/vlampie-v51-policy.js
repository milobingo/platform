import {isVlampieV5BroadcastShow,vlampieV5Configuration} from './vlampie-v5-policy.js';
export const V51_REHEARSAL_OWNER='23258f80-b4b4-490b-84a3-81cf5ae0416e';
export const V51_REHEARSAL_TARGETS=Object.freeze({
 'd4d434d0-1339-475c-b207-36c41fbbb735':'1a01ef1f-20c2-4bab-bcdb-744dde6cd6c2',
 '25adab81-caf4-4f25-b6c0-2cc3a30ba93a':'c5b67543-005d-42cc-9b80-1c0c36305683',
});
export const V51_CAPABILITIES=Object.freeze(['presenter','gpt-live','rehearsal']);
// Only these freshly provisioned, hidden fixtures can opt into V5.1. The
// original technical shows and all R1–R4 identities keep their provider ban.
export function isVlampieV51Fixture(game){
 if(game?.ownerId!==V51_REHEARSAL_OWNER||!Object.hasOwn(V51_REHEARSAL_TARGETS,game?.id||''))return false;
 const fixture=game.technicalFixture;if(game.testOnly!==true||fixture?.tag!=='vlampie-v5-rehearsal-v1'||fixture.broadcastTag!=='vlampie-v5-private-broadcast-v1'||fixture.hidden!==true||fixture.gameId!==game.id||fixture.ownerId!==game.ownerId)return false;
 return fixture.marker===V51_REHEARSAL_TARGETS[game.id]&&fixture.broadcastReadyVersion===51&&Array.isArray(fixture.capabilities)&&fixture.capabilities.length===V51_CAPABILITIES.length&&fixture.capabilities.every((value,index)=>value===V51_CAPABILITIES[index]);
}

export function isVlampieV51BroadcastShow(env,game){return isVlampieV51Fixture(game)&&isVlampieV5BroadcastShow(env,game)&&vlampieV5Configuration(env,game.id)?.marker===game.technicalFixture.marker;}
