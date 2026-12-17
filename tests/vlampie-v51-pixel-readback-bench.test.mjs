import test from 'node:test';
import assert from 'node:assert/strict';
import {runCpuReadbackBench,summariseDurations} from '../scripts/vlampie-v51/video-pixel-readback-cpu-bench.mjs';

test('duration summary uses actual ordered samples and rejects invented/missing values',()=>{
 assert.deepEqual(summariseDurations([4,1,3,2]),{count:4,p50Ms:2,p95Ms:4,maxMs:4,totalMs:10});
 for(const values of [[],[-1],[NaN],[Infinity]])assert.throws(()=>summariseDurations(values));
});
test('CPU benchmark rejects unbounded work and zero-yield settings before allocating a fixture',async()=>{
 for(const settings of [{iterations:65},{iterations:0},{yieldMs:0},{yieldMs:251},{warmup:5}])await assert.rejects(runCpuReadbackBench(settings),/Bounded low-duty/);
});
