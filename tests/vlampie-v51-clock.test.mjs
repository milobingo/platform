import test from 'node:test';
import assert from 'node:assert/strict';
import {boundedClockOffset,sourceReceiverClockBounds} from '../scripts/vlampie-v51/rehearsal-clock.mjs';
test('a shared staging clock bounds source-minus-receiver offset without assuming symmetric network delays',()=>{
 const source=[{sentAt:1000,receivedAt:1020,serverTime:1015},{sentAt:1100,receivedAt:1110,serverTime:1108},{sentAt:1200,receivedAt:1210,serverTime:1209}],receiver=[{sentAt:1000,receivedAt:1004,serverTime:1010},{sentAt:1100,receivedAt:1104,serverTime:1110},{sentAt:1200,receivedAt:1204,serverTime:1210}];
 const result=sourceReceiverClockBounds({source,receiver});assert.equal(result.sourceOffsetLowerMs,-2);assert.equal(result.sourceOffsetUpperMs,11);assert.equal(result.physicalLatencyProven,false);
});
test('clock steps, reversed local times and missing observations cannot produce a latency assertion',()=>{
 const a={sentAt:1000,receivedAt:1004,serverTime:1010};assert.throws(()=>boundedClockOffset([a,a,{...a,serverTime:1100}]));assert.throws(()=>boundedClockOffset([{...a,receivedAt:999},a,a]));assert.throws(()=>boundedClockOffset([a]));
});
