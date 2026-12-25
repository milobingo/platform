import test from 'node:test';
import assert from 'node:assert/strict';
import {familyDefault,generateBooks,makeGame,normalizeBingoPlan} from '../server/bingo-model.js';
import {BingoStore} from '../server/bingo-store.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {handleLiveKit} from '../server/livekit.js';
import {handleLiveCalls} from '../server/live-calls.js';
import {writePrivateSetting} from '../server/secrets.js';

const origin='https://milo.dgwebservices.nl';
const showDate='2026-12-31T10:00:00.000Z';

async function fixture(t,{date=showDate,linked=true,standard=false,testOnly=false,failure}={}){
 const DB=createSqliteDatabase(':memory:');
 t.after(()=>DB.close());
 const store=new BingoStore(DB),user=crypto.randomUUID(),profileId=crypto.randomUUID();
 const game=makeGame({title:'Fictieve jaarwisseling',brandId:'vlampie',date},crypto.randomUUID(),origin);
 if(!standard)game.plan=normalizeBingoPlan(maakOudejaarsplan(game.plan),game);
 if(testOnly)game.testOnly=true;
 game.production={calls:{enabled:true}};
 generateBooks(game,1,crypto.randomUUID());
 const family=familyDefault('familie@example.invalid');
 family.profiles.push({id:profileId,name:'Proefspeler',age:30});
 if(linked)Object.assign(game.books[0],{accountId:user,profileId,admitted:true});
 await store.create(game);
 await store.editFamily(user,family.email,current=>Object.assign(current,family));

 const objects=new Map();
 const env={
  DB,APP_URL:origin,NATIVE_PROVIDER_SETTINGS:true,AUTH_IDENTITY:{user,admin:false},
  PROGRAM_BROADCAST_CONFIGURATION:{
   version:1,enabled:true,url:'wss://milo.dgwebservices.nl',
   apiKey:'SYNTHETIC_OWN_KEY',apiSecret:crypto.randomUUID()
  },
  VLAMPIE_SETTINGS_KEY:'a1'.repeat(32),
  SETTINGS:{
   get:key=>objects.get(key),
   put(key,value){
    const object={etag:crypto.randomUUID(),json:()=>JSON.parse(value)};
    objects.set(key,object);
    return object;
   }
  }
 };
 const calls=[];
 const provider=async(url,options)=>{
  calls.push({url,body:JSON.parse(options.body)});
  if(failure)return failure();
  return Response.json(url.endsWith('/ListRooms')?{rooms:[]}:{sid:'RM_SYNTHETIC'});
 };
 // Even if a call site forgets to forward the injected transport, stay offline.
 t.mock.method(globalThis,'fetch',provider);
 async function check(){
  const request=new Request(env.APP_URL+'/api/livekit/preflight',{
   method:'POST',headers:{Origin:env.APP_URL,'Content-Type':'application/json','X-Vlampie-Call':'1'},
   body:JSON.stringify({gameId:game.id,profileId})
  });
  const response=await handleLiveKit(request,env,provider);
  return {status:response.status,data:await response.json()};
 }
 async function poll(role,identity=role==='host'?{user:game.ownerId,admin:true}:env.AUTH_IDENTITY){
  const query=new URLSearchParams({role,clientId:crypto.randomUUID(),gameId:game.id});
  const request=new Request(env.APP_URL+'/api/live-calls?'+query,{headers:{Origin:env.APP_URL}});
  const response=await handleLiveCalls(request,{...env,AUTH_IDENTITY:identity},provider);
  return {status:response.status,data:await response.json()};
 }
 return {env,user,check,poll,calls,read:async()=>(await store.game(game.id)).data};
}

test('alleen de eigen regie ziet de geteste belverbinding en hergebruikt de recente controle',async t=>{
 const h=await fixture(t),game=await h.read();
 const player=await h.poll('player');
 assert.equal(player.status,200);
 assert.deepEqual(Object.keys(player.data).sort(),['call','serverTime']);
 assert.equal(player.data.call,null);
 assert.equal((await h.poll('host',h.env.AUTH_IDENTITY)).status,403);
 assert.equal((await h.poll('host',{user:crypto.randomUUID(),admin:true})).status,403);
 assert.deepEqual(h.calls,[]);
 const first=await h.poll('host');
 assert.equal(first.status,200);
 const configuration=first.data.callConfiguration;
 assert.ok(Number.isSafeInteger(configuration.connectionTest.testedAt));
 assert.deepEqual(configuration,{
  gameId:game.id,scope:'vlampie-oudejaar',source:'show-self-hosted',configured:true,
  connectionTest:{tested:true,testedAt:configuration.connectionTest.testedAt}
 });
 assert.equal(first.data.privateConfiguration,undefined);
 const second=await h.poll('host');
 assert.equal(second.status,200);
 assert.deepEqual(second.data.callConfiguration,configuration);
 assert.equal((await h.poll('player')).data.callConfiguration,undefined);
 assert.deepEqual(h.calls,[{url:origin+'/twirp/livekit.RoomService/ListRooms',body:{}}]);
 assert.deepEqual(await h.read(),game);
});

