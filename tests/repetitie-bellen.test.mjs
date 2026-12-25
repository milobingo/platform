import test from 'node:test';
import assert from 'node:assert/strict';
import {LiveCallRuntime} from '../frontend/live-call-runtime.js';
import {makeGame,normalizeBingoPlan,generateBooks} from '../server/bingo-model.js';
import {BingoStore} from '../server/bingo-store.js';
import {handleBingo} from '../server/bingo.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {handleLiveKit,livekitCredentialFingerprint} from '../server/livekit.js';
import {handleLiveCalls,cancelGameCallResources} from '../server/live-calls.js';
import {makeLiveCall,transitionLiveCall} from '../server/live-call-model.js';
import {writePrivateSetting} from '../server/secrets.js';

const origin='https://milo-staging.dgwebservices.nl',media='wss://milo-staging.dgwebservices.nl';
const uuid=()=>crypto.randomUUID();

async function fixture(t,modify=()=>{}){
 const DB=createSqliteDatabase(':memory:'),store=new BingoStore(DB);
 t.after(()=>DB.close());
 const host={user:uuid(),admin:true},player={user:uuid(),admin:false},profile={id:uuid(),name:'Proefspeler',age:30};
 const game=makeGame({title:'Besloten doorloop',date:'2026-12-27T18:00:00Z',brandId:'vlampie'},host.user,origin);
 game.plan=normalizeBingoPlan(maakOudejaarsplan(game.plan),game);
 game.testOnly=true;
 game.repetitie={version:1};
 game.production={calls:{enabled:true}};
 generateBooks(game,1,uuid());
 Object.assign(game.books[0],{accountId:player.user,profileId:profile.id,name:profile.name});
 await store.editFamily(player.user,'repetitie@example.invalid',family=>family.profiles.push(profile));
 const config={version:1,enabled:true,url:media,apiKey:'FICTIEVE_REGIE',apiSecret:uuid()};
 const objects=new Map();
 const env={
  DB,APP_URL:origin,NATIVE_PROVIDER_SETTINGS:true,VLAMPIE_OEFENSTUDIO:true,MAIL_ENVIRONMENT:'staging',
  MILO_BROADCAST_CONFIG:'/etc/milobingo-broadcast/staging.json',PROGRAM_BROADCAST_CONFIGURATION:config,
  VLAMPIE_SETTINGS_KEY:'1b'.repeat(32),
  SETTINGS:{
   get:key=>objects.get(key),
   put(key,value){
    const object={etag:uuid(),json:()=>JSON.parse(value)};
    objects.set(key,object);
    return object;
   }
  }
 };
 await modify({env,game,config});
 await store.create(game);
 const calls=[];
 const provider=async url=>{
  calls.push(url);
  return Response.json(url.endsWith('/ListRooms')?{rooms:[]}:{});
 };
 t.mock.method(globalThis,'fetch',provider);
 async function api(path,identity,body){
  const request=new Request(origin+path,{
   headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Call':'1','X-Vlampie-Bingo':'1'},
   method:body?'POST':'GET',body:body?JSON.stringify(body):undefined
  });
  const handler=path.startsWith('/api/livekit/')?handleLiveKit:path.startsWith('/api/bingo/')?handleBingo:handleLiveCalls;
  const response=await handler(request,{...env,AUTH_IDENTITY:identity},provider);
  return {status:response.status,data:await response.json()};
 }
 const poll=(identity=host,role='host')=>api('/api/live-calls?'+new URLSearchParams({gameId:game.id,clientId:uuid(),role}),identity);
 const preflight=()=>api('/api/livekit/preflight',player,{gameId:game.id,profileId:profile.id});
 return {env,store,game,player,host,profile,calls,api,poll,preflight,provider};
}

test('de echte hostweergave en belregie gebruiken de testverbinding alleen voor deze repetitie',async t=>{
 const h=await fixture(t);
 const {data:{game}}=await h.api('/api/bingo/games/'+h.game.id,h.host);
 assert.equal(game.testOnly,true);
 assert.equal(game.repetitie.version,1);
 assert.equal((await h.poll(h.player)).status,403);
 assert.equal((await h.poll({user:uuid(),admin:true})).status,403);
 assert.equal((await h.poll(h.player,'player')).data.callConfiguration,undefined);
 assert.deepEqual(h.calls,[]);
 const {status,data}=await h.poll();
 assert.equal(status,200);
 const c=data.callConfiguration;
 assert.deepEqual(c,{
  gameId:game.id,scope:'vlampie-oudejaar-repetitie',source:'show-self-hosted',configured:true,
  connectionTest:{tested:true,testedAt:c.connectionTest.testedAt}
 });
 assert.ok(Number.isSafeInteger(c.connectionTest.testedAt));
 assert.equal(data.privateConfiguration,undefined);
 let response=data;
 class Connection{
  async poll(){return response;}
  dispose(){}
 }
 const runtime=new LiveCallRuntime({game,emit(){}},{timers:false,Connection,request(){assert.fail('Geen algemene providerroute voor een repetitie');}});
 t.after(()=>runtime.dispose());
 assert.deepEqual(await runtime.loadSettings(),c);
 for(const wrong of [undefined,{...c,scope:'vlampie-oudejaar'},{...c,gameId:uuid()},{...c,source:'environment'}]){
  response={callConfiguration:wrong};
  await assert.rejects(runtime.loadSettings(),/niet bevestigd/);
  assert.equal(runtime.settings,null);
 }
 assert.deepEqual(h.calls,[origin+'/twirp/livekit.RoomService/ListRooms']);
});

