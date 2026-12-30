// Real storage/authz handlers; synthetic provider and media, never a playback proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {hostname} from 'node:os';
import {spawnSync} from 'node:child_process';
import {buildStagingV5Tools} from '../scripts/vlampie-v5/build-staging-tools.mjs';
import {join} from 'node:path';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeV5Fixture,makeV5BroadcastFixture} from '../scripts/vlampie-v5/staging-fixture.mjs';
import {vlampieV5Configuration,isVlampieV5BroadcastShow} from '../server/vlampie-v5-policy.js';
import {assertVlampieV5ExternalRequest} from '../server/vlampie-v5.js';
import {handleProgramBroadcast,handleProgramHls,PROGRAM_TRACK_NAMES,programHlsCapability,validateBroadcastConfiguration} from '../server/program-broadcast.js';
import {handleObsAccess,verifyObsAccess,handleObsRequest} from '../server/node-obs-access.js';
import {privateRehearsalLivekitConfiguration,livekitConfigured} from '../server/livekit.js';
import {makeP6BFixture} from '../scripts/vlampie-p6b/fixture.mjs';
import {P6B_GAME,P6B_OWNER,P6B_MARKER,P6B_ACCOUNTS} from '../server/vlampie-p6b-fixture.js';
const origin='https://milo-staging.dgwebservices.nl';
async function fixture(t,{p6b=false,ingressChange={}}={}){
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const root=await mkdtemp(join(tmpdir(),'v5-private-broadcast-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const accounts=['regie','player','player'].map((role,index)=>({id:p6b?[P6B_OWNER,...P6B_ACCOUNTS][index]:crypto.randomUUID(),role,email:'private-tv-'+index+'@example.invalid'})),owner=accounts[0].id,family=accounts[1].id,manifest={mode:'private-broadcast',gameId:p6b?P6B_GAME:crypto.randomUUID(),marker:p6b?P6B_MARKER:crypto.randomUUID(),accounts},made=p6b?makeP6BFixture(manifest):makeV5BroadcastFixture(manifest),game=made.game,store=new BingoStore(DB);await store.create(game);
 for(const account of accounts)await DB.prepare('INSERT INTO app_user_roles (user_id,role) VALUES (?,?)').bind(account.id,account.role).run();
 for(const entry of made.families)await DB.prepare('INSERT INTO bingo_families (account_id,revision,document) VALUES (?,1,?)').bind(entry.accountId,JSON.stringify(entry.family)).run();
 const old=makeV5Fixture({gameId:crypto.randomUUID(),marker:crypto.randomUUID(),accounts}).game;await store.create(old);
 const config={version:1,enabled:true,environment:origin,ownerId:owner,gameId:game.id,profile:'duindorp-v22',marker:manifest.marker,expiresAt:Date.now()+3600000},env={DB,APP_URL:origin,MAIL_ENVIRONMENT:'staging',VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:owner,gameId:old.id,profile:'duindorp-v22'}),VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify(config),PROGRAM_BROADCAST_CONFIGURATION:{version:1,enabled:true,url:'wss://isolated-tv.example.invalid',apiKey:'PRIVATE_TEST_KEY',apiSecret:'PRIVATE_TEST_SECRET_NOT_REAL_1234567890',hls:{root,egressRoot:'/out',signingSecret:'04'.repeat(32),tokenSeconds:14400}}};
 const clientId=crypto.randomUUID(),instanceId=crypto.randomUUID(),binding={clientId,instanceId,generation:1};await DB.prepare('INSERT INTO studio_outputs (owner_id,revision,document) VALUES (?,1,?)').bind(owner,JSON.stringify({producer:{id:clientId,instanceId,generation:1,gameId:game.id,until:Date.now()+3600000}})).run();
 if(p6b)env.PROGRAM_BROADCAST_CONFIGURATION.url=origin.replace(/^https:/,'wss:');
 const upstream=[],ingresses=[],egresses=[];let delay=async()=>{};
 const fetcher=async(url,options)=>{const method=url.split('/').at(-1),body=JSON.parse(options.body);upstream.push({url,method,body});if(p6b){const u=new URL(url);assert.equal(u.origin,origin);assert.match(u.pathname,/^\/twirp\/livekit\.(?:RoomService|Ingress|Egress)\/[A-Za-z]+$/);}await delay(method);let value={};if(method==='ListIngress')value={items:ingresses};if(method==='CreateIngress'){value={...body,ingress_id:'IN_private',url:'https://isolated-tv.example.invalid/whip',stream_key:'synthetic-private-key',...ingressChange};ingresses.push(value);}if(method==='ListEgress')value={items:egresses};if(method==='StartEgress'){value={egress_id:'EG_private',status:'EGRESS_ACTIVE',room_name:body.room_name,egress:body};egresses.push(value);}if(method==='ListParticipants')value={participants:[{identity:'programme-'+game.id,tracks:[{sid:'TR_private_video',type:'VIDEO',name:PROGRAM_TRACK_NAMES.video},{sid:'TR_private_audio',type:'AUDIO',name:PROGRAM_TRACK_NAMES.audio}]}]};return Response.json(value);};
 const req=(kind,body={},id=game.id)=>new Request(origin+'/api/broadcast/'+id+'/'+kind,{method:kind==='status'?'GET':'POST',headers:{Origin:origin,'X-Milo-Broadcast':'1','Content-Type':'application/json'},...(kind==='status'?{}:{body:JSON.stringify(body)})});
 const invoke=async(kind,body={},identity={user:owner,admin:true},environment=env,id=game.id)=>{const response=await handleProgramBroadcast(req(kind,body,id),{...environment,AUTH_IDENTITY:identity},fetcher);return {status:response.status,data:await response.json()};};
 const control=(action,body={})=>invoke('control',{requestId:crypto.randomUUID(),...binding,action,...body}),read=async()=>(await store.game(game.id)).data;
 const media=async()=>{const current=await read(),directory=join(root,game.id,current.programBroadcast.generation);await mkdir(directory,{recursive:true});await writeFile(join(directory,'live.m3u8'),'#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:1\n#EXTINF:2.0,\nsegment_1.ts\n');await writeFile(join(directory,'segment_1.ts'),'synthetic media; no encoded-video claim');};
 return {DB,store,env,config,old,game,owner,family,binding,upstream,ingresses,invoke,control,read,req,media,setDelay:value=>delay=value};
}
test('separate broadcast binding never upgrades the original fixture, a copied marker, production or an expired config',async t=>{
 const h=await fixture(t);assert(isVlampieV5BroadcastShow(h.env,h.game));assert(!isVlampieV5BroadcastShow(h.env,h.old));assert(!isVlampieV5BroadcastShow(h.env,{...h.game,technicalFixture:{...h.game.technicalFixture,marker:crypto.randomUUID()}}));assert.equal(vlampieV5Configuration(h.env,h.old.id).mode,undefined);
 for(const change of [{expiresAt:1},{gameId:h.old.id},{marker:'invalid'},{extra:true}]){const env={...h.env,VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({...h.config,...change})};assert.equal(vlampieV5Configuration(env,h.game.id),null);}
 assert(!isVlampieV5BroadcastShow({...h.env,MAIL_ENVIRONMENT:'production'},h.game));assert(!isVlampieV5BroadcastShow({...h.env,APP_URL:'https://milo.dgwebservices.nl'},h.game));
 await assert.doesNotReject(assertVlampieV5ExternalRequest(h.req('control',{action:'prepare'}),h.env));await assert.rejects(assertVlampieV5ExternalRequest(h.req('control',{action:'prepare'},h.old.id),h.env),{code:'vlampie_v5_external_disabled'});
 for(const path of ['/api/openai','/api/mail/send','/api/live-calls/realtime','/api/bingo/games/'+h.game.id+'/orders'])await assert.rejects(assertVlampieV5ExternalRequest(new Request(origin+path+'?game='+h.game.id,{method:'POST',body:JSON.stringify({gameId:h.game.id})}),h.env),{code:'vlampie_v5_external_disabled'});
});
test('only the current producer can prepare a private programme; takeover during upstream work cannot confirm it',async t=>{
 const h=await fixture(t);assert.equal((await h.invoke('control',{action:'prepare',requestId:crypto.randomUUID()})).status,409);assert.equal(h.upstream.length,0);
 h.setDelay(async method=>{if(method==='CreateIngress')await h.DB.prepare('UPDATE studio_outputs SET revision=revision+1,document=? WHERE owner_id=?').bind(JSON.stringify({producer:{id:crypto.randomUUID(),instanceId:crypto.randomUUID(),gameId:h.game.id,generation:2,until:Date.now()+60000}}),h.owner).run();});
 assert.equal((await h.control('prepare')).status,409);assert.equal((await h.read()).programBroadcast.enabled,false);
});
test('private receiver reads both playlist and segments, is receive-only and is revoked immediately without changing the game',async t=>{
 const h=await fixture(t),before=await h.read();assert.equal((await h.control('prepare')).status,200);assert.equal((await h.control('start-hls')).status,200);await h.media();
 const token=await h.invoke('token',{}, {user:h.family,admin:false});assert.equal(token.status,200);const claims=JSON.parse(Buffer.from(token.data.token.split('.')[1],'base64url'));assert.equal(claims.video.canPublish,false);assert.equal(claims.video.canPublishData,false);assert.equal(claims.video.room,'programme-'+h.game.id);
 const cast=await h.invoke('cast',{}, {user:h.family,admin:false});assert.equal(cast.status,200);assert(cast.data.expiresAt<=Date.now()+300000);assert.equal(cast.data.bearerForwardable,true);assert.equal(cast.data.distributionEnabled,true);
 for(const file of ['live.m3u8','segment_1.ts'])for(const method of ['GET','HEAD']){const response=await handleProgramHls(new Request(cast.data.url.replace('live.m3u8',file),{method}),h.env);assert.equal(response.status,200);await response.body?.cancel();}
 const other={user:before.rehearsalAccounts[1],admin:false};assert.equal((await h.invoke('cast',{receiverId:cast.data.receiverId},other)).status,403);
 assert.equal((await h.control('revoke-receiver',{receiverId:cast.data.receiverId})).status,200);assert.equal((await handleProgramHls(new Request(cast.data.url),h.env)).status,404);assert.equal((await h.invoke('cast',{receiverId:cast.data.receiverId},{user:h.family,admin:false})).status,403);
 const after=await h.read();for(const key of ['state','books','plan','settings','orders','results'])assert.deepEqual(after[key],before[key]);
});
test('receiver access rechecks current gate, participation and family block on every request; generic V1 links cannot open private media',async t=>{
 const h=await fixture(t);await h.control('prepare');await h.control('start-hls');await h.media();const cast=await h.invoke('cast',{}, {user:h.family,admin:false}),request=()=>new Request(cast.data.url);
 assert.equal((await handleProgramHls(request(),{...h.env,VLAMPIE_V5_BROADCAST_REHEARSAL:''})).status,404);
 const generic=programHlsCapability(validateBroadcastConfiguration(h.env.PROGRAM_BROADCAST_CONFIGURATION),await h.read());assert.equal((await handleProgramHls(new Request(origin+'/api/broadcast/hls/'+generic.capability+'/live.m3u8'),h.env)).status,404);
 await h.DB.prepare('UPDATE bingo_families SET revision=revision+1,document=? WHERE account_id=?').bind(JSON.stringify({blocked:true}),h.family).run();assert.equal((await handleProgramHls(request(),h.env)).status,404);
 await h.DB.prepare('UPDATE bingo_families SET revision=revision+1,document=? WHERE account_id=?').bind('{}',h.family).run();await h.store.mutate(h.game.id,{},game=>{for(const book of game.books)if(book.accountId===h.family)book.revokedAt=Date.now();});assert.equal((await handleProgramHls(request(),h.env)).status,404);
});
test('only the separate private fixture receives a bounded revocable read-only output grant; it never becomes a regie session',async t=>{
 const h=await fixture(t),env={...h.env,AUTH_IDENTITY:{user:h.owner,admin:true}},manage=async(gameId,expectedAccessId=null)=>handleObsAccess(new Request(origin+'/api/obs/access',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Milo-OBS-Manage':'1'},body:JSON.stringify({action:'create',gameId,expectedAccessId})}),env);
 assert.equal((await manage(h.old.id)).status,403);const response=await manage(h.game.id);assert.equal(response.status,200);const access=await response.json();assert.equal(access.expiresAt,h.config.expiresAt);const request=(path='/api/obs/session',body)=>new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json','X-Milo-OBS-Token':access.token},...(body?{body:JSON.stringify(body)}:{})});
 const verified=await verifyObsAccess(request(),h.env);assert.equal(verified.gameId,h.game.id);assert.equal(verified.ownerId,h.owner);assert.equal((await handleObsRequest(request('/api/obs/output',{action:'publish',clientId:h.binding.clientId}),h.env)).status,403);assert.equal((await handleObsRequest(request('/api/obs/live-calls/token',{role:'output',gameId:h.game.id,clientId:crypto.randomUUID(),target:'backstage'}),h.env)).status,403);
 await assert.rejects(verifyObsAccess(request(),{...h.env,VLAMPIE_V5_BROADCAST_REHEARSAL:''}),{code:'vlampie_v5_private'});
});
test('the actual bundled broadcast helper has exactly one guarded entrypoint and cannot start the original CLI concurrently',async t=>{
 assert.notEqual(hostname(),'dg-nxttrack-01','The negative CLI probe belongs on the isolated development/CI host.');const directory=await mkdtemp(join(tmpdir(),'v5-broadcast-cli-test-'));t.after(()=>rm(directory,{recursive:true,force:true}));const bundle=join(directory,'fixture.mjs');
 await buildStagingV5Tools(directory);
 // The installed bundle includes locked dependencies; no global packages,
 // repository loader, owner session or provider credentials are available.
 const child=spawnSync(process.execPath,[bundle,'prepare'],{encoding:'utf8',timeout:10000,env:{PATH:process.env.PATH}});
 assert.equal(child.status,1,child.stderr);assert.equal(child.stdout,'');const lines=child.stderr.split('\n').filter(line=>line.startsWith('{'));assert.equal(lines.length,1,child.stderr);assert.equal(JSON.parse(lines[0]).message,'De besloten V5-uitzendfixture is niet bevestigd.');
});
test('a serialized or browser-forged self-hosted call setting cannot activate the private in-process transport exception',()=>{
 const trusted=privateRehearsalLivekitConfiguration({url:'wss://isolated-self-hosted.example.invalid',apiKey:'ONLY_TEST_KEY',apiSecret:'ONLY_TEST_NOT_REAL_SECRET_123456789012345'});assert(livekitConfigured(trusted));assert(!livekitConfigured(JSON.parse(JSON.stringify(trusted))));assert(!livekitConfigured({...trusted,privateRehearsal:true}));
});

// Provider responses are synthetic. These prove server routing and binding,
// never actual WHIP publication or programme reception.
test('P6B server returns the verified staging WHIP route with the original provider key, including ingress reuse',async t=>{
 const h=await fixture(t,{p6b:true,ingressChange:{url:'https://milo.dgwebservices.nl/whip'}}),before=await h.read();
 for(let i=0;i<2;i++){const r=await h.control('prepare');assert.equal(r.status,200);assert.equal(r.data.whip.url,origin+'/whip/synthetic-private-key');assert.equal(r.data.whip.bearerToken,'synthetic-private-key');}
 assert.equal(h.ingresses.length,1);assert(h.upstream.every(x=>new URL(x.url).origin===origin&&new URL(x.url).pathname.startsWith('/twirp/livekit.')));
 const after=await h.read();for(const key of ['state','books','results','plan','settings','orders'])assert.deepEqual(after[key],before[key]);
 assert(!JSON.stringify(after).includes('synthetic-private-key'));
});
test('P6B refuses a wrong configured distribution origin before provider work',async t=>{
 const h=await fixture(t,{p6b:true});h.env.PROGRAM_BROADCAST_CONFIGURATION.url='wss://milo.dgwebservices.nl';
 const r=await h.control('prepare');assert.equal(r.status,503);assert.equal(r.data.error.code,'broadcast_configuration');assert.equal(h.upstream.length,0);
});
for(const [name,change]of Object.entries({foreignOrigin:{url:'https://foreign.example.invalid/whip'},wrongPath:{url:origin+'/other'},query:{url:origin+'/whip?token=forbidden'},fragment:{url:origin+'/whip#forbidden'},credentials:{url:'https://user:pass@milo.dgwebservices.nl/whip'},insecure:{url:'http://milo.dgwebservices.nl/whip'},encodedKey:{stream_key:'key/escape'},wrongRoom:{room_name:'programme-foreign'},wrongPublisher:{participant_identity:'foreign-publisher'},wrongName:{name:'foreign-source'},emptyId:{ingress_id:''}}))test('P6B refuses mismatched ingress '+name,async t=>{
 const h=await fixture(t,{p6b:true,ingressChange:{url:origin+'/whip',...change}}),r=await h.control('prepare');assert.equal(r.status,502);assert.equal(r.data.error.code,'broadcast_upstream');assert(!r.data.whip);assert(!JSON.stringify(r.data).includes('synthetic-private-key'));
});
test('P6B refuses a reused foreign or ambiguous ingress without creating another',async t=>{
 const h=await fixture(t,{p6b:true,ingressChange:{url:origin+'/whip'}});assert.equal((await h.control('prepare')).status,200);
 h.ingresses[0].room_name='programme-foreign';let r=await h.control('prepare');assert.equal(r.status,409);assert.equal(r.data.error.code,'broadcast_source_conflict');assert.equal(h.ingresses.length,1);
 h.ingresses[0].room_name='programme-'+h.game.id;h.ingresses.push({...h.ingresses[0],ingress_id:'IN_second'});r=await h.control('prepare');assert.equal(r.status,409);assert.equal(h.ingresses.length,2);
});
