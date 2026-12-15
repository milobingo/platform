import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createStorageEnvironment} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame} from '../server/bingo-model.js';
import {handleStudio3D,handleStudio3DEngine} from '../server/studio-3d.js';
import {studio3dProjection,validateStudioCommand,validateStudioCapabilities,initialStudioShow,STUDIO_3D_COMMANDS} from '../server/studio-3d-model.js';

const origin='https://studio-3d.example';
const capabilities={functions:STUDIO_3D_COMMANDS.map(id=>({id,label:id})),cameras:[{id:'wide',label:'Grand overzicht'},{id:'machine',label:'Machine'},{id:'desk',label:'75-ballenbord'}],moves:[{id:'orbit',label:'Grand rondgang'}],lights:[{id:'warm',label:'Warm'}],actors:[{id:'milo',label:'Milo'}],actions:[{id:'wave',label:'Zwaaien'}],expressions:[{id:'happy',label:'Blij'}],decor:[{id:'guest-door',label:'Gastdeur'}],scenes:[{id:'opening',label:'Opening'}],preview:{kind:'none'},programme:{kind:'none'}};
async function fixture(t){
 const directory=await mkdtemp(join(tmpdir(),'milo-studio-3d-')),storage=await createStorageEnvironment({SQLITE_PATH:join(directory,'app.sqlite'),OBJECT_STORAGE_PATH:join(directory,'objects')});
 const user=crypto.randomUUID(),ids={clientId:crypto.randomUUID(),instanceId:crypto.randomUUID(),generation:1},env={...storage,APP_URL:origin,AUTH_IDENTITY:{user,admin:true}},store=new BingoStore(storage.DB),game=makeGame({brandId:'milo',title:'Grand Studio afgeschermde repetitie',date:'2026-12-03T14:00',timeZone:'Europe/Amsterdam'},user,origin);
 game.state.roundIndex=0;game.state.goalIndex=0;game.state.epoch=crypto.randomUUID();game.state.drawn=[9,15];game.state.lastCommit={token:crypto.randomUUID(),number:15,index:2,at:Date.now()};game.state.pending={number:70,token:'SECRET_RESERVATION',epoch:game.state.epoch};game.state.deck=[9,15,70,23];game.books=[{accountId:'PRIVATE_PARENT',profileId:'PRIVATE_CHILD',name:'PRIVATE_NAME'}];game.orders=[{email:'PRIVATE_EMAIL',reference:'PRIVATE_ORDER'}];await store.create(game);
 const state={producer:{id:ids.clientId,instanceId:ids.instanceId,generation:1,gameId:game.id,until:Date.now()+900000},generation:1,snapshot:{gameId:game.id,private:'PRIVATE_SNAPSHOT',mouth:0.7},output:null,seq:1,events:[],voice:null,routing:false};await env.DB.prepare('INSERT INTO studio_outputs (owner_id,revision,document) VALUES (?,0,?)').bind(user,JSON.stringify(state)).run();
 t.after(async()=>{await storage.close();await rm(directory,{recursive:true,force:true});});
 const host=async(body,status=200,options={})=>{const response=await handleStudio3D(new Request(origin+'/api/studio-3d?game='+game.id,{method:body?'POST':'GET',headers:{Origin:origin,'X-Milo-Studio-3D':'1',...options.headers},...(body?{body:JSON.stringify({...ids,requestId:crypto.randomUUID(),...body})}:{})}),options.env||env),text=await response.text();assert.equal(response.status,status,text);assert.match(response.headers.get('cache-control'),/no-store/);return JSON.parse(text);};
 const load=async()=>{const row=await env.DB.prepare('SELECT * FROM studio_outputs WHERE owner_id = ?').bind(user).first();return {...row,state:JSON.parse(row.document)};};
 const write=async operation=>{const row=await load();await operation(row.state);await env.DB.prepare('UPDATE studio_outputs SET revision = ?, document = ? WHERE owner_id = ?').bind(row.revision+1,JSON.stringify(row.state),user).run();};
 const seq={},claims={},engineIds={engine:crypto.randomUUID(),compositor:crypto.randomUUID()};
 const engine=async(token,body={},status=200,role='engine',options={})=>{seq[role]=(seq[role]||0)+1;const response=await handleStudio3DEngine(new Request((options.origin||origin)+'/api/studio-3d/engine',{method:'POST',headers:{Authorization:'Bearer '+token,...options.headers},body:JSON.stringify({action:'poll',engineId:engineIds[role],sequence:seq[role],...(role==='compositor'&&body.action==='ack'?{claimId:claims[body.commandId]??=crypto.randomUUID()}:{}),...body})}),env),text=await response.text();assert.equal(response.status,status,text);return JSON.parse(text);};
 const pair=async role=>(await host({action:'pair',role})).token;
 const connect=async()=>{await host({action:'configure',enabled:true});const token=await pair('engine');await engine(token,{action:'heartbeat',build:'Unreal-5.8-test-adapter',capabilities});return token;};
 const connectCompositor=async()=>{const token=await pair('compositor');await engine(token,{action:'heartbeat',build:'OBS-fixture'},200,'compositor');return token;};
 return {env,user,ids,game,store,host,load,write,engine,pair,connect,connectCompositor,seq,engineIds};
}

test('one show uses existing producer lease; opening workspace neither claims control nor changes programme',async t=>{
 const h=await fixture(t),before=await h.load(),response=await h.host();assert.equal(response.enabled,false);assert.equal(response.programme.source,'2d');assert.equal(response.producer.id,h.ids.clientId);assert.deepEqual(await h.load(),before);
 await h.host({action:'configure',enabled:true,clientId:crypto.randomUUID()},409);
 await h.host({action:'configure',enabled:true,instanceId:crypto.randomUUID()},409);
 await h.host({action:'configure',enabled:true,generation:0},409);
 await h.write(state=>state.producer.until=Date.now()-1);await h.host({action:'configure',enabled:true},409);
});

