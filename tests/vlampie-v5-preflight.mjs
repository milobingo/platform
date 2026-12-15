import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeV5BroadcastFixture,makeV5Fixture} from '../scripts/vlampie-v5/staging-fixture.mjs';
import {handleLiveKit} from '../server/livekit.js';
import {assertVlampieV5ExternalRequest} from '../server/vlampie-v5.js';
import {runLiveKitPreflight} from '../frontend/livekit-media.js';
const origin='https://milo-staging.dgwebservices.nl';
async function fixture(t){
 const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const accounts=['regie','player','player'].map((role,index)=>({id:crypto.randomUUID(),role,email:'preflight-'+index+'@example.invalid'})),manifest={mode:'private-broadcast',gameId:crypto.randomUUID(),marker:crypto.randomUUID(),accounts},made=makeV5BroadcastFixture(manifest),game=made.game,old=makeV5Fixture({...manifest,gameId:crypto.randomUUID(),marker:crypto.randomUUID()}).game,ordinary=structuredClone(game);ordinary.id=crypto.randomUUID();delete ordinary.technicalFixture;delete ordinary.vlampieV5;delete ordinary.rehearsalAccounts;delete ordinary.testOnly;
 const store=new BingoStore(DB);for(const value of [game,old,ordinary])await store.create(value);for(const family of made.families)await store.editFamily(family.accountId,family.family.email,current=>Object.assign(current,family.family));
 const expiresAt=Date.now()+45000,env={DB,APP_URL:origin,LIVEKIT_URL:'wss://ordinary-project.livekit.cloud',LIVEKIT_API_KEY:'ORDINARY_CLOUD_KEY',LIVEKIT_API_SECRET:'ORDINARY_CLOUD_SECRET_NOT_REAL_123456789',VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:old.ownerId,gameId:old.id,profile:'duindorp-v22'}),VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:game.ownerId,gameId:game.id,profile:'duindorp-v22',marker:manifest.marker,expiresAt}),PROGRAM_BROADCAST_CONFIGURATION:{version:1,enabled:true,url:'wss://own-private.example.invalid',apiKey:'PRIVATE_PREFLIGHT_KEY',apiSecret:'PRIVATE_PREFLIGHT_SECRET_NOT_REAL_123456789'}},upstream=[];
 let failProvider=false;
 const request=(id=game.id,profileId=made.families[0].family.profiles[0].id)=>new Request(origin+'/api/livekit/preflight',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Call':'1'},body:JSON.stringify({gameId:id,profileId,technicalContext:crypto.randomUUID()})});
 const provider=async(url,options)=>{upstream.push({url,body:JSON.parse(options.body)});return failProvider?Response.json({error:'Synthetic upstream outage'}, {status:503}):Response.json(url.endsWith('/ListRooms')?{rooms:[]}:{sid:'RM_UNIT'});};
 const invoke=async({id=game.id,user=accounts[1].id,guard=true}={})=>{const req=request(id);if(guard)await assertVlampieV5ExternalRequest(req,env);const response=await handleLiveKit(req,{...env,AUTH_IDENTITY:{user,admin:false}},provider);return {status:response.status,data:await response.json()};};
 return {DB,store,env,made,game,old,ordinary,upstream,request,invoke,expiresAt,failProvider:()=>{failProvider=true;}};
}
test('new private family preflight tests only the protected self-hosted server and returns a bounded zero-media token without asserting equipment checks',async t=>{
 const h=await fixture(t),result=await h.invoke();assert.equal(result.status,200);assert.equal(result.data.url,'wss://own-private.example.invalid');assert.deepEqual(h.upstream.map(call=>call.url.split('/').at(-1)),['ListRooms','CreateRoom']);assert(h.upstream.every(call=>call.url.startsWith('https://own-private.example.invalid/')));
 const jwt=JSON.parse(Buffer.from(result.data.token.split('.')[1],'base64url'));assert.equal(jwt.iss,'PRIVATE_PREFLIGHT_KEY');for(const key of ['canPublish','canSubscribe','canPublishData','canUpdateOwnMetadata'])assert.equal(jwt.video[key],false);assert.equal(jwt.video.room,result.data.room);assert(jwt.exp*1000<=h.expiresAt);assert(result.data.expiresAt<=h.expiresAt);assert.deepEqual(result.data.allowedRemoteIdentities,[]);
 const saved=(await h.store.game(h.game.id)).data;assert.equal(saved.participation,undefined);assert.equal(saved.livekitPreflights[h.made.families[0].accountId].count,1);assert(!JSON.stringify(result.data).includes('PRIVATE_PREFLIGHT_SECRET'));assert(!JSON.stringify(result.data).includes('ORDINARY_CLOUD'));
});
test('original fixture and an unrelated account cannot reach the private preflight, including a direct handler call',async t=>{
 const h=await fixture(t);await assert.rejects(h.invoke({id:h.old.id}),{code:'vlampie_v5_external_disabled'});assert.equal((await h.invoke({id:h.old.id,guard:false})).status,403);assert.equal((await h.invoke({user:crypto.randomUUID()})).status,404);assert.equal(h.upstream.length,0);
});
test('ordinary Cloud preflight stays on its original server; private upstream failure cannot fall back to Cloud or set connectionChecked',async t=>{
 const h=await fixture(t);assert.equal((await h.invoke({id:h.ordinary.id})).status,200);assert.equal(h.upstream.length,1);assert(h.upstream[0].url.startsWith('https://ordinary-project.livekit.cloud/'));h.upstream.length=0;h.failProvider();assert.equal((await h.invoke()).status,502);assert.equal(h.upstream.length,1);assert(h.upstream[0].url.endsWith('/ListRooms'));const saved=(await h.store.game(h.game.id)).data;assert.equal(saved.livekitPreflights,undefined);assert.equal(saved.participation,undefined);
});
test('normal UI preflight code measures its microphone and waits for SDK connect before reporting success; failed connect never reports connectionChecked',async t=>{
 // Local audio/SDK stubs exercise the real client function. Actual browser,
 // microphone, WSS/UDP and returned programme sound remain staging proofs.
 const h=await fixture(t),states=[];let connected=false,stopped=0,disconnected=0,failConnect=false;
 const track={readyState:'live',stop:()=>{stopped++;}},stream={getAudioTracks:()=>[track],getTracks:()=>[track]},mediaDevices={getUserMedia:async()=>stream};
 class Context{async resume(){}async close(){}createMediaStreamSource(){return {connect(){},disconnect(){}};}createAnalyser(){return {fftSize:512,getFloatTimeDomainData:values=>values.fill(.1)};}}
 class Room{async connect(url,token){assert.equal(url,'wss://own-private.example.invalid');assert(token);if(failConnect)throw Error('Synthetic client connection failure');connected=true;}async disconnect(){disconnected++;}}
 const api={preflight:async()=>{const result=await h.invoke();assert.equal(result.status,200);return result.data;}},input={api,gameId:h.game.id,profileId:h.made.families[0].family.profiles[0].id,technicalContext:crypto.randomUUID(),mediaDevices,AudioContext:Context,loadSDK:async()=>({Room}),sampleMs:0,onStatus:message=>states.push(message)};
 const result=await runLiveKitPreflight(input);assert(connected&&stopped>0&&disconnected>0);assert.equal(result.connectionChecked,true);assert.equal(result.micChecked,true);assert(states.at(-1).includes('echt gecontroleerd'));
 // Use another fixture because the real server retains its 20-second limit.
 const other=await fixture(t);input.api={preflight:async()=>(await other.invoke()).data};failConnect=true;states.length=0;await assert.rejects(runLiveKitPreflight(input),/Synthetic client connection failure/);assert(!states.some(message=>message.includes('echt gecontroleerd')));
});
