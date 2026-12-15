import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStorageEnvironment} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame,normalizeBingoPlan} from '../server/bingo-model.js';
import {normalizePlan,planIssues,normalizeV5RundownMedia} from '../server/plan-model.js';
import {handleBingo} from '../server/bingo.js';
import {handleVlampieV5Media} from '../server/vlampie-v5-media.js';

const origin='https://milo-staging.dgwebservices.nl',hash='a'.repeat(64);
const block=assetId=>({id:'media-'+crypto.randomUUID(),type:'story',title:'Filmpje bij de opening',text:'',hold:0,v5Media:{version:1,assetId,target:'program',advance:'manual'}});
const png=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0]);
async function fixture(t){
 const directory=await mkdtemp(join(tmpdir(),'vlampie-v5-rundown-')),storage=await createStorageEnvironment({SQLITE_PATH:join(directory,'db.sqlite'),OBJECT_STORAGE_PATH:join(directory,'objects')});
 t.after(async()=>{await storage.close();await rm(directory,{recursive:true,force:true});});
 const owner=crypto.randomUUID(),regieId=crypto.randomUUID(),instanceId=crypto.randomUUID(),store=new BingoStore(storage.DB),game=makeGame({brandId:'vlampie',date:'2027-12-05T19:00Z'},owner,origin);
 game.plan.leadId='vlampie';game.settings.minigames=['plingo','wheel','race','stack','case','pusher','midnight'];game.testOnly=true;game.rehearsalAccounts=[];game.technicalFixture={tag:'vlampie-v5-rehearsal-v1',hidden:true,gameId:game.id,ownerId:owner,marker:crypto.randomUUID()};game.vlampieV5={version:1,profile:'duindorp-v22',rehearsal:true,gameId:game.id,ownerId:owner};game.state.control={id:regieId,until:Date.now()+60000};await store.create(game);
 const env={...storage,APP_URL:origin,MAIL_ENVIRONMENT:'staging',AUTH_IDENTITY:{user:owner,admin:true},VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:owner,gameId:game.id,profile:'duindorp-v22'})};
 await storage.DB.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,0,?)').bind(owner,JSON.stringify({producer:{id:regieId,instanceId,generation:1,gameId:game.id,until:Date.now()+60000}})).run();
 const upload=async()=>{const r=await handleVlampieV5Media(new Request(origin+'/api/vlampie-v5/media/assets?game='+game.id,{method:'PUT',headers:{Origin:origin,'X-Vlampie-V5':'1','Content-Type':'image/png','X-Vlampie-V5-Control':JSON.stringify({clientId:regieId,instanceId,generation:1,requestId:crypto.randomUUID()})},body:png}),env);assert.equal(r.status,201);return (await r.json()).assets[0];};
 const save=async(plan,environment=env)=>{const response=await handleBingo(new Request(origin+'/api/bingo/games/'+game.id,{method:'PUT',headers:{Origin:origin,'X-Vlampie-Bingo':'1','Content-Type':'application/json'},body:JSON.stringify({regieId,requestId:crypto.randomUUID(),plan})}),environment);return {status:response.status,data:await response.json()};};
 return {storage,store,game,env,owner,upload,save};
}

test('only the scoped Vlampie story accepts the exact manual programme media descriptor and emits no speech',async t=>{
 const h=await fixture(t),plan=structuredClone(h.game.plan);plan.blocks.splice(1,0,block(hash));
 const normalized=normalizePlan(plan,{studioProfile:'duindorp-v22'}),media=normalized.blocks[1];assert.equal(media.text,'');assert.equal(media.hold,0);assert.deepEqual(media.v5Media,{version:1,assetId:hash,target:'program',advance:'manual'});assert.deepEqual(planIssues(normalized),[]);
 assert.throws(()=>normalizePlan(plan));
 for(const change of [p=>{p.leadId='milo';},p=>{p.blocks[1].type='welcome';},p=>{p.blocks[1].text='Een onverwachte tweede stem.';}]){const value=structuredClone(plan);change(value);assert.throws(()=>normalizePlan(value,{studioProfile:'duindorp-v22'}));}
 const empty=structuredClone(plan);delete empty.blocks[1].v5Media;assert(planIssues(normalizePlan(empty)).some(issue=>/presentatietekst/.test(issue)));
 for(const value of [{version:1,assetId:hash,target:'preview',advance:'manual'},{version:1,assetId:hash,target:'program',advance:'auto'},{version:1,assetId:'https://remote.invalid/v.mp4',target:'program',advance:'manual'},{version:1,assetId:hash,target:'program',advance:'manual',url:'https://remote.invalid/v.mp4'}])assert.throws(()=>normalizeV5RundownMedia(value));
});

test('draft PUT persists the existing private asset only, deduplicates object checks and does not queue or play',async t=>{
 const h=await fixture(t),asset=await h.upload(),plan=structuredClone(h.game.plan);plan.blocks.splice(1,0,block(asset.id),block(asset.id));
 let reads=0;const head=h.env.SETTINGS.head.bind(h.env.SETTINGS);h.env.SETTINGS.head=async key=>{reads++;assert.equal(key,`vlampie-v5/media/${encodeURIComponent(h.owner)}/${h.game.id}/${asset.id}`);return head(key);};
 const saved=await h.save(plan);assert.equal(saved.status,200,JSON.stringify(saved.data));assert.equal(reads,1);const game=(await h.store.game(h.game.id)).data;
 assert.deepEqual(game.plan.blocks[1].v5Media,plan.blocks[1].v5Media);assert.equal(normalizeBingoPlan(game.plan,game).blocks[1].text,'');assert.deepEqual(game.vlampieV5Media.queue,[]);assert.equal(game.status,'draft');
});

test('unknown, foreign or missing private assets reject draft save without losing the previous plan',async t=>{
 const h=await fixture(t),plan=structuredClone(h.game.plan);plan.blocks.splice(1,0,block(hash));let before=(await h.store.game(h.game.id)).document;
 let saved=await h.save(plan);assert.equal(saved.status,400);assert.equal(saved.data.error.code,'rundown_media_asset');assert.equal((await h.store.game(h.game.id)).document,before);
 const asset=await h.upload();plan.blocks[1].v5Media.assetId=asset.id;before=(await h.store.game(h.game.id)).document;
 h.env.SETTINGS.head=async()=>null;saved=await h.save(plan);assert.equal(saved.status,409);assert.equal((await h.store.game(h.game.id)).document,before);
});

test('ordinary Milo and Vlampie reject media metadata and protected fixture mutations fail closed when disabled or copied',async t=>{
 const h=await fixture(t),asset=await h.upload(),plan=structuredClone(h.game.plan);plan.blocks.splice(1,0,block(asset.id));
 for(const environment of [{...h.env,VLAMPIE_V5_REHEARSAL:''},{...h.env,MAIL_ENVIRONMENT:'production'}])assert.equal((await h.save(plan,environment)).status,404);
 for(const brandId of ['milo','vlampie']){const ordinary=makeGame({brandId,date:'2027-12-05T19:00Z'},h.owner,origin).plan;ordinary.blocks.splice(1,0,block(asset.id));assert.throws(()=>normalizeBingoPlan(ordinary));}
 await h.store.mutate(h.game.id,{},game=>{game.vlampieV5.gameId=crypto.randomUUID();});const before=(await h.store.game(h.game.id)).document;assert.equal((await h.save(plan)).status,404);assert.equal((await h.store.game(h.game.id)).document,before);
});