test('running game requires same active game controller and does not change any draw state',async t=>{
 const h=await fixture(t);await h.store.mutate(h.game.id,{},game=>{game.status='running';game.state.control={id:crypto.randomUUID(),until:Date.now()+15000};});
 const before=(await h.store.game(h.game.id)).document;await h.host({action:'configure',enabled:true},409);assert.equal((await h.store.game(h.game.id)).document,before);
 await h.store.mutate(h.game.id,{},game=>game.state.control={id:h.ids.clientId,until:Date.now()+15000});await h.host({action:'configure',enabled:true});
});

test('projection explicitly selects official board and never exposes reservation, deck, family, order or voice data',async t=>{
 const h=await fixture(t);await h.connect();const visible=await h.host(),serialized=JSON.stringify(visible);assert.deepEqual(visible.snapshot.drawn,[9,15]);assert.equal(visible.snapshot.lastNumber,15);assert.equal(visible.snapshot.scene,'spin');assert.equal(visible.snapshot.replayEffects,false);assert.equal(visible.snapshot.audio.owner,'existing-output');
 for(const forbidden of ['SECRET_RESERVATION','PRIVATE_PARENT','PRIVATE_CHILD','PRIVATE_NAME','PRIVATE_EMAIL','PRIVATE_ORDER','PRIVATE_SNAPSHOT','"pending"','"deck"','"number":70'])assert(!serialized.includes(forbidden),forbidden);
 assert.equal(visible.snapshot.drawn.length,2);
});

test('pair grants are once-only, hash-only in persistence, environment/show/generation limited and read-only to bingo',async t=>{
 const h=await fixture(t);await h.host({action:'configure',enabled:true});const requestId=crypto.randomUUID(),created=await h.host({action:'pair',role:'engine',requestId}),row=await h.load();assert(created.token);assert(!row.document.includes(created.token));assert(!row.document.includes(created.token.split('.')[1]));assert(!JSON.stringify(await h.host()).includes('"hash"'));
 const replay=await h.host({action:'pair',role:'engine',requestId});assert.equal(replay.token,undefined);assert.equal(replay.result.oneTime,true);
 await h.engine(created.token,{},403,'engine',{origin:'https://other.example'});
 const before=(await h.store.game(h.game.id)).document;await h.engine(created.token,{action:'draw'},400);assert.equal((await h.store.game(h.game.id)).document,before);
 await h.write(state=>state.producer.generation++);await h.engine(created.token,{},401);
});

test('revoked and expired grants fail; a grant cannot be shared by two machines or stale sequences',async t=>{
 const h=await fixture(t),token=await h.connect();await h.engine(token,{engineId:crypto.randomUUID()},409);await h.engine(token,{sequence:1},409);await h.host({action:'revoke',role:'engine'});await h.engine(token,{},401);
 const next=await h.pair('engine');await h.write(state=>state.studio3d.shows[h.game.id].grants.engine.expiresAt=Date.now()-1);await h.engine(next,{},401);
});

test('typed catalog refuses draw/undo/reset/game mutation, unknown capabilities, arbitrary payloads, private URLs and wrong roles',async t=>{
 const h=await fixture(t),token=await h.connect();
 for(const type of ['DrawNumber','UndoNumber','ResetRound','NextRound','bingo.draw','fetch','eval'])await h.host({action:'command',type,payload:{}},400);
 await h.host({action:'command',type:'camera.prepare',payload:{camera:'missing'}},409);
 await h.host({action:'command',type:'camera.prepare',payload:{camera:'wide',number:70}},400);
 await h.host({action:'command',type:'light.intensity',payload:{value:2}},400);
 await h.host({action:'command',type:'scene.cue',payload:{cue:'winner'}},400);
 await h.engine(token,{capabilities:{...capabilities,preview:{kind:'video',url:'https://private.example/feed?token=secret'}}},400);
 const compositor=await h.connectCompositor();await h.engine(compositor,{capabilities},403,'compositor');
});

test('camera preview changes only after native applied ACK; native ACK is separate from broadcast source',async t=>{
 const h=await fixture(t),token=await h.connect(),queued=await h.host({action:'command',type:'camera.prepare',payload:{camera:'machine'}});assert.equal(queued.state.preview.camera,null);const packet=await h.engine(token),entry=packet.commands.find(value=>value.id===queued.result.commandId);assert(entry);assert.equal(packet.snapshot.programme.source,'2d');
 await h.engine(token,{action:'ack',commandId:entry.id,status:'accepted'});assert.equal((await h.host()).preview.camera,null);assert.equal((await h.engine(token)).commands.length,0,'accepted effects are never redelivered after restart');
 await h.engine(token,{action:'ack',commandId:entry.id,status:'applied',appliedVersion:packet.snapshot.version});const ready=await h.host();assert.equal(ready.preview.camera,'machine');assert.equal(ready.programme.source,'2d');
 await h.engine(token,{action:'ack',commandId:entry.id,status:'applied',appliedVersion:packet.snapshot.version});assert.equal((await h.engine(token)).commands.length,0);
});

test('command receipt makes double-click and concurrent two-tab requests enqueue at most once',async t=>{
 const h=await fixture(t);await h.connect();const body={action:'command',type:'camera.prepare',payload:{camera:'wide'},requestId:crypto.randomUUID()};
 const [first,second]=await Promise.all([h.host(body),h.host(body)]);assert.equal(first.result.commandId,second.result.commandId);assert.equal((await h.host()).commands.filter(entry=>entry.type==='camera.prepare').length,1);
 await h.host({...body,payload:{camera:'machine'}},409);
});

