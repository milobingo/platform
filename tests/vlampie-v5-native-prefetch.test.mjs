import test from 'node:test';
import assert from 'node:assert/strict';
import {runNativeFramePrefetch} from '../scripts/vlampie-v5/private-native-prefetch.mjs';
import {privatePublisherRun} from '../scripts/vlampie-v5/private-programme-contract.mjs';
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('one read overlaps decode, with no second queued read and ordered application',async()=>{
 let active=true,reads=0,reading=0,maxReading=0,cancels=0;const next=deferred(),decode=deferred(),applied=[];
 const task=runNativeFramePrefetch({current:()=>active,intervalMs:1,sleep:async()=>{},cancel:()=>cancels++,
  read:async()=>{const id=++reads;reading++;maxReading=Math.max(maxReading,reading);try{return id===2?await next.promise:{id};}finally{reading--; }},
  apply:async value=>{applied.push(value.id);if(value.id===1)await decode.promise;if(value.id===2)active=false;}
 });
 await settle();assert.equal(reads,2,'the next network read begins while decode 1 is held');assert.deepEqual(applied,[1]);assert.equal(reading,1);
 next.resolve({id:2});await settle();assert.equal(reads,2,'a completed prefetched read does not start a third read while decode is busy');assert.deepEqual(applied,[1]);
 decode.resolve();await task;assert.deepEqual(applied,[1,2]);assert.equal(maxReading,1);assert.equal(cancels,1);
});
test('stop aborts pending transport and disposes a late result without applying it',async()=>{
 let active=true,reads=0,cancels=0;const late=deferred(),disposed=[],applied=[];
 const task=runNativeFramePrefetch({current:()=>active,cancel:()=>cancels++,read:()=>{reads++;return late.promise;},apply:value=>applied.push(value),dispose:value=>disposed.push(value)});
 await settle();active=false;late.resolve({bitmap:'old-run'});await task;
 assert.equal(reads,1);assert.equal(cancels,1);assert.deepEqual(applied,[]);assert.deepEqual(disposed,[{bitmap:'old-run'}]);
});
test('a stale decoder run cannot consume a newly started run or report a stale network failure',async()=>{
 const runs=privatePublisherRun(),old=runs.begin(),decode=deferred(),late=deferred(),errors=[],applied=[];let reads=0;
 const task=runNativeFramePrefetch({current:()=>runs.current(old),sleep:async()=>{},read:()=>++reads===1?{id:1}:late.promise,onError:error=>errors.push(error),
  apply:async value=>{await decode.promise;if(runs.current(old))applied.push(value.id);}
 });
 await settle();runs.invalidate();const current=runs.begin();late.reject(Error('obsolete transport failure'));decode.resolve();await task;await settle();
 assert.equal(runs.current(current),true);assert.deepEqual(applied,[]);assert.deepEqual(errors,[]);assert.equal(reads,2);
});
test('failed reads remain bounded and recover without parallel decodes or unhandled rejection',async()=>{
 let active=true,reads=0,applying=0,maxApplying=0;const errors=[],applied=[];
 await runNativeFramePrefetch({current:()=>active,sleep:async()=>{},read:async()=>{if(++reads===1)throw Error('bounded temporary failure');return {id:reads};},onError:e=>errors.push(e.message),
  apply:async value=>{maxApplying=Math.max(maxApplying,++applying);await settle();applied.push(value.id);applying--;active=false;}
 });
 assert.deepEqual(errors,['bounded temporary failure']);assert.deepEqual(applied,[2]);assert.equal(maxApplying,1);assert.ok(reads<=3);
});