for(const options of [{standard:true},{date:'2027-01-01T10:00:00.000Z'}]){
 test('de regie ziet geen eigen belconfiguratie voor '+(options.standard?'een standaardshow':'een ander tijdstip'),async t=>{
  const h=await fixture(t,options),result=await h.poll('host');
  assert.equal(result.status,200);
  assert.equal(result.data.callConfiguration,undefined);
  assert.equal(result.data.privateConfiguration,undefined);
  assert.deepEqual(h.calls,[]);
 });
}

test('een gekoppeld gezin krijgt op de eigen server alleen een korte verbindingsproef zonder media',async t=>{
 const h=await fixture(t),before=await h.read(),broadcast=h.env.PROGRAM_BROADCAST_CONFIGURATION;
 const {status,data}=await h.check();
 assert.equal(status,200,JSON.stringify(data.error));
 assert.deepEqual(h.calls.map(c=>c.url),['ListRooms','CreateRoom'].map(m=>origin+'/twirp/livekit.RoomService/'+m));
 assert.equal(h.calls[1].body.name,data.room);
 assert.equal(h.calls[1].body.max_participants,1);
 assert.equal(data.url,broadcast.url);
 assert.equal(data.target,'preflight');
 assert.deepEqual(data.allowedRemoteIdentities,[]);
 const claims=JSON.parse(Buffer.from(data.token.split('.')[1],'base64url'));
 assert.equal(claims.iss,broadcast.apiKey);
 assert.equal(claims.video.room,data.room);
 assert.equal(claims.video.roomJoin,true);
 assert.ok(claims.exp>claims.iat&&claims.exp-claims.iat<=60);
 for(const field of ['canPublish','canSubscribe','canPublishData','canUpdateOwnMetadata'])assert.equal(claims.video[field],false);
 assert.ok(!JSON.stringify(data).includes(broadcast.apiSecret));
 const after=await h.read();
 assert.equal(after.livekitPreflights[h.user].count,1);
 assert.deepEqual(after.participation,before.participation);
 assert.deepEqual(after.books,before.books);
 assert.deepEqual(after.production,before.production);
 assert.equal((await h.check()).status,429);
 assert.equal(h.calls.filter(c=>c.url.endsWith('/CreateRoom')).length,1);
});

test('zonder gekoppeld boekje komt het gezin niet bij de eigen server',async t=>{
 const h=await fixture(t,{linked:false});
 assert.equal((await h.check()).status,403);
 assert.deepEqual(h.calls,[]);
});

for(const [reason,failure] of [
 ['HTTP 503',()=>Response.json({code:'unavailable'},{status:503})],
 ['HTML met HTTP 200',()=>new Response('<html>Geen LiveKit</html>')],
 ['ongeldige lijst',()=>Response.json({rooms:'ongeldig'})]
])test('ListRooms met '+reason+' levert geen kamer, toegangstoken of aanmelding op',async t=>{
 const h=await fixture(t,{failure}),before=await h.read();
 const {status,data}=await h.check();
 assert.equal(status,502);
 assert.equal(data.token,undefined);
 assert.deepEqual(h.calls.map(c=>c.url),[origin+'/twirp/livekit.RoomService/ListRooms']);
 assert.deepEqual((await h.read()).participation,before.participation);
});

for(const [reason,options,edit] of [
 ['ander aanvangstijdstip',{date:'2026-12-31T10:01:00.000Z'},()=>{}],
 ['ander draaiboek op hetzelfde tijdstip',{standard:true},()=>{}],
 ['testshow',{testOnly:true},()=>{}],
 ['oude providerinstellingen',{},env=>{env.NATIVE_PROVIDER_SETTINGS=false;}],
 ['andere omgeving',{},env=>{env.APP_URL='https://staging.example.invalid';}],
 ['andere uitzendserver',{},env=>{env.PROGRAM_BROADCAST_CONFIGURATION.url='wss://other.example.invalid';}],
 ['ontbrekende uitzendserver',{},env=>{delete env.PROGRAM_BROADCAST_CONFIGURATION;}],
 ['uitdrukkelijk uitgeschakeld',{},env=>writePrivateSetting(env,'native-provider-livekit',{version:1,mode:'disabled'},null)],
 ['onvolledige Cloud-koppeling',{},env=>{env.LIVEKIT_URL='wss://synthetic.livekit.cloud';}]
])test('de eigen belserver blijft gesloten bij '+reason,async t=>{
 const h=await fixture(t,options);
 await edit(h.env);
 const {status,data}=await h.check();
 assert.equal(status,503);
 assert.equal(data.token,undefined);
 assert.deepEqual(h.calls,[]);
});

test('een ingestelde LiveKit Cloud-koppeling blijft de bestaande gezinsroute gebruiken',async t=>{
 const h=await fixture(t);
 Object.assign(h.env,{LIVEKIT_URL:'wss://synthetic.livekit.cloud',LIVEKIT_API_KEY:'SYNTHETIC_CLOUD_KEY',LIVEKIT_API_SECRET:'SYNTHETIC_CLOUD_SECRET_NOT_REAL'});
 const {status,data}=await h.check();
 assert.equal(status,200);
 assert.equal(data.url,h.env.LIVEKIT_URL);
 assert.deepEqual(h.calls.map(c=>c.url),['https://synthetic.livekit.cloud/twirp/livekit.RoomService/CreateRoom']);
});