test('source TAKE waits for native then actual compositor proof; failure keeps previous proven programme',async t=>{
 const h=await fixture(t),token=await h.connect();await h.host({action:'source-take',source:'3d',camera:'wide',transition:'cut',durationMs:0},409);const compositor=await h.connectCompositor();
 const queued=await h.host({action:'source-take',source:'3d',camera:'wide',transition:'blend',durationMs:500});assert.equal(queued.state.programme.source,'2d');assert.equal(queued.state.programme.transition.outputStatus,'pending');
 assert.equal((await h.engine(compositor,{},200,'compositor')).commands.length,0,'OBS must wait for actual native shot');
 const packet=await h.engine(token),native=packet.commands[0];await h.engine(token,{action:'ack',commandId:native.id,status:'applied',appliedVersion:packet.snapshot.version});assert.equal((await h.host()).programme.source,'2d');
 const output=(await h.engine(compositor,{},200,'compositor')).commands[0];assert.equal(output.type,'source.take');
 await h.engine(token,{action:'ack',commandId:output.id,status:'applied',appliedVersion:packet.snapshot.version},409);
 await h.engine(compositor,{action:'ack',commandId:output.id,status:'applied'},409,'compositor');
 await h.engine(compositor,{action:'ack',commandId:output.id,status:'accepted'},200,'compositor');await h.engine(compositor,{action:'ack',commandId:output.id,status:'applied',proof:{kind:'obs-websocket',source:'3d',scene:'Grand Studio',videoActive:true,audioOwner:'existing-output'}},200,'compositor');
 const live=await h.host();assert.equal(live.programme.source,'3d');assert.equal(live.programme.transition.nativeStatus,'applied');assert.equal(live.programme.transition.outputStatus,'applied');
 await h.host({action:'configure',enabled:false},409);
 const back=await h.host({action:'source-take',source:'2d',transition:'cut',durationMs:0});assert.equal(back.state.programme.source,'3d');const backCommand=(await h.engine(compositor,{},200,'compositor')).commands[0];await h.engine(compositor,{action:'ack',commandId:backCommand.id,status:'accepted'},200,'compositor');await h.engine(compositor,{action:'ack',commandId:backCommand.id,status:'failed',error:'OBS simulated disconnection'},200,'compositor');assert.equal((await h.host()).programme.source,'3d');
});

test('2D–3D–2D keeps game rows, all hold causes and audio owner intact',async t=>{
 const h=await fixture(t),token=await h.connect(),compositor=await h.connectCompositor();await h.store.mutate(h.game.id,{},game=>{game.state.paused=true;game.state.drawHold={id:'CALL_HOLD'};game.state.window={id:'window',status:'open'};game.state.resultId='result';});const before=(await h.store.game(h.game.id)).document;
 await h.host({action:'source-take',source:'3d',camera:'desk',transition:'cut',durationMs:0});const nativePacket=await h.engine(token);await h.engine(token,{action:'ack',commandId:nativePacket.commands[0].id,status:'applied',appliedVersion:nativePacket.snapshot.version});const output=(await h.engine(compositor,{},200,'compositor')).commands[0];await h.engine(compositor,{action:'ack',commandId:output.id,status:'accepted'},200,'compositor');await h.engine(compositor,{action:'ack',commandId:output.id,status:'applied',proof:{kind:'obs-websocket',source:'3d',scene:'3D',videoActive:true,audioOwner:'existing-output'}},200,'compositor');
 await h.host({action:'source-take',source:'2d',transition:'cut',durationMs:0});const back=(await h.engine(compositor,{},200,'compositor')).commands[0];await h.engine(compositor,{action:'ack',commandId:back.id,status:'accepted'},200,'compositor');await h.engine(compositor,{action:'ack',commandId:back.id,status:'applied',proof:{kind:'obs-websocket',source:'2d',scene:'2D',videoActive:true,audioOwner:'existing-output'}},200,'compositor');
 const done=await h.host();assert.equal(done.programme.source,'2d');assert.equal(done.snapshot.hold,'call');assert.equal(done.snapshot.audio.mouth,0);assert.equal(done.snapshot.audio.owner,'existing-output');assert.equal((await h.store.game(h.game.id)).document,before);
});

test('expired commands and old generations cannot acknowledge or replay; recovery snapshot restores board without effects',async t=>{
 const h=await fixture(t),token=await h.connect(),queued=await h.host({action:'command',type:'actor.action',payload:{actor:'milo',action:'wave'}});await h.write(state=>state.studio3d.shows[h.game.id].commands[0].expiresAt=Date.now()-1);
 await h.engine(token,{action:'ack',commandId:queued.result.commandId,status:'applied',appliedVersion:queued.state.snapshot.version},409);
 const recovered=await h.engine(token);assert.deepEqual(recovered.snapshot.drawn,[9,15]);assert.equal(recovered.snapshot.replayEffects,false);assert.equal(recovered.commands.length,0);
 await h.write(state=>{state.producer.generation=2;state.producer.instanceId=crypto.randomUUID();});await h.engine(token,{},401);
});

test('wrong show, stale ACK version and wrong engine cannot mutate studio',async t=>{
 const h=await fixture(t),token=await h.connect(),queued=await h.host({action:'command',type:'camera.prepare',payload:{camera:'wide'}});const before=await h.load();
 await h.engine(token,{action:'ack',commandId:crypto.randomUUID(),status:'applied',appliedVersion:queued.state.snapshot.version},409);
 await h.engine(token,{action:'ack',commandId:queued.result.commandId,status:'applied',appliedVersion:{game:1,studio:0}},409);
 assert.equal((await h.load()).document,before.document);
});

