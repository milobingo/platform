import {StudioEngine} from '../frontend/engine.js';
import {handleBingo} from '../server/bingo.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {handleVlampieV5Remote} from '../server/vlampie-v5-remote.js';
import {regiedeckEvidence,validateRegiedeckCommand} from '../server/regiedeck-contract.js';
import {initialStudioShow} from '../server/studio-3d-model.js';
import {acceptDeckView,deckAccess} from '../frontend/regiedeck-client.js';

const origin='https://milo-staging.dgwebservices.nl';
import {deckFixture} from './helpers/regiedeck-fixture.mjs';

test('regiedeck is staging-only, owner-only, and preserves private fixture boundaries',async t=>{
 const h=await deckFixture(t),read=()=>handleVlampieV5Remote(h.req('/api/regiedeck?game='+h.game.id),h.env);assert.equal((await read()).status,200);
 for(const overrides of [{APP_URL:'https://bingo.vlampie.nl'},{MAIL_ENVIRONMENT:'production'},{AUTH_IDENTITY:{user:h.owner,admin:false}},{AUTH_IDENTITY:{user:crypto.randomUUID(),admin:true}}])await h.parse(handleVlampieV5Remote(h.req('/api/regiedeck?game='+h.game.id),{...h.env,...overrides}),overrides.AUTH_IDENTITY?.admin===false?403:404);
 await h.store.mutate(h.game.id,{},g=>{g.technicalFixture={tag:'vlampie-v5-rehearsal-v1'};});await h.parse(read(),404);
});
test('read-only projection has actual unknown systems, never a hidden reservation or private grant',async t=>{
 const h=await deckFixture(t);await h.store.mutate(h.game.id,{},g=>{g.state.pending={number:74,token:'hidden-reservation'};});const before=await h.read(),view=await h.view();assert.deepEqual(await h.read(),before);assert.equal(view.deck.studio,null);assert.equal(view.deck.output.connected,false);assert.equal(view.state.pending,true);assert(!JSON.stringify(view).includes('hidden-reservation'));assert(!JSON.stringify(view).includes('"number":74'));assert(!JSON.stringify(view).includes('"hash"'));assert.equal(view.control.id,h.clientId);
});
test('draft preshow uses the existing moments transaction and never starts bingo at countdown zero',async t=>{
 const h=await deckFixture(t,{draft:true});await h.pair();const requestId=crypto.randomUUID(),v=await h.view(),body={action:'command',command:'preshow',payload:{command:'countdown-start',expectedRevision:0},token:(await h.read()).v5Remote.grant.hash,deviceId:h.deviceId,expectedRevision:v.revision};
 const queued=await h.command('preshow',{command:'countdown-start',expectedRevision:0},false,{requestId});const id=queued.result.command.id;await h.remote({action:'claim',commandId:id});await h.remote({action:'ack',commandId:id,outcome:'applied'},409);
 await h.bingo('moments',{requestId:id,action:{type:'preshow',command:'countdown-start',expectedRevision:0}});await h.remote({action:'ack',commandId:id,outcome:'applied'});
 assert.equal((await h.read()).status,'draft');assert.equal((await h.view()).commands.at(-1).evidence.system,'spelserver');
 await h.store.mutate(h.game.id,{},g=>{g.showMoments.preShow.countdown.endsAt=Date.now()-1;});const elapsed=await h.view();assert.equal(elapsed.deck.preShow.countdown.status,'elapsed');assert.equal((await h.read()).status,'draft');assert.equal((await h.read()).state.drawn.length,0);assert(body.payload);
});
test('start, draw and lottery need explicit confirmation; intro intent alone cannot start bingo',async t=>{
 const h=await deckFixture(t,{draft:true});await h.pair();await assert.rejects(h.command('start',{},false),/409/); // command assertion reports the rejected status
 await h.store.mutate(h.game.id,{},g=>{g.showMoments={preShow:{version:1,revision:1,mode:'intro',intro:{intentId:crypto.randomUUID(),requestedAt:Date.now(),status:'requested'}}};});
 const v=await h.view();await h.remote({action:'command',command:'start',confirmed:true,payload:{},deviceId:h.deviceId,token:'invalid',expectedRevision:v.revision},403);
 assert.throws(()=>validateRegiedeckCommand({...h.game,status:'running'},{},'draw',{},false),/Bevestig/);assert.throws(()=>validateRegiedeckCommand(h.game,{},'moment',{action:{type:'manual',round:1}},false),/Bevestig/);
 const current=await h.read();assert.throws(()=>validateRegiedeckCommand(current,{},'start',{},true),/intro|Intro/);
});
test('one remote draw follows reserve/commit, cannot fake its receipt, and cannot double-commit',async t=>{
 const h=await deckFixture(t);await h.pair();const queued=await h.command('draw'),id=queued.result.command.id;await h.remote({action:'claim',commandId:id});await h.remote({action:'ack',commandId:id,outcome:'applied'},409);
 const reservation=await h.bingo('reserve',{requestId:id+'-reserve',remoteCommandId:id});const body={requestId:id+'-commit',remoteCommandId:id,token:reservation.pending.token};const first=await h.bingo('commit',body),again=await h.bingo('commit',body);assert.equal(first.commit.number,again.commit.number);await h.remote({action:'ack',commandId:id,outcome:'applied'});const v=await h.view();assert.equal(v.state.drawn.length,1);assert.equal(v.commands.at(-1).evidence.status,'committed');
});
test('a changed show rejects queued action and expired tablet cannot block direct Windows pause',async t=>{
 const h=await deckFixture(t);await h.pair();const queued=await h.command('draw'),id=queued.result.command.id;await h.store.mutate(h.game.id,{},g=>{g.state.paused=true;});const result=await h.remote({action:'claim',commandId:id});assert.equal(result.result.command.status,'failed');
 await h.store.mutate(h.game.id,{},g=>{g.v5Remote.grant.lastSeenAt=Date.now()-8000;});await h.remote({action:'claim',commandId:id},409);await h.bingo('pause',{paused:true});assert.equal((await h.read()).state.paused,true);assert.equal((await h.read()).state.drawn.length,0);
});
test('double request ID has one durable command; distinct second tap stays blocked',async t=>{
 const h=await deckFixture(t);await h.pair();const requestId=crypto.randomUUID(),first=await h.command('draw',{},true,{requestId});await h.command('draw',{},true,{requestId}).catch(()=>{});assert.equal((await h.read()).v5Remote.commands.length,1);const v=await h.view();assert.equal(v.commands[0].id,first.result.command.id);await assert.rejects(h.command('draw'),/409/);
});
test('native evidence requires the same receipt, producer generation and applied adapter command',()=>{
 const game={id:crypto.randomUUID()},studio=initialStudioShow(),id=crypto.randomUUID(),command={id,action:'studio.command',generation:2,payload:{type:'camera.prepare',payload:{camera:'wide'}}},output={studio3d:{shows:{[game.id]:studio}}};
 assert.throws(()=>regiedeckEvidence(game,output,command),/Windows/);studio.receipts=[{id,result:{commandId:'native'}}];studio.commands=[{id:'native',generation:2,status:'accepted',type:'camera.prepare'}];assert.throws(()=>regiedeckEvidence(game,output,command),/Windows/);studio.commands[0].status='applied';assert.equal(regiedeckEvidence(game,output,command).system,'Windows-adapter');studio.commands[0].generation=1;assert.throws(()=>regiedeckEvidence(game,output,command),/Windows/);
});
test('media TAKE cannot be confirmed by request or timer; needs actual playing from the same preparation',()=>{
 const now=Date.now(),command={id:crypto.randomUUID(),at:now,action:'media.take',generation:2,payload:{cueId:'intro',preparationId:'prepared'}},cue={cueId:'intro',preparation:{id:'prepared',status:'ready',outputId:'output',generation:2},status:'requested',confirmed:false,observed:null},game={vlampieV5Media:{queue:[cue]}},output={output:{id:'output',until:now+10000,generation:2}};
 assert.throws(()=>regiedeckEvidence(game,output,command),/uitzendvenster/);cue.observed={state:'playing',at:now,source:'programme-output-media-event',outputId:'output',generation:2};assert.throws(()=>regiedeckEvidence(game,output,command),/uitzendvenster/);cue.confirmed=true;cue.status='playing';assert.equal(regiedeckEvidence(game,output,command).status,'playing');cue.preparation.id='different';assert.throws(()=>regiedeckEvidence(game,output,command),/uitzendvenster/);
});
test('client freshness rejects wrong show, regressing responses, stale background tabs and wall-clock expiry',()=>{
 const id=crypto.randomUUID(),deviceId=crypto.randomUUID(),now=Date.now(),view={version:1,gameId:id,revision:4,serverTime:now,connected:true,grant:{deck:true,deviceId,expiresAt:now+10000},commands:[]};
 assert(acceptDeckView(null,view,id));assert(!acceptDeckView(view,{...view,revision:3},id));assert(!acceptDeckView(view,{...view,gameId:'wrong'},id));assert(deckAccess(view,{gameId:id,deviceId,receivedAt:now,now}).active);for(const options of [{now:now+5001},{online:false},{visible:false},{gameId:'wrong'},{now:now+11000}])assert(!deckAccess(view,{gameId:id,deviceId,receivedAt:now,now,...options}).active);
});

