// Pure allowlist for a read-only preservation check. This grants no app access.
import {PRIVATE_FIXTURE_ORIGIN,PRIVATE_FIXTURE_TARGETS,ORIGINAL_PRIVATE_FIXTURE_GAME,SECOND_PRIVATE_FIXTURE_GAME,privateFixtureTarget,privateFixtureBinding,privateFixtureAccountsMatch} from './private-fixture-targets.mjs';
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value),sha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const requireValue=condition=>{if(!condition)throw Error('Read-only preservation check refused');};
export const PRESERVATION_BROADCAST_MANIFESTS=Object.freeze(Object.values(PRIVATE_FIXTURE_TARGETS).map(target=>Object.freeze({gameId:target.gameId,path:target.root+'/fixture.json'})));
export function validatePreservationManifests(legacy,broadcasts){
 requireValue(legacy?.version===1&&legacy.origin===PRIVATE_FIXTURE_ORIGIN&&uuid(legacy.gameId)&&!privateFixtureTarget(legacy.gameId)&&uuid(legacy.marker)&&legacy.mode!=='private-broadcast'&&Array.isArray(legacy.accounts)&&legacy.accounts.length===3&&legacy.accounts.every(account=>uuid(account.id))&&legacy.accounts[0].role==='regie'&&legacy.accounts.slice(1).every(account=>account.role==='player'));
 requireValue(Array.isArray(broadcasts)&&broadcasts.length<=2);
 const seen=new Set([legacy.gameId]),result=[legacy];
 for(const entry of broadcasts){const m=entry?.manifest,target=privateFixtureTarget(entry?.gameId);requireValue(target&&m?.version===1&&m.origin===target.origin&&m.mode==='private-broadcast'&&['prepared','ready'].includes(m.status)&&m.gameId===target.gameId&&!seen.has(m.gameId)&&privateFixtureBinding(m.gameId,m.marker,m.accounts?.[0]?.id)&&privateFixtureAccountsMatch(m.accounts));
  if(m.gameId===SECOND_PRIVATE_FIXTURE_GAME){const source=m.reusedSource;requireValue(m.authFixtureGameId===ORIGINAL_PRIVATE_FIXTURE_GAME&&source?.version===1&&source.gameId===ORIGINAL_PRIVATE_FIXTURE_GAME&&uuid(source.resultId)&&sha(source.gameSha256)&&sha(source.resultSha256)&&sha(source.booksSha256)&&source.families&&Object.keys(source.families).length===2&&target.accounts.slice(1).every(account=>source.families[account.id]?.profileId===account.profileId&&sha(source.families[account.id]?.sha256)));}
  seen.add(m.gameId);result.push(m);
 }
 return result;
}
export function preservationFixtureRowMatches(row,manifests){
 try{const m=manifests.find(value=>value.status==='ready'&&value.gameId===row.id);if(!m)return false;const game=JSON.parse(row.document),marker=game.technicalFixture,profile=game.vlampieV5;
  return row.owner_id===m.accounts[0].id&&game.id===m.gameId&&game.ownerId===row.owner_id&&game.brandId==='vlampie'&&game.testOnly===true&&marker?.tag==='vlampie-v5-rehearsal-v1'&&marker.hidden===true&&marker.gameId===game.id&&marker.ownerId===game.ownerId&&marker.marker===m.marker&&(m.mode==='private-broadcast'?marker.broadcastTag==='vlampie-v5-private-broadcast-v1':!marker.broadcastTag)&&profile?.version===1&&profile.profile==='duindorp-v22'&&profile.rehearsal===true&&profile.gameId===game.id&&profile.ownerId===game.ownerId&&Array.isArray(game.rehearsalAccounts)&&game.rehearsalAccounts.length===2&&new Set(game.rehearsalAccounts).size===2&&m.accounts.slice(1).every(account=>game.rehearsalAccounts.includes(account.id))&&(m.gameId!==SECOND_PRIVATE_FIXTURE_GAME||JSON.stringify(marker.reusedSource)===JSON.stringify(m.reusedSource));
 }catch{return false;}
}