test('paused/call/window/result/minigame and cancelled snapshots restore neutral mouth without leaking pending ball',()=>{
 const base={id:crypto.randomUUID(),revision:2,state:{roundIndex:0,goalIndex:0,drawn:[15],lastCommit:{token:'official',number:15,index:1,at:10},pending:{number:70},epoch:'official-epoch',phase:'running'},plan:{blocks:[],patterns:[]}},output={producer:{generation:1,gameId:base.id},routing:true,output:{audioReady:true,until:Date.now()+10000,generation:1,voiceAck:{id:'voice',status:'playing'}},voice:{id:'voice'},snapshot:{gameId:base.id,mouth:0.8}},show=initialStudioShow();
 assert.equal(studio3dProjection(base,output,show,origin).audio.mouth,0.8);
 for(const patch of [{paused:true},{callId:'private-call'},{window:{status:'open'}},{resultId:'private-result'},{phase:'minigame'}]){const value=studio3dProjection({...base,state:{...base.state,...patch}},output,show,origin);assert.equal(value.audio.mouth,0);assert.equal(value.lastNumber,15);assert.deepEqual(value.drawn,[15]);const leaves=v=>v&&typeof v==='object'?Object.values(v).flatMap(leaves):[v];assert(!leaves(value).some(v=>v===70||v==='70'),'The reserved number must never appear as a presentation value.');}
 const cancelled=studio3dProjection({...base,cancelledAt:100},output,show,origin);assert.equal(cancelled.scene,'end');assert.equal(cancelled.audio.mouth,0);
});

test('same-origin owner authorization and strict bounded bodies are enforced',async t=>{
 const h=await fixture(t);await h.host(undefined,403,{env:{...h.env,AUTH_IDENTITY:{user:h.user,admin:false}}});await h.host(undefined,403,{env:{...h.env,AUTH_IDENTITY:{user:crypto.randomUUID(),admin:true}}});await h.host({action:'configure',enabled:true},403,{headers:{Origin:'https://evil.example'}});
 await h.host({action:'configure',enabled:true,large:'x'.repeat(50000)},413);
});

test('capability list validation is strict and reports only actual declared functions',()=>{
 assert.throws(()=>validateStudioCapabilities({...capabilities,cameras:[...capabilities.cameras,capabilities.cameras[0]]},origin),/ongeldige functie/);
 assert.throws(()=>validateStudioCommand('guest.door',{state:'open'},{functions:[{id:'guest.door',label:'Door'}],decor:[]}),/niet beschikbaar/);
 assert.throws(()=>validateStudioCommand('actor.action',{actor:'missing',action:'wave'},capabilities),/niet beschikbaar/);
 assert.deepEqual(validateStudioCommand('light.intensity',{value:0.5},capabilities),{value:0.5});
});

test('all four rounds and ten canonical prize steps project matching pattern without changing cards or drawn history',async t=>{
 const h=await fixture(t),rounds=h.game.plan.blocks.filter(block=>block.type==='round');assert.equal(rounds.length,4);let steps=0;
 for(const [roundIndex,round] of rounds.entries())for(const [goalIndex,goal] of round.goals.entries()){
  const game=structuredClone(h.game);game.state.roundIndex=roundIndex;game.state.goalIndex=goalIndex;game.state.epoch=crypto.randomUUID();game.state.drawn=[1+roundIndex,15+roundIndex];game.state.lastCommit={token:crypto.randomUUID(),number:15+roundIndex,index:2,at:Date.now()};
  const snapshot=studio3dProjection(game,(await h.load()).state,initialStudioShow(),origin),pattern=game.plan.patterns.find(value=>value.id===goal.patternId);assert.equal(snapshot.roundIndex,roundIndex);assert.equal(snapshot.goalIndex,goalIndex);assert.equal(snapshot.pattern.id,pattern.id);assert.equal(snapshot.pattern.variant,pattern.variant);assert.deepEqual(snapshot.pattern.cells,pattern.cells);assert.deepEqual(snapshot.drawn,[1+roundIndex,15+roundIndex]);assert.equal(snapshot.lastNumber,15+roundIndex);steps++;
 }
 assert.equal(steps,10);
});

test('OBS heartbeat reports actual mismatch separately and never silently switches the selected source',async t=>{
 const h=await fixture(t),token=await h.connect(),compositor=await h.connectCompositor();
 await h.engine(compositor,{outputProof:{kind:'obs-websocket',source:'3d',scene:'Manually switched to Unreal',videoActive:true,audioOwner:'existing-output'}},200,'compositor');const mismatch=await h.host();assert.equal(mismatch.programme.source,'2d');assert.equal(mismatch.programme.outputStatus,'mismatch');assert.equal(mismatch.compositor.outputProof.source,'3d');
 await h.engine(token,{outputProof:{kind:'obs-websocket',source:'2d',scene:'2D',videoActive:true,audioOwner:'existing-output'}},403);
 await h.engine(compositor,{outputProof:{kind:'obs-websocket',source:'2d',scene:'2D',videoActive:true,audioOwner:'existing-output'}},200,'compositor');assert.equal((await h.host()).programme.outputStatus,'verified');
 await h.write(state=>state.studio3d.shows[h.game.id].compositor.outputProof.at=Date.now()-20000);assert.equal((await h.host()).programme.outputStatus,'unknown');
});