test('native source TAKE binds the shot shown on the tablet and rejects missing or changed preview',async t=>{
 const h=await deckFixture(t),now=Date.now(),show=initialStudioShow();h.game.technicalFixture={tag:'vlampie-v5-rehearsal-v1'};
 show.preview.camera='wide';show.engine={lastSeen:now};show.compositor={lastSeen:now};show.grants={engine:{generation:2,expiresAt:now+60000},compositor:{generation:2,expiresAt:now+60000}};
 const output={producer:{generation:2},studio3d:{shows:{[h.game.id]:show}}};
 assert.throws(()=>validateRegiedeckCommand(h.game,output,'source.take',{source:'3d'},false,now),/preview/);
 assert.throws(()=>validateRegiedeckCommand(h.game,output,'source.take',{source:'3d',camera:'desk'},false,now),/preview/);
 assert.deepEqual(validateRegiedeckCommand(h.game,output,'source.take',{source:'3d',camera:'wide'},false,now),{source:'3d',camera:'wide'});
 show.preview.camera='desk';assert.throws(()=>validateRegiedeckCommand(h.game,output,'source.take',{source:'3d',camera:'wide'},false,now),/preview/);
});
test('draft native fallback to 2D needs no live Unreal engine and never starts or pauses bingo',async t=>{
 const h=await deckFixture(t,{draft:true}),now=Date.now(),show=initialStudioShow();h.game.technicalFixture={tag:'vlampie-v5-rehearsal-v1'};show.programme.source='3d';show.compositor={lastSeen:now};show.grants.compositor={generation:2,expiresAt:now+60000};
 const output={producer:{generation:2},studio3d:{shows:{[h.game.id]:show}}},before=structuredClone(h.game);
 assert.deepEqual(validateRegiedeckCommand(h.game,output,'source.take',{source:'2d'},false,now),{source:'2d',camera:null});assert.deepEqual(h.game,before);
 assert.throws(()=>validateRegiedeckCommand(h.game,output,'source.take',{source:'3d',camera:'wide'},false,now),/Windows/);
 show.compositor=null;assert.throws(()=>validateRegiedeckCommand(h.game,output,'source.take',{source:'2d'},false,now),/uitzendbrug/);
});

