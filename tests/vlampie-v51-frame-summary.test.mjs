import test from 'node:test';
import assert from 'node:assert/strict';
import {summariseV51DecodedFrames} from '../scripts/vlampie-v51/rehearsal-frame-summary.mjs';
test('offline frame statistics preserve actual VFR timestamps and distinguish decoded frames, repeated source timecodes and invalid CRC',()=>{
 const frames=[{seconds:0,source:'2d',sourceAt:1000},{seconds:.03,source:'2d',sourceAt:1030},{seconds:.08,source:'2d',sourceAt:1030},{seconds:.25,source:'2d',sourceAt:1250},{seconds:.29,source:'2d',sourceAt:null},{seconds:.34,source:'3d',sourceAt:1340}],s=summariseV51DecodedFrames(frames);
 assert.equal(s.decodedFrames,6);assert.equal(s.uniqueSourceFrames,4);assert.equal(s.duplicateSourceFrames,1);assert.equal(s.invalidTimecodes,1);assert.equal(s.decodedGapsOver100ms,1);assert.equal(s.decodedGaps[0].gapMs,169.99999999999997);assert.equal(s.sourceGapsOver100ms,1);assert.equal(s.sourceGaps[0].gapMs,220);assert.equal(s.sourceSegments.length,2);assert.equal(s.forcedFrameRate,false);assert.equal(s.interpolatedFrames,0);assert.equal(s.latencyMeasurementApproved,false);
});
test('a stream freeze remains duplicated source frames, and backward/unknown source data is not repaired',()=>{
 const frames=Array.from({length:10},(_,i)=>({seconds:i/30,source:'2d',sourceAt:1000}));frames.push({seconds:1,source:'2d',sourceAt:900});frames.push({seconds:1.04,source:'unsupported',sourceAt:null});const s=summariseV51DecodedFrames(frames);assert.equal(s.duplicateSourceFrames,9);assert.equal(s.longestDuplicateRun.frames,9);assert.equal(s.backwardsSourceFrames,1);assert.equal(s.sourceSegments.at(-1).source,'unknown');assert(s.longestDuplicateRun.spanMs>=299);assert.throws(()=>summariseV51DecodedFrames([...frames].reverse()));
});