test('durable cue entry queues declared native actions once and restoration cannot replay them',async t=>{
 const h=await fixture(t),token=await h.connect();h.game.plan.blocks[0].studio3d={camera:'wide',light:'warm',action:'wave',expression:'happy',effect:'unavailable-effect',transition:'blend',transitionMs:500};
 await h.store.mutate(h.game.id,{},game=>{game.state.blockIndex=0;game.plan.blocks[0].studio3d=h.game.plan.blocks[0].studio3d;});
 const packet=await h.engine(token),first=packet.commands[0];assert(first);assert.equal(first.type,'camera.take');const status=await h.host();assert.equal(status.commands.length,4);assert(status.log.some(entry=>entry.command.endsWith(':effect.play')&&entry.state==='failed'));
 await h.engine(token,{action:'ack',commandId:first.id,status:'applied',appliedVersion:packet.snapshot.version,observed:{camera:'wide'}});const after=await h.host();assert.equal(after.commands.length,4);assert.equal(after.snapshot.currentCue.studio3d.camera,'wide');assert.equal(after.snapshot.programme.camera,'wide');
 await h.engine(token);await h.engine(token);assert.equal((await h.host()).commands.length,4);
 // New epoch invalidates queued old actions rather than performing them later.
 await h.store.mutate(h.game.id,{},game=>game.state.epoch=crypto.randomUUID());assert.equal((await h.engine(token)).commands.length,0);assert.equal((await h.host()).commands.length,4);
});

test('stale engine generation is not advertised as connected and cannot receive new commands',async t=>{
 const h=await fixture(t);await h.connect();await h.write(state=>{state.producer.generation=2;});h.ids.generation=2;assert.equal((await h.host()).engine.connected,false);await h.host({action:'command',type:'camera.prepare',payload:{camera:'wide'}},409);
});

test('native applied light and actor pose restore durably, temporary pulses do not reappear',async t=>{
 const h=await fixture(t),token=await h.connect();for(const [type,payload] of [['light.mode',{mode:'manual'}],['light.preset',{preset:'warm'}],['light.intensity',{value:0.6}],['actor.expression',{actor:'milo',expression:'happy'}],['guest.door',{state:'open'}],['light.pulse',{}]]){
  const queued=await h.host({action:'command',type,payload}),packet=await h.engine(token);await h.engine(token,{action:'ack',commandId:queued.result.commandId,status:'applied',appliedVersion:packet.snapshot.version});
 }
 const recovered=await h.engine(token);assert.deepEqual(recovered.commands,[]);assert.equal(recovered.snapshot.studio.light.mode,'manual');assert.equal(recovered.snapshot.studio.light.preset,'warm');assert.equal(recovered.snapshot.studio.light.intensity,0.6);assert.equal(recovered.snapshot.studio.actors.milo.expression,'happy');assert.equal(recovered.snapshot.studio.door,'open');assert(!JSON.stringify(recovered.snapshot.studio).includes('pulse'));
});

