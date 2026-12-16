import {createHash} from 'node:crypto';
import {PRIVATE_FIXTURE_ACCOUNTS,BROADCAST_READY_FULL_GAME,BROADCAST_READY_PLINGO_GAME} from '../vlampie-v5/private-fixture-targets.mjs';
const require=(ok,code)=>{if(!ok)throw Object.assign(Error('De oorspronkelijke staginggegevens zijn niet bevestigd.'),{safeCode:'v51_preservation_'+code});};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function familyBusiness(row){
 const value=JSON.parse(row.document);delete value.ops;
 // Only ordinary participation in the newly created full show can update
 // these per-show counters. Existing child profiles/other shows stay exact.
 for(const name of ['blockedGames','falseCounts','cooldowns'])if(value[name])delete value[name][BROADCAST_READY_FULL_GAME];
 return value;
}
/** Read-only comparison against the two immutable pre-insert baselines. This
 * does not expand any historical V5 checker's permitted set of fixtures. */
export function verifyV51Preservation({first,full,games,families,roles}){
 require(first?.version===1&&first.gameId===BROADCAST_READY_PLINGO_GAME&&first.games?.length===16&&full?.version===1&&full.gameId===BROADCAST_READY_FULL_GAME&&full.games?.length===17,'baseline');
 require(Array.isArray(games)&&games.length===18&&new Set(games.map(g=>g.id)).size===18,'game_set');
 const actual=new Map(games.map(g=>[g.id,g])),expected=new Set([...full.games.map(g=>g.id),BROADCAST_READY_FULL_GAME]);
 require(expected.size===18&&games.every(g=>expected.has(g.id))&&full.games.some(g=>g.id===BROADCAST_READY_PLINGO_GAME),'game_set');
 for(const baseline of [first,full])for(const old of baseline.games){const current=actual.get(old.id);require(current?.owner_id===old.owner_id&&current.revision===old.revision&&current.document===old.document,'old_game_changed');}
 require(Array.isArray(roles)&&roles.length===3&&new Set(roles.map(r=>r.user_id)).size===3,'roles');
 for(const baseline of [first,full])for(const old of baseline.roles)require(roles.some(r=>r.user_id===old.user_id&&r.role===old.role),'roles');
 require(Array.isArray(families)&&families.length===2&&new Set(families.map(f=>f.account_id)).size===2,'families');
 for(const old of full.families){const current=families.find(f=>f.account_id===old.account_id);require(current&&JSON.stringify(familyBusiness(current))===JSON.stringify(familyBusiness(old)),'family_changed');}
 const current=JSON.parse(actual.get(BROADCAST_READY_FULL_GAME).document);
 require(current.ownerId===PRIVATE_FIXTURE_ACCOUNTS[0].id&&current.technicalFixture?.marker==='c5b67543-005d-42cc-9b80-1c0c36305683'&&current.testOnly===true&&current.technicalFixture.hidden===true,'new_game');
 return {version:1,status:'passed',preservedOriginalGames:16,preservedCompletedFirstPlingo:true,preservedGameDocuments:17,totalGames:18,preservedFakeChildProfiles:2,preservedRoles:3,gameDocumentsSha256:hash(full.games),ordinaryFullShowFamilyCountersExcluded:true,databaseWrites:0,credentialsPrinted:false};
}
