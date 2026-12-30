import {isVlampieV51Fixture} from './vlampie-v51-fixture.js';
import {isP6BFixture} from './vlampie-p6b-fixture.js';
// Shares the existing renderer timeline and end-frame checks, not AI rights.
export const isNativePresentationFixture=game=>isVlampieV51Fixture(game)||isP6BFixture(game);
