/** A fresh immutable pre-insert baseline. No historical snapshot is treated as
 * current, and no existing game (including the closed R3) may change. */
import {rehearsalHash,rehearsalRequire as check} from './rehearsal-journal.mjs';
import {V51_R4} from './rehearsal-r4-binding.mjs';
import {PRIVATE_FIXTURE_ACCOUNTS} from '../vlampie-v5/private-fixture-targets.mjs';
const R3='fe57ac30-6154-4f65-8c5a-59709715438b';
const business=(row)=>{const value=JSON.parse(row.document);delete value.ops;for(const k of ['blockedGames','falseCounts','cooldowns'])if(value[k])delete value[k][V51_R4.gameId];return value;};
export function verifyV51R4Preservation({r4,games,families,roles}){
 check(r4?.version===1&&r4.gameId===V51_R4.gameId&&r4.marker===V51_R4.marker&&r4.games?.length===20&&r4.games.some(g=>g.id===R3)&&new Set(r4.games.map(g=>g.id)).size===20,'v51_r4_preservation_fresh_baseline');
 check(Array.isArray(games)&&games.length===21&&new Set(games.map(g=>g.id)).size===21,'v51_r4_preservation_game_set');
 const actual=new Map(games.map(g=>[g.id,g])),expected=new Set([...r4.games.map(g=>g.id),V51_R4.gameId]);check(games.every(g=>expected.has(g.id)),'v51_r4_preservation_game_set');
 for(const old of r4.games){const current=actual.get(old.id);check(current?.owner_id===old.owner_id&&current.revision===old.revision&&current.document===old.document,'v51_r4_preservation_old_game_changed');}
 check(Array.isArray(roles)&&roles.length===3&&new Set(roles.map(r=>r.user_id)).size===3&&r4.roles?.length===3&&PRIVATE_FIXTURE_ACCOUNTS.every(a=>r4.roles.some(r=>r.user_id===a.id&&r.role===a.role))&&r4.roles.every(old=>roles.some(r=>r.user_id===old.user_id&&r.role===old.role)),'v51_r4_preservation_roles');
 check(Array.isArray(families)&&families.length===2&&new Set(families.map(f=>f.account_id)).size===2&&r4.families?.length===2,'v51_r4_preservation_families');for(const old of r4.families){const current=families.find(f=>f.account_id===old.account_id);check(current&&rehearsalHash(business(current))===rehearsalHash(business(old)),'v51_r4_preservation_family_changed');}
 const game=JSON.parse(actual.get(V51_R4.gameId).document);check(game.id===V51_R4.gameId&&game.ownerId===V51_R4.ownerId&&game.testOnly===true&&game.technicalFixture?.hidden===true&&game.technicalFixture.marker===V51_R4.marker,'v51_r4_preservation_new_game');
 return {version:1,status:'passed',preservedGameDocuments:20,totalGames:21,preservedR3Document:true,preservedFakeChildProfiles:2,preservedRoles:3,gameDocumentsSha256:rehearsalHash(r4.games),ordinaryR4ShowFamilyCountersExcluded:true,databaseWrites:0,credentialsPrinted:false};
}
