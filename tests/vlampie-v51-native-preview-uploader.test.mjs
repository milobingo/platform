import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewFramePayload,createNativePreviewReader} from '../scripts/vlampie-v51/native-preview-uploader.mjs';
import {BROADCAST_READY_FULL_GAME,ORIGINAL_PRIVATE_FIXTURE_GAME,PRIVATE_FIXTURE_ORIGIN} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
import {mkdir,writeFile,rm,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {startSidecar} from '../scripts/studio-3d/sidecar.mjs';
import {grantFixtureEveryoneRead,makeStudioPrivateFixture} from './helpers/studio-private-fixture.mjs';
const now=1000000,config={environment:PRIVATE_FIXTURE_ORIGIN,gameId:BROADCAST_READY_FULL_GAME,engineId:'10000000-0000-4000-8000-000000000001',generation:3,nativeBuildSha256:'a'.repeat(64)};
function jpeg(){const b=Buffer.alloc(128);b[0]=255;b[1]=216;b[126]=255;b[127]=217;return b;}
function meta(){return {...config,role:'preview',independentCamera:true,audio:false,width:640,height:360,pixelFormat:'BGRA8',encoding:'jpeg',camera:'host',captureId:'10000000-0000-4000-8000-000000000002',epoch:'10000000-0000-4000-8000-000000000003',sequence:1,file:'frame-1.jpg',capturedAt:now-50,expiresAt:now+1000,appliedVersion:{game:2,studio:3},bytes:128};}
test('current silent independent preview has an explicitly selected small upload envelope',()=>{const p=previewFramePayload(meta(),jpeg(),config,{now});assert.equal(p.jpeg.length,172);assert.equal(p.sequence,1);for(const field of ['gameId','engineId','generation','environment','audio','file','expiresAt','pixelFormat'])assert.equal(Object.hasOwn(p,field),false);assert.equal(p.independentCamera,true);});
test('programme input, stale image, wrong module/show and malformed payload cannot become a preview upload',()=>{for(const changed of [{role:'programme'},{independentCamera:false},{audio:true},{width:1280},{height:720},{camera:'guest'},{capturedAt:now-501},{capturedAt:now+1},{expiresAt:now},{gameId:ORIGINAL_PRIVATE_FIXTURE_GAME},{nativeBuildSha256:'b'.repeat(64)},{file:'../frame-1.jpg'},{captureId:'bad'},{sequence:1.5}])assert.throws(()=>previewFramePayload({...meta(),...changed},jpeg(),config,{now}));assert.throws(()=>previewFramePayload(meta(),Buffer.alloc(128),config,{now}));});
test('reader binds metadata twice, drops duplicate and wrong epoch, and refuses another directory',async()=>{const dir=await makeStudioPrivateFixture('v51-preview-');try{const nativeDirectory=join(dir,'ipc'),previewDirectory=join(dir,'preview-jpeg');await mkdir(nativeDirectory,{mode:0o700});await mkdir(previewDirectory,{mode:0o700});const cfg={...config,nativeDirectory,previewDirectory},frame=meta();await writeFile(join(previewDirectory,'frame.json'),JSON.stringify(frame),{mode:0o600});await writeFile(join(previewDirectory,frame.file),jpeg(),{mode:0o600});const read=createNativePreviewReader(cfg,{now:()=>now});assert.equal(await read({epoch:'wrong',version:frame.appliedVersion}),null);assert.equal((await read({epoch:frame.epoch,version:frame.appliedVersion})).sequence,1);assert.equal(await read(),null);assert.throws(()=>createNativePreviewReader({...cfg,previewDirectory:nativeDirectory}));}finally{await rm(dir,{recursive:true,force:true});}});
test('Windows Preview validates the private directory and both metadata and JPEG ACLs', {skip: process.platform!=='win32'}, async t=>{
 const dir=await makeStudioPrivateFixture('v51-preview-acl-');
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const nativeDirectory=join(dir,'ipc'),previewDirectory=join(dir,'preview-jpeg');
 await mkdir(nativeDirectory);await mkdir(previewDirectory);
 const read=createNativePreviewReader({...config,nativeDirectory,previewDirectory},{now:()=>now});
 const first=meta(),second={...first,sequence:2,file:'frame-2.jpg'};
 const path=join(previewDirectory,'frame.json');
 await writeFile(path,JSON.stringify(first));await writeFile(join(previewDirectory,first.file),jpeg());
 assert.equal((await read()).sequence,1);
 await writeFile(path,JSON.stringify(second));await writeFile(join(previewDirectory,second.file),jpeg());
 await grantFixtureEveryoneRead(path);
 assert.equal(await read(),null);
 await unlink(path);
 await writeFile(path,JSON.stringify(second),{flag:'wx'});
 await grantFixtureEveryoneRead(join(previewDirectory,second.file));
 assert.equal(await read(),null);
});
test('real authenticated loopback Preview shares durable sequence with the normal engine heartbeat and uses a separate upstream endpoint',async()=>{const dir=await makeStudioPrivateFixture('v51-preview-sidecar-');let relay;const seen=[];try{const cfg={...config,origin:config.environment,grantTokenFile:join(dir,'grant'),localTokenFile:join(dir,'local'),sequenceFile:join(dir,'sequence'),port:0};relay=await startSidecar(cfg,{grantToken:'private-synthetic-grant-token-123456',localToken:'private-synthetic-local-token-123456',fetchImpl:async(url,request)=>{const body=JSON.parse(request.body);seen.push({url,action:body.action,sequence:body.sequence});if(body.action==='preview-frame')return Response.json({ok:true,captureId:body.frame.captureId,sequence:body.frame.sequence,programmeConfirmed:false});return Response.json({version:1,gameId:cfg.gameId,environment:cfg.environment,generation:cfg.generation,serverTime:now,grant:{role:'engine',expiresAt:now+60000},snapshot:{schemaVersion:1,gameId:cfg.gameId,environment:cfg.environment,generation:cfg.generation,version:{game:2,studio:3},roundIndex:0,goalIndex:0,epoch:meta().epoch,drawn:[],lastNumber:null,hold:null,scene:'standby',programme:{source:'2d'},preview:{}},commands:[]});}});const send=body=>fetch('http://127.0.0.1:'+relay.port+'/bridge',{method:'POST',headers:{Authorization:'Bearer private-synthetic-local-token-123456','Content-Type':'application/json'},body:JSON.stringify({engineId:cfg.engineId,nativeInstance:'10000000-0000-4000-8000-000000000004',...body})});const frame=previewFramePayload(meta(),jpeg(),config,{now});let r=await send({action:'preview-frame',sequence:1,frame});assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,captureId:frame.captureId,sequence:frame.sequence});r=await send({action:'poll',sequence:2});assert.equal(r.status,200);assert.deepEqual(seen,[{url:cfg.origin+'/api/studio-3d/engine?preview=1',action:'preview-frame',sequence:1},{url:cfg.origin+'/api/studio-3d/engine',action:'poll',sequence:2}]);}finally{await relay?.close();await rm(dir,{recursive:true,force:true});}});
