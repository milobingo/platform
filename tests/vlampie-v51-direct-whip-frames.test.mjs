import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DIRECT_FRAME_BYTES,validateDirectNativeMetadata,readDirectNativeFrame,stampDirectFrame,createDirectFrameWriter} from '../scripts/vlampie-v51/video-direct-whip-frames.mjs';
import {V51_R4} from '../scripts/vlampie-v51/rehearsal-r4-binding.mjs';
import {decodeFrameTime} from '../scripts/load/timecode.mjs';
const at=1900000000000,id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',epoch='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',b={gameId:V51_R4.gameId,engineId:id,epoch,generation:112,nativeBuildSha256:V51_R4.nativeBuildSha256,expiresAt:at+240000};
const metadata=()=>({...b,environment:V51_R4.origin,captureId:id,role:'programme',audio:false,width:1280,height:720,pixelFormat:'BGRA8',fps:30,sequence:4,slot:1,file:'frame-1.bgra',capturedAt:at,expiresAt:at+1500,appliedVersion:{game:12,studio:34}});
const frame=sequence=>({source:'3d',captureId:id,sequence,capturedAt:at});
test('native ring keeps engine/show/epoch/build binding,250ms freshness and shorter actual frame lease',()=>{
 assert.equal(validateDirectNativeMetadata(metadata(),b,{now:at}).sequence,4);
 for(const [key,value]of [['engineId',epoch],['gameId','fe57ac30-6154-4f65-8c5a-59709715438b'],['epoch',id],['generation',111],['nativeBuildSha256','f'.repeat(64)],['capturedAt',at-251],['capturedAt',at+201],['expiresAt',at],['expiresAt',b.expiresAt+1],['slot',2],['file','../frame-1.bgra'],['audio',true],['encoding','jpeg']]){assert.throws(()=>validateDirectNativeMetadata({...metadata(),[key]:value},b,{now:at}));}
});
test('metadata race discards the raw read rather than pairing pixels with another sequence',async()=>{
 let reads=0;const m=Buffer.from(JSON.stringify(metadata()));const result=await readDirectNativeFrame({directory:V51_R4.runtimeDirectory+'/capture',binding:b,now:at,read:async path=>path.endsWith('.bgra')?Buffer.alloc(DIRECT_FRAME_BYTES):++reads===1?m:Buffer.from(JSON.stringify({...metadata(),sequence:5}))});assert.equal(result,null);
 await assert.rejects(readDirectNativeFrame({directory:'/tmp/vlampie-v51-staging-full-show-r3-20261216/capture',binding:b,now:at,read:async()=>{throw Error('must not read');}}),{code:'direct_native_directory'});
});
test('BGRA diagnostic source pixels and CRC timecode equal existing receive-side semantics',()=>{
 const raw=Buffer.alloc(DIRECT_FRAME_BYTES,42),before=raw.subarray(0,1280*600*4).toString('hex');stampDirectFrame(raw,{source:'3d',capturedAt:at});const pos=(612*1280+96)*4;assert.deepEqual([...raw.subarray(pos,pos+4)],[184,213,24,255]);assert.equal(raw.subarray(0,1280*600*4).toString('hex'),before);const bits=Array.from({length:64},(_,i)=>raw[(680*1280+16+i*19+9)*4]>128?1:0);assert.equal(decodeFrameTime(bits),at);stampDirectFrame(raw,{source:'2d',capturedAt:at+1});assert.deepEqual([...raw.subarray(pos,pos+4)],[34,154,217,255]);
});
test('slow encoder retains one in-flight and only newest pending frame, with actual submission receipts',async()=>{
 let finish;const gate=new Promise(ok=>{finish=ok;}),written=[],records=[];const writer=createDirectFrameWriter({now:()=>at,allowFrame:()=>true,write:async()=>{written.push(true);if(written.length===1)await gate;},record:v=>records.push(v)});
 writer.offer(frame(1),Buffer.alloc(DIRECT_FRAME_BYTES));writer.offer(frame(2),Buffer.alloc(DIRECT_FRAME_BYTES));writer.offer(frame(3),Buffer.alloc(DIRECT_FRAME_BYTES));assert.equal(writer.read().queueDropped,1);assert.equal(writer.read().pending,true);finish();await writer.flush();assert.deepEqual(records.map(v=>v.sequence),[1,3]);assert.equal(writer.read().submitted,2);assert.equal(writer.read().receivedConfirmed,false);assert.equal(records.every(v=>v.submittedOnly&&!v.receivedConfirmed),true);await writer.close();
});
test('held, stale and duplicate input cannot queue a replay or mutate the last confirmed programme',async()=>{
 let clock=at,allowed=false,writes=0;const writer=createDirectFrameWriter({now:()=>clock,allowFrame:()=>allowed,write:async()=>{writes++;}});writer.offer(frame(1),Buffer.alloc(DIRECT_FRAME_BYTES));await writer.flush();assert.equal(writer.read().blockedDropped,1);allowed=true;assert.equal(writer.offer(frame(1),Buffer.alloc(DIRECT_FRAME_BYTES)),false);clock=at+251;writer.offer(frame(2),Buffer.alloc(DIRECT_FRAME_BYTES));await writer.flush();assert.equal(writer.read().staleDropped,1);assert.equal(writes,0);await writer.close();
});
test('write failure is terminal and does not retry an uncertain encoder submission',async()=>{
 let writes=0;const writer=createDirectFrameWriter({now:()=>at,allowFrame:()=>true,write:async()=>{writes++;throw Error('private-error');}});writer.offer(frame(1),Buffer.alloc(DIRECT_FRAME_BYTES));await writer.flush();assert.equal(writer.read().failure,'direct_encoder_write_failed');assert.throws(()=>writer.offer(frame(2),Buffer.alloc(DIRECT_FRAME_BYTES)));assert.equal(writes,1);await writer.close();
});
