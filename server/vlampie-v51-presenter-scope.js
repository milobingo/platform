import {vlampieV5Configuration} from './vlampie-v5-policy.js';
import {isVlampieV51BroadcastShow} from './vlampie-v51-policy.js';
import {isP6BFixture} from './vlampie-p6b-fixture.js';
import {isVlampieV5BroadcastShow} from './vlampie-v5-policy.js';
export const VLAMPIE_V51_CALL_PROFILE='vlampie-v51-presenter-v1';
export function v51PresenterConfiguration(env,game,now=Date.now()){
 const p6b=isP6BFixture(game)&&isVlampieV5BroadcastShow(env,game);
 if(!p6b&&!isVlampieV51BroadcastShow(env,game))return null;
 const scope=vlampieV5Configuration(env,game.id);if(scope.expiresAt<=now)return null;
 return Object.freeze({...scope,presenters:Object.freeze(p6b?['vlampie']:['vlampie','milo']),allowAI:!p6b,...(p6b?{cacheOnly:true}:{})});
}
export function v51CallAllowed(env,game,call){const scope=v51PresenterConfiguration(env,game);return !!scope&&call?.callProfile===VLAMPIE_V51_CALL_PROFILE&&call.gameId===game.id&&scope.presenters.includes(call.characterId)&&(call.mode==='prepared'||scope.allowAI&&call.mode==='ai');}

// Do not start a provider/room exchange at the end of the protected rehearsal
// lease. Recovery keeps the existing access rules; this leaves its full 45 s
// conversation budget plus 90 s for the ordinary confirmed cleanup path.
export function assertV51CallStartWindow(scope,now=Date.now()){
 if(!Number.isSafeInteger(scope?.expiresAt)||scope.expiresAt<=now+135000)throw Object.assign(Error('De besloten uitzendmachtiging verloopt te snel voor een gesprek en veilige afsluiting. Verleng eerst de stagingkoppeling; de trekking blijft beschermd.'),{status:409,code:'v51_call_scope_expiring'});
}
