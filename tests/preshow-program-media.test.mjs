import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStorageEnvironment} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame,forceCancelGame} from '../server/bingo-model.js';
import {handleBingo} from '../server/bingo.js';
import {fresh} from '../momenten/model.js';
import {makeV5Fixture} from '../scripts/vlampie-v5/staging-fixture.mjs';
import {applyPreShow} from '../server/preshow.js';
import {handleVlampieV5Media} from '../server/vlampie-v5-media.js';
import {currentOutputState} from '../server/output.js';
import {handleObsAccess,handleObsRequest} from '../server/node-obs-access.js';
import {ordinaryPreShowMedia,assertPreShowStartReady} from '../server/preshow-media-scope.js';

const origin='https://milo-staging.dgwebservices.nl',uuid=()=>crypto.randomUUID();
const video=new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109,0,0,0,0,105,115,111,109,0,0,0,0]);
async function fixture(t,{privateV5=false}={}){
 const directory=await mkdtemp(join(tmpdir(),'vlampie-preshow-media-'));
 const storage=await createStorageEnvironment({SQLITE_PATH:join(directory,'db.sqlite'),OBJECT_STORAGE_PATH:join(directory,'objects')});
 t.after(async()=>{await storage.close();await rm(directory,{recursive:true,force:true});});
 const owner=uuid(),ids={clientId:uuid(),instanceId:uuid(),generation:1},outputId=uuid();
 const game=privateV5?makeV5Fixture({gameId:uuid(),marker:uuid(),accounts:[{id:owner,role:'regie',email:'host@example.invalid'},{id:uuid(),role:'player',email:'one@example.invalid'},{id:uuid(),role:'player',email:'two@example.invalid'}]}).game:makeGame({title:'Fictieve introtest',brandId:'vlampie',date:'2027-12-31T10:00:00Z',timeZone:'Europe/Amsterdam'},owner,origin);
 game.status='draft';delete game.startedAt;
 game.showMoments=fresh();applyPreShow(game,{command:'intro',expectedRevision:0},uuid());
 game.state.control={id:ids.clientId,until:Date.now()+60000};
 const store=new BingoStore(storage.DB);await store.create(game);
 const output={generation:1,producer:{id:ids.clientId,instanceId:ids.instanceId,generation:1,gameId:game.id,until:Date.now()+60000},output:{id:outputId,generation:1,seq:1,audioReady:true,until:Date.now()+60000},routing:true,snapshot:{gameId:game.id}};
 await storage.DB.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,0,?)').bind(owner,JSON.stringify(output)).run();
 const env={...storage,APP_URL:origin,MAIL_ENVIRONMENT:'staging',AUTH_IDENTITY:{user:owner,admin:true},...(privateV5?{VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,gameId:game.id,ownerId:owner,profile:'duindorp-v22'})}:{})};
 const invoke=async(path='',body,overrides={},upload=false)=>{
  const response=await handleVlampieV5Media(new Request(origin+'/api/vlampie-v5/media'+path+'?game='+game.id,{method:upload?'PUT':body?'POST':'GET',headers:{Origin:origin,'X-Vlampie-V5':'1',...(body?{'Content-Type':upload?'video/mp4':'application/json'}:{}),...(upload?{'X-Vlampie-V5-Control':JSON.stringify({...ids,requestId:uuid()})}:{})},...(body?{body:upload?body:JSON.stringify({requestId:uuid(),...body})}:{})}),{...env,...overrides});
  return {status:response.status,data:response.headers.get('content-type')?.includes('json')?await response.json():await response.arrayBuffer()};
 };
 const post=body=>invoke('',{...ids,...body}),program=body=>invoke('/program',{action:'program-poll',outputId,generation:1,...body});
 const read=async()=>(await store.game(game.id)).data,cueId='preshow-intro:'+game.showMoments.preShow.intro.intentId;
 const upload=await invoke('/assets',video,{},true);assert.equal(upload.status,201,JSON.stringify(upload));
 const assetId=upload.data.result.assetId;
 const prepare=async()=>{
  assert.equal((await post({action:'queue',cueId,assetId,target:'program'})).status,200);
  const loaded=await post({action:'prepare',cueId});assert.equal(loaded.status,200,JSON.stringify(loaded));
  const preparationId=loaded.data.result.preparationId;
  assert.equal((await program({action:'program-ack',cueId,preparationId,observed:{state:'ready',readyState:2,width:640,height:360,duration:2}})).status,200);
  return preparationId;
 };
 return {storage,env,owner,ids,game,store,output,outputId,assetId,cueId,invoke,post,program,prepare,read};
}

