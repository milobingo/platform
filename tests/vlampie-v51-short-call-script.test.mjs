// Pure canonical script/budget checks: no generated speech or live call.
import test from 'node:test';
import assert from 'node:assert/strict';
import {LIVE_CALL_LINES} from '../public/live-call-script.js';
import {LIVE_CALL_REACTIONS,V51_CALL_LINES,V51_CALL_REACTIONS,V51_CALL_SCRIPT_VERSION,V51_CALL_PROFILE,V51_CALL_MAGIC_VISUAL_MS,callLineText,v51PreparedCallBudget} from '../public/vlampie-v51-call-script.js';
test('only an explicit V51 call profile receives the short edition; normal Milo/earlier Vlampie words stay identical',()=>{
 assert.deepEqual(Object.keys(V51_CALL_LINES),Object.keys(LIVE_CALL_LINES));assert.equal(Object.keys(V51_CALL_LINES).length,10);assert.equal(Object.keys(V51_CALL_REACTIONS).length,2);assert.equal(V51_CALL_SCRIPT_VERSION,'vlampie-call-v51-2-short');
 for(const [key,text]of Object.entries({...LIVE_CALL_LINES,...LIVE_CALL_REACTIONS})){for(const profile of [undefined,'milo','vlampie-v5-prepared-v1'])assert.equal(callLineText(key,profile),text);assert.equal(callLineText(key,V51_CALL_PROFILE),V51_CALL_LINES[key]||V51_CALL_REACTIONS[key]);assert.notEqual(callLineText(key,V51_CALL_PROFILE),text);}
 assert.equal(V51_CALL_LINES.greeting,'Hoi toverassistent! Ben je klaar?');assert(!V51_CALL_LINES.greeting.includes('bingo'));assert(Object.values({...V51_CALL_LINES,...V51_CALL_REACTIONS}).every(text=>text.length<=80));
});
test('the actual previous bank exceeds45s and short measured clips retain15s for real interaction without accelerating WAVs',()=>{
 const make=durations=>Object.entries(durations).map(([callKey,durationMs])=>({characterId:callKey.startsWith('reaction')?'milo':'vlampie',callKey,durationMs})),binding={characterId:'vlampie',secondPresenterId:'milo',maxSeconds:45};
 const old=make({greeting:8200,choice:8600,stars:8000,bubbles:9000,countdown:6100,thank:9800,reactionStars:8500,reactionBubbles:10600}),failure=v51PreparedCallBudget(old,binding);assert.equal(failure.routes[0].speechMs+failure.routes[0].audioEffectMs,50500);assert.equal(failure.fits,false);assert.deepEqual(V51_CALL_MAGIC_VISUAL_MS,{stars:9000,bubbles:6000});assert.equal(failure.routes[0].effectMs,9000);assert.equal(failure.routes[1].effectMs,6000);
 const short=make({greeting:3000,choice:3000,stars:2500,bubbles:2500,countdown:3000,thank:4500,reactionStars:2500,reactionBubbles:2500}),pass=v51PreparedCallBudget(short,binding);assert.equal(pass.fits,true);assert.equal(pass.routes[0].totalMs,42500);assert.equal(v51PreparedCallBudget(short,{...binding,maxSeconds:30}).fits,false);assert.equal(v51PreparedCallBudget([...short,short[0]],binding).fits,false);assert.equal(v51PreparedCallBudget(short.filter(item=>item.callKey!=='thank'),binding).fits,false);
});
