import {isNativePresentationFixture} from './native-presentation-fixture.js';
import {isVlampieV5BroadcastShow} from './vlampie-v5-policy.js';
export const isNativePresentationBroadcast=(env,game)=>isNativePresentationFixture(game)&&isVlampieV5BroadcastShow(env,game);
