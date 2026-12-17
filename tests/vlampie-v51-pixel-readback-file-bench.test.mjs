import test from 'node:test';
import assert from 'node:assert/strict';
import {validateOfflineFixture,fileByteRange,runOfflineFileBench} from '../scripts/vlampie-v51/video-pixel-readback-file-bench.mjs';

test('only preserved fictitious bytes qualify; arbitrary or official media cannot enable the benchmark',()=>{
 for(const bytes of [null,Buffer.alloc(10),Buffer.alloc(1024),Buffer.from('https://milo-staging.dgwebservices.nl')])assert.throws(()=>validateOfflineFixture(bytes),/preserved fictitious/);
});
test('loopback file serving accepts only one bounded byte range',()=>{
 assert.deepEqual(fileByteRange(undefined,100),{start:0,end:99,partial:false});
 assert.deepEqual(fileByteRange('bytes=10-',100),{start:10,end:99,partial:true});
 assert.deepEqual(fileByteRange('bytes=10-200',100),{start:10,end:99,partial:true});
 for(const value of ['bytes=-10','bytes=100-','bytes=9-1','bytes=1-2,4-5','https://outside.invalid','bytes=999999999999999999999999-'])assert.throws(()=>fileByteRange(value,100));
});
test('the browser benchmark requires explicit release before file reads or browser launch',async()=>{
 await assert.rejects(runOfflineFileBench({input:'/does/not/exist',output:'/none'}),/explicitly released/);
});
