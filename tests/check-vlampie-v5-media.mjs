import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStorageEnvironment} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame,playerGame} from '../server/bingo-model.js';
import {handleVlampieV5Media,validVlampieMedia} from '../server/vlampie-v5-media.js';
import {holdVlampieV5Media} from '../server/vlampie-v5-media-state.js';
const origin='https://milo-staging.dgwebservices.nl';
const png=()=>new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0]);
async function fixture(t){
 const directory=await mkdtemp(join(tmpdir(),'vlampie-v5-media-')),storage=await createStorageEnvironment({SQLITE_PATH:join(directory,'db.sqlite'),OBJECT_STORAGE_PATH:join(directory,'objects')});
 const owner=crypto.randomUUID(),ids={clientId:crypto.randomUUID(),instanceId:crypto.randomUUID(),generation:1},game=makeGame({brandId:'vlampie',title:'Private V5 media fixture',date:'2027-12-31T17:00',timeZone:'Europe/Amsterdam'},owner,origin),store=new BingoStore(storage.DB);game.status='running';game.state.control={id:ids.clientId,until:Date.now()+60000};await store.create(game);
 const env={...storage,APP_URL:origin,MAIL_ENVIRONMENT:'staging',AUTH_IDENTITY:{user:owner,admin:true},VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,gameId:game.id,ownerId:owner,profile:'duindorp-v22'})};
 await storage.DB.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,0,?)').bind(owner,JSON.stringify({producer:{...ids,id:ids.clientId,gameId:game.id,until:Date.now()+60000}})).run();
 t.after(async()=>{await storage.close();await rm(directory,{recursive:true,force:true});});
 const request=async({path='',method='GET',body,headers={},environment=env,raw=false}={})=>{const r=await handleVlampieV5Media(new Request(origin+'/api/vlampie-v5/media'+path+'?game='+game.id,{method,headers:{Origin:origin,'X-Vlampie-V5':'1',...(body&&!raw?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:raw?body:JSON.stringify({...ids,requestId:crypto.randomUUID(),...body})}:{})}),environment);return {status:r.status,data:r.headers.get('content-type')?.includes('application/json')?await r.json():new Uint8Array(await r.arrayBuffer()),headers:r.headers};};
 const upload=(patch={})=>request({path:'/assets',method:'PUT',body:png(),raw:true,headers:{'Content-Type':'image/png','X-Vlampie-V5-Control':JSON.stringify({...ids,requestId:crypto.randomUUID()}),'X-Vlampie-Media-Name':encodeURIComponent('Studio plaatje'),...patch}});
 const post=body=>request({method:'POST',body});
 return {env,owner,ids,game,store,storage,request,upload,post};
}
test('private immutable upload reuses hash, never publishes asset, serves authenticated range',async t=>{
 const h=await fixture(t),first=await h.upload();assert.equal(first.status,201,JSON.stringify(first.data));assert.equal(first.data.assets.length,1);const asset=first.data.assets[0];assert.match(asset.id,/^[a-f0-9]{64}$/);assert.equal(asset.kind,'image');assert.equal(asset.name,'Studio plaatje');assert.equal(first.data.broadcast,false);const objectKey=`vlampie-v5/media/${encodeURIComponent(h.owner)}/${h.game.id}/${asset.id}`,etag=(await h.storage.SETTINGS.head(objectKey)).etag;const second=await h.upload();assert.equal(second.status,201);assert.equal(second.data.assets.length,1);assert.equal((await h.storage.SETTINGS.head(objectKey)).etag,etag,'same hash must never overwrite the private object');
 const loaded=await h.request({path:'/assets/'+asset.id});assert.equal(loaded.status,200);assert.deepEqual(loaded.data,png());assert.match(loaded.headers.get('cache-control'),/private/);assert.equal(loaded.headers.get('x-content-type-options'),'nosniff');
 const range=await h.request({path:'/assets/'+asset.id,headers:{Range:'bytes=0-7'}});assert.equal(range.status,206);assert.deepEqual(range.data,png().slice(0,8));assert.equal(range.headers.get('content-range'),'bytes 0-7/16');assert.equal((await h.request({path:'/assets/'+asset.id,headers:{Range:'bytes=999-1000'}})).status,416);
 const other=await h.request({path:'/assets/'+asset.id,environment:{...h.env,AUTH_IDENTITY:{user:crypto.randomUUID(),admin:true}}});assert.equal(other.status,404);
 const player=await h.request({path:'/assets/'+asset.id,environment:{...h.env,AUTH_IDENTITY:{user:'family',admin:false}}});assert.equal(player.status,403);
 assert.equal(Object.hasOwn(playerGame((await h.store.game(h.game.id)).data,'family'),'vlampieV5Media'),false);
 const altered=png();altered[15]=1;await h.storage.SETTINGS.put(objectKey,altered,{httpMetadata:{contentType:asset.mime}});const corrupted=await h.request({path:'/assets/'+asset.id});assert.equal(corrupted.status,503);assert.equal(corrupted.data.error.code,'media_integrity');
});
test('only magic-checked media types and bounded files are accepted; no HTML/SVG/remote URL',async t=>{
 const h=await fixture(t);assert.equal((await h.upload({'Content-Type':'image/svg+xml'})).status,400);assert.equal((await h.upload({'Content-Type':'audio/wav'})).status,400);assert.equal((await h.upload({'Content-Length':String(6*1024*1024)})).status,413);
 const data=new TextEncoder().encode('<html>not an image</html>');assert.equal((await h.request({path:'/assets',method:'PUT',raw:true,body:data,headers:{'Content-Type':'image/png','X-Vlampie-V5-Control':JSON.stringify({...h.ids,requestId:crypto.randomUUID()})}})).status,400);
 assert.equal((await h.post({action:'queue',cueId:'bad',assetId:'https://remote.example/video.mp4',url:'https://remote.example'})).status,400);
 assert.equal(validVlampieMedia(new Uint8Array(44),'audio/wav'),false);
});
test('queue and double clicks are durable and content-bound; local play awaits a real media event ACK',async t=>{
 const h=await fixture(t),asset=(await h.upload()).data.assets[0],id=crypto.randomUUID(),body={action:'queue',cueId:'opening-video',assetId:asset.id,requestId:id};
 const [a,b]=await Promise.all([h.post(body),h.post(body)]);assert.equal(a.status,200,JSON.stringify(a.data));assert.equal(b.status,200);assert.equal(a.data.result.id,b.data.result.id);assert.equal((await h.request()).data.queue.length,1);
 assert.equal((await h.post({...body,assetId:'f'.repeat(64)})).status,409);
 const requested=await h.post({action:'play',cueId:body.cueId});assert.equal(requested.status,200);let c=requested.data.queue[0];assert.equal(c.status,'queued');assert.equal(c.requestedStatus,'playing');assert.equal(c.confirmed,false);assert.equal(c.observed,null);
 const ack=await h.post({action:'ack',cueId:body.cueId,playbackId:c.playbackId,observed:{state:'playing',currentTime:0,duration:1}});assert.equal(ack.status,200,JSON.stringify(ack.data));assert.equal(ack.data.queue[0].status,'playing');assert.equal(ack.data.queue[0].observed.source,'browser-media-event');assert.equal(ack.data.broadcast,false);
 const end=await h.post({action:'ack',cueId:body.cueId,playbackId:c.playbackId,observed:{state:'ended',currentTime:1,duration:1}});assert.equal(end.data.queue[0].status,'ended');assert.equal((await h.post({action:'play',cueId:body.cueId})).status,409);
 assert.equal((await h.request()).data.queue[0].status,'ended');
});
test('pause, independent hold, takeover and reload never authorize automatic replay',async t=>{
 const h=await fixture(t),asset=(await h.upload()).data.assets[0];await h.post({action:'queue',cueId:'song',assetId:asset.id});const playing=await h.post({action:'play',cueId:'song'}),playbackId=playing.data.queue[0].playbackId;await h.post({action:'ack',cueId:'song',playbackId,observed:{state:'playing',currentTime:1,duration:10}});
 await h.store.mutate(h.game.id,{},(g,_f,now)=>{g.state.paused=true;holdVlampieV5Media(g,'manual-pause',now);});let c=(await h.request()).data.queue[0];assert.equal(c.status,'paused');assert.equal(c.confirmed,false);assert.equal(c.requestedStatus,'paused');assert.equal(c.needsStop,true);
 assert.equal((await h.post({action:'play',cueId:'song'})).status,409);assert.equal((await h.post({action:'ack',cueId:'song',playbackId,observed:{state:'playing',currentTime:2,duration:10}})).status,409);
 await h.store.mutate(h.game.id,{},g=>{g.state.paused=false;g.state.drawHold={id:'call'};});assert.equal((await h.post({action:'play',cueId:'song'})).status,409);await h.store.mutate(h.game.id,{},g=>{g.state.drawHold=null;g.state.control={id:crypto.randomUUID(),until:Date.now()+10000};});
 assert.equal((await h.post({action:'play',cueId:'song'})).status,409);assert.equal((await h.request()).data.queue[0].status,'paused');
});
test('foreign, missing, expired and second-instance controls cannot mutate or replay a media request',async t=>{
 const h=await fixture(t),asset=(await h.upload()).data.assets[0],requestId=crypto.randomUUID(),body={action:'queue',cueId:'once',assetId:asset.id,requestId};await h.post(body);const before=(await h.store.game(h.game.id)).document;
 assert.equal((await h.request({method:'POST',body:{...body,instanceId:crypto.randomUUID()}})).status,409);assert.equal((await h.request({method:'POST',body:{...body,generation:2}})).status,409);assert.equal((await h.request({method:'POST',body,headers:{Origin:'https://foreign.example'}})).status,403);
 await h.storage.DB.prepare('UPDATE studio_outputs SET document = ? WHERE owner_id = ?').bind(JSON.stringify({producer:{id:h.ids.clientId,instanceId:h.ids.instanceId,generation:1,gameId:h.game.id,until:Date.now()-1}}),h.owner).run();assert.equal((await h.post(body)).status,409);assert.equal((await h.store.game(h.game.id)).document,before);
});
test('production and disabled gates reject even valid owner and stored asset; bad ACK cannot fake completion',async t=>{
 const h=await fixture(t);assert.equal((await h.request({environment:{...h.env,MAIL_ENVIRONMENT:'production'}})).status,404);assert.equal((await h.request({environment:{...h.env,VLAMPIE_V5_REHEARSAL:''}})).status,404);
 const asset=(await h.upload()).data.assets[0];await h.post({action:'queue',cueId:'image',assetId:asset.id});const p=await h.post({action:'play',cueId:'image'}),playbackId=p.data.queue[0].playbackId;
 assert.equal((await h.post({action:'ack',cueId:'image',playbackId,observed:{state:'ended',currentTime:0,duration:0}})).status,409);assert.equal((await h.post({action:'ack',cueId:'image',playbackId:crypto.randomUUID(),observed:{state:'playing',currentTime:0,duration:0}})).status,409);assert.equal((await h.request()).data.queue[0].status,'queued');
 const skipped=await h.post({action:'skip',cueId:'image'});assert.equal(skipped.data.queue[0].status,'skipped');assert.equal(skipped.data.queue[0].confirmed,false);assert.equal((await h.post({action:'ack',cueId:'image',playbackId,observed:{state:'playing',currentTime:0,duration:0}})).status,409);
});
test('decoder failure needs a durable explicit operator stop; confirmed ended cues remain unchanged',async t=>{
 const h=await fixture(t),asset=(await h.upload()).data.assets[0];await h.post({action:'queue',cueId:'failed-video',assetId:asset.id});const playbackId=(await h.post({action:'play',cueId:'failed-video'})).data.queue[0].playbackId;
 const failed=await h.post({action:'ack',cueId:'failed-video',playbackId,observed:{state:'failed',currentTime:0,duration:10}});assert.equal(failed.data.queue[0].status,'aborted');assert(!failed.data.queue[0].operatorStop);
 const requestId=crypto.randomUUID(),stopped=await h.post({action:'abort',cueId:'failed-video',requestId});assert.deepEqual(stopped.data.queue[0].operatorStop,{action:'abort',at:stopped.data.queue[0].operatorStop.at,requestId});
 const replay=await h.post({action:'abort',cueId:'failed-video',requestId});assert.deepEqual(replay.data.queue[0].operatorStop,stopped.data.queue[0].operatorStop);
 await h.post({action:'queue',cueId:'completed-video',assetId:asset.id});const completedId=(await h.post({action:'play',cueId:'completed-video'})).data.queue[1].playbackId;
 await h.post({action:'ack',cueId:'completed-video',playbackId:completedId,observed:{state:'playing',currentTime:0,duration:1}});const ended=(await h.post({action:'ack',cueId:'completed-video',playbackId:completedId,observed:{state:'ended',currentTime:1,duration:1}})).data.queue[1];
 assert.deepEqual((await h.post({action:'abort',cueId:'completed-video'})).data.queue[1],ended);
});
