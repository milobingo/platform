import {privateFixtureTarget,PRIVATE_FIXTURE_ORIGIN,PRIVATE_FIXTURE_OWNER} from '../vlampie-v5/private-fixture-targets.mjs';
import {V51_REHEARSAL_TARGETS} from '../../server/vlampie-v51-fixture.js';

export const V51_FULL_REHEARSAL_IDS=Object.freeze([
 '25adab81-caf4-4f25-b6c0-2cc3a30ba93a',
 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6',
 'fe57ac30-6154-4f65-8c5a-59709715438b',
 '6927c706-5b2c-4170-8499-9d9a90af449e',
]);
// Registration grants no runtime access. R3/R4 scopes are added only in a
// separate private clone from actual independent issuance and UI authority.
export const V51_FULL_REHEARSAL_SCOPES=Object.freeze({
 '25adab81-caf4-4f25-b6c0-2cc3a30ba93a':Object.freeze({generation:6,expiresAt:1797433053321}),
 // Actual separate scope and final ordinary UI authority, 2026-12-16.
 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6':Object.freeze({generation:9,expiresAt:1797448310363}),
});
/** Fixed separately provisioned full shows, never a wildcard or grant renewal.
 * Both the private provisioner and public app must agree on marker and owner. */
export function v51FullRehearsalTarget(gameId){
 if(!V51_FULL_REHEARSAL_IDS.includes(gameId))return null;
 const target=privateFixtureTarget(gameId);
 return target?.origin===PRIVATE_FIXTURE_ORIGIN&&target.ownerId===PRIVATE_FIXTURE_OWNER&&V51_REHEARSAL_TARGETS[gameId]===target.marker?target:null;
}
export function v51FullTarget({gameId,marker,ownerId=PRIVATE_FIXTURE_OWNER}={}){
 const target=v51FullRehearsalTarget(gameId);
 return target?.marker===marker&&target.ownerId===ownerId?target:null;
}
export const isV51FullTarget=value=>!!v51FullTarget(value);
export function v51FullRuntimeScope(value){
 const target=v51FullTarget(value),scope=V51_FULL_REHEARSAL_SCOPES[value?.gameId];
 return !!target&&!!scope&&value.generation===scope.generation&&value.expiresAt===scope.expiresAt;
}
