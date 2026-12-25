import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Pool} from 'pg';
import {createPostgresDatabase,createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {activateBlock,generateBooks,makeGame,playerGame} from '../server/bingo-model.js';
import {makeLiveCall,transitionLiveCall} from '../server/live-call-model.js';
import {handleBingo} from '../server/bingo.js';
import {handleChat} from '../server/chat.js';
import {encodeV5ChatBody} from '../server/vlampie-v5-chat-body.js';
import {handleObsAccess,handleObsRequest} from '../server/node-obs-access.js';
import {handlePlanner} from '../server/planner.js';

const origin='https://studio.example.invalid';
const uuid=()=>crypto.randomUUID();
const controller=uuid(),device=uuid();
const host='regie-fixture',parent='ouder-fixture',other='ander-fixture';
const screen={type:'screen',screen:'start',title:'Welkom',line:'Pak je boekje'};
const manual={type:'manual',round:1,reason:'geen-beller',confirm:true};
const display=value=>({type:'display',value});

async function isolatedDatabase(t){
 const url=process.env.MILO_TEST_DATABASE_URL;
 if(!url){
  const db=createSqliteDatabase(':memory:');
  t.after(()=>db.close());
  return db;
 }
 const source=new URL(url);
 assert(['127.0.0.1','localhost','[::1]'].includes(source.hostname)&&/test/i.test(source.pathname),'Use a local test database only');
 const admin=new Pool({connectionString:url}),schema='moments_'+uuid().replaceAll('-','');
 let db;
 await admin.query('CREATE SCHEMA '+schema);
 t.after(async()=>{
  try{await db?.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');}
  finally{await admin.end();}
 });
 const client=await admin.connect();
 try{
  await client.query('SET search_path TO '+schema);
  const migrations=new URL('../supabase/migrations/',import.meta.url);
  for(const name of (await readdir(migrations)).filter(n=>n.endsWith('.sql')).sort()){
   const sql=await readFile(new URL(name,migrations),'utf8');
   await client.query(sql.replaceAll('public.',schema+'.').replaceAll('SCHEMA public','SCHEMA '+schema));
  }
 }finally{client.release();}
 source.searchParams.set('options','-c search_path='+schema);
 db=await createPostgresDatabase(source.toString(),{allowLoopback:true});
 return db;
}

async function fixture(t){
 const db=await isolatedDatabase(t),store=new BingoStore(db),objects=new Map();
 let now=Date.now();
 t.mock.method(Date,'now',()=>now);
 const game=makeGame({date:'2027-12-31T14:00',timeZone:'Europe/Amsterdam',brandId:'vlampie',roundCount:4},host,origin);
 generateBooks(game,6,'fixture-orders');
 for(const [i,user] of [parent,other,'blocked','revoked','refunded'].entries()){
  const profile={id:uuid(),age:8,name:['Evi','Jules','Nina','Teun','Jip'][i]};
  await store.editFamily(user,'parent@example.invalid',family=>{family.profiles.push(profile);family.blocked=user==='blocked';});
  Object.assign(game.books[i],{accountId:user,profileId:profile.id,name:profile.name});
 }
 game.books[3].revokedAt=now;
 game.orders=[{id:'refunded-order',bookIds:[game.books[4].id],refund:{state:'requested'}}];
 game.status='running';activateBlock(game,game.plan.blocks.findIndex(b=>b.type==='round'));game.state.paused=true;
 game.production={calls:{enabled:true}};
 await store.create(game);
 const env=user=>({DB:db,AUTH_IDENTITY:{user,admin:[host,'foreign-host'].includes(user)},SETTINGS:{
  put:async(k,data,{httpMetadata})=>objects.set(k,{httpMetadata,arrayBuffer:async()=>data.buffer}),
  get:async k=>objects.get(k)
 }});
 const path='/api/bingo/games/'+game.id+'/';
 const request=(suffix,user,body,extra={})=>new Request(origin+path+suffix,{method:body?'POST':'GET',
  headers:{origin,'content-type':'application/json','x-vlampie-bingo':'1',...extra},body:body?JSON.stringify(body):undefined});
 async function api(action,{user=host,status=200,clientId,requestId=uuid(),regieId=user===host?controller:undefined,extra}={}){
  const res=await handleBingo(request('moments'+(clientId?'?clientId='+clientId:''),user,action?{action,regieId,requestId}:undefined,extra),env(user));
  const result=await res.json();
  if(Array.isArray(status)){assert.ok(status.includes(res.status),JSON.stringify(result.error));return res.status;}
  assert.equal(res.status,status,JSON.stringify(result.error));
  if(status!==200)return result.error;
  assert.equal(result.serverTime,now);
  return result.moment;
 }
 const current=async()=>(await store.game(game.id)).data;
 const edit=fn=>store.mutate(game.id,{},fn);
 const read=(user=host,clientId)=>api(null,{user,clientId});
 const chat=async(user,body,route='')=>{
  const response=await handleChat(request('chat'+route,user,{...body,requestId:uuid()}),env(user));
  const value=await response.json();assert.ok(response.ok,JSON.stringify(value));return value.message;
 };
 async function call(){
  const entry={id:uuid(),accountId:parent,profileId:game.books[0].profileId,name:'Evi',child:true,callStatus:'accepted',callConsentAt:now,parentConsent:true,
   headphones:true,micChecked:true,connectionChecked:true};
  const c=makeLiveCall(game,entry,{clientId:controller,outputId:uuid(),character:{id:'vlampie',name:'Vlampie'}});
  transitionLiveCall(c,'ring','host');
  transitionLiveCall(c,'answer','player',{clientId:device,checkpointId:c.checkpoint.id,heardLastNumber:null,cardsUpdated:true,youtubeMuted:true});
  for(const role of ['host','player'])transitionLiveCall(c,'heartbeat',role,{target:'backstage',connected:true,micReady:true});
  transitionLiveCall(c,'backstage-ready','host',{soundChecked:true,explanationGiven:true});
  transitionLiveCall(c,'stage','host');
  transitionLiveCall(c,'go-live','host',{contextConfirmed:true});
  for(const role of ['host','player','output'])transitionLiveCall(c,'heartbeat',role,{target:'live',connected:true,micReady:true,audioReady:true});
  const save=()=>db.prepare('INSERT INTO studio_calls(owner_id,game_id,revision,document) VALUES(?,?,1,?) ON CONFLICT(owner_id) DO UPDATE SET document=excluded.document,revision=studio_calls.revision+1').bind(host,game.id,JSON.stringify(c)).run();
  await save();
  await edit(g=>{g.participation=[{...entry,callId:c.id}];g.state.drawHold={callId:c.id,id:c.id};});
  const complete=async()=>{
   transitionLiveCall(c,'finish','host');
   c.resourcesClosed=true;
   transitionLiveCall(c,'confirm-return','host',{confirmed:true,manual:true,note:'De terugkeer is gecontroleerd.'});
   transitionLiveCall(c,'resume-draw','host');
   await save();
   await edit(g=>{g.state.drawHold=null;g.state.lastCallRelease={callId:c.id,at:now};g.participation[0].callStatus='done';});
  };
  return {c,save,complete};
 }
 return {game,env,store,db,api,chat,edit,read,call,current,tick:ms=>now+=ms};
}
test('access and authorization are checked before read, mutation and replay',async t=>{
 const h=await fixture(t),id=uuid();
 for(const user of ['foreign-host','unknown','blocked','revoked','refunded'])await h.api(null,{user,status:403});
 await h.api(null,{user:'',status:401});
 await h.api(display(screen),{user:parent,status:403});
 await h.api(display(screen),{extra:{origin:'https://other.invalid'},status:403});
 await h.api({...manual,game:h.game},{status:400});
 await h.api({...manual,prize:{title:'Fake'}},{status:400});
 await h.api({type:'configure',round:1,data:{prizeId:'__proto__'}},{status:409});
 await h.api({type:'configure',round:'1',data:{enabled:true}},{status:400});
 assert.equal((await h.current()).revision,1);
 await h.api(display(screen),{requestId:id});
 const rev=(await h.current()).revision;
 await h.api(display(screen),{requestId:id});
 assert.equal((await h.current()).revision,rev);
 await h.api(display(null),{requestId:id,status:409});
 await h.api(display(null),{regieId:uuid(),status:409});
 await h.edit(g=>{g.cancelledAt=Date.now();});
 await h.api(display(screen),{requestId:id,status:409});
});

test('server one-time draws use only valid family books and the selected prize; inputs and deck remain unchanged',async t=>{
 const h=await fixture(t),selected=h.game.plan.prizes[1];
 await h.edit(g=>{g.books[1].admitted=false;});
 const before=await h.current();
 await h.api({type:'configure',round:1,data:{prizeId:selected.id,theme:'machine'}});
 await h.api({...manual,round:2},{status:409});
 await h.api({...manual,confirm:false},{status:400});
 const requestId=uuid();
 const [first,again]=await Promise.all([h.api(manual,{requestId}),h.api(manual,{requestId})]);
 assert.deepEqual(first.results,again.results);assert.equal(first.display.ticket,'0001');assert.equal(first.display.theme,'machine');
 assert.equal(first.display.prizeId,selected.id);
 await h.api(manual,{status:409});
 const projection=await h.read(parent);
 assert.equal(projection.display.ticket,'0001');
 assert.doesNotMatch(JSON.stringify(projection),/history|accountId|reason|profileId|caller|results|token|beheer/);
 const saved=await h.current();
 assert.deepEqual(saved.books,before.books);assert.deepEqual(saved.orders,before.orders);assert.deepEqual(saved.state.deck,before.state.deck);
 assert.equal(playerGame(saved,parent).showMoments,undefined);
 await h.api({type:'resume',round:1},{status:409});
 h.tick(13000);
 await h.api({type:'resume',round:1});
 assert.equal((await h.read(parent)).display,null);
 await h.api(manual,{status:409});
 assert.equal((await h.api(display({type:'draw',round:1}))).display.ticket,'0001');
});

test('only one concurrent request wins each round and unresolved game actions block draws',async t=>{
 const h=await fixture(t);
 await h.edit(g=>{g.state.pending={token:uuid()};});
 await h.api(manual,{status:409});
 await h.edit(g=>{g.state.pending=null;g.state.window={status:'open'};});
 await h.api(manual,{status:409});
 await h.edit(g=>{g.state.window=null;});
 for(const round of [1,2,3]){
  if(round>1)await h.edit(g=>{g.state.roundIndex=round-1;});
  await h.api({type:'hold',round});
  const run=()=>h.api({...manual,round},{status:[200,409]});
  assert.deepEqual((await Promise.all([run(),run()])).sort(),[200,409]);
  assert.equal(Object.keys((await h.read()).results).length,round);
  h.tick(13000);
  await h.api({type:'resume',round});
 }
 await h.api({...manual,round:4},{status:400});
});

test('the red button belongs to the accepted LiveKit speaker only, never closes a room or reveals on its own',async t=>{
 const h=await fixture(t),invite={type:'invite',round:1};
 await h.api(invite,{status:409});
 const {c,complete}=await h.call();
 const {call}=await h.api(invite);
 assert.equal(call.status,'talk');assert.equal(call.liveCallId,c.id);
 const command={round:1,nonce:call.nonce};
 const armed=await h.api({type:'arm',...command});
 assert.equal((await h.read(other,device)).call,null);
 assert.equal((await h.read(parent,uuid())).call,null);
 const mine=await h.read(parent,device);
 assert.equal(mine.call.sequence,armed.call.sequence);
 assert.doesNotMatch(JSON.stringify(mine),/ouder-fixture|profileId|accountId|history|device/);
 const press={type:'press',...command,clientId:device,sequence:mine.call.sequence};
 await h.api(press,{user:other,status:403});
 await h.api({...press,clientId:uuid()},{user:parent,status:403});
 await h.api({...press,sequence:uuid()},{user:parent,status:409});
 const response=await h.api(press,{user:parent});
 assert.equal(response.call.status,'waiting');
 await h.api(press,{user:parent,status:409});
 const reveal={type:'reveal',...command};
 h.tick(1500);
 await h.api(reveal,{status:409});
 assert.equal((await h.current()).state.drawHold.callId,c.id);
 assert.deepEqual((await h.read()).results,{});
 await complete();
 const result=await h.api(reveal);
 assert.equal(result.results[1].caller,'Evi');
 await h.api(reveal,{status:409});
});

test('withdrawn consent and expired calls prevent arming and pressing',async t=>{
 const h=await fixture(t),{c,save}=await h.call();
 const {call}=await h.api({type:'invite',round:1});
 const arm={type:'arm',round:1,nonce:call.nonce};
 c.media.player.connected=false;await save();
 await h.api(arm,{status:409});
 c.media.player.connected=true;await save();
 await h.edit(g=>{g.participation[0].parentConsent=false;});
 await h.api(arm,{status:409});
 await h.edit(g=>{g.participation[0].parentConsent=true;});
 await h.api(arm);
 const {sequence}= (await h.read(parent,device)).call;
 await h.edit(g=>{g.state.control.until=Date.now()-1;});
 assert.equal((await h.read(parent,device)).call,null);
 await h.api({...arm,type:'press',clientId:device,sequence},{user:parent,status:409});
 await h.edit(g=>{g.state.control.until=Date.now()+15000;});
 c.liveUntil=Date.now()-1;await save();
 assert.equal((await h.read(parent,device)).call,null);
 await h.api({...arm,type:'press',clientId:device,sequence},{user:parent,status:409});
});

test('only active, approved, contact-free chat is visible and deletion retracts it immediately',async t=>{
 const h=await fixture(t);
 const msg=await h.chat(parent,{profileId:h.game.books[0].profileId,text:'Fijne avond!'});
 const unsafe=await h.chat(other,{profileId:h.game.books[1].profileId,text:'Bel 12345678'});
 const list=await h.read();
 assert.deepEqual(list.messages,[{id:msg.id,name:'Evi',role:'player',text:'Fijne avond!'}]);
 assert.deepEqual((await h.read(parent)).messages,[]);
 await h.api({type:'approve',id:unsafe.id,on:true},{status:409});
 await h.api({type:'approve',id:msg.id,on:true,message:{text:'Fake'}},{status:400});
 await h.api({type:'approve',id:msg.id,on:true});
 const chat=display({type:'chat',ids:[msg.id],until:Date.now()+10000});
 await h.api(chat);
 const view=await h.read(other);
 assert.equal(view.messages[0].text,msg.text);
 assert.doesNotMatch(JSON.stringify(view),/memberId|accountId|profileId|stored|ouder-fixture/);
 await h.api({type:'approve',id:msg.id,on:false});
 assert.equal((await h.read(other)).display,null);
 await h.api({type:'approve',id:msg.id,on:true});
 await h.api(chat);
 h.tick(11000);
 assert.equal((await h.read(other)).display,null);
 assert.deepEqual((await h.read(other)).messages,[]);
 chat.value.until=Date.now()+10000;
 await h.api(chat);
 const rewrite=body=>h.db.prepare('UPDATE bingo_chat_messages SET body=? WHERE id=?').bind(body,msg.id).run();
 await rewrite(encodeV5ChatBody(msg.text,'pending'));
 assert.deepEqual((await h.read()).messages,[]);
 assert.equal((await h.read(parent)).display,null);
 await rewrite('Inhoud gewijzigd');
 assert.equal((await h.read(parent)).display,null);
 await rewrite(msg.text);
 await h.chat(host,{},'/messages/'+msg.id+'/delete');
 assert.equal((await h.read(parent)).display,null);
 assert.deepEqual((await h.read()).approved,[]);
 await h.api(chat,{status:409});
});

test('protected planner PNGs use only stored image references, visible only while on screen',async t=>{
 const h=await fixture(t),id=h.game.plan.prizes[0].id;
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 async function upload(user,body=bytes){
  const res=await handlePlanner(new Request(origin+'/api/planner/images',{method:'POST',headers:{origin,'content-type':'image/png','x-vlampie-planner':'1'},body}),h.env(user));
  assert.equal(res.status,201);return (await res.json()).image;
 }
 const get=(url,user)=>handleBingo(new Request(origin+url),h.env(user));
 await h.api({type:'art',id,value:'data:image/png;base64,abc'},{status:400});
 await h.api({type:'art',id,value:await upload('foreign-host')},{status:404});
 await h.api({type:'art',id,value:await upload(host,bytes.subarray(0,8))},{status:400});
 const image=await upload(host);
 const applied=await h.api({type:'art',id,value:image});
 assert.ok(applied.art[id].startsWith('/api/bingo/games/'+h.game.id+'/moments/images/'));
 assert.equal((await get(applied.art[id],parent)).status,404);
 assert.equal((await get(applied.art[id],host)).status,200);
 await h.api(display({type:'prize',id,title:'Fake'}),{status:400});
 await h.api(display({type:'prize',id}));
 const view=await h.read(parent);
 assert.equal(view.display.title,h.game.plan.prizes[0].title);
 assert.equal((await get(view.display.image,'unknown')).status,403);
 assert.deepEqual(Buffer.from(await (await get(view.display.image,parent)).arrayBuffer()),bytes);
 assert.doesNotMatch(JSON.stringify(await h.current()),/base64|iVBOR/);
 await h.api({type:'art',id,value:''});
 assert.equal((await get(view.display.image,host)).status,404);
});

test('screens are projected independently from private edits, a clock cannot survive the end screen',async t=>{
 const h=await fixture(t);
 for(const name of ['start','pauze','einde']){
  const value={...screen,screen:name,end:Date.now()+60000};
  await h.api({...display(value),save:true});
  const m=await h.read(parent);
  assert.equal(m.display.end,name==='einde'?null:value.end);
  assert.equal(m.screens,undefined);
 }
 await h.api(display(null));
 assert.equal((await h.read(parent)).display,null);
 await h.api(display({...screen,title:'X'.repeat(37)}),{status:409});
 await h.api(display({...screen,end:{}}),{status:400});
});

async function obs(h){
 const env={...h.env(host),APP_URL:origin},gameId=h.game.id;
 const state={producer:{id:controller,instanceId:uuid(),gameId,generation:1,until:Date.now()+60000},
  generation:1,seq:1,publishedAt:Date.now(),output:null,events:[],mixer:{},routing:true,
  snapshot:{production:'vlampie',gameId,moment:{display:{type:'screen',title:'Untrusted'}}}};
 await h.db.prepare('INSERT INTO app_user_roles (user_id,role) VALUES (?,?)').bind(host,'regie').run();
 await h.db.prepare('INSERT INTO studio_outputs (owner_id,revision,document) VALUES (?,0,?)').bind(host,JSON.stringify(state)).run();
 const request=(path,body,headers)=>new Request(origin+path,{method:body?'POST':'GET',
  headers:{origin,'Content-Type':'application/json','X-Vlampie-Output':'1',...headers},body:body?JSON.stringify(body):undefined});
 const manage=async(action,expectedAccessId=null)=>{
  const res=await handleObsAccess(request('/api/obs/access',{action,gameId,expectedAccessId},{'X-Milo-OBS-Manage':'1'}),env);
  assert.equal(res.status,200);return res.json();
 };
 const {token,currentAccessId}=await manage('create');
 const scoped=(path='/api/obs/output',body,key=token)=>handleObsRequest(request(path,body,{'X-Milo-OBS-Token':key}),{...env,AUTH_IDENTITY:undefined});
 const read=async body=>{
  const res=await scoped(undefined,body);
  const data=await res.json();
  assert.equal(res.status,200,JSON.stringify(data.error));return data.state.snapshot?.moment;
 };
 async function edit(fn){
  const row=await h.db.prepare('SELECT document FROM studio_outputs WHERE owner_id=?').bind(host).first();
  const data=JSON.parse(row.document);fn(data);
  await h.db.prepare('UPDATE studio_outputs SET document=?,revision=revision+1 WHERE owner_id=?').bind(JSON.stringify(data),host).run();
 }
 return {env,scoped,read,edit,revoke:()=>manage('revoke',currentAccessId)};
}

test('OBS receives only the currently visible programme, with no private records, caller or message identifiers',async t=>{
 const h=await fixture(t),out=await obs(h);
 assert.equal(await out.read(),undefined);
 assert.equal((await out.scoped(undefined,undefined,'bad')).status,401);
 assert.equal((await out.scoped(undefined,{action:'publish',moment:screen})).status,403);
 await h.api(display(screen));
 const revision=(await h.current()).revision;
 const heartbeat={action:'output-heartbeat',clientId:uuid(),audioReady:true,generation:1,seq:1};
 assert.equal((await out.read(heartbeat)).display.title,screen.title);
 assert.equal((await h.current()).revision,revision);
 const a=await h.chat(parent,{profileId:h.game.books[0].profileId,text:'Fijne avond!'});
 const b=await h.chat(other,{profileId:h.game.books[1].profileId,text:'Privébericht'});
 for(const id of [a.id,b.id])await h.api({type:'approve',id,on:true});
 await h.api(display({type:'chat',ids:[a.id],until:Date.now()+5000}));
 const view=await out.read();
 assert.deepEqual(view.messages,[{id:'led-0',name:'Evi',role:'player',text:'Fijne avond!'}]);
 assert.doesNotMatch(JSON.stringify(view),/Privébericht|Jules|accountId|profileId|memberId|Untrusted/);
 assert.ok(!JSON.stringify(view).includes(a.id));
 await h.chat(host,{},'/messages/'+a.id+'/delete');
 assert.equal(await out.read(),undefined);
 await h.call();
 await h.api({type:'invite',round:1});
 assert.equal(await out.read(),undefined);
});

test('OBS prize images are scoped to the live producer and visible award, including revocation during storage reads',async t=>{
 const h=await fixture(t),out=await obs(h),id=h.game.plan.prizes[0].id;
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const upload=await handlePlanner(new Request(origin+'/api/planner/images',{method:'POST',headers:{origin,'content-type':'image/png','x-vlampie-planner':'1'},body:bytes}),h.env(host));
 const image=(await upload.json()).image,url='/api/obs/output?momentImage='+image.split('/').at(-1);
 await h.api({type:'art',id,value:image});
 assert.equal((await out.scoped(url)).status,404);
 await h.api(display({type:'prize',id}));
 assert.equal((await out.read()).display.image,url);
 const response=await out.scoped(url);
 assert.equal(response.headers.get('content-type'),'image/png');
 assert.match(response.headers.get('cache-control'),/no-store/);
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
 assert.equal((await out.scoped('/api/obs/output?momentImage='+uuid())).status,404);
 await h.api(manual);
 const draw=await out.read();
 assert.equal(draw.art[draw.display.prizeId],url);
 assert.doesNotMatch(JSON.stringify(draw),/accountId|profileId|messageId|reason|nonce|sequence|caller|history|results|cues|bookId|controller|device/);
 await out.edit(s=>{s.producer.gameId=uuid();});
 assert.equal(await out.read(),undefined);
 assert.equal((await out.scoped(url)).status,404);
 await out.edit(s=>{s.producer.gameId=h.game.id;s.producer.until=Date.now()-1;});
 assert.equal(await out.read(),undefined);
 assert.equal((await out.scoped(url)).status,404);
 await out.edit(s=>{s.producer.until=Date.now()+60000;});
 h.tick(13000);
 const get=out.env.SETTINGS.get;
 out.env.SETTINGS.get=async key=>{await h.api(display(null));return get(key);};
 assert.equal((await out.scoped(url)).status,404);
 await h.api(display({type:'prize',id}));
 out.env.SETTINGS.get=async key=>{await out.revoke();return get(key);};
 assert.equal((await out.scoped(url)).status,401);
 assert.equal((await out.scoped()).status,401);
});

async function yearEndFixture(t,round){
 const h=await fixture(t);
 const {maakOudejaarsplan}=await import('../server/oudejaarsplan.js');
 await h.edit(g=>{
  g.plan=maakOudejaarsplan(g.plan);
  g.plan.prizes.push({id:'v31-prijs-loting-'+round,title:'Eigen prijs '+round,description:'',image:''});
  const b=g.plan.blocks.filter(b=>b.type==='round')[round-1];
  activateBlock(g,g.plan.blocks.indexOf(b),b.goals.length-1);
 });
 const {plan}=await h.current();
 const index=(name,n=round)=>plan.blocks.findIndex(b=>b.id==='v31-'+name+'-'+n);
 const activate=async(blockIndex,status=200)=>{
  const response=await handleBingo(new Request(origin+'/api/bingo/games/'+h.game.id+'/activate',{
   method:'POST',headers:{origin,'content-type':'application/json','x-vlampie-bingo':'1'},
   body:JSON.stringify({regieId:controller,blockIndex,goalIndex:0,requestId:uuid()})
  }),h.env(host));
  assert.equal(response.status,status,JSON.stringify((await response.json()).error));
 };
 return {...h,activate,index};
}

for(const round of [1,2,3])test('Oudejaarsloting '+round+' bewaart uitsluitend de juiste rode knop tot de afzonderlijke onthulling',async t=>{
 const h=await yearEndFixture(t,round),{index,activate}=h;
 const invite={type:'invite',round};
 const snapshot=await h.current();
 await activate(index('bel-winnaar'));
 await h.api(invite,{status:409});
 await h.api({...manual,round},{status:409});
 await activate(index('loting')+1,409);
 await activate(index('tussenverhaal'));
 await activate(index('bel-loting'));
 await h.api({...manual,round},{status:409});
 await h.api({type:'hold',round},{status:409});
 const {c,complete}=await h.call();
 await activate(index('loting'),409);
 await h.edit(g=>{g.callHistory=[{accountId:c.accountId,profileId:c.profileId,callId:uuid(),invitedAt:Date.now()}];});
 await h.api(invite,{status:409});
 await h.edit(g=>{g.callHistory[0].callId=c.id;});
 const {call}=await h.api(invite);
 assert.equal(call.liveCallId,c.id);
 const command={round,nonce:call.nonce};
 const armed=await h.api({...command,type:'arm'});
 await h.api({...command,type:'press',sequence:armed.call.sequence,clientId:device},{user:parent});
 await complete();
 h.tick(1500);
 await h.api({...command,type:'reveal'},{status:409});
 await activate(index('loting')+1,409);
 await h.edit(g=>{g.state.lastCallRelease.callId=uuid();});
 await activate(index('loting'),409);
 await h.edit(g=>{g.state.lastCallRelease.callId=c.id;});
 await activate(index('loting'));
 await activate(index('loting')+1,409);
 const {results}=await h.api({...command,type:'reveal'});
 assert.equal(results[round].caller,'Evi');
 assert.equal(results[round].prize,'Eigen prijs '+round);
 assert.ok(['0001','0002'].includes(results[round].ticket));
 await h.api({...command,type:'reveal'},{status:409});
 h.tick(13000);
 await activate(index('loting')+1,409);
 await h.api({type:'resume',round});
 await activate(index('loting')+1);
 const saved=await h.current();
 assert.deepEqual(saved.books,snapshot.books);
 assert.deepEqual(saved.orders,snapshot.orders);
 assert.equal(saved.showMoments.results[round].id,results[round].id);
});

test('Oudejaarsloting zonder beller kan met reden handmatig trekken of bewust worden overgeslagen',async t=>{
 const h=await yearEndFixture(t,1),round=1;
 await h.activate(h.index('bel-loting'));
 await h.api({type:'configure',round,data:{enabled:false}},{status:409});
 await h.activate(h.index('loting'));
 await h.api({type:'skip',round,confirm:true},{status:409});
 await h.api({type:'hold',round});
 await h.api({type:'skip',round,confirm:false},{status:400});
 await h.activate(h.index('loting')+1,409);
 const m=await h.api({type:'skip',round,confirm:true});
 assert.equal(m.cues[0].enabled,false);
 assert.deepEqual(m.results,{});
 await h.activate(h.index('loting')+1);
 await h.activate(h.index('bel-loting',2));
 await h.activate(h.index('loting',2));
 const drawn=await h.api({...manual,round:2});
 assert.equal(drawn.results[2].caller,'Regie');
});