test('alleen een gekoppeld testgezin kan de aparte belserver testen',async t=>{
 const h=await fixture(t);
 const {status,data}=await h.preflight();
 assert.equal(status,200);
 assert.equal(data.url,media);
 assert.equal(data.target,'preflight');
 assert.deepEqual(h.calls,['ListRooms','CreateRoom'].map(m=>origin+'/twirp/livekit.RoomService/'+m));
 const unlinked=await fixture(t,({game})=>{game.books=[];});
 assert.equal((await unlinked.preflight()).status,403);
 assert.deepEqual(unlinked.calls,[]);
});

test('privégesprek en ruimten opruimen blijven op de eigen testserver',async t=>{
 const h=await fixture(t),{env,game,profile,player,host}=h;
 const entry={id:uuid(),profileId:profile.id,name:profile.name,accountId:player.user,callStatus:'accepted',callConsentAt:Date.now()};
 const clientId=uuid();
 const call=makeLiveCall(game,entry,{clientId:uuid(),outputId:uuid(),character:{id:'vlampie',name:'Vlampie'}});
 call.mediaCredentialFingerprint=await livekitCredentialFingerprint(env.PROGRAM_BROADCAST_CONFIGURATION);
 transitionLiveCall(call,'ring','host');
 transitionLiveCall(call,'answer','player',{clientId,checkpointId:call.checkpoint.id,heardLastNumber:null,cardsUpdated:true,youtubeMuted:true});
 await h.store.mutate(game.id,{},g=>{
  g.participation=[{...entry,callId:call.id}];
  g.state.drawHold={id:call.id,callId:call.id};
 });
 await env.DB.prepare('INSERT INTO studio_calls(owner_id,game_id,revision,document) VALUES(?,?,1,?)').bind(host.user,game.id,JSON.stringify(call)).run();
 const request={gameId:game.id,callId:call.id,role:'player',clientId,target:'backstage'};
 assert.equal((await h.api('/api/live-calls/token',player,{...request,target:'live'})).status,403);
 const {status,data}=await h.api('/api/live-calls/token',player,request);
 assert.equal(status,200);
 assert.equal(data.url,media);
 assert.equal(data.target,'backstage');
 await h.store.mutate(game.id,{},g=>{g.status='finished';g.finishedAt=Date.now();});
 const cleanup=await cancelGameCallResources(env,host.user,game.id,{fetcher:h.provider});
 assert.equal(cleanup.resourcesClosed,true);
 assert.deepEqual(h.calls,['RemoveParticipant','RemoveParticipant','DeleteRoom'].map(m=>origin+'/twirp/livekit.RoomService/'+m));
});

for(const [reason,modify] of [
 ['ontbrekende bevoegdheid',({env})=>{delete env.VLAMPIE_OEFENSTUDIO;}],
 ['tekstuele vlag',({env})=>{env.VLAMPIE_OEFENSTUDIO='true';}],
 ['verkeerde omgeving',({env})=>{env.APP_URL='https://milo.dgwebservices.nl';}],
 ['gedeelde database',({env})=>{env.DB={...env.DB,kind:'postgres'};}],
 ['productiemail',({env})=>{env.MAIL_ENVIRONMENT='production';}],
 ['oude providerinstellingen',({env})=>{env.NATIVE_PROVIDER_SETTINGS=false;}],
 ['productiepad',({env})=>{env.MILO_BROADCAST_CONFIG='/etc/milobingo-broadcast/production.json';}],
 ['productieserver',({config})=>{config.url='wss://milo.dgwebservices.nl';}],
 ['Cloud-gegevens',({env})=>{Object.assign(env,{LIVEKIT_URL:'wss://synthetic.livekit.cloud',LIVEKIT_API_KEY:'FICTIEVE_CLOUD',LIVEKIT_API_SECRET:uuid()});}],
 ['uitgeschakelde koppeling',({env})=>writePrivateSetting(env,'native-provider-livekit',{version:1,mode:'disabled'},null)],
 ['ontbrekende testmarkering',({game})=>{delete game.testOnly;}],
 ['ontbrekende repetitiemarkering',({game})=>{delete game.repetitie;}],
 ['afwijkende repetitieversie',({game})=>{game.repetitie.version='1';}],
 ['ander draaiboek',({game})=>{game.plan.blocks[0].id='andere-start';game.plan.blocks[1].id='andere-intro';}]
])test('repetitie opent geen belverbinding bij '+reason,async t=>{
 const h=await fixture(t,modify);
 const check=await h.preflight();
 assert.equal(check.status,503);
 assert.equal(check.data.token,undefined);
 assert.equal((await h.poll()).status,503);
 assert.deepEqual(h.calls,[]);
});
