import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {handleBingo} from '../server/bingo.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame} from '../server/bingo-model.js';
import {BRAND_IDS} from '../server/show-brands.js';
import {publishGameRules} from '../server/game-rules.js';
import {handleLiveFeed} from '../server/live-feed.js';

const origin='https://bingo.example.test';
const player={user:'account',email:'account@example.test',admin:false};
const config={enabled:true,maxQuantity:4,unitPriceCents:500,description:'Test'};
const physical={...config,physicalOnly:true,expectedPhysicalOnly:false,enabled:false};
const host={user:'host',email:'host@example.test',admin:true};
async function setup(t,brandId='vlampie'){
 const DB=createSqliteDatabase(':memory:'),store=new BingoStore(DB);
 t.after(()=>DB.close());
 const game=makeGame({title:'Testshow',brandId,date:new Date(Date.now()+7*86400000).toISOString()},host.user,origin);
 game.ordering={...config};
 publishGameRules(game);
 await store.create(game);
 const playerId=crypto.randomUUID(),base=origin+'/api/bingo/games/'+game.id+'/';
 await store.editFamily(player.user,player.email,f=>f.profiles.push({id:playerId,name:'Proefspeler',age:26}));
 async function send(path,body,identity=host,expect=200,extra={}){
  const req=new Request(base+path,{
   method:body?'POST':'GET',
   headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1',...extra},
   body:body?JSON.stringify({regieId:'test-regie',requestId:crypto.randomUUID(),...body}):undefined
  });
  const res=await handleBingo(req,{DB,APP_URL:origin,AUTH_IDENTITY:identity});
  const result=res.headers.get('Content-Type')?.includes('application/pdf')?Buffer.from(await res.arrayBuffer()):await res.json();
  assert.equal(res.status,expect,path.split('/')[0]+' '+res.status+' '+(result.error?.code||''));
  return result;
 }
 const current=async()=> (await store.game(game.id)).data;
 const feed=async prev=>{
  const q=new URLSearchParams({brand:brandId});
  if(prev)for(const [key,value] of Object.entries({scope:prev.scope,since:prev.game.revision,familySince:prev.familyRevision,booksVersion:prev.booksVersion,configVersion:prev.configVersion}))q.set(key,value);
  const r=await handleLiveFeed(new Request(base+'live?'+q),{DB,AUTH_IDENTITY:player});
  assert.equal(r.status,200);
  return r.json();
 };
 return {current,send,feed,playerId,store};
}

test('Physical sales block all family checkout choices and stale writes, including direct requests',async t=>{
 const {send,current,playerId}=await setup(t);
 assert.equal((await send('orders',null,player)).available,true);
 await send('orders/config',physical,player,403);
 await send('orders/config',physical,{...host,user:'another-host'},403);
 const closed=await send('orders/config',{...physical,enabled:true});
 assert.equal(closed.available,false);
 assert.equal(closed.config.enabled,false);
 assert.equal(closed.config.physicalOnly,true);
 assert.equal((await send('orders',null,player)).available,false);
 for(const body of [config,{...config,expectedPhysicalOnly:false,physicalOnly:false}]){
  const refusal=await send('orders/config',body,host,409);
  assert.equal(refusal.error.code,'sales_changed');
 }
 for(const fulfillmentChoice of ['pickup','print','both']){
  const denied=await send('orders',{quantity:1,fulfillmentChoice,profileIds:[playerId]},player,409);
  assert.equal(denied.error.code,'ordering_closed');
 }
 assert.equal((await current()).orders?.length||0,0);
 assert.equal((await current()).books.length,0);
});

