/** Immutable, technical tools only. This grants no application access. */
export const PRIVATE_FIXTURE_ORIGIN='https://milo-staging.dgwebservices.nl';
export const PRIVATE_FIXTURE_OWNER='23258f80-b4b4-490b-84a3-81cf5ae0416e';
export const ORIGINAL_PRIVATE_FIXTURE_GAME='e3a59cb6-f6f5-4a92-aad8-24561316915c';
export const SECOND_PRIVATE_FIXTURE_GAME='c71bcd73-bc2b-4e05-b98a-34fc8b844a40';
export const PLINGO_REPEAT_PRIVATE_FIXTURE_GAME='02704d1c-297c-473c-8765-0315e8a56f3d';
export const CALL_AUDIO_PRIVATE_FIXTURE_GAME='cedb402c-8da7-4b0f-87ce-b3743ab0b266';
export const BROADCAST_READY_PLINGO_GAME='d4d434d0-1339-475c-b207-36c41fbbb735';
export const BROADCAST_READY_FULL_GAME='25adab81-caf4-4f25-b6c0-2cc3a30ba93a';
export const BROADCAST_READY_FULL_R2_GAME='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6';
export const BROADCAST_READY_FULL_R3_GAME='fe57ac30-6154-4f65-8c5a-59709715438b';
export const BROADCAST_READY_FULL_R4_GAME='6927c706-5b2c-4170-8499-9d9a90af449e';
export const BROADCAST_READY_FULL_R5_GAME='c058d3c9-20ed-4746-80c7-8094a3187733';
export const PRIVATE_FIXTURE_ACCOUNTS=Object.freeze([
 Object.freeze({id:PRIVATE_FIXTURE_OWNER,role:'regie',email:'vlampie-v5-regie-e3a59cb6@example.invalid'}),
 Object.freeze({id:'f9ac0e4b-4e4f-4b33-8ec9-1ff0a78f7394',role:'player',email:'vlampie-v5-gezin-a-e3a59cb6@example.invalid',profileId:'afc9210f-7a10-46e0-924f-ce5623eac9a0',name:'Proefkind A'}),
 Object.freeze({id:'882b84ae-7025-4f2f-b1ec-5bed94c551c6',role:'player',email:'vlampie-v5-gezin-b-e3a59cb6@example.invalid',profileId:'15f2116c-6b6f-4bf0-ac61-028d775f01f9',name:'Proefkind B'})
]);
export const PRIVATE_FIXTURE_TARGETS=Object.freeze({
 [ORIGINAL_PRIVATE_FIXTURE_GAME]:Object.freeze({gameId:ORIGINAL_PRIVATE_FIXTURE_GAME,marker:'0f2f2fa8-ca4c-4ab4-9603-7d35d907f201',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,root:'/var/lib/milobingo-v5-private-broadcast',authFixtureGameId:ORIGINAL_PRIVATE_FIXTURE_GAME,accounts:PRIVATE_FIXTURE_ACCOUNTS}),
 [SECOND_PRIVATE_FIXTURE_GAME]:Object.freeze({gameId:SECOND_PRIVATE_FIXTURE_GAME,marker:'3b70dfde-5f99-4001-a3eb-9bc5b91137d6',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,root:'/var/lib/milobingo-v5-private-broadcast-r2',authFixtureGameId:ORIGINAL_PRIVATE_FIXTURE_GAME,accounts:PRIVATE_FIXTURE_ACCOUNTS}),
 [PLINGO_REPEAT_PRIVATE_FIXTURE_GAME]:Object.freeze({gameId:PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,marker:'c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,root:'/var/lib/milobingo-v5-private-broadcast-r3',authFixtureGameId:ORIGINAL_PRIVATE_FIXTURE_GAME,accounts:PRIVATE_FIXTURE_ACCOUNTS}),
 [CALL_AUDIO_PRIVATE_FIXTURE_GAME]:Object.freeze({gameId:CALL_AUDIO_PRIVATE_FIXTURE_GAME,marker:'a24da9e1-a555-45f4-9029-c2c6de0c435c',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,root:'/var/lib/milobingo-v5-private-broadcast-r4',authFixtureGameId:ORIGINAL_PRIVATE_FIXTURE_GAME,accounts:PRIVATE_FIXTURE_ACCOUNTS}),
 [BROADCAST_READY_PLINGO_GAME]:Object.freeze({gameId:BROADCAST_READY_PLINGO_GAME,marker:'1a01ef1f-20c2-4bab-bcdb-744dde6cd6c2',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,root:'/var/lib/milobingo-v51-private-broadcast-20261216',authFixtureGameId:ORIGINAL_PRIVATE_FIXTURE_GAME,accounts:PRIVATE_FIXTURE_ACCOUNTS}),
 [BROADCAST_READY_FULL_GAME]:Object.freeze({gameId:BROADCAST_READY_FULL_GAME,marker:'c5b67543-005d-42cc-9b80-1c0c36305683',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,root:'/var/lib/milobingo-v51-full-show-20261216',authFixtureGameId:ORIGINAL_PRIVATE_FIXTURE_GAME,accounts:PRIVATE_FIXTURE_ACCOUNTS}),
 [BROADCAST_READY_FULL_R2_GAME]:Object.freeze({gameId:BROADCAST_READY_FULL_R2_GAME,marker:'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,root:'/var/lib/milobingo-v51-full-show-r2-20261216',authFixtureGameId:ORIGINAL_PRIVATE_FIXTURE_GAME,accounts:PRIVATE_FIXTURE_ACCOUNTS}),
 [BROADCAST_READY_FULL_R3_GAME]:Object.freeze({gameId:BROADCAST_READY_FULL_R3_GAME,marker:'b2a9ee00-4733-4992-b3c3-497dc70d7112',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,root:'/var/lib/milobingo-v51-full-show-r3-20261216',authFixtureGameId:ORIGINAL_PRIVATE_FIXTURE_GAME,accounts:PRIVATE_FIXTURE_ACCOUNTS}),
 [BROADCAST_READY_FULL_R4_GAME]:Object.freeze({gameId:BROADCAST_READY_FULL_R4_GAME,marker:'c8d8db91-117d-4ff4-89f0-7531a088f4e2',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,root:'/var/lib/milobingo-v51-full-show-r4-20261216',authFixtureGameId:ORIGINAL_PRIVATE_FIXTURE_GAME,accounts:PRIVATE_FIXTURE_ACCOUNTS}),
 [BROADCAST_READY_FULL_R5_GAME]:Object.freeze({gameId:BROADCAST_READY_FULL_R5_GAME,marker:'9fe7da6c-adfd-48bc-81f7-ff1064065631',ownerId:PRIVATE_FIXTURE_OWNER,origin:PRIVATE_FIXTURE_ORIGIN,root:'/var/lib/milobingo-v51-full-show-r5-20261217',authFixtureGameId:ORIGINAL_PRIVATE_FIXTURE_GAME,accounts:PRIVATE_FIXTURE_ACCOUNTS})
});
export function privateFixtureTarget(gameId){return typeof gameId==='string'&&Object.hasOwn(PRIVATE_FIXTURE_TARGETS,gameId)?PRIVATE_FIXTURE_TARGETS[gameId]:null;}
export function privateFixtureBinding(gameId,marker,ownerId=PRIVATE_FIXTURE_OWNER){const target=privateFixtureTarget(gameId);return !!target&&target.marker===marker&&target.ownerId===ownerId;}
export function privateFixtureAccountsMatch(accounts){return Array.isArray(accounts)&&accounts.length===PRIVATE_FIXTURE_ACCOUNTS.length&&accounts.every((account,index)=>['id','role','email'].every(key=>account?.[key]===PRIVATE_FIXTURE_ACCOUNTS[index][key]));}