test('manual Windows pause stays independent of a waiting tablet command and expired tablet heartbeat',async t=>{
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
 for(const action of ['camera.prepare','draw']){
  const h=await deckFixture(t);await h.pair();const queued=await h.command(action,action==='camera.prepare'?{camera:'wide'}:{}),command=queued.result.command;await h.remote({action:'claim',commandId:command.id});
  await h.store.mutate(h.game.id,{},g=>{g.v5Remote.grant.lastSeenAt=Date.now()-8000;});
  const writes=[],engine=Object.assign(Object.create(StudioEngine.prototype),{game:await h.read(),clientId:h.clientId,demo:false,production:'vlampie',vlampieV5Active:false,regieDeckExecution:{...command,gameId:h.game.id},acceptGame(game){this.game=game;}});
  globalThis.fetch=async(path,init)=>{const body=JSON.parse(init.body);writes.push(body);return handleBingo(h.req(path,body,'X-Vlampie-Bingo'),h.env);};
  await engine.post('pause',{paused:true});assert.equal((await h.read()).state.paused,true);assert.equal(writes[0].remoteCommandId,undefined);assert.notEqual(writes[0].requestId,command.id+'-'+action);
 }
});
test('a completed tablet draw cannot lend its identity to the next Windows draw',async t=>{
 const h=await deckFixture(t),writes=[],engine=Object.assign(Object.create(StudioEngine.prototype),{game:structuredClone(h.game),clientId:h.clientId,demo:false,production:'vlampie',vlampieV5Active:false,acceptGame(){}}),command={id:crypto.randomUUID(),gameId:h.game.id,action:'draw',epoch:h.game.state.epoch,drawnCount:0};engine.regieDeckExecution=command;
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});globalThis.fetch=async(_path,init)=>{writes.push(JSON.parse(init.body));return Response.json({});};
 await engine.post('reserve');await engine.post('commit',{token:'reserved'});engine.game.state.drawn.push(1);await engine.post('reserve');
 assert.equal(writes[0].requestId,command.id+'-reserve');assert.equal(writes[1].requestId,command.id+'-commit');assert.equal(writes[0].remoteCommandId,command.id);assert.equal(writes[1].remoteCommandId,command.id);assert.equal(writes[2].remoteCommandId,undefined);assert.notEqual(writes[2].requestId,command.id+'-reserve');
});