test('Original and new print batches are for the host only. QR, code and cards are intact',async t=>{
 const {send,current,playerId}=await setup(t);
 const old=await send('generate',{count:1,printLayout:'fold',printMode:'mono'},host,201);
 const before=(await current()).books;
 const reprint='books/'+before[0].id+'/pdf';
 const playerHeader={'X-Vlampie-Player':'1'};
 assert.equal((await send(reprint,null,host,200,playerHeader)).toString('ascii',0,5),'%PDF-');
 await send(reprint,null,player,403,playerHeader);
 await send('orders/config',physical);
 await send(reprint,null,host,403,playerHeader);
 assert.deepEqual((await current()).books,before);
 await send('generate',{count:1},player,403);
 const {batch}=await send('generate',{count:2,printLayout:'staple',printMode:'mono'},host,201);
 for(const b of [old.batch,batch]){
  const path='batches/'+b.id+'/pdf';
  const pdf=await send(path,null);
  assert.equal(pdf.toString('ascii',0,5),'%PDF-');
  await send(path,null,player,403);
  await send(path+'?player=1',null,host,403);
 }
 const books=(await current()).books;
 assert.equal(books.length,3);
 for(const [index,field] of ['token','code'].entries()){
  const linked=await send('register',{[field]:books[index][field],profileId:playerId},player);
  assert.equal(linked.game.physicalOnly,true);
  assert.deepEqual(linked.game.books.find(b=>b.id===books[index].id).cards,books[index].cards);
 }
 const path='books/'+books[0].id+'/pdf';
 assert.equal((await send(path,null)).toString('ascii',0,5),'%PDF-');
 for(const url of [path,path+'?player=1&mode=mono']){
  assert.equal((await send(url,null,player,403)).error.code,'host_print_only');
 }
 await send(path,null,host,403,{'X-Vlampie-Player':'1'});
});

test('Sales policy changes refresh the family feed and cannot silently open ordering',async t=>{
 const {send,feed}=await setup(t);
 const first=await feed();
 assert.equal(first.game.physicalOnly,false);
 await send('orders/config',physical);
 const second=await feed(first);
 assert.equal(second.complete,true);
 assert.equal(second.game.physicalOnly,true);
 const released=await send('orders/config',{...config,enabled:false,physicalOnly:false,expectedPhysicalOnly:true});
 assert.equal(released.available,false);
 const third=await feed(second);
 assert.equal(third.complete,true);
 assert.equal(third.game.physicalOnly,false);
 assert.equal((await send('orders/config',config)).available,true);
});

test('Existing orders stay in the administration. Player order PDF routes honor physical sales',async t=>{
 const {send,current}=await setup(t);
 const {order}=await send('orders',{quantity:1,fulfillmentChoice:'pickup'},player,201);
 const prior=(await current()).orders;
 await send('orders/config',physical);
 assert.deepEqual((await current()).orders,prior);
 const path='orders/'+order.id;
 assert.equal((await send(path,null,player)).order.id,order.id);
 assert.equal((await send(path+'/pdf',null,player,403)).error.code,'host_print_only');
 assert.equal((await send(path+'/pdf',null,host,403)).error.code,'order_not_ready');
});

for(const brand of BRAND_IDS){
 test(brand+' supports physical sales per show, leaving a second show open for online orders',async t=>{
  const {send,current,store,playerId}=await setup(t,brand);
  const second=makeGame({title:'Testshow',brandId:brand,date:new Date(Date.now()+14*86400000).toISOString()},host.user,origin);
  second.ordering={...config};
  publishGameRules(second);
  await store.create(second);
  const before=await store.game(second.id);
  const closed=await send('orders/config',physical);
  assert.equal(closed.available,false);
  assert.deepEqual(closed.config,{...config,physicalOnly:true,enabled:false,deadline:null});
  const denied=await send('orders',{quantity:1,fulfillmentChoice:'both'},player,409);
  assert.equal(denied.error.code,'ordering_closed');
  const {batch}=await send('generate',{count:1,printFormat:'a5'},host,201);
  const path='batches/'+batch.id+'/pdf';
  assert.equal((await send(path,null)).toString('ascii',0,5),'%PDF-');
  await send(path,null,player,403);
  const [book]=(await current()).books;
  const linked=await send('register',{code:book.code,profileId:playerId},player);
  assert.equal(linked.game.physicalOnly,true);
  assert.equal((await send('books/'+book.id+'/pdf',null,player,403)).error.code,'host_print_only');
  assert.deepEqual(await store.game(second.id),before);
  await send('orders/config',{...config,physicalOnly:false,expectedPhysicalOnly:true,enabled:false});
  assert.equal((await send('orders',null,player)).available,false);
  assert.equal((await send('orders/config',config)).available,true);
 });
}
