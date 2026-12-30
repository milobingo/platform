import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStorageEnvironment,createPostgresDatabase} from '../server/node-storage.js';
import {Pool} from 'pg';
import {BingoStore} from '../server/bingo-store.js';
import {reserveBall} from '../server/bingo-model.js';
import {makeV5Fixture} from '../scripts/vlampie-v5/staging-fixture.mjs';
import {handleVlampieV5Media} from '../server/vlampie-v5-media.js';
import {programMediaClock,syncProgramMediaClock,settleProgramMedia} from '../server/vlampie-v5-program-media.js';
import {obsFetch} from '../public/obs-access.js';
import {handleObsAccess} from '../server/node-obs-access.js';
import {presenterBinding} from '../server/vlampie-v5-presenter.js';
import {digest} from '../server/player-identity.js';
const origin='https://milo-staging.dgwebservices.nl',png=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0]);
async function fixture(t,{postgres=false}={}){
 let connectionUrl=null;
 const directory=await mkdtemp(join(tmpdir(),'vlampie-v5-program-')),storage=await createStorageEnvironment({SQLITE_PATH:join(directory,'db.sqlite'),OBJECT_STORAGE_PATH:join(directory,'objects')});t.after(async()=>{await storage.close();await rm(directory,{recursive:true,force:true});});
 if(postgres){const source=new URL(process.env.MILO_TEST_DATABASE_URL);assert(['localhost','127.0.0.1','[::1]'].includes(source.hostname)&&/test/i.test(source.pathname));const pool=new Pool({connectionString:source.toString()}),schema='vlampie_media_'+crypto.randomUUID().replaceAll('-','');await pool.query('CREATE SCHEMA '+schema);const client=await pool.connect();try{await client.query('SET search_path TO '+schema);for(const name of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(name=>name.endsWith('.sql')).sort())await client.query((await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8')).replaceAll('public.',schema+'.').replaceAll('SCHEMA public','SCHEMA '+schema));}finally{client.release();}source.searchParams.set('options','-c search_path='+schema);connectionUrl=source.toString();const DB=await createPostgresDatabase(connectionUrl,{allowLoopback:true});storage.DB=DB;t.after(async()=>{await DB.close();await pool.query('DROP SCHEMA '+schema+' CASCADE');await pool.end();});}
 const accounts=['regie','player','player'].map(role=>({id:crypto.randomUUID(),role,email:'media@example.invalid'})),{game}=makeV5Fixture({gameId:crypto.randomUUID(),marker:crypto.randomUUID(),accounts}),owner=accounts[0].id,store=new BingoStore(storage.DB),ids={clientId:crypto.randomUUID(),instanceId:crypto.randomUUID(),generation:1},outputId=crypto.randomUUID();game.status='running';game.state.phase='running';game.state.control={id:ids.clientId,until:Date.now()+900000};await store.create(game);
 const env={...storage,APP_URL:origin,MAIL_ENVIRONMENT:'staging',AUTH_IDENTITY:{user:owner,admin:true},VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,gameId:game.id,ownerId:owner,profile:'duindorp-v22'})};
 const output={generation:1,producer:{id:ids.clientId,instanceId:ids.instanceId,generation:1,gameId:game.id,until:Date.now()+900000},output:{id:outputId,generation:1,seq:1,audioReady:true,until:Date.now()+900000},routing:true,snapshot:{gameId:game.id}};await storage.DB.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,0,?)').bind(owner,JSON.stringify(output)).run();
 const invoke=async(path='',body=null,environment=env,upload=false,mime='image/png')=>{const response=await handleVlampieV5Media(new Request(origin+'/api/vlampie-v5/media'+path+'?game='+game.id,{method:upload?'PUT':body?'POST':'GET',headers:{Origin:origin,'X-Vlampie-V5':'1',...(body?{'Content-Type':upload?mime:'application/json'}:{}),...(upload?{'X-Vlampie-V5-Control':JSON.stringify({...ids,requestId:crypto.randomUUID()})}:{})},...(body?{body:upload?body:JSON.stringify({requestId:crypto.randomUUID(),...body})}:{})}),environment);return {status:response.status,data:response.headers.get('content-type')?.includes('application/json')?await response.json():new Uint8Array(await response.arrayBuffer())};};
 const post=body=>invoke('',{...ids,...body}),program=(body={},environment=env)=>invoke('/program',{action:'program-poll',outputId,generation:1,...body},environment),read=async()=>(await store.game(game.id)).data;
 const asset=(await invoke('/assets',png,env,true)).data.assets[0];await post({action:'queue',cueId:'program-opening',assetId:asset.id,target:'program'});
 const prepare=async()=>{const result=await post({action:'prepare',cueId:'program-opening'});assert.equal(result.status,200,JSON.stringify(result));return result.data.queue[0].preparation.id;};
 const ready=async()=>{const preparationId=await prepare(),audio=(await read()).vlampieV5Media.queue[0].kind==='audio',result=await program({action:'program-ack',cueId:'program-opening',preparationId,observed:audio?{state:'ready',decoded:true,duration:1}:{state:'ready',width:1280,height:720}});assert.equal(result.status,200,JSON.stringify(result));return preparationId;};
 return {env,storage,store,game,owner,ids,outputId,output,asset,invoke,post,program,read,prepare,ready,connectionUrl};
}

test('program prepare/ready/TAKE uses the current output only and blocks every draw until actual end or deliberate stop',async t=>{
 const h=await fixture(t);assert.equal((await h.post({action:'play',cueId:'program-opening'})).status,409);assert.equal((await h.post({action:'take',cueId:'program-opening',preparationId:crypto.randomUUID()})).status,409);const preparationId=await h.prepare();assert.equal((await h.post({action:'take',cueId:'program-opening',preparationId})).status,409);
 assert.equal((await h.program({action:'program-ack',cueId:'program-opening',preparationId,observed:{state:'ready',width:0,height:0}})).status,409);await h.program({action:'program-ack',cueId:'program-opening',preparationId,observed:{state:'ready',width:1280,height:720}});
 const before=(await h.read()).state,taken=await h.post({action:'take',cueId:'program-opening',preparationId});assert.equal(taken.status,200,JSON.stringify(taken));const playbackId=taken.data.queue[0].playbackId;assert.throws(()=>reserveBall(awaitSync(taken.data)),{code:'media_draw_hold'});
 const first=await h.program();assert.equal(first.data.program.playbackId,playbackId);assert.equal(first.data.program.confirmed,false);assert.equal((await h.program({action:'program-ack',cueId:'program-opening',playbackId,observed:{state:'ended',currentTime:0,duration:null}})).status,409);
 const painted=await h.program({action:'program-ack',cueId:'program-opening',playbackId,observed:{state:'playing',currentTime:0,duration:null,painted:true,width:1280,height:720}});assert.equal(painted.status,200,JSON.stringify(painted));assert.equal((await h.program()).data.program.confirmed,true);await h.program({action:'program-ack',cueId:'program-opening',playbackId,observed:{state:'ended',currentTime:1,duration:null}});assert.equal((await h.program()).data.program,null);assert.deepEqual((await h.read()).state,before);
 function awaitSync(view){return {...h.game,vlampieV5Media:{version:1,queue:view.queue}};}
});

test('pause freezes the server clock, disarms schedules and reload does not replay; resume requires an explicit new TAKE',async t=>{
 const h=await fixture(t),preparationId=await h.ready(),clock=(await h.program()).data.clock;await h.post({action:'schedule',cueId:'program-opening',preparationId,atMs:clock.elapsedMs+10000});await h.store.mutate(h.game.id,{},game=>{game.state.paused=true;});let state=await h.read();assert.equal(state.vlampieV5Media.queue[0].schedule.armed,false);assert.equal(state.vlampieV5Media.queue[0].schedule.reason,'pause');assert.equal((await h.program()).data.program,null);await h.store.mutate(h.game.id,{},game=>{game.state.paused=false;});assert.equal((await h.program()).data.program,null);
 const game=structuredClone(state);game.vlampieV5Media.clock={version:1,elapsedMs:1000,lastAt:2000,running:false};assert.equal(programMediaClock(game,9000).elapsedMs,1000);const resumed=structuredClone(game);resumed.state.paused=false;syncProgramMediaClock(game,resumed,9000);assert.equal(programMediaClock(resumed,10000).elapsedMs,2000);
 const take=await h.post({action:'take',cueId:'program-opening',preparationId});assert.equal(take.status,200);await h.store.mutate(h.game.id,{},g=>{g.state.drawHold={id:'independent-call'};});const blocked=await h.program();assert.equal(blocked.data.program.requestedStatus,'paused');assert.equal((await h.post({action:'take',cueId:'program-opening',preparationId})).status,409);assert.equal((await h.read()).state.drawHold.id,'independent-call');
});

test('server clock scheduling starts once, skips missed safe moments and never follows a browser clock',async t=>{
 const h=await fixture(t),preparationId=await h.ready();let game=await h.read(),cue=game.vlampieV5Media.queue[0];game.vlampieV5Media.clock={version:1,elapsedMs:10000,lastAt:1000,running:true};cue.schedule={atMs:10500,armed:true};settleProgramMedia(game,{id:h.outputId,generation:1,voiceActive:false},1600);assert(cue.playbackId);const id=cue.playbackId;settleProgramMedia(game,{id:h.outputId,generation:1,voiceActive:false},1700);assert.equal(cue.playbackId,id);
 game=await h.read();cue=game.vlampieV5Media.queue[0];game.vlampieV5Media.clock={version:1,elapsedMs:10000,lastAt:1000,running:true};cue.schedule={atMs:10500,armed:true};settleProgramMedia(game,{id:h.outputId,generation:1,voiceActive:false},5000);assert.equal(cue.schedule.armed,false);assert.equal(cue.schedule.reason,'missed-safe-moment');assert.equal(cue.playbackId,null);
 assert.equal((await h.post({action:'schedule',cueId:'program-opening',preparationId,atMs:-1})).status,400);
});

test('output lease replacement prevents stale readiness even between authorization and SQL commit',async t=>{
 const h=await fixture(t),preparationId=await h.prepare(),before=(await h.read()).vlampieV5Media.queue[0].preparation.status,original=h.storage.DB.batch.bind(h.storage.DB);let once=true;
 h.storage.DB.batch=async statements=>{if(once&&statements.some(statement=>statement.sql.startsWith('UPDATE studio_outputs SET revision = revision'))){once=false;h.output.output.id=crypto.randomUUID();await h.storage.DB.prepare('UPDATE studio_outputs SET revision=revision+1,document=? WHERE owner_id=?').bind(JSON.stringify(h.output),h.owner).run();}return original(statements);};
 const stale=await h.program({action:'program-ack',cueId:'program-opening',preparationId,observed:{state:'ready',width:1280,height:720}});assert.equal(stale.status,409,JSON.stringify(stale));assert.equal((await h.read()).vlampieV5Media.queue[0].preparation.status,before);h.storage.DB.batch=original;
 assert.equal((await h.program()).status,409);assert.equal((await h.post({action:'take',cueId:'program-opening',preparationId})).status,409);
});

test('limited existing OBS authority can only poll/ACK and fetch its prepared asset, never producer controls or another asset',async t=>{
 const h=await fixture(t);await h.ready();const access={id:crypto.randomUUID(),ownerId:h.owner,gameId:h.game.id,expiresAt:Date.now()+60000};h.output.output.obsAccessId=access.id;await h.storage.DB.prepare('UPDATE studio_outputs SET revision=revision+1,document=? WHERE owner_id=?').bind(JSON.stringify(h.output),h.owner).run();const environment={...h.env,AUTH_IDENTITY:{user:h.owner,admin:false},OBS_ACCESS:access};
 assert.equal((await h.program({},environment)).status,200);const url='/assets/'+h.asset.id+'&outputId='+h.outputId+'&generation=1';const assetResponse=await handleVlampieV5Media(new Request(origin+'/api/vlampie-v5/media/assets/'+h.asset.id+'?game='+h.game.id+'&outputId='+h.outputId+'&generation=1',{headers:{Origin:origin}}),environment);assert.equal(assetResponse.status,200);assert.deepEqual(new Uint8Array(await assetResponse.arrayBuffer()),png);assert(url.includes(h.asset.id));
 assert.equal((await h.invoke('',{...h.ids,action:'take',cueId:'program-opening'},environment)).status,403);assert.equal((await h.program({action:'prepare'},environment)).status,400);assert.equal((await h.program({}, {...environment,OBS_ACCESS:{...access,gameId:crypto.randomUUID()}})).status,404);assert.equal((await h.program({}, {...h.env,MAIL_ENVIRONMENT:'production'})).status,404);
});


test('stable output polls are read-only for empty, ready and playing queues',async t=>{
 const h=await fixture(t);let before=(await h.store.game(h.game.id)).document;for(let i=0;i<4;i++)assert.equal((await h.program()).status,200);assert.equal((await h.store.game(h.game.id)).document,before);
 const preparationId=await h.ready();before=(await h.store.game(h.game.id)).document;for(let i=0;i<4;i++)await h.program();assert.equal((await h.store.game(h.game.id)).document,before);
 const taken=await h.post({action:'take',cueId:'program-opening',preparationId}),playbackId=taken.data.queue[0].playbackId;await h.program({action:'program-ack',cueId:'program-opening',playbackId,observed:{state:'playing',currentTime:0,duration:null,painted:true,width:1280,height:720}});before=(await h.store.game(h.game.id)).document;for(let i=0;i<4;i++)await h.program();assert.equal((await h.store.game(h.game.id)).document,before);
 await h.store.mutate(h.game.id,{},game=>{game.vlampieV5Media.queue=[];game.vlampieV5Media.programme={};});before=(await h.store.game(h.game.id)).document;for(let i=0;i<4;i++)await h.program();assert.equal((await h.store.game(h.game.id)).document,before);
});

test('OBS transport scopes its bearer to programme poll/ACK and SHA asset paths; the real private fixture cannot issue an OBS link',async t=>{
 const token='a'.repeat(43)+'.'+'b'.repeat(43),location={origin,pathname:'/uitzending',hash:'#obs='+token},calls=[];
 const fetcher=async(path,init)=>{calls.push({path,init});return new Response('{}');};
 for(const path of ['/api/vlampie-v5/media/program?game=bound','/api/vlampie-v5/media/assets/'+'c'.repeat(64)+'?game=bound&outputId=out&generation=1'])await obsFetch(path,{}, {location,fetcher});
 assert.deepEqual(calls.map(c=>c.path),['/api/obs/media/program?game=bound','/api/obs/media/assets/'+'c'.repeat(64)+'?game=bound&outputId=out&generation=1']);for(const call of calls){assert.equal(call.init.headers.get('X-Milo-OBS-Token'),token);assert.equal(call.init.credentials,'omit');assert.equal(call.init.redirect,'error');}
 calls.length=0;for(const path of ['/api/vlampie-v5/media','/api/vlampie-v5/media/assets','/api/vlampie-v5/media/assets/not-a-sha','/api/vlampie-v5/media/program/prepare','https://foreign.invalid/api/vlampie-v5/media/program'])await obsFetch(path,{headers:{'X-Milo-OBS-Token':token}},{location,fetcher});for(const call of calls)assert.equal(call.init.headers.get('X-Milo-OBS-Token'),null);
 const h=await fixture(t);await h.storage.DB.prepare('INSERT INTO app_user_roles(user_id,role) VALUES(?,?)').bind(h.owner,'regie').run();const response=await handleObsAccess(new Request(origin+'/api/obs/access',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Milo-OBS-Manage':'1'},body:JSON.stringify({action:'create',gameId:h.game.id,expectedAccessId:null})}),h.env);assert.equal(response.status,403);assert.equal((await response.json()).error.code,'vlampie_v5_private');
});

test('one prepared programme slot invalidates old readiness and schedules and cannot replace an active programme',async t=>{
 const h=await fixture(t),first=await h.ready(),clock=(await h.program()).data.clock;await h.post({action:'schedule',cueId:'program-opening',preparationId:first,atMs:clock.elapsedMs+20000});await h.post({action:'queue',cueId:'second',assetId:h.asset.id,target:'program'});const second=await h.post({action:'prepare',cueId:'second'}),id=second.data.queue.find(cue=>cue.cueId==='second').preparation.id,old=second.data.queue.find(cue=>cue.cueId==='program-opening');assert.equal(old.preparation.status,'stale');assert.equal(old.schedule.armed,false);assert.equal(old.schedule.reason,'replaced-by-preview');assert.equal((await h.post({action:'take',cueId:'program-opening',preparationId:first})).status,409);assert.equal((await h.program()).data.program,null);
 await h.program({action:'program-ack',cueId:'second',preparationId:id,observed:{state:'ready',width:1280,height:720}});assert.equal((await h.post({action:'take',cueId:'second',preparationId:id})).status,200);assert.equal((await h.post({action:'prepare',cueId:'program-opening'})).status,409);
});

async function approveCue(h,{automatic=false}={}){
 const wav=new Uint8Array(44);wav.set(new TextEncoder().encode('RIFF'),0);wav.set(new TextEncoder().encode('WAVEfmt '),8);const uploaded=await h.invoke('/assets',wav,h.env,true,'audio/wav');assert.equal(uploaded.status,201);const audio=uploaded.data.assets.find(asset=>asset.kind==='audio');
 await h.store.mutate(h.game.id,{},async game=>{const scene=game.plan.blocks[0];game.state.blockIndex=0;const draft={sceneId:scene.id,revision:1,text:scene.text||'Een warme groet.',voice:'vlampie-v22',speed:1.1,emotion:'warm',assetId:audio.id,sourceKey:JSON.stringify([scene.id,scene.text||'',scene.speakerId||'vlampie',scene.studio3d||null])};draft.approval={binding:await digest(presenterBinding(draft))};game.v5Presenter={version:1,mode:automatic?'auto':'manual',revision:1,drafts:[draft],events:[]};const cue=game.vlampieV5Media.queue[0];Object.assign(cue,{kind:'audio',assetId:audio.id,presenterBinding:draft.approval.binding,presenterSceneId:scene.id,presenterDraftRevision:1,playbackRate:1.1});if(automatic)cue.autoIntent={version:1,armed:true,sceneId:scene.id,epoch:game.state.epoch,...h.ids,eventId:'canonical-scene',stage:'queued'};});
}
test('approved presenter media is revalidated at preparation, TAKE, schedule, ACK and automatic poll; edited text disarms without replay',async t=>{
 const h=await fixture(t);await approveCue(h);const preparationId=await h.ready();assert.equal((await h.program()).data.preview.playbackRate,1.1);assert.equal((await h.program()).data.preview.presenter.characterId,'vlampie');const clock=(await h.program()).data.clock;await h.post({action:'schedule',cueId:'program-opening',preparationId,atMs:clock.elapsedMs+10000});await h.store.mutate(h.game.id,{},game=>{game.v5Presenter.drafts[0].text='Gewijzigde tekst';});assert.equal((await h.post({action:'take',cueId:'program-opening',preparationId})).status,409);assert.equal((await h.post({action:'prepare',cueId:'program-opening'})).status,409);assert.equal((await h.program({action:'program-ack',cueId:'program-opening',preparationId,observed:{state:'ready',decoded:true,duration:1}})).status,409);
 assert.equal((await h.program()).status,200);const cue=(await h.read()).vlampieV5Media.queue[0];assert.equal(cue.schedule.armed,false);assert.equal(cue.schedule.reason,'approval-changed');assert.equal(cue.preparation.status,'stale');assert.equal(cue.playbackId,null);
});
test('automatic approved presenter cue prepares then waits for actual readiness and takes once; a hold disarms a later intent',async t=>{
 const h=await fixture(t);await approveCue(h,{automatic:true});const first=await h.program();assert.equal(first.data.preview.preparationStatus,'requested');assert.equal(first.data.program,null);const preparationId=first.data.preview.preparationId;await h.program();assert.equal((await h.read()).vlampieV5Media.queue[0].preparation.id,preparationId);
 await h.program({action:'program-ack',cueId:'program-opening',preparationId,observed:{state:'ready',decoded:true,duration:1}});const taken=await h.program(),playbackId=taken.data.program.playbackId;assert(playbackId);assert.equal((await h.read()).vlampieV5Media.queue[0].autoIntent.armed,false);assert.equal((await h.program()).data.program.playbackId,playbackId);
 await h.store.mutate(h.game.id,{},game=>{game.state.paused=true;});assert.equal((await h.program()).data.program.requestedStatus,'paused');await h.store.mutate(h.game.id,{},game=>{game.state.paused=false;});assert.equal((await h.program()).data.program.requestedStatus,'paused');assert.equal((await h.read()).vlampieV5Media.queue[0].playbackId,playbackId);
});

test('PostgreSQL programme ACK uses the actual output/game CAS and keeps stable polls read-only',{skip:!process.env.MILO_TEST_DATABASE_URL},async t=>{
 const h=await fixture(t,{postgres:true}),preparationId=await h.prepare();assert.equal((await h.program({action:'program-ack',cueId:'program-opening',preparationId,observed:{state:'ready',width:1280,height:720}})).status,200);const before=(await h.store.game(h.game.id)).document;await h.program();await h.program();assert.equal((await h.store.game(h.game.id)).document,before);
 // Commit the competing output replacement before transaction admission.
 // Writing inside batch() would share/roll back with the new transaction and
 // would no longer represent an independently committed output replacement.
 const original=h.storage.DB.withGameOutputGuard.bind(h.storage.DB);let once=true;h.storage.DB.withGameOutputGuard=async(id,operation,options)=>{assert.equal(options.lockedState,true);if(once){once=false;h.output.output.id=crypto.randomUUID();await h.storage.DB.prepare('UPDATE studio_outputs SET revision=revision+1,document=? WHERE owner_id=?').bind(JSON.stringify(h.output),h.owner).run();}return original(id,operation,options);};assert.equal((await h.program({action:'program-ack',cueId:'program-opening',preparationId,observed:{state:'ready',width:1280,height:720}})).status,409);assert.equal(once,false);assert.equal((await h.store.game(h.game.id)).document,before);
});


test('PostgreSQL media upload, queue, prepare, TAKE and real output ACK admit once after a concurrent output heartbeat',{
 skip:!process.env.MILO_TEST_DATABASE_URL,timeout:15000,
},async t=>{
 const h=await fixture(t,{postgres:true}),pool=new Pool({connectionString:h.connectionUrl});
 t.after(()=>pool.end());
 const db=h.storage.DB,original=db.withGameOutputGuard.bind(db);let admissions=0;
 db.withGameOutputGuard=async(id,operation,options)=>{
  assert.equal(id,h.game.id);assert.deepEqual(options,{lockedState:true});admissions++;
  const client=await pool.connect();await client.query('BEGIN');
  await client.query('UPDATE studio_outputs SET revision=revision+1 WHERE owner_id=$1',[h.owner]);
  const pending=original(id,operation,options).then(value=>({value}),error=>({error}));
  try{
   let waiting=false;
   for(let n=0;n<200;n++){
    const result=await pool.query("SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query='SELECT owner_id FROM studio_outputs WHERE owner_id = $1 FOR UPDATE' AND $1 = ANY(pg_blocking_pids(pid))",[client.processID]);
    if(result.rows.length){waiting=true;break;}
    await new Promise(resolve=>setTimeout(resolve,5));
   }
   assert(waiting,'the actual media mutation waits for the real output row');
  }finally{await client.query('COMMIT');client.release();}
  const result=await pending;if(result.error)throw result.error;return result.value;
 };
 t.after(()=>{db.withGameOutputGuard=original;});
 const before=(await h.store.game(h.game.id)).data;
 const ok=async operation=>{const previous=admissions,result=await operation();assert.equal(result.status,200,JSON.stringify(result));assert.equal(admissions,previous+1,'no stale-snapshot retry');return result;};
 const uploaded=await h.invoke('/assets',png,h.env,true);assert.equal(uploaded.status,201);assert.equal(admissions,1);
 await ok(()=>h.post({action:'queue',cueId:'program-concurrent',assetId:h.asset.id,target:'program'}));
 const prepared=await ok(()=>h.post({action:'prepare',cueId:'program-concurrent'})),preparationId=prepared.data.result.preparationId;
 await ok(()=>h.program({action:'program-ack',cueId:'program-concurrent',preparationId,observed:{state:'ready',width:1280,height:720}}));
 const taken=await ok(()=>h.post({action:'take',cueId:'program-concurrent',preparationId})),playbackId=taken.data.result.playbackId;
 await ok(()=>h.program({action:'program-ack',cueId:'program-concurrent',playbackId,observed:{state:'playing',currentTime:0,duration:1,painted:true,width:1280,height:720}}));
 await ok(()=>h.program({action:'program-ack',cueId:'program-concurrent',playbackId,observed:{state:'ended',currentTime:1,duration:1}}));
 const after=await h.read();assert.deepEqual(after.books,before.books);assert.deepEqual(after.state,before.state);assert.deepEqual(after.orders,before.orders);
 assert.equal(after.vlampieV5Media.queue.find(c=>c.cueId==='program-concurrent').status,'ended');
 const document=(await h.store.game(h.game.id)).document;await h.program();await h.program();assert.equal((await h.store.game(h.game.id)).document,document);
 assert.equal(admissions,7,'stable polls never acquire the write guard');
});
