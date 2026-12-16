import {isVlampieV5BroadcastShow,vlampieV5Configuration} from './vlampie-v5-policy.js';
import {isVlampieV51Fixture} from './vlampie-v51-fixture.js';
export {isVlampieV51Fixture,V51_REHEARSAL_OWNER,V51_REHEARSAL_TARGETS,V51_CAPABILITIES} from './vlampie-v51-fixture.js';

export function isVlampieV51BroadcastShow(env,game){return isVlampieV51Fixture(game)&&isVlampieV5BroadcastShow(env,game)&&vlampieV5Configuration(env,game.id)?.marker===game.technicalFixture.marker;}
