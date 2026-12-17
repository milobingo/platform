import test from 'node:test';
import assert from 'node:assert/strict';
import {programmeGpuArguments,inspectProgrammeGpu} from '../scripts/vlampie-v51/programme-gpu.mjs';
test('GPU candidate is limited to the new full staging show, with prior senders unchanged',()=>{
 const full={origin:'https://milo-staging.dgwebservices.nl',gameId:'25adab81-caf4-4f25-b6c0-2cc3a30ba93a'};
 assert.deepEqual(programmeGpuArguments(full),['--enable-gpu','--use-angle=gl-egl']);
 assert.deepEqual(programmeGpuArguments({...full,gameId:'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'}),['--enable-gpu','--use-angle=gl-egl']);
 for(const gameId of ['d4d434d0-1339-475c-b207-36c41fbbb735','00000000-0000-4000-8000-000000000001',null])assert.deepEqual(programmeGpuArguments({...full,gameId}),[]);
 assert.deepEqual(programmeGpuArguments({...full,origin:'https://milo.dgwebservices.nl'}),[]);
 assert.deepEqual(programmeGpuArguments(undefined),[]);
});
test('GPU diagnostics report the actual renderer without inferring hardware from launch flags',async()=>{
 const value={version:1,webGL:false,vendor:null,renderer:null,userAgent:'fixture'};
 assert.equal(await inspectProgrammeGpu({evaluate:async()=>value}),value);
});
