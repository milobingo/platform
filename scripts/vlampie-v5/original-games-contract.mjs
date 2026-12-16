// Pure allowlist for a read-only preservation check. This grants no app access.
import {createHash} from 'node:crypto';
import {PRIVATE_FIXTURE_ORIGIN,PRIVATE_FIXTURE_TARGETS,ORIGINAL_PRIVATE_FIXTURE_GAME,SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME,privateFixtureTarget,privateFixtureBinding,privateFixtureAccountsMatch} from './private-fixture-targets.mjs';
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value),sha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const requireValue=condition=>{if(!condition)throw Error('Read-only preservation check refused');};
// Historical checker remains limited to its four original manifests. New V5.1
// data is checked against its own complete pre-provisioning snapshot.
const historicalIds=Object.freeze([ORIGINAL_PRIVATE_FIXTURE_GAME,SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME]);
export const PRESERVATION_BROADCAST_MANIFESTS=Object.freeze(historicalIds.map(gameId=>{const target=PRIVATE_FIXTURE_TARGETS[gameId];return Object.freeze({gameId,path:target.root+'/fixture.json'});}));
const reusedTargets=[SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME];
const preservedGameIds=gameId=>gameId===PLINGO_REPEAT_PRIVATE_FIXTURE_GAME?[ORIGINAL_PRIVATE_FIXTURE_GAME,SECOND_PRIVATE_FIXTURE_GAME]:gameId===CALL_AUDIO_PRIVATE_FIXTURE_GAME?[ORIGINAL_PRIVATE_FIXTURE_GAME,SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME]:[];
function preservationBindingsMatch(manifest){
 const expected=preservedGameIds(manifest.gameId);
 return Array.isArray(manifest.preservedGames)&&manifest.preservedGames.length===expected.length&&manifest.preservedGames.every((p,i)=>p.gameId===expected[i]&&p.marker===privateFixtureTarget(p.gameId)?.marker&&Object.keys(p).sort().join(',')==='booksSha256,gameId,gameSha256,marker,resultsSha256'&&sha(p.gameSha256)&&sha(p.resultsSha256)&&sha(p.booksSha256));
}
function callOnlyFixtureShape(game,manifest,orderCount){
 const target=privateFixtureTarget(manifest.gameId),marker=game.technicalFixture;
 // New games omit orders until their first order. Only an independent query
 // in the same read-only snapshot may establish zero for this exact fixture.
 const noOrders=Number.isSafeInteger(orderCount)&&orderCount===0&&(!Object.hasOwn(game,'orders')||Array.isArray(game.orders)&&game.orders.length===0);
 return noOrders&&marker.callOnly2d===true&&!marker.singlePlingoRepeat&&JSON.stringify(marker.resultRehearsalSequence)==='[]'&&JSON.stringify(marker.preservedGames)===JSON.stringify(manifest.preservedGames)&&game.plan?.blocks?.filter(b=>b.type==='round').length===1&&game.books?.length===4&&game.books.every(book=>book.cards?.length===1&&target.accounts.slice(1).some(account=>book.accountId===account.id&&book.profileId===account.profileId&&book.name===account.name))&&target.accounts.slice(1).every(account=>game.books.filter(book=>book.accountId===account.id).length===2)&&Array.isArray(game.results)&&game.results.length===0&&Array.isArray(game.state?.drawn)&&game.state.drawn.length===0&&!game.state.goalWon&&Array.isArray(game.settings?.minigames)&&game.settings.minigames.length===0;
}
export function validatePreservationManifests(legacy,broadcasts){
 requireValue(legacy?.version===1&&legacy.origin===PRIVATE_FIXTURE_ORIGIN&&uuid(legacy.gameId)&&!privateFixtureTarget(legacy.gameId)&&uuid(legacy.marker)&&legacy.mode!=='private-broadcast'&&Array.isArray(legacy.accounts)&&legacy.accounts.length===3&&legacy.accounts.every(account=>uuid(account.id))&&legacy.accounts[0].role==='regie'&&legacy.accounts.slice(1).every(account=>account.role==='player'));
 requireValue(Array.isArray(broadcasts)&&broadcasts.length<=4);
 const seen=new Set([legacy.gameId]),result=[legacy];
 for(const entry of broadcasts){const m=entry?.manifest,target=privateFixtureTarget(entry?.gameId);requireValue(target&&historicalIds.includes(entry.gameId)&&m?.version===1&&m.origin===target.origin&&m.mode==='private-broadcast'&&['prepared','ready'].includes(m.status)&&m.gameId===target.gameId&&!seen.has(m.gameId)&&privateFixtureBinding(m.gameId,m.marker,m.accounts?.[0]?.id)&&privateFixtureAccountsMatch(m.accounts));
  if(reusedTargets.includes(m.gameId)){const source=m.reusedSource;requireValue(m.authFixtureGameId===ORIGINAL_PRIVATE_FIXTURE_GAME&&source?.version===1&&source.gameId===ORIGINAL_PRIVATE_FIXTURE_GAME&&uuid(source.resultId)&&sha(source.gameSha256)&&sha(source.resultSha256)&&sha(source.booksSha256)&&source.families&&Object.keys(source.families).length===2&&target.accounts.slice(1).every(account=>source.families[account.id]?.profileId===account.profileId&&sha(source.families[account.id]?.sha256)));}
  if(preservedGameIds(m.gameId).length)requireValue(preservationBindingsMatch(m));
  seen.add(m.gameId);result.push(m);
 }
 return result;
}
export function preservationFixtureRowMatches(row,manifests,{orderCount}={}){
 try{const m=manifests.find(value=>value.status==='ready'&&value.gameId===row.id);if(!m)return false;const game=JSON.parse(row.document),marker=game.technicalFixture,profile=game.vlampieV5;
  return row.owner_id===m.accounts[0].id&&game.id===m.gameId&&game.ownerId===row.owner_id&&game.brandId==='vlampie'&&game.testOnly===true&&marker?.tag==='vlampie-v5-rehearsal-v1'&&marker.hidden===true&&marker.gameId===game.id&&marker.ownerId===game.ownerId&&marker.marker===m.marker&&(m.mode==='private-broadcast'?marker.broadcastTag==='vlampie-v5-private-broadcast-v1':!marker.broadcastTag)&&profile?.version===1&&profile.profile==='duindorp-v22'&&profile.rehearsal===true&&profile.gameId===game.id&&profile.ownerId===game.ownerId&&Array.isArray(game.rehearsalAccounts)&&game.rehearsalAccounts.length===2&&new Set(game.rehearsalAccounts).size===2&&m.accounts.slice(1).every(account=>game.rehearsalAccounts.includes(account.id))&&(!reusedTargets.includes(m.gameId)||JSON.stringify(marker.reusedSource)===JSON.stringify(m.reusedSource))&&(m.gameId!==PLINGO_REPEAT_PRIVATE_FIXTURE_GAME||marker.singlePlingoRepeat===true&&JSON.stringify(marker.preservedGames)===JSON.stringify(m.preservedGames)&&JSON.stringify(marker.resultRehearsalSequence)==='["plingo"]'&&game.plan?.blocks?.filter(b=>b.type==='round').length===1&&game.books?.length===4&&game.books.every(b=>b.cards?.length===1))&&(m.gameId!==CALL_AUDIO_PRIVATE_FIXTURE_GAME||callOnlyFixtureShape(game,m,orderCount));
 }catch{return false;}
}
export function preservedFixtureSourcesMatch(rows,manifests){
 try{const repeats=manifests.filter(m=>preservedGameIds(m.gameId).length),digest=v=>createHash('sha256').update(typeof v==='string'?v:JSON.stringify(v)).digest('hex');return repeats.every(repeat=>preservationBindingsMatch(repeat)&&repeat.preservedGames.every(p=>{const row=rows.find(r=>r.id===p.gameId),g=row&&JSON.parse(row.document);return !!g&&digest(row.document)===p.gameSha256&&digest(g.results)===p.resultsSha256&&digest(g.books)===p.booksSha256;}));}catch{return false;}
}