test('ordinary Vlampie intro reuses programme prepare/TAKE/output receipts while registration remains draft',async t=>{
 const h=await fixture(t),before=await h.read(),preparationId=await h.prepare();
 const pending=await h.post({action:'take',cueId:h.cueId,preparationId});assert.equal(pending.status,200,JSON.stringify(pending));
 const playbackId=pending.data.result.playbackId;
 assert.equal((await h.program({action:'program-ack',cueId:h.cueId,playbackId,observed:{state:'ended',currentTime:2,duration:2}})).status,409);
 const acknowledge=state=>h.program({action:'program-ack',cueId:h.cueId,playbackId,observed:{state,currentTime:state==='ended'?2:0,duration:2}});
 assert.equal((await acknowledge('playing')).status,200);
 let g=await h.read();assert.equal(g.showMoments.preShow.intro.status,'playing');assert.throws(()=>assertPreShowStartReady(g),{code:'preshow_intro_active'});
 assert.equal((await acknowledge('ended')).status,200);g=await h.read();
 assert.equal(g.showMoments.preShow.intro.status,'ended');assert.doesNotThrow(()=>assertPreShowStartReady(g));
 assert.equal(g.status,'draft');assert.equal(g.startedAt,undefined);assert.deepEqual(g.books,before.books);assert.deepEqual(g.batches,before.batches);assert.deepEqual(g.state,before.state);
 assert.equal((await h.program()).data.program,null);
});

test('same TAKE identity is idempotent and a new playback after interruption requires a deliberate new intro intent',async t=>{
 const h=await fixture(t),preparationId=await h.prepare(),requestId=uuid();
 const body={action:'take',cueId:h.cueId,preparationId,requestId};
 const first=await h.post(body),second=await h.post(body);assert.equal(first.status,200);assert.equal(second.status,200);assert.equal(first.data.result.playbackId,second.data.result.playbackId);
 const playbackId=first.data.result.playbackId;
 await h.program({action:'program-ack',cueId:h.cueId,playbackId,observed:{state:'playing',currentTime:0,duration:2}});
 await h.post({action:'pause',cueId:h.cueId});
 assert.equal((await h.program({action:'program-ack',cueId:h.cueId,playbackId,observed:{state:'paused',currentTime:1,duration:2}})).status,200);
 const retry=await h.post({action:'take',cueId:h.cueId,preparationId});assert.equal(retry.status,409);assert.equal(retry.data.error.code,'preshow_intro_reprepare');
});

test('pre-show scope grants no native privilege, arbitrary cue, local player, schedule or different-family access',async t=>{
 const h=await fixture(t);
 assert.equal((await h.invoke('',null,{AUTH_IDENTITY:{user:uuid(),admin:true}})).status,404);
 assert.equal((await h.invoke('',null,{AUTH_IDENTITY:{user:h.owner,admin:false}})).status,403);
 assert.equal((await h.post({action:'queue',cueId:'arbitrary',assetId:h.assetId,target:'program'})).status,409);
 assert.equal((await h.post({action:'queue',cueId:h.cueId,assetId:h.assetId,target:'preview'})).status,400);
 await h.prepare();
 assert.equal((await h.post({action:'play',cueId:h.cueId})).status,409);
 assert.equal((await h.post({action:'schedule',cueId:h.cueId,atMs:1000})).status,409);
 const g=await h.read();assert.equal(g.technicalFixture,undefined);assert.equal(g.vlampieV5,undefined);
 assert.equal(ordinaryPreShowMedia({...g,brandId:'nachtvuur'}),false);
 assert.equal(ordinaryPreShowMedia({...g,technicalFixture:{}}),false);
});