test('Node dispatch uses actual role lookup for host and only the limited bearer route bypasses cookie authentication',async t=>{
 const {dispatchNodeRequest}=await import('../server/node-runtime.js'),h=await fixture(t);await h.env.DB.prepare('INSERT INTO app_user_roles (user_id,role) VALUES (?,?)').bind(h.user,'regie').run();
 const env={...h.env,NODE_ENV:'production',SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'},client=user=>()=>({auth:{getUser:async()=>({data:{user},error:null})}}),user={id:h.user,email:'regie@example.test'};
 const route=async(path,{body,headers={},identity=user,status=200}={})=>{const response=await dispatchNodeRequest(new Request(origin+path,{method:body?'POST':'GET',headers:{...(body?{Origin:origin,'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})}),{env,authClientFactory:client(identity)}),data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return data;};
 const path='/api/studio-3d?game='+h.game.id;await route(path,{identity:null,status:401,headers:{'X-Milo-Role':'regie','X-Milo-User':h.user}});await route(path,{identity:{id:crypto.randomUUID()},status:403});await route(path);
 await route(path,{body:{...h.ids,requestId:crypto.randomUUID(),action:'configure',enabled:true},headers:{'X-Milo-Studio-3D':'1'}});
 const created=await route(path,{body:{...h.ids,requestId:crypto.randomUUID(),action:'pair',role:'engine'},headers:{'X-Milo-Studio-3D':'1'}});
 const packet=await route('/api/studio-3d/engine',{body:{action:'poll',engineId:h.engineIds.engine,sequence:1},headers:{Authorization:'Bearer '+created.token},identity:null});assert.equal(packet.gameId,h.game.id);assert.deepEqual(packet.snapshot.drawn,[9,15]);
 for(const general of ['/api/bingo/games','/api/openai/status','/api/characters','/api/output'])await route(general,{headers:{Authorization:'Bearer '+created.token},identity:null,status:401});
 const output=await route('/api/output');assert.equal(output.state.studio3d,undefined);assert(!JSON.stringify(output).includes(created.token));assert(!JSON.stringify(output).includes('"hash"'));
});

test('canonical announced result restores public winner/minigame without replay or private participant identifiers',async t=>{
 const h=await fixture(t);await h.connect();const winner={name:'Fictieve Noor',ticket:'AB12',accountId:'PRIVATE_WINNER_ACCOUNT',profileId:'PRIVATE_WINNER_CHILD',bookId:'PRIVATE_WINNER_BOOK'},result={id:crypto.randomUUID(),type:'bingo',roundIndex:0,goalIndex:0,minigame:'star-race',pattern:{id:'full',title:'Volle kaart'},prize:{title:'Fictieve hoofdprijs',internal:'PRIVATE_PRIZE'},winner,entrants:[winner,{name:'Fictieve Sam',ticket:'CD34',accountId:'PRIVATE_LOSER_ACCOUNT'}],acknowledged:false};
 await h.store.mutate(h.game.id,{},game=>{game.results=[result];game.state.resultId=result.id;});await h.write(state=>state.show={scene:'winner',gameStage:{result}});
 assert.equal((await h.host()).snapshot.result,null,'an unannounced fixed or preliminary outcome is not published');
 await h.store.mutate(h.game.id,{},game=>{game.results[0].acknowledged=true;game.results[0].acknowledgedAt=Date.now();});const snapshot=(await h.host()).snapshot;assert.equal(snapshot.result.id,result.id);assert.equal(snapshot.result.minigame,'star-race');assert.equal(snapshot.result.presenting,true);assert.deepEqual(snapshot.result.winner,{name:'Fictieve Noor',ticket:'AB12'});assert.equal(snapshot.replayEffects,false);assert(!JSON.stringify(snapshot).includes('PRIVATE_'));
 await h.write(state=>state.show={scene:'host'});const restored=(await h.host()).snapshot;assert.equal(restored.result.id,result.id);assert.equal(restored.result.presenting,false);assert.equal(restored.replayEffects,false);
});

test('real existing bingo reserve/commit API reveals one official ball once and enforces the same fifteen-second and hold guards',async t=>{
 const {handleBingo}=await import('../server/bingo.js'),h=await fixture(t),token=await h.connect();
 await h.store.mutate(h.game.id,{},game=>{game.status='running';Object.assign(game.state,{phase:'running',paused:false,pending:null,drawClock:{intervalMs:15000,nextAt:Date.now()-1},control:{id:h.ids.clientId,until:Date.now()+15000}});});
 const bingo=async(action,body={},status=200)=>{const response=await handleBingo(new Request(origin+'/api/bingo/games/'+h.game.id+'/'+action,{method:'POST',headers:{Origin:origin,'X-Vlampie-Bingo':'1'},body:JSON.stringify({regieId:h.ids.clientId,requestId:crypto.randomUUID(),...body})}),h.env),data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return data;};
 const requestId=crypto.randomUUID(),[first,second]=await Promise.all([bingo('reserve',{requestId}),bingo('reserve',{requestId})]);assert.equal(first.pending.number,70);assert.equal(first.pending.token,second.pending.token);
 const hidden=await h.engine(token);assert.deepEqual(hidden.snapshot.drawn,[9,15]);assert.equal(hidden.snapshot.lastNumber,15);assert.equal(hidden.snapshot.scene,'spin');assert(!JSON.stringify(hidden).includes(first.pending.token));
 const commitId=crypto.randomUUID();await Promise.all([bingo('commit',{requestId:commitId,token:first.pending.token}),bingo('commit',{requestId:commitId,token:first.pending.token})]);const shown=await h.engine(token);assert.deepEqual(shown.snapshot.drawn,[9,15,70]);assert.equal(shown.snapshot.lastNumber,70);assert.equal(shown.snapshot.commitId,first.pending.token);const saved=(await h.store.game(h.game.id)).data;assert.equal(saved.state.drawClock.nextAt-saved.state.lastCommit.at,15000);
 await bingo('reserve',{},409);
 for(const hold of [{paused:true},{drawHold:{id:'test-call'}},{window:{status:'open'}},{resultId:'test-result'},{callId:'test-call'}]){
  await h.store.mutate(h.game.id,{},game=>{Object.assign(game.state,{paused:false,drawHold:null,window:null,resultId:null,callId:null,drawClock:{intervalMs:15000,nextAt:Date.now()-1}},hold);});await bingo('reserve',{},409);
 }
 assert.deepEqual((await h.store.game(h.game.id)).data.state.drawn,[9,15,70]);
});


test('explicit game-control takeover immediately invalidates old native and compositor authority before output claim',async t=>{
 const {handleBingo}=await import('../server/bingo.js'),h=await fixture(t),token=await h.connect(),compositor=await h.connectCompositor();
 await h.store.mutate(h.game.id,{},game=>{game.status='running';game.state.control={id:h.ids.clientId,until:Date.now()+15000};game.state.drawHold={id:'preserved-call-hold'};game.state.window={id:'preserved-window',status:'open'};game.state.resultId='preserved-result';});
 const queued=await h.host({action:'command',type:'camera.prepare',payload:{camera:'wide'}}),packet=await h.engine(token),before=(await h.store.game(h.game.id)).data,newController=crypto.randomUUID();
 const response=await handleBingo(new Request(origin+'/api/bingo/games/'+h.game.id+'/control-takeover',{method:'POST',headers:{Origin:origin,'X-Vlampie-Bingo':'1'},body:JSON.stringify({regieId:newController,requestId:crypto.randomUUID(),confirm:true,expectedControlId:before.state.control.id,expectedControlUntil:before.state.control.until,expectedEpoch:before.state.epoch})}),h.env);assert.equal(response.status,200,await response.text());
 const taken=(await h.store.game(h.game.id)).data,outputBefore=await h.load();assert.equal(taken.state.control.id,newController);assert.equal(outputBefore.state.producer.id,h.ids.clientId,'the output claim has intentionally not happened yet');
 const rejected=await h.engine(token,{action:'ack',commandId:queued.result.commandId,status:'applied',appliedVersion:packet.snapshot.version},409);assert.equal(rejected.error.code,'producer_control_changed');
 await h.engine(token,{},409);await h.engine(compositor,{},409,'compositor');assert.equal((await h.load()).document,outputBefore.document);assert.equal((await h.store.game(h.game.id)).document,JSON.stringify(taken));assert.deepEqual(taken.state.drawHold,before.state.drawHold);assert.deepEqual(taken.state.window,before.state.window);assert.equal(taken.state.resultId,before.state.resultId);assert.deepEqual(taken.state.drawn,before.state.drawn);
});

test('matching controller with expired game/output lease can still restore a snapshot without releasing holds',async t=>{
 const h=await fixture(t),token=await h.connect();await h.store.mutate(h.game.id,{},game=>{game.status='running';game.state.control={id:h.ids.clientId,until:Date.now()-1};game.state.paused=true;game.state.drawHold={id:'retained-call'};});await h.write(state=>state.producer.until=Date.now()-1);const before=(await h.store.game(h.game.id)).document;
 const packet=await h.engine(token);assert.deepEqual(packet.snapshot.drawn,[9,15]);assert.equal(packet.snapshot.hold,'call');assert.equal(packet.snapshot.audio.mouth,0);assert.equal((await h.store.game(h.game.id)).document,before);
});


test('automatic light allows a manual preset until the next official cue, including preparation with no active cue',async t=>{
 const h=await fixture(t),token=await h.connect(),queued=await h.host({action:'command',type:'light.preset',payload:{preset:'warm'}}),packet=await h.engine(token);await h.engine(token,{action:'ack',commandId:queued.result.commandId,status:'applied',appliedVersion:packet.snapshot.version});
 const before=(await h.host()).snapshot;assert.equal(before.studio.light.mode,'auto');assert.equal(before.studio.light.preset,'warm');assert.equal(before.currentCue,null);
 await h.store.mutate(h.game.id,{},game=>{game.state.blockIndex=0;});const next=(await h.host()).snapshot;assert.notEqual(next.currentCue,null);assert.equal(next.studio.light.preset,null);assert.equal(next.studio.light.mode,'auto');
});

test('native mouth follows the same-show active output voice meter and becomes neutral on stale or foreign audio',()=>{
 const game={id:crypto.randomUUID(),revision:1,state:{roundIndex:0,goalIndex:0,drawn:[],epoch:'round',phase:'running'},plan:{blocks:[],patterns:[]}},show=initialStudioShow();
 const output={producer:{gameId:game.id,generation:1},snapshot:{gameId:game.id,mouth:.9},routing:true,voice:{id:'official-voice'},output:{generation:1,until:Date.now()+10000,audioReady:true,voiceAck:{id:'official-voice',status:'playing'},meters:{voice:.42}}};
 assert.equal(studio3dProjection(game,output,show,origin).audio.mouth,.42);
 for(const patch of [{until:0},{generation:2},{audioReady:false},{voiceAck:{id:'other',status:'playing'}},{voiceAck:{id:'official-voice',status:'stopped'}}])assert.equal(studio3dProjection(game,{...output,output:{...output.output,...patch}},show,origin).audio.mouth,0);
 assert.equal(studio3dProjection(game,{...output,producer:{gameId:crypto.randomUUID(),generation:1}},show,origin).audio.mouth,0);
 assert.equal(studio3dProjection(game,{...output,snapshot:{gameId:crypto.randomUUID(),mouth:1}},show,origin).audio.mouth,0);
});

test('long Grand routes have time for native completion while short actions and expired ACKs stay bounded',async t=>{
 const h=await fixture(t),token=await h.connect();
 for(const [type,payload,lifetime] of [['camera.move',{move:'orbit'},50000],['actor.action',{actor:'milo',action:'wave'},50000],['camera.prepare',{camera:'wide'},20000]]){
  const queued=await h.host({action:'command',type,payload}),packet=await h.engine(token),entry=packet.commands.find(value=>value.id===queued.result.commandId);assert(entry);assert.equal(entry.expiresAt-entry.createdAt,lifetime);
  await h.engine(token,{action:'ack',commandId:entry.id,status:'accepted'});
  if(type==='camera.prepare')await h.write(state=>state.studio3d.shows[h.game.id].commands.find(value=>value.id===entry.id).expiresAt=Date.now()-1);
  const response=await h.engine(token,{action:'ack',commandId:entry.id,status:'applied',appliedVersion:packet.snapshot.version},type==='camera.prepare'?409:200);
  if(type==='camera.prepare')assert.equal(response.error.code,'command_expired');
 }
});

test('explicit actor stop preempts an accepted motion and pending source transition without changing game or confirmed programme',async t=>{
 const h=await fixture(t),token=await h.connect();await h.connectCompositor();const before=(await h.store.game(h.game.id)).document;
 const taken=await h.host({action:'source-take',source:'3d',camera:'wide',transition:'blend',durationMs:500}),packet=await h.engine(token),camera=packet.commands[0];await h.engine(token,{action:'ack',commandId:camera.id,status:'accepted'});
 const old=await h.host({action:'command',type:'actor.action',payload:{actor:'milo',action:'wave'}});assert.deepEqual((await h.engine(token)).commands,[]);
 const stopped=await h.host({action:'command',type:'actor.stop',payload:{actor:'milo'}}),next=await h.engine(token);assert.equal(next.commands.length,1);assert.equal(next.commands[0].id,stopped.result.commandId);assert.equal(next.commands[0].type,'actor.stop');
 const status=await h.host();assert.equal(status.programme.source,'2d');assert.equal(status.programme.transition.id,taken.result.transitionId);assert.equal(status.programme.transition.status,'failed');assert.equal(status.commands.find(entry=>entry.id===old.result.commandId).status,'failed');assert(status.commands.filter(entry=>entry.id!==stopped.result.commandId).every(entry=>entry.status==='failed'));
 await h.engine(token,{action:'ack',commandId:camera.id,status:'applied',appliedVersion:packet.snapshot.version},409);
 await h.engine(token,{action:'ack',commandId:stopped.result.commandId,status:'applied',appliedVersion:next.snapshot.version});assert.equal((await h.store.game(h.game.id)).document,before);assert.equal((await h.host()).programme.source,'2d');
});

test('changed cues and reconnect snapshots discard old automatic actions instead of replaying them',async t=>{
 const h=await fixture(t),token=await h.connect();
 await h.store.mutate(h.game.id,{},game=>{game.state.blockIndex=0;game.plan.blocks[0].studio3d={action:'wave'};});
 const queued=await h.engine(token),first=queued.commands[0];assert.equal(first.type,'actor.action');assert.equal(first.cueId,queued.snapshot.currentCue.id);await h.engine(token,{action:'ack',commandId:first.id,status:'accepted'});
 await h.store.mutate(h.game.id,{},game=>{game.state.blockIndex=1;});assert.deepEqual((await h.engine(token)).commands,[]);assert.equal((await h.host()).commands.find(entry=>entry.id===first.id).status,'failed');
 await h.write(state=>state.studio3d.shows[h.game.id].engine.lastSeen=Date.now()-11000);
 await h.store.mutate(h.game.id,{},game=>{game.state.blockIndex=0;});const recovered=await h.engine(token);assert.deepEqual(recovered.commands,[]);assert.equal(recovered.snapshot.currentCue.studio3d.action,'wave');assert.equal(recovered.snapshot.replayEffects,false);assert.equal((await h.host()).commands.length,1);
 // The next real entry queues once; loss after delivery also cannot replay it.
 await h.store.mutate(h.game.id,{},game=>{game.state.blockIndex=1;});await h.engine(token);await h.store.mutate(h.game.id,{},game=>{game.state.blockIndex=0;});const second=(await h.engine(token)).commands[0];assert(second);assert.notEqual(second.id,first.id);
 await h.write(state=>state.studio3d.shows[h.game.id].engine.lastSeen=Date.now()-11000);assert.deepEqual((await h.engine(token)).commands,[]);assert.equal((await h.host()).commands.find(entry=>entry.id===second.id).status,'failed');assert.equal((await h.host()).commands.length,2);
});

test('3D cannot be disabled while an OBS source transition is in flight',async t=>{
 const h=await fixture(t),token=await h.connect();await h.connectCompositor();await h.host({action:'source-take',source:'3d',camera:'wide',transition:'cut',durationMs:0});
 const response=await h.host({action:'configure',enabled:false},409);assert.equal(response.error.code,'transition_busy');assert.equal((await h.host()).enabled,true);assert.equal((await h.host()).programme.source,'2d');
 const packet=await h.engine(token);await h.engine(token,{action:'ack',commandId:packet.commands[0].id,status:'failed',error:'Fictieve native fout'});await h.host({action:'configure',enabled:false});assert.equal((await h.host()).enabled,false);
});

test('one compositor claim owns a TAKE even when another process copied its machine identity',async t=>{
 const h=await fixture(t);await h.connect();const compositor=await h.connectCompositor();await h.host({action:'source-take',source:'2d',transition:'cut',durationMs:0});
 const command=(await h.engine(compositor,{},200,'compositor')).commands[0],claimId=crypto.randomUUID(),other=crypto.randomUUID(),body={action:'ack',commandId:command.id,status:'accepted',claimId};
 const receipt=await h.engine(compositor,body,200,'compositor');assert.deepEqual(receipt.ack,{commandId:command.id,status:'accepted',claimId});assert.deepEqual((await h.engine(compositor,body,200,'compositor')).ack,receipt.ack,'same durable claim can retry an uncertain accepted ACK');
 const rival=await h.engine(compositor,{...body,claimId:other},409,'compositor');assert.equal(rival.error.code,'command_claimed');assert.deepEqual((await h.engine(compositor,{},200,'compositor')).commands,[]);
 const proof={kind:'obs-websocket',source:'2d',scene:'2D',videoActive:true,audioOwner:'existing-output'};await h.engine(compositor,{...body,status:'applied',claimId:other,proof},409,'compositor');
 const applied=await h.engine(compositor,{...body,status:'applied',proof},200,'compositor');assert.deepEqual(applied.ack,{commandId:command.id,status:'applied',claimId});assert.equal((await h.host()).programme.transition.status,'confirmed');
});

test('framing remains a prepared shot until native application and is restored separately from programme camera',async t=>{
 const h=await fixture(t),token=await h.connect(),framing={offset:{x:40,y:-20,z:60},fov:42};const queued=await h.host({action:'command',type:'camera.framing',payload:{camera:'desk',framing}});assert.equal(queued.state.preview.camera,null);const packet=await h.engine(token),entry=packet.commands.find(value=>value.id===queued.result.commandId);await h.engine(token,{action:'ack',commandId:entry.id,status:'accepted'});assert.equal((await h.host()).preview.camera,null);await h.engine(token,{action:'ack',commandId:entry.id,status:'applied',appliedVersion:packet.snapshot.version});const ready=await h.host();assert.equal(ready.preview.camera,'desk');assert.deepEqual(ready.preview.framing,framing);assert.equal(ready.programme.source,'2d');assert.notEqual(ready.snapshot.programme.camera,'desk');assert.deepEqual(ready.snapshot.preview.framing,framing);const reset=await h.host({action:'command',type:'camera.reset',payload:{}}),resetPacket=await h.engine(token);await h.engine(token,{action:'ack',commandId:reset.result.commandId,status:'applied',appliedVersion:resetPacket.snapshot.version});const cleared=await h.host();assert.equal(cleared.preview.camera,'wide');assert.equal(cleared.preview.framing,undefined);assert.equal(cleared.snapshot.programme.framing,undefined);assert.equal(cleared.programme.source,'2d');
});
