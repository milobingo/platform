import {createHash} from 'node:crypto';
import {PRIVATE_FIXTURE_ACCOUNTS,BROADCAST_READY_FULL_R3_GAME,BROADCAST_READY_FULL_GAME,BROADCAST_READY_FULL_R2_GAME,BROADCAST_READY_PLINGO_GAME,privateFixtureTarget} from '../vlampie-v5/private-fixture-targets.mjs';
const require=(ok,code)=>{if(!ok)throw Object.assign(Error('De oorspronkelijke staginggegevens zijn niet bevestigd.'),{safeCode:'v51_preservation_'+code});};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function familyBusiness(row,gameId=BROADCAST_READY_FULL_GAME){
 const value=JSON.parse(row.document);delete value.ops;
 // Only ordinary participation in the newly created full show can update
 // these per-show counters. Existing child profiles/other shows stay exact.
 for(const name of ['blockedGames','falseCounts','cooldowns'])if(value[name])delete value[name][gameId];
 return value;
}

/** The second full show preserves the stopped first full show byte for byte.
 * Only counters belonging to this new, separately provisioned show may differ. */
export function verifyV51R2Preservation({first,full,r2,games,families,roles}){
 require(first?.version===1&&first.gameId===BROADCAST_READY_PLINGO_GAME&&first.games?.length===16&&full?.version===1&&full.gameId===BROADCAST_READY_FULL_GAME&&full.games?.length===17&&r2?.version===1&&r2.gameId===BROADCAST_READY_FULL_R2_GAME&&r2.games?.length===18,'r2_baseline');
 require(Array.isArray(games)&&games.length===19&&new Set(games.map(g=>g.id)).size===19,'r2_game_set');
 const actual=new Map(games.map(g=>[g.id,g])),expected=new Set([...r2.games.map(g=>g.id),BROADCAST_READY_FULL_R2_GAME]);
 require(expected.size===19&&games.every(g=>expected.has(g.id))&&r2.games.some(g=>g.id===BROADCAST_READY_PLINGO_GAME)&&r2.games.some(g=>g.id===BROADCAST_READY_FULL_GAME),'r2_game_set');
 for(const baseline of [first,full,r2])for(const old of baseline.games){const current=actual.get(old.id);require(current?.owner_id===old.owner_id&&current.revision===old.revision&&current.document===old.document,'r2_old_game_changed');}
 require(Array.isArray(roles)&&roles.length===3&&new Set(roles.map(r=>r.user_id)).size===3,'r2_roles');
 for(const baseline of [first,full,r2])for(const old of baseline.roles)require(roles.some(r=>r.user_id===old.user_id&&r.role===old.role),'r2_roles');
 require(Array.isArray(families)&&families.length===2&&new Set(families.map(f=>f.account_id)).size===2,'r2_families');
 for(const old of r2.families){const current=families.find(f=>f.account_id===old.account_id);require(current&&JSON.stringify(familyBusiness(current,BROADCAST_READY_FULL_R2_GAME))===JSON.stringify(familyBusiness(old,BROADCAST_READY_FULL_R2_GAME)),'r2_family_changed');}
 const current=JSON.parse(actual.get(BROADCAST_READY_FULL_R2_GAME).document),target=privateFixtureTarget(BROADCAST_READY_FULL_R2_GAME);
 require(current.ownerId===target.ownerId&&current.technicalFixture?.marker===target.marker&&current.testOnly===true&&current.technicalFixture.hidden===true,'r2_new_game');
 return {version:1,status:'passed',preservedOriginalGames:16,preservedCompletedFirstPlingo:true,preservedFirstFullShow:true,preservedGameDocuments:18,totalGames:19,preservedFakeChildProfiles:2,preservedRoles:3,gameDocumentsSha256:hash(r2.games),ordinaryR2ShowFamilyCountersExcluded:true,databaseWrites:0,credentialsPrinted:false};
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

/** Fresh R3 insertion baseline includes the fully closed R2 document. Nothing
 * in any earlier game, role or child profile may change during this new run. */
export function verifyV51R3Preservation({r3,games,families,roles}){
 require(r3?.version===1&&r3.gameId===BROADCAST_READY_FULL_R3_GAME&&r3.games?.length===19&&r3.games.some(g=>g.id===BROADCAST_READY_FULL_R2_GAME),'r3_baseline');
 require(Array.isArray(games)&&games.length===20&&new Set(games.map(g=>g.id)).size===20,'r3_game_set');const actual=new Map(games.map(g=>[g.id,g])),expected=new Set([...r3.games.map(g=>g.id),BROADCAST_READY_FULL_R3_GAME]);require(expected.size===20&&games.every(g=>expected.has(g.id)),'r3_game_set');
 for(const old of r3.games){const current=actual.get(old.id);require(current?.owner_id===old.owner_id&&current.revision===old.revision&&current.document===old.document,'r3_old_game_changed');}
 require(Array.isArray(roles)&&roles.length===3&&new Set(roles.map(r=>r.user_id)).size===3&&r3.roles.every(old=>roles.some(r=>r.user_id===old.user_id&&r.role===old.role)),'r3_roles');
 require(Array.isArray(families)&&families.length===2&&new Set(families.map(f=>f.account_id)).size===2,'r3_families');for(const old of r3.families){const current=families.find(f=>f.account_id===old.account_id);require(current&&JSON.stringify(familyBusiness(current,BROADCAST_READY_FULL_R3_GAME))===JSON.stringify(familyBusiness(old,BROADCAST_READY_FULL_R3_GAME)),'r3_family_changed');}
 const current=JSON.parse(actual.get(BROADCAST_READY_FULL_R3_GAME).document),target=privateFixtureTarget(BROADCAST_READY_FULL_R3_GAME);require(current.ownerId===target.ownerId&&current.technicalFixture?.marker===target.marker&&current.testOnly===true&&current.technicalFixture.hidden===true,'r3_new_game');
 return {version:1,status:'passed',preservedGameDocuments:19,totalGames:20,preservedR2Document:true,preservedFakeChildProfiles:2,preservedRoles:3,gameDocumentsSha256:hash(r3.games),ordinaryR3ShowFamilyCountersExcluded:true,databaseWrites:0,credentialsPrinted:false};
}