test('real output binding and official start guard reject stale or unconfirmed pre-show playback',async t=>{
 const h=await fixture(t),preparationId=await h.prepare();
 const taken=await h.post({action:'take',cueId:h.cueId,preparationId}),playbackId=taken.data.result.playbackId;
 const bad=await h.program({action:'program-ack',cueId:h.cueId,playbackId,outputId:uuid(),observed:{state:'playing',currentTime:0,duration:2}});
 assert.equal(bad.status,409);
 const response=await handleBingo(new Request(origin+'/api/bingo/games/'+h.game.id+'/start',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1'},body:JSON.stringify({regieId:h.ids.clientId,requestId:uuid()})}),h.env);
 assert.equal(response.status,409);assert.equal((await response.json()).error.code,'preshow_intro_active');
 assert.equal((await h.read()).status,'draft');
});

test('output pre-show marker is server-derived and disappears on waiting or official start',async t=>{
 const h=await fixture(t),forged={...h.output,snapshot:{gameId:h.game.id,preShowMedia:{version:1,gameId:uuid(),intentId:uuid()}}};
 let state=await currentOutputState(h.env,h.owner,forged);assert.equal(state.snapshot.preShowMedia.gameId,h.game.id);assert.equal(state.snapshot.preShowMedia.intentId,h.game.showMoments.preShow.intro.intentId);
 await h.store.mutate(h.game.id,{},g=>applyPreShow(g,{command:'wait',expectedRevision:g.showMoments.preShow.revision},uuid()));
 state=await currentOutputState(h.env,h.owner,forged);assert.equal(state.snapshot.preShowMedia,undefined);
 await h.store.mutate(h.game.id,{},g=>{g.status='running';});
 assert.equal((await currentOutputState(h.env,h.owner,forged)).snapshot.preShowMedia,undefined);
});

test('an old pre-show marker cannot cross to another snapshot, producer, missing show or owner',async t=>{
 const h=await fixture(t),state=await currentOutputState(h.env,h.owner,h.output);
 assert.equal(state.snapshot.preShowMedia.intentId,h.game.showMoments.preShow.intro.intentId);
 const otherGameId=uuid();
 for(const changed of [
  {...state,snapshot:{...state.snapshot,gameId:otherGameId}},
  {...state,producer:{...state.producer,gameId:otherGameId}},
  {...state,producer:{...state.producer,gameId:otherGameId},snapshot:{...state.snapshot,gameId:otherGameId}}
 ])assert.equal((await currentOutputState(h.env,h.owner,changed)).snapshot.preShowMedia,undefined);
 assert.equal((await currentOutputState(h.env,uuid(),state)).snapshot.preShowMedia,undefined);
});

test('cancellation removes the old pre-show marker while preserving the frozen board and disabling programme output',async t=>{
 const h=await fixture(t),state=await currentOutputState(h.env,h.owner,h.output);
 state.snapshot.drawn=[4,8];state.snapshot.lastNumber=8;
 assert.equal(state.snapshot.preShowMedia.intentId,h.game.showMoments.preShow.intro.intentId);
 await h.store.mutate(h.game.id,{},(game,_family,now)=>{
  game.status='running';game.state.drawn=[4,8];
  forceCancelGame(game,{by:h.owner,reason:'Fictieve annuleringsproef',requestId:uuid(),binding:'fixture'},now);
 });
 const cancelled=await currentOutputState(h.env,h.owner,state),game=await h.read();
 assert.ok(cancelled.cancelledAt);assert.equal(cancelled.cancelledGameId,h.game.id);
 assert.equal(cancelled.snapshot.preShowMedia,undefined);assert.equal(cancelled.snapshot.gameId,h.game.id);
 assert.deepEqual(cancelled.snapshot.drawn,[4,8]);assert.equal(cancelled.snapshot.lastNumber,8);
 assert.equal(cancelled.snapshot.paused,true);assert.equal(cancelled.output,null);assert.equal(cancelled.routing,false);
 assert.deepEqual(cancelled.events,[]);assert.equal(cancelled.voice,null);
 assert.equal(game.status,'finished');assert.deepEqual(game.state.drawn,[4,8]);assert.deepEqual(game.books,h.game.books);
});

test('ordinary intro uses a real revocable OBS bearer for only the bound poll, asset and playback receipts',async t=>{
 const h=await fixture(t);let providerRequests=0;
 const noProvider=async()=>{providerRequests++;throw Error('An isolated intro test cannot contact a provider');};
 t.mock.method(globalThis,'fetch',noProvider);
 await h.storage.DB.prepare('INSERT INTO app_user_roles (user_id,role) VALUES (?,?)').bind(h.owner,'regie').run();
 const manage=body=>handleObsAccess(new Request(origin+'/api/obs/access',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Milo-OBS-Manage':'1'},body:JSON.stringify(body)}),h.env);
 const created=await manage({action:'create',gameId:h.game.id,expectedAccessId:null});assert.equal(created.status,200);
 const {token}=await created.json(),accessId=token.split('.')[0];
 const row=await h.storage.DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(h.owner).first(),output=JSON.parse(row.document);
 output.output.obsAccessId=accessId;
 await h.storage.DB.prepare('UPDATE studio_outputs SET revision = ?,document = ? WHERE owner_id = ?').bind(row.revision+1,JSON.stringify(output),h.owner).run();
 const obs=async(path,body)=>{
  const response=await handleObsRequest(new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json','X-Milo-OBS-Token':token},...(body?{body:JSON.stringify(body)}:{})}),h.env,{providerFetch:noProvider});
  return {status:response.status,data:response.headers.get('content-type')?.includes('json')?await response.json():new Uint8Array(await response.arrayBuffer())};
 };
 const programPath='/api/obs/media/program?game='+h.game.id;
 const body=extra=>({requestId:uuid(),outputId:h.outputId,generation:1,...extra});
 assert.equal((await h.post({action:'queue',cueId:h.cueId,assetId:h.assetId,target:'program'})).status,200);
 const prepared=await h.post({action:'prepare',cueId:h.cueId});assert.equal(prepared.status,200);
 const preparationId=prepared.data.result.preparationId;
 const polled=await obs(programPath,body({action:'program-poll'}));assert.equal(polled.status,200);
 assert.equal(polled.data.preview.cueId,h.cueId);assert.equal(polled.data.preview.asset.id,h.assetId);
 const assetPath='/api/obs/media/assets/'+h.assetId+'?game='+h.game.id+'&outputId='+h.outputId+'&generation=1';
 const asset=await obs(assetPath);assert.equal(asset.status,200);assert.deepEqual(asset.data,video);
 assert.equal((await obs(programPath,body({action:'program-ack',cueId:h.cueId,preparationId,observed:{state:'ready',readyState:2,width:640,height:360,duration:2}}))).status,200);
 const taken=await h.post({action:'take',cueId:h.cueId,preparationId});assert.equal(taken.status,200);
 const playbackId=taken.data.result.playbackId;
 for(const action of ['prepare','take'])assert.equal((await obs(programPath,body({action,cueId:h.cueId,preparationId}))).status,403);
 assert.equal((await obs('/api/obs/media/program?game='+uuid(),body({action:'program-poll'}))).status,403);
 assert.equal((await obs(assetPath.replace(h.game.id,uuid()))).status,403);
 const wrongAsset=assetPath.replace(h.assetId,'e'.repeat(64));assert.equal((await obs(wrongAsset)).status,403);
 for(const state of ['playing','ended']){
  const receipt=await obs(programPath,body({action:'program-ack',cueId:h.cueId,playbackId,observed:{state,currentTime:state==='ended'?2:0,duration:2}}));
  assert.equal(receipt.status,200,JSON.stringify(receipt.data));
  assert.equal((await h.read()).showMoments.preShow.intro.status,state);
 }
 assert.equal((await h.read()).status,'draft');assert.equal((await h.read()).startedAt,undefined);
 const revoked=await manage({action:'revoke',expectedAccessId:accessId});assert.equal(revoked.status,200);
 assert.equal((await obs(programPath,body({action:'program-poll'}))).status,401);
 assert.equal((await obs(assetPath)).status,401);assert.equal(providerRequests,0);
});

test('leaving intro atomically stops existing programme playback and blocks a late playing ACK',async t=>{
 const h=await fixture(t),preparationId=await h.prepare(),taken=await h.post({action:'take',cueId:h.cueId,preparationId}),playbackId=taken.data.result.playbackId;
 await h.program({action:'program-ack',cueId:h.cueId,playbackId,observed:{state:'playing',currentTime:0,duration:2}});
 await h.store.mutate(h.game.id,{},g=>applyPreShow(g,{command:'wait',expectedRevision:g.showMoments.preShow.revision},uuid()));
 const g=await h.read();assert.equal(g.vlampieV5Media.queue[0].requestedStatus,'paused');assert.doesNotThrow(()=>assertPreShowStartReady(g));
 assert.equal((await h.program({action:'program-ack',cueId:h.cueId,playbackId,observed:{state:'playing',currentTime:1,duration:2}})).status,409);
 assert.equal((await h.read()).status,'draft');
});

test('existing authorized V5 fixture can play the separate pre-show intro without weakening its production policy',async t=>{
 const h=await fixture(t,{privateV5:true}),preparationId=await h.prepare();
 const taken=await h.post({action:'take',cueId:h.cueId,preparationId});assert.equal(taken.status,200,JSON.stringify(taken));
 const playbackId=taken.data.result.playbackId;
 assert.equal((await h.program({action:'program-ack',cueId:h.cueId,playbackId,observed:{state:'playing',currentTime:0,duration:2}})).status,200);
 assert.equal((await h.read()).showMoments.preShow.intro.status,'playing');
 assert.throws(()=>assertPreShowStartReady(awaitSync()),{code:'preshow_intro_active'});
 function awaitSync(){return {...h.game,showMoments:{...h.game.showMoments,preShow:{...h.game.showMoments.preShow,intro:{status:'playing'}}}};}
 assert.equal((await h.invoke('',null,{MAIL_ENVIRONMENT:'production'})).status,404);
 assert.equal((await h.read()).status,'draft');
});
