import {isVlampieV5Show} from './vlampie-v5-policy.js';
import {vlampieV22Profile} from './vlampie-v5-minigames.js';

export const VLAMPIE_V5_FIXTURE_TAG='vlampie-v5-rehearsal-v1';
export const VLAMPIE_V5_BROADCAST_FIXTURE_TAG='vlampie-v5-private-broadcast-v1';
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
// Even a damaged or disabled rehearsal remains hidden from ordinary lists.
export function isPrivateVlampieV5Record(game){return [VLAMPIE_V5_FIXTURE_TAG,VLAMPIE_V5_BROADCAST_FIXTURE_TAG].includes(game?.technicalFixture?.tag);}
export function isVlampieV5Fixture(game){
 const tag=game?.technicalFixture;
 return isPrivateVlampieV5Record(game)&&game.testOnly===true&&tag.hidden===true&&tag.gameId===game.id&&tag.ownerId===game.ownerId&&uuid(game.id)&&uuid(game.ownerId)&&uuid(tag.marker)&&Array.isArray(game.rehearsalAccounts)&&game.rehearsalAccounts.length<=10&&game.rehearsalAccounts.every(uuid)&&new Set(game.rehearsalAccounts).size===game.rehearsalAccounts.length;
}
export function canAccessVlampieV5Fixture(env,game,{user,admin=false}={}){
 return isVlampieV5Fixture(game)&&isVlampieV5Show(env,game,game.ownerId)&&!!user&&(admin===true&&user===game.ownerId||admin!==true&&game.rehearsalAccounts.includes(user));
}
export function assertVlampieV5FixtureAccess(env,game,identity){
 if(isPrivateVlampieV5Record(game)&&!canAccessVlampieV5Fixture(env,game,identity))throw Object.assign(Error('Deze show bestaat niet.'),{status:404,code:'not_found'});
}
// New V5 workspaces require both protected records, including after a CAS
// retry. An allowlisted ordinary show never acquires these capabilities.
export function assertVlampieV5ProfileAccess(env,game,identity){
 if(!canAccessVlampieV5Fixture(env,game,identity)||vlampieV22Profile(game)!=='duindorp-v22')throw Object.assign(Error('Deze werkruimte bestaat niet.'),{status:404,code:'not_found'});
}
