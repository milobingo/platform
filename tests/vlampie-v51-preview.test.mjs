// Real handlers, SQLite and real JPEG bytes. A synthetic moving monitor is not
// an Unreal/runtime/broadcast proof; those are recorded separately on staging.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeV5BroadcastFixture} from '../scripts/vlampie-v5/staging-fixture.mjs';
import {V51_REHEARSAL_OWNER,V51_REHEARSAL_TARGETS,V51_CAPABILITIES} from '../server/vlampie-v51-policy.js';
import {initialStudioShow,studioGrant} from '../server/studio-3d-model.js';
import {handleStudio3D,handleStudio3DEngine} from '../server/studio-3d.js';
import {readV51Preview,receiveV51Preview,previewJpegDimensions,V51_PREVIEW_MAX_BODY_BYTES,V51_PREVIEW_MAX_JPEG_BYTES} from '../server/vlampie-v51-preview.js';
const origin='https://milo-staging.dgwebservices.nl',pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function jpeg(width=640,height=360){const canvas=createCanvas(width,height),ctx=canvas.getContext('2d');ctx.fillStyle='#522d83';ctx.fillRect(0,0,width,height);ctx.fillStyle='#ffdd75';ctx.font='36px sans-serif';ctx.fillText('SYNTHETISCH V51 TESTBEELD',20,90);return canvas.toBuffer('image/jpeg');}
const image=jpeg();
async function fixture(t){
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const [gameId,marker]=Object.entries(V51_REHEARSAL_TARGETS)[0],accounts=[{id:V51_REHEARSAL_OWNER,role:'regie',email:'v51-owner@example.invalid'},...['a','b'].map(s=>({id:crypto.randomUUID(),role:'player',email:'v51-'+s+'@example.invalid'}))],{game}=makeV5BroadcastFixture({gameId,marker,accounts,mode:'private-broadcast'}),now=Date.now();
 Object.assign(game.technicalFixture,{broadcastReadyVersion:51,capabilities:[...V51_CAPABILITIES]});game.studioProfile='duindorp-v22';game.status='running';game.state.epoch=crypto.randomUUID();const producer={id:crypto.randomUUID(),instanceId:crypto.randomUUID(),generation:2,gameId,until:now+900000};game.state.control={id:producer.id,until:producer.until};game.state.drawHold={callId:'PRIVATE_CALL'};game.state.pending={number:73,token:'PRIVATE_PENDING'};await new BingoStore(DB).create(game);game.revision=1;
 const env={DB,APP_URL:origin,MAIL_ENVIRONMENT:'staging',AUTH_IDENTITY:{user:game.ownerId,admin:true},VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:game.ownerId,gameId,profile:'duindorp-v22',marker,expiresAt:now+3600000})},show=initialStudioShow(),state={generation:2,producer,output:{id:crypto.randomUUID(),audioReady:true,until:now+10000,generation:2},routing:true,voice:{text:'PRIVATE_VOICE'},snapshot:{gameId,liveCall:{id:'PRIVATE_CALL'},private:'PRIVATE_SNAPSHOT'},studio3d:{version:1,shows:{[gameId]:show}}},paired=studioGrant(game.ownerId,game.id,2,'engine',origin);
 show.enabled=true;show.revision=3;show.preview={camera:'wide'};show.engine={id:crypto.randomUUID(),lastSeen:now,lastSequence:1,appliedVersion:{game:1,studio:3},capabilities:{cameras:[{id:'wide'},{id:'machine'}]}};show.grants.engine=paired.grant;
 await DB.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES (?,0,?)').bind(game.ownerId,JSON.stringify(state)).run();
 const load=async()=>{const row=await DB.prepare('SELECT * FROM studio_outputs WHERE owner_id = ?').bind(game.ownerId).first(),gameRow=await DB.prepare('SELECT * FROM bingo_games WHERE id = ?').bind(game.id).first();return {row,gameRow};};
 const write=async fn=>{const{row}=await load(),next=JSON.parse(row.document);fn(next);await DB.prepare('UPDATE studio_outputs SET document = ? WHERE owner_id = ?').bind(JSON.stringify(next),game.ownerId).run();};
 const body=(changes={})=>({action:'preview-frame',engineId:show.engine.id,sequence:2,frame:{version:1,role:'preview',independentCamera:true,captureId:crypto.randomUUID(),sequence:1,capturedAt:Date.now(),epoch:game.state.epoch,appliedVersion:{game:1,studio:3},nativeBuildSha256:'a'.repeat(64),width:640,height:360,camera:'wide',jpeg:image.toString('base64'),...changes}});
 const request=(payload=body(),options={})=>new Request((options.origin||origin)+'/api/studio-3d/engine?preview=1',{method:'POST',headers:{Authorization:'Bearer '+(options.token||paired.token),'Content-Type':'application/json',...options.headers},body:options.raw??JSON.stringify(payload),...(options.stream?{duplex:'half'}:{})});
 const upload=(payload,options={})=>handleStudio3DEngine(request(payload,options),options.env||env);
 const get=(options={})=>handleStudio3D(new Request(origin+'/api/studio-3d?game='+game.id+'&preview=1',{headers:options.headers}),options.env||env);
 return{env,DB,game,state,show,grant:paired.grant,token:paired.token,body,request,upload,get,load,write,context:()=>({env,game,state,show,grant:paired.grant})};
}
test('an authenticated preview receives actual bounded JPEG bytes without any game, programme, audio, producer, heartbeat or database write',async t=>{
 const h=await fixture(t),before=await h.load(),body=h.body(),response=await h.upload(body),receipt=await response.json();assert.equal(response.status,200,JSON.stringify(receipt));assert.equal(receipt.ok,true);assert.equal(receipt.captureId,body.frame.captureId);assert.equal(receipt.sequence,body.frame.sequence);assert.equal(receipt.displayConfirmed,false);assert.equal(receipt.programmeConfirmed,false);assert.equal(receipt.dbWrites,0);assert.deepEqual(await h.load(),before);
 const view=await h.get(),data=await view.json();assert.equal(view.status,200,JSON.stringify(data));assert.match(view.headers.get('cache-control'),/private, no-store/);assert.equal(data.status,'available');assert.equal(data.audio,false);assert.equal(data.frame.jpeg,image.toString('base64'));assert.deepEqual(previewJpegDimensions(Buffer.from(data.frame.jpeg,'base64')),{width:640,height:360,channels:3});for(const secret of ['PRIVATE_CALL','PRIVATE_PENDING','PRIVATE_VOICE','PRIVATE_SNAPSHOT',h.token,h.grant.hash])assert(!JSON.stringify(data).includes(secret),secret);assert.deepEqual(await h.load(),before);
});
test('owner-only GET rejects players, foreign owners, output credentials and cross-site reads',async t=>{
 const h=await fixture(t);await h.upload(h.body());for(const AUTH_IDENTITY of [{user:h.game.ownerId,admin:false},{user:crypto.randomUUID(),admin:true},{user:null,admin:true}]){const r=await h.get({env:{...h.env,AUTH_IDENTITY}});assert.equal(r.status,403,await r.text());}
 assert.equal((await h.get({headers:{Origin:'https://attacker.invalid'}})).status,403);assert.equal((await h.get({headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);assert.equal((await h.get({headers:{Authorization:'Bearer '+h.token},env:{...h.env,AUTH_IDENTITY:{user:null,admin:false}}})).status,403);
});
test('authentication, role, environment and current engine binding are checked before accepting a frame',async t=>{
 const h=await fixture(t),before=await h.load();assert.equal((await h.upload(h.body(),{token:h.token.slice(0,-1)+(h.token.at(-1)==='A'?'B':'A')})).status,401);assert.equal((await h.upload(h.body(),{origin:'https://other.invalid'})).status,403);assert.equal((await h.upload(h.body(),{headers:{Origin:'https://other.invalid'}})).status,403);const wrong=h.body();wrong.engineId=crypto.randomUUID();assert.equal((await h.upload(wrong)).status,409);
 const other=studioGrant(h.game.ownerId,h.game.id,2,'compositor',origin);await h.write(s=>s.studio3d.shows[h.game.id].grants.compositor=other.grant);assert.equal((await h.upload(h.body(),{token:other.token})).status,403);await h.write(s=>delete s.studio3d.shows[h.game.id].grants.compositor);assert.deepEqual(await h.load(),before);
});
test('old scope, production, expired grant, takeover, dead producer and disconnected engine all refuse the private relay',async t=>{
 for(const kind of ['old','production','expired','generation','takeover','producer','offline','finished']){
  const h=await fixture(t);if(kind==='old')await new BingoStore(h.DB).mutate(h.game.id,{},game=>delete game.technicalFixture.broadcastReadyVersion);if(kind==='production')h.env.MAIL_ENVIRONMENT='production';if(kind==='expired')await h.write(s=>s.studio3d.shows[h.game.id].grants.engine.expiresAt=Date.now()-1);if(kind==='generation')await h.write(s=>s.producer.generation++);if(kind==='takeover')await new BingoStore(h.DB).mutate(h.game.id,{},game=>game.state.control.id=crypto.randomUUID());if(kind==='producer')await h.write(s=>s.producer.until=Date.now()-1);if(kind==='offline')await h.write(s=>s.studio3d.shows[h.game.id].engine.lastSeen=Date.now()-10001);if(kind==='finished')await new BingoStore(h.DB).mutate(h.game.id,{},game=>game.status='finished');const before=await h.load(),response=await h.upload(h.body());assert([401,403].includes(response.status),kind+' '+await response.text());assert.deepEqual(await h.load(),before,kind);
 }
});
test('replays, hidden state, stale/future capture, old versions, wrong camera and unbounded payloads fail closed',async t=>{
 const h=await fixture(t),before=await h.load();
 for(const frame of [{role:'programme'},{independentCamera:false},{captureId:'x'},{sequence:0},{capturedAt:Date.now()-501},{capturedAt:Date.now()+1000},{epoch:'old'},{appliedVersion:{game:2,studio:3}},{appliedVersion:{game:1,studio:2}},{camera:'machine'},{nativeBuildSha256:'x'.repeat(64)},{jpeg:'a'.repeat(4*Math.ceil((V51_PREVIEW_MAX_JPEG_BYTES+1)/3))},{jpeg:'not/base64!'},{jpeg:jpeg(1280,720).toString('base64')},{privateGuest:{name:'PRIVATE'}}]){const response=await h.upload(h.body(frame));assert([400,409,413].includes(response.status),JSON.stringify(frame).slice(0,100)+' '+await response.text());}
 const body=h.body();body.sequence=1;assert.equal((await h.upload(body)).status,409);assert.equal((await h.upload(h.body(),{headers:{'Content-Length':String(V51_PREVIEW_MAX_BODY_BYTES+1)}})).status,413);assert.equal((await h.upload(h.body(),{raw:'x'.repeat(V51_PREVIEW_MAX_BODY_BYTES+1)})).status,413);assert.equal((await h.upload(h.body(),{headers:{'Content-Type':'text/plain'}})).status,415);assert.deepEqual(await h.load(),before);
});
test('native capture and shared request sequence remain monotonic; preview cannot consume the normal engine heartbeat sequence',async t=>{
 const h=await fixture(t),body=h.body();assert.equal((await h.upload(body)).status,200);assert.equal((await h.upload({...body,sequence:3,frame:{...body.frame,sequence:2,capturedAt:Date.now()}})).status,429);await pause(130);assert.equal((await h.upload({...body,sequence:3,frame:{...body.frame,capturedAt:Date.now()}})).status,409);const newer={...body,sequence:3,frame:{...body.frame,sequence:2,capturedAt:Date.now()}};assert.equal((await h.upload(newer)).status,200);await pause(130);assert.equal((await h.upload({...newer,sequence:4,frame:{...newer.frame,sequence:3,capturedAt:Date.now(),nativeBuildSha256:'b'.repeat(64)}})).status,409);
 // The next ordinary sidecar request uses the following shared sequence and its
 // existing path still behaves normally. Preview itself has not changed it.
 const ordinary=new Request(origin+'/api/studio-3d/engine',{method:'POST',headers:{Authorization:'Bearer '+h.token},body:JSON.stringify({action:'poll',engineId:h.show.engine.id,sequence:4})}),r=await handleStudio3DEngine(ordinary,h.env);assert.equal(r.status,200,await r.clone().text());assert.equal(JSON.parse((await h.load()).row.document).studio3d.shows[h.game.id].engine.lastSequence,4);
 const old={...newer,sequence:3,frame:{...newer.frame,sequence:3,capturedAt:Date.now()}};assert.equal((await h.upload(old)).status,409);
});
test('a capture restart does not resurrect a retired capture; camera or epoch changes immediately mark the old image stale',async t=>{
 const h=await fixture(t),first=h.body();assert.equal((await h.upload(first)).status,200);await pause(130);const restarted=h.body();restarted.sequence=3;assert.equal((await h.upload(restarted)).status,200);await pause(130);assert.equal((await h.upload({...first,sequence:4,frame:{...first.frame,sequence:2,capturedAt:Date.now()}})).status,409);
 const changed=h.context();changed.show={...changed.show,preview:{camera:'machine'}};assert.equal(readV51Preview(changed).status,'stale');const later={...h.context(),now:Date.now()+501};assert.equal(readV51Preview(later).status,'stale');const muchLater={...h.context(),now:Date.now()+5001};assert.equal(readV51Preview(muchLater).status,'waiting');
});
test('a grant revoked or producer changed while the upload body arrives cannot publish even an otherwise valid frame',async t=>{
 const h=await fixture(t),before=await h.load(),body=h.body(),r=await receiveV51Preview(h.request(body),{...h.context(),revalidate:async()=>({...h.context(),state:{...h.state,producer:{...h.state.producer,until:Date.now()-1}}})}).then(()=>null,e=>e);assert.equal(r.status,403);assert.equal(readV51Preview(h.context()).status,'waiting');assert.deepEqual(await h.load(),before);
 const payload=h.body(),encoded=new TextEncoder().encode(JSON.stringify(payload)),request=h.request(null,{raw:new ReadableStream({async start(controller){await pause(510);controller.enqueue(encoded);controller.close();}}),stream:true});const response=await handleStudio3DEngine(request,h.env);assert.equal(response.status,400,await response.text());assert.equal(readV51Preview(h.context()).status,'waiting');
});
test('JPEG dimension validation requires an actual complete bounded colour JPEG and never claims browser playback',()=>{
 assert.deepEqual(previewJpegDimensions(image),{width:640,height:360,channels:3});for(const value of [Buffer.alloc(10),image.subarray(0,image.length-2),Buffer.from('not an image')])assert.throws(()=>previewJpegDimensions(value));
});
