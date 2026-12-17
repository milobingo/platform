// Actual ordinary server handler + local disposable SQLite storage. Clock age is
// deliberately injected; this reproduces a cause candidate, not the live cause.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {createStorageEnvironment} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame} from '../server/bingo-model.js';
import {handleStudio3D,handleStudio3DEngine} from '../server/studio-3d.js';
import {createV51CompositorProofRecovery} from '../scripts/vlampie-v51/compositor-proof-recovery.mjs';
import {programmeTransportProblem,programmeFailureReport} from '../scripts/vlampie-v5/private-programme-transport.mjs';
const origin='https://milo-staging.dgwebservices.nl';
test('real compositor handler refuses a proof aged beyond five seconds without consuming sequence, then accepts independently remeasured proof under unchanged authority',async t=>{
 const clock=1797448310363-600000;t.mock.method(Date,'now',()=>clock);
 const directory=await mkdtemp(join(tmpdir(),'v51-SIMULATED-compositor-delay-')),storage=await createStorageEnvironment({SQLITE_PATH:join(directory,'db.sqlite'),OBJECT_STORAGE_PATH:join(directory,'objects')});t.after(async()=>{await storage.close();await rm(directory,{recursive:true,force:true});});
 const owner=randomUUID(),ids={clientId:randomUUID(),instanceId:randomUUID(),generation:9},env={...storage,APP_URL:origin,AUTH_IDENTITY:{user:owner,admin:true}},store=new BingoStore(storage.DB),game=makeGame({brandId:'milo',title:'LOCAL synthetic delayed proof',date:'2026-12-16T14:00',timeZone:'Europe/Amsterdam'},owner,origin);game.id='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6';game.privateBroadcast=true;game.privateBroadcastExpiresAt=1797448310363;game.state.epoch=randomUUID();await store.create(game);
 const state={producer:{id:ids.clientId,instanceId:ids.instanceId,generation:9,gameId:game.id,until:Date.now()+900000},generation:9,snapshot:{gameId:game.id},output:null,seq:1,events:[],voice:null,routing:false};await storage.DB.prepare('INSERT INTO studio_outputs (owner_id,revision,document) VALUES (?,0,?)').bind(owner,JSON.stringify(state)).run();
 const host=async body=>{const r=await handleStudio3D(new Request(origin+'/api/studio-3d?game='+game.id,{method:'POST',headers:{Origin:origin,'X-Milo-Studio-3D':'1'},body:JSON.stringify({...ids,requestId:randomUUID(),...body})}),env);assert.equal(r.status,200);return r.json();};await host({action:'configure',enabled:true});const token=(await host({action:'pair',role:'compositor'})).token,engineId=randomUUID();
 const request=body=>handleStudio3DEngine(new Request(origin+'/api/studio-3d/engine',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({action:'poll',engineId,...body})}),env);
 assert.equal((await request({sequence:1})).status,200);const rowBefore=await storage.DB.prepare('SELECT * FROM studio_outputs WHERE owner_id=?').bind(owner).first(),gameBefore=(await store.game(game.id)).document;
 const before=Date.now(),proof={kind:'private-whip-rehearsal',source:'2d',scene:'existing-output',videoActive:true,audioOwner:'existing-output',width:1280,height:720,fps:30,frameCounter:10,receivedAt:before-6000,videoTrackId:'synthetic-video',audioTrackId:'synthetic-audio'};
 const refused=await request({sequence:2,outputProof:proof}),refusal=await refused.json();assert.equal(refused.status,409);assert.equal(refusal.error.code,'output_proof');assert.deepEqual(await storage.DB.prepare('SELECT * FROM studio_outputs WHERE owner_id=?').bind(owner).first(),rowBefore);assert.equal((await store.game(game.id)).document,gameBefore);
 // Fresh ordinary poll revalidates grant/control before using a new received
 // frame. There is no ACK, TAKE, native reveal, replay or game mutation here.
 const recovery=createV51CompositorProofRecovery({gameId:game.id,origin,generation:9,expiresAt:1797448310363});let sequence=2,measurements=0;const actualRequests=[];
 const packet=await recovery.recover(programmeTransportProblem('programme_transport_http',{status:refused.status,serverCode:refusal.error.code}),{send:async fields=>{actualRequests.push(fields);const r=await request({...fields,sequence:++sequence}),body=await r.json();if(!r.ok)throw programmeTransportProblem('programme_transport_http',{status:r.status,serverCode:body.error?.code});return body;},validatePacket:p=>{assert.equal(p.gameId,game.id);assert.equal(p.generation,9);assert.equal(p.grant.role,'compositor');assert.equal(p.grant.expiresAt,1797448310363);},remeasure:async()=>{measurements++;return{...proof,frameCounter:11,receivedAt:Date.now()};}});
 assert.equal(packet.gameId,game.id);assert.equal(measurements,1);assert.deepEqual(actualRequests.map(p=>Object.keys(p)),[['action'],['action','outputProof']]);const current=JSON.parse((await storage.DB.prepare('SELECT * FROM studio_outputs WHERE owner_id=?').bind(owner).first()).document).studio3d.shows[game.id];assert.equal(current.compositor.lastSequence,4);assert.equal(current.compositor.outputProof.frameCounter,11);assert.equal((await store.game(game.id)).document,gameBefore);
});
test('safe terminal diagnostics retain an allowlisted server refusal and never an arbitrary message or URL',()=>{
 const report=programmeFailureReport(Object.assign(Error('PRIVATE-token-url'),{safeCode:'programme_transport_http',status:409,serverCode:'output_proof',safeStep:'relay-running',elapsedMs:6002}));assert.equal(report.serverCode,'output_proof');assert.equal(report.code,'programme_transport_http');assert(!JSON.stringify(report).includes('PRIVATE'));assert.equal(programmeFailureReport(Object.assign(Error('PRIVATE'),{serverCode:'PRIVATE'})).serverCode,null);
});
