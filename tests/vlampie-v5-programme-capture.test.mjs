import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {privateProgrammeBinding,bindPrivateProgrammeCapture,privateProgrammeGuardDiagnostic} from '../frontend/vlampie-v5-programme-capture.js';
import {registerProgrammeCanvas,programmeCanvasMayRender,programmeCanvasRendered,programmeCanvasLease} from '../frontend/vlampie-v5-canvas-render.js';
import {privateProgrammeConfig,readNativeFrame} from '../scripts/vlampie-v5/private-programme.mjs';
import {nativeFrameMeetsRequirement,receivedProgrammeProof,privatePublisherRun} from '../scripts/vlampie-v5/private-programme-contract.mjs';
const id='10000000-0000-4000-8000-000000000001',now=Date.now();
function engine(){return {isOutput:true,bridge:{active:true,audioReady:true,context:{state:'running'},targetGameId:id,id:'output',latest:{producer:{gameId:id,generation:2,until:now+10000},output:{id:'output',generation:2,until:now+10000,seq:4},snapshot:{vlampieV5:{privateBroadcast:{version:1,gameId:id,expiresAt:now+10000}}},routing:true,publishedAt:now}}};}
test('capture requires the actual output audio lease and server-only private broadcast scope',()=>{
 const e=engine();assert.deepEqual(privateProgrammeBinding(e,now),{gameId:id,generation:2,outputId:'output',expiresAt:now+10000});
 for(const change of [e=>delete e.bridge.latest.snapshot.vlampieV5.privateBroadcast,e=>e.isOutput=false,e=>e.bridge.latest.output.id='another-window',e=>e.bridge.latest.output.generation=1,e=>e.bridge.latest.producer.gameId='foreign',e=>e.bridge.latest.snapshot.vlampieV5.privateBroadcast.expiresAt=now,e=>e.bridge.latest.publishedAt=now-9000,e=>e.bridge.latest.routing=false]){const value=engine();change(value);assert.equal(privateProgrammeBinding(value,now),null);}
});
test('capture diagnostics identify every existing guard without exporting a snapshot, provider key or account name',()=>{
 const cases=[['not-output',e=>e.isOutput=false],['output-inactive',e=>e.bridge.active=false],['audio-not-ready',e=>e.bridge.audioReady=false],['audio-context-not-running',e=>e.bridge.context.state='suspended'],['private-scope-missing',e=>delete e.bridge.latest.snapshot.vlampieV5.privateBroadcast],['target-show-mismatch',e=>e.bridge.targetGameId='other'],['producer-show-mismatch',e=>e.bridge.latest.producer.gameId='other'],['private-scope-expired',e=>e.bridge.latest.snapshot.vlampieV5.privateBroadcast.expiresAt=now],['producer-lease-expired',e=>e.bridge.latest.producer.until=now],['output-owner-mismatch',e=>e.bridge.latest.output.id='another-window'],['output-generation-mismatch',e=>e.bridge.latest.output.generation=3],['output-lease-expired',e=>e.bridge.latest.output.until=now],['output-sequence-missing',e=>e.bridge.latest.output.seq=0],['routing-disabled',e=>e.bridge.latest.routing=false],['publication-missing',e=>e.bridge.latest.publishedAt=null],['publication-stale',e=>e.bridge.latest.publishedAt=now-8001]];
 for(const [reason,change]of cases){const e=engine();e.bridge.latest.snapshot.name='PRIVATE-PARENT';e.bridge.latest.providerKey='SECRET';change(e);const d=privateProgrammeGuardDiagnostic(e,now);assert.equal(d.ready,false);assert.equal(d.reason,reason);assert.equal(privateProgrammeBinding(e,now),null);assert(!JSON.stringify(d).includes('SECRET'));assert(!JSON.stringify(d).includes('PRIVATE-PARENT'));}
 assert.equal(privateProgrammeGuardDiagnostic(engine(),now).ready,true);
});
test('the first actual capture stop retains its exact stale-publication guard after the bridge recovers and release runs',async()=>{
 const e=engine(),target=new EventTarget(),canvas={},unregister=registerProgrammeCanvas(canvas);let tick,stops=0;const track={kind:'audio',readyState:'live',stop(){this.readyState='ended';stops++;}};e.liveCalls={output:{ensureAudio:async()=>{},composeProgramStream:()=>({getTracks:()=>[track]})}};
 const cleanup=bindPrivateProgrammeCapture(e,{querySelector:()=>canvas},{target,now:()=>now,setTimer:fn=>{tick=fn;return 1;},clearTimer:()=>{}});
 try{const c=await new Promise((resolve,reject)=>target.dispatchEvent(new CustomEvent('milo-private-programme-capture',{detail:{resolve,reject}})));e.bridge.latest.publishedAt=now-9000;tick();assert.equal(stops,1);const stopped=c.diagnostic();assert.equal(stopped.stopReason,'permission-withdrawn');assert.equal(stopped.guard.reason,'publication-stale');assert.equal(stopped.tracks[0].readyState,'ended');e.bridge.latest.publishedAt=now;c.release();assert.deepEqual(c.diagnostic(),stopped);assert.equal(stops,1);}finally{cleanup();unregister();}
});
test('withdrawal or producer takeover stops only capture tracks, without constructing another mix',async()=>{
 const e=engine(),target=new EventTarget(),canvas={},unregister=registerProgrammeCanvas(canvas);let tick,stops=0,mixes=0;const tracks=[{stop(){stops++;}},{stop(){stops++;}}],stream={getTracks:()=>tracks};
 e.liveCalls={output:{ensureAudio:async()=>{},composeProgramStream:value=>{assert.equal(value,canvas);mixes++;return stream;}}};
 const cleanup=bindPrivateProgrammeCapture(e,{querySelector:()=>canvas},{target,now:()=>now,setTimer:fn=>{tick=fn;return 1;},clearTimer:()=>{}});
 const capture=await new Promise((resolve,reject)=>target.dispatchEvent(new CustomEvent('milo-private-programme-capture',{detail:{resolve,reject}})));assert.equal(capture.stream,stream);assert.equal(mixes,1);assert.equal(stops,0);
 e.bridge.latest.output.generation=3;tick();assert.equal(stops,2);cleanup();unregister();assert.equal(stops,2);
});
test('capture refuses a canvas without the real Stage fresh-frame barrier',async()=>{
 const e=engine(),target=new EventTarget();let stops=0;e.liveCalls={output:{ensureAudio:async()=>{},composeProgramStream:()=>({getTracks:()=>[{stop(){stops++;}}]})}};
 const cleanup=bindPrivateProgrammeCapture(e,{querySelector:()=>({})},{target,now:()=>now});try{await assert.rejects(new Promise((resolve,reject)=>target.dispatchEvent(new CustomEvent('milo-private-programme-capture',{detail:{resolve,reject}}))),/uitzendcanvas/);assert.equal(stops,1);}finally{cleanup();}
});
test('a permission change during asynchronous audio preparation cannot leak a capture',async()=>{
 const e=engine(),target=new EventTarget();let stops=0;e.liveCalls={output:{ensureAudio:async()=>{e.bridge.latest.producer.generation++;},composeProgramStream:()=>({getTracks:()=>[{stop(){stops++;}}]})}};
 const cleanup=bindPrivateProgrammeCapture(e,{querySelector:()=>({})},{target,now:()=>now});try{await assert.rejects(new Promise((resolve,reject)=>target.dispatchEvent(new CustomEvent('milo-private-programme-capture',{detail:{resolve,reject}}))));assert.equal(stops,1);}finally{cleanup();}
});
test('only the captured canvas is throttled and a real fresh render is required before 2D fallback',async()=>{
 const canvas={},another={},unregister=registerProgrammeCanvas(canvas),otherCleanup=registerProgrammeCanvas(another),lease=programmeCanvasLease(canvas);
 try{
  programmeCanvasRendered(canvas,100);lease.background();assert.equal(programmeCanvasMayRender(canvas,101),false);assert.equal(programmeCanvasMayRender(canvas,1099),false);assert.equal(programmeCanvasMayRender(canvas,1100),true);assert.equal(programmeCanvasMayRender(another,101),true);
  programmeCanvasRendered(canvas,1100);assert.equal(programmeCanvasMayRender(canvas,1101),false);
  let ready=false;const foreground=lease.foreground().then(()=>{ready=true;});assert.equal(programmeCanvasMayRender(canvas,1101),true);await Promise.resolve();assert.equal(ready,false,'the old canvas frame cannot confirm a new 2D take');programmeCanvasRendered(canvas,1102);await foreground;assert.equal(ready,true);
  lease.background();lease.release();assert.equal(programmeCanvasMayRender(canvas,1103),true);assert.throws(()=>lease.background());
 }finally{unregister();otherCleanup();}
});
test('another consumer cannot falsely confirm foreground and disposal rejects an unfinished frame wait',async()=>{
 const canvas={},unregister=registerProgrammeCanvas(canvas),one=programmeCanvasLease(canvas),two=programmeCanvasLease(canvas);one.background();two.background();
 const pending=one.foreground();programmeCanvasRendered(canvas,1000);await assert.rejects(pending,/intussen gewijzigd/);two.release();const closed=one.foreground();unregister();await assert.rejects(closed,/gesloten/);one.release();
});
test('capture permission withdrawal releases the render throttle without touching another canvas or creating audio',async()=>{
 const e=engine(),target=new EventTarget(),canvas={},unregister=registerProgrammeCanvas(canvas);let tick,mixes=0,stops=0;
 e.liveCalls={output:{ensureAudio:async()=>{},composeProgramStream:()=>{mixes++;return {getTracks:()=>[{stop(){stops++;}}]};}}};
 const cleanup=bindPrivateProgrammeCapture(e,{querySelector:()=>canvas},{target,now:()=>now,setTimer:fn=>{tick=fn;return 1;},clearTimer:()=>{}});
 try{
  const capture=await new Promise((resolve,reject)=>target.dispatchEvent(new CustomEvent('milo-private-programme-capture',{detail:{resolve,reject}})));programmeCanvasRendered(canvas,100);capture.backgroundVideo();assert.equal(programmeCanvasMayRender(canvas,101),false);
  e.bridge.latest.output.id='another-window';tick();assert.equal(programmeCanvasMayRender(canvas,101),true);assert.equal(stops,1);assert.equal(mixes,1);assert.throws(()=>capture.backgroundVideo(),/machtiging/);
 }finally{cleanup();unregister();}
});
test('private publisher refuses production, other rooms, insecure media and expired permission',()=>{
 const input={version:1,origin:'https://milo-staging.dgwebservices.nl',gameId:id,engineId:'10000000-0000-4000-8000-000000000002',generation:2,nativeEngineId:'10000000-0000-4000-8000-000000000003',nativeBuildSha256:'a'.repeat(64),expiresAt:now+10000,outputUrl:'https://milo-staging.dgwebservices.nl/uitzending?show='+id+'#obs=limited-output-link',whip:{url:'https://milo-staging.dgwebservices.nl/whip/private-key',bearerToken:'test-only'},viewer:{url:'wss://milo-staging.dgwebservices.nl',token:'test-only',publisherIdentity:'programme-'+id},nativeDirectory:'/tmp/private/native',workDirectory:'/tmp/private/run',grantTokenFile:'/tmp/private/token',publisherBundleFile:'/tmp/private/publisher.js',receiverBundleFile:'/tmp/private/receiver.js'};
 assert.equal(privateProgrammeConfig(input,now),input);
 for(const mutate of [v=>v.origin='https://milo.dgwebservices.nl',v=>v.whip.url='https://other.invalid/whip/private-key',v=>v.viewer.publisherIdentity='call-private',v=>v.outputUrl=v.outputUrl.replace(id,'foreign'),v=>v.expiresAt=now,v=>v.workDirectory='/tmp/private/../other']){const bad=structuredClone(input);mutate(bad);assert.throws(()=>privateProgrammeConfig(bad,now));}
});
test('raw GPU feed requires a complete current frame, bounded slot and no symlink',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'v5-native-frame-'));try{
  const binding={gameId:id,engineId:'10000000-0000-4000-8000-000000000003',generation:2,epoch:'10000000-0000-4000-8000-000000000004',nativeBuildSha256:'a'.repeat(64)},metadata={...binding,captureId:'10000000-0000-4000-8000-000000000005',environment:'https://milo-staging.dgwebservices.nl',expiresAt:now+10000,appliedVersion:{game:1,studio:1},sequence:1,slot:0,width:1280,height:720,fps:30,pixelFormat:'BGRA8',capturedAt:now};await writeFile(join(directory,'frame.json'),JSON.stringify(metadata));await writeFile(join(directory,'frame-0.bgra'),Buffer.alloc(1280*720*4));assert.equal((await readNativeFrame(directory,{now,binding})).bytes.length,1280*720*4);
  for(const change of [{slot:3},{width:640},{capturedAt:now-2000},{sequence:0},{generation:3},{gameId:'foreign'},{nativeBuildSha256:'b'.repeat(64)},{epoch:'foreign'}]){await writeFile(join(directory,'frame.json'),JSON.stringify({...metadata,...change}));await assert.rejects(readNativeFrame(directory,{now,binding}));}
  let metadataReads=0;assert.equal(await readNativeFrame(directory,{now,binding,readMetadata:async()=>++metadataReads===1?metadata:{...metadata,captureId:'10000000-0000-4000-8000-000000000099'}}),null,'a restarted native process cannot race the double-read while reusing sequence and slot');
  await writeFile(join(directory,'frame.json'),JSON.stringify(metadata));await rm(join(directory,'frame-0.bgra'));await writeFile(join(directory,'elsewhere'),Buffer.alloc(1280*720*4));await symlink(join(directory,'elsewhere'),join(directory,'frame-0.bgra'));await assert.rejects(readNativeFrame(directory,{now,binding}));
 }finally{await rm(directory,{recursive:true,force:true});}
});
test('TAKE waits for the current epoch, applied command version and a native capture after command creation',()=>{
 const epoch='10000000-0000-4000-8000-000000000004',required={epoch,version:{game:8,studio:12},notBefore:now-500},frame={epoch,appliedVersion:{game:8,studio:12},capturedAt:now-100};
 assert.equal(nativeFrameMeetsRequirement(frame,required,{now}),true);
 for(const change of [{epoch:'10000000-0000-4000-8000-000000000005'},{appliedVersion:{game:7,studio:12}},{appliedVersion:{game:8,studio:11}},{capturedAt:now-501},{capturedAt:now+201}])assert.equal(nativeFrameMeetsRequirement({...frame,...change},required,{now}),false);
 assert.equal(nativeFrameMeetsRequirement({...frame,appliedVersion:{game:9,studio:13}},required,{now}),true);
});
test('compressed transport retains native binding, freshness and atomic ring-file checks',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'v5-native-jpeg-'));try{
  const binding={gameId:id,engineId:'10000000-0000-4000-8000-000000000003',generation:2,epoch:'10000000-0000-4000-8000-000000000004',nativeBuildSha256:'a'.repeat(64)};
  // Transport envelope fixture only; actual image decoding is checked in the browser rehearsal.
  const bytes=Buffer.alloc(256);bytes[0]=255;bytes[1]=216;bytes[254]=255;bytes[255]=217;
  const metadata={...binding,captureId:'10000000-0000-4000-8000-000000000005',environment:'https://milo-staging.dgwebservices.nl',expiresAt:now+10000,appliedVersion:{game:1,studio:1},sequence:1,slot:0,width:1280,height:720,fps:30,pixelFormat:'BGRA8',capturedAt:now,encoding:'jpeg',mediaType:'image/jpeg',jpegQuality:85,bytes:bytes.length,encodedAt:now+1};
  await writeFile(join(directory,'frame-1.jpg'),bytes);const set=change=>writeFile(join(directory,'frame.json'),JSON.stringify({...metadata,...change}));await set({});assert.deepEqual((await readNativeFrame(directory,{now,binding})).bytes,bytes);
  for(const change of [{encoding:'png'},{mediaType:'image/png'},{jpegQuality:100},{bytes:1024*1024+1},{bytes:255},{encodedAt:now+201},{capturedAt:now-2000},{generation:3}]){await set(change);await assert.rejects(readNativeFrame(directory,{now,binding}));}
  await set({});let reads=0;assert.equal(await readNativeFrame(directory,{now,binding,readMetadata:async()=>++reads===1?metadata:{...metadata,sequence:2}}),null);
  bytes[255]=0;await writeFile(join(directory,'frame-1.jpg'),bytes);await assert.rejects(readNativeFrame(directory,{now,binding}));
  await rm(join(directory,'frame-1.jpg'));await writeFile(join(directory,'foreign.jpg'),bytes);await symlink(join(directory,'foreign.jpg'),join(directory,'frame-1.jpg'));await assert.rejects(readNativeFrame(directory,{now,binding}));
 }finally{await rm(directory,{recursive:true,force:true});}
});
test('a late received frame with an old source timecode is not proof of the new TAKE',()=>{
 const observation={width:1280,height:720,source:'3d',videoTrackId:'video',audioTrackId:'audio',sample:{connected:true,frames:40,lastFrameAt:now,timecodeSamples:[{sourceAtMs:now-600,displayAtMs:now}]}};
 assert.equal(receivedProgrammeProof(observation,{now,source:'3d',notBefore:now-500}).proof,null);
 assert.equal(receivedProgrammeProof(observation,{now,source:'2d',notBefore:now-1000}).proof,null);
 observation.sample.timecodeSamples=[{sourceAtMs:now-100,displayAtMs:now}];assert.equal(receivedProgrammeProof(observation,{now,source:'3d',notBefore:now-500}).proof.source,'3d');
 observation.sample.timecodeSamples=[];assert.equal(receivedProgrammeProof(observation,{now,source:'3d',notBefore:now-500,latestSourceAt:now-600}).proof,null);
});
test('a publisher stop/restart invalidates all pending old native-loop work',()=>{const runs=privatePublisherRun(),first=runs.begin();assert.equal(runs.current(first),true);runs.invalidate();assert.equal(runs.current(first),false);const second=runs.begin();assert.equal(runs.current(first),false);assert.equal(runs.current(second),true);});
