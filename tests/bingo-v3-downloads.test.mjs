import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {handleBingo} from '../server/bingo.js';
import {BingoStore} from '../server/bingo-store.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {makeGame,generateBooks,familyDefault,resolveBookPrint,VLAMPIE_PRINT_VERSION} from '../server/bingo-model.js';
import {createOrder,setPaymentLink,confirmOrderPayment,fulfillOrder} from '../server/bingo-order-model.js';
import {publishGameRules} from '../server/game-rules.js';
import {digest} from '../server/player-identity.js';
import {VLAMPIE_V5_FIXTURE_TAG} from '../server/vlampie-v5-fixture.js';

const origin='https://show.example.test';
const newGame=(brandId='vlampie',roundCount=4)=>makeGame({brandId,roundCount,date:new Date(Date.now()+86400000).toISOString()},'host',origin);
const defaultPrint={format:'A4',layout:'fold',mode:'color',template:VLAMPIE_PRINT_VERSION};
async function fixture(t,game=newGame()){
 const DB=createSqliteDatabase(':memory:'),store=new BingoStore(DB),files=new Map(),reads=[];
 t.after(()=>DB.close());
 await store.create(game);
 const SETTINGS={
  async get(key){reads.push(key);return files.has(key)?{body:files.get(key)}:null;},
  async put(key,value){files.set(key,value);}
 };
 const http=async(path,user='host',body)=>{
  const request=new Request(origin+'/api/bingo/games/'+game.id+'/'+path,{
   method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1'},
   ...(body?{body:JSON.stringify(body)}:{})
  });
  return handleBingo(request,{DB,SETTINGS,AUTH_IDENTITY:{user,email:user+'@example.test',admin:user==='host'||user==='other-host'}});
 };
 async function denied(path,status,user='host',body){
  const before=reads.length,response=await http(path,user,body);
  assert.equal(response.status,status);
  assert((await response.json()).error.message);
  assert.equal(reads.length,before,'denied requests never consult private storage');
 }
 async function pdf(path,user='host'){
  const response=await http(path,user);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Content-Type'),'application/pdf');
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');
  const bytes=new Uint8Array(await response.arrayBuffer());
  return {bytes,name:response.headers.get('Content-Disposition'),key:reads.at(-1)};
 }
 return {http,denied,pdf,files,read:async()=>(await store.game(game.id)).data,change:fn=>store.mutate(game.id,{},fn)};
}

test('V3 generation and retry keep the saved print and issue just one batch',async t=>{
 const h=await fixture(t);
 for(const bad of [{printMode:null},{printMode:'grey'},{printLayout:''},{printLayout:'ring'},{printFormat:'a3'},{printFormat:'a4',printLayout:'fold'},{layout:'staple'},{demo:true},{count:151}])await h.denied('generate',400,'host',{count:2,...bad});
 await h.denied('generate?layout=fold',400,'host',{count:1});
 await h.denied('generate',403,'family',{count:1});
 assert.equal((await h.read()).books.length,0);
 const body={count:2,requestId:'same-request',printMode:'mono',printLayout:'staple'};
 const generate=async options=>{
  const response=await h.http('generate','host',options);
  assert.equal(response.status,201);
  return (await response.json()).batch;
 };
 const [batch,retry]=await Promise.all([generate(body),generate(body)]);
 assert.deepEqual(batch,retry);
 assert.deepEqual(batch.print,{...defaultPrint,layout:'staple',mode:'mono'});
 assert.deepEqual(await generate({...body,printLayout:'fold'}),batch);
 await h.denied('generate',400,'host',{...body,printLayout:'ring'});
 assert.equal((await h.read()).books.length,2);
 assert.equal(h.files.size,0);
 const original=await h.pdf('batches/'+batch.id+'/pdf');
 assert.match(original.name,/A4-Nietboekje-zwart-wit-2-boekjes/);
 const other=await h.pdf('books/'+batch.bookIds[0]+'/pdf?mode=color');
 assert.match(other.name,/A4-Nietboekje-kleur/);
 assert.deepEqual((await generate({count:1,requestId:'default-v3'})).print,defaultPrint);
});

test('legacy links remain A5 or landscape A4, explicit V3 reprints never migrate the batch',async t=>{
 for(const [brand,count] of [['milo',4],['rocco',4],['vlampie',3],['vlampie',5]]){
  const game=newGame(brand,count);
  assert.deepEqual(resolveBookPrint(game),{mode:'color',format:'a5'});
  assert.throws(()=>generateBooks(game,1,'incompatible',Date.now(),{layout:'staple'}),/vier rondes/);
  assert.equal(game.books.length,0);
 }
 const game=newGame(),batch=generateBooks(game,1,'legacy',Date.now(),{format:'a5',mode:'mono'});
 const h=await fixture(t,game),path='batches/'+batch.id+'/pdf',before=await h.read();
 const legacy=await h.pdf(path);
 assert.match(legacy.name,/A5-zwart-wit/);
 assert.equal((await h.pdf(path+'?format=a5')).key,legacy.key);
 const imposed=await PDFDocument.load((await h.pdf(path+'?format=a4&mode=color')).bytes);
 assert.equal(imposed.getPageCount(),1);
 assert(Math.abs(imposed.getPage(0).getWidth()-297*72/25.4)<0.01);
 const reprint=await h.pdf(path+'?layout=fold&mode=color');
 assert.equal((await PDFDocument.load(reprint.bytes)).getPageCount(),2);
 assert.equal((await h.pdf(path)).key,legacy.key);
 assert.equal(await digest(JSON.stringify(await h.read())),await digest(JSON.stringify(before)));
 await h.change(g=>{g.plan.blocks.find(b=>b.type==='round').title='Nieuwe titel';});
 const changed=await h.pdf(path+'?layout=fold&mode=color');
 assert.notEqual(changed.key,reprint.key);
 await h.change(g=>{g.books[0].cards[0].pop();});
 assert.equal((await h.http(path+'?layout=fold&mode=color')).status,409);
 assert.equal(h.files.size,4,'a damaged card may not reuse a cached proof or write a partial PDF');
});

function paidOrder({resumeLegacy=false}={}){
 const game=newGame(),family=familyDefault('fixture@example.test');
 family.profiles.push({id:crypto.randomUUID(),name:'Fictief',age:9});
 game.ordering={enabled:true,unitPriceCents:250,maxQuantity:30};
 publishGameRules(game);
 const order=createOrder(game,family,{accountId:'family',email:family.email,requestId:crypto.randomUUID(),quantity:2,profileIds:[family.profiles[0].id,null],fulfillmentChoice:'both'});
 setPaymentLink(game,order,{paymentUrl:'https://bunq.me/o/fictieve-proef',amountCents:500});
 confirmOrderPayment(game,order,{confirm:true,hostId:game.ownerId});
 if(resumeLegacy){
  const first=generateBooks(game,1,`order:${order.id}`,Date.now(),{format:'a5',mode:'mono'});
  order.batchId=first.id;
  order.bookIds=[...first.bookIds];
 }
 fulfillOrder(game,family,order,{hostId:game.ownerId});
 return {game,order};
}

test('resuming a paid legacy order preserves its batch and offers explicit V3 prints',async t=>{
 const {game,order}=paidOrder({resumeLegacy:true}),h=await fixture(t,game);
 assert.equal(game.batches.length,1);
 assert.equal(game.books.length,2);
 assert.equal(game.batches[0].print.format,'A5');
 const path='orders/'+order.id+'/pdf';
 const original=await h.pdf(path,'family');
 assert.match(original.name,/A5-zwart-wit/);
 const reprint=await h.pdf(path+'?layout=staple&mode=color','family');
 assert.match(reprint.name,/A4-Nietboekje-kleur/);
 assert.equal((await h.pdf(path)).key,original.key);
 assert.equal((await h.read()).books.length,2);
});

test('all four outputs use separate, rights-checked caches for order, batch and individual reprints',async t=>{
 const {game,order}=paidOrder(),h=await fixture(t,game);
 const orderPath='orders/'+order.id+'/pdf',batchPath='batches/'+order.batchId+'/pdf',singlePath='books/'+order.bookIds[0]+'/pdf';
 const paths=[[orderPath,'family'],[batchPath,'host'],[singlePath,'family']];
 assert.deepEqual(game.batches[0].print,defaultPrint);
 const view=await (await h.http('orders/'+order.id,'family')).json();
 assert.deepEqual(view.order.print,defaultPrint);
 assert.deepEqual(view.game.books[0].print,defaultPrint);
 assert(!JSON.stringify(view).includes(game.books[0].token));
 const before=await digest(JSON.stringify(await h.read()));
 for(const [path,user] of paths){
  for(const query of ['layout=sideways','layout=fold&format=a5','layout=fold&layout=staple','mode=mono&mode=color','format=','other=1','demo=true','player=2'])await h.denied(path+'?'+query,400,user);
  for(const layout of ['fold','staple'])for(const mode of ['color','mono']){
   const query='?layout='+layout+'&mode='+mode+(user==='family'?'&player=1':'');
   const original=await h.pdf(path+query,user),repeat=await h.pdf(path+query.replace('&player=1',''));
   assert(original.key.includes('/'+VLAMPIE_PRINT_VERSION+'/vlampie/'+layout+'/'+mode+'/'));
   assert(!game.books.some(book=>original.key.includes(book.token)||original.name.includes(book.token)));
   assert.equal(original.key,repeat.key);
   assert(Buffer.from(original.bytes).equals(repeat.bytes));
   assert.equal((await PDFDocument.load(original.bytes)).getPageCount(),path===singlePath?2:4);
   if(mode==='color'&&layout==='fold')assert.equal((await h.pdf(path,user)).key,original.key);
  }
  await h.denied(path,403,'stranger');
  await h.denied(path,403,'other-host');
  await h.denied(path,401,null);
 }
 assert.equal(h.files.size,12);
 assert.equal(await digest(JSON.stringify(await h.read())),before);
 await h.denied(orderPath+'?player=1',403);
 await h.denied(singlePath+'?player=1',403);
 await h.denied(batchPath,403,'family');
 await h.denied(batchPath+'?player=1',403);
 await h.change(g=>{g.scheduleRevision=2;});
 for(const [path,user] of paths)assert((await h.pdf(path,user)).key.includes('schedule-2'));
 await h.change(g=>{g.rulesPublication.version++;});
 for(const [path,user] of paths)await h.pdf(path,user);
 assert.equal(h.files.size,18);
 await h.change(g=>{g.rulesPublication.contract.rounds[0].title='Afwijkende publicatie';});
 assert.equal((await h.http(orderPath,'family')).status,409);
 for(const [status,damage] of [
  [403,g=>{g.orders[0].payment.state='pending';}],[403,g=>{g.orders[0].status='requested';}],
  [409,g=>{g.orders[0].refund={state:'processing'};}],[409,g=>{g.books[1].revokedAt=Date.now();}],
  [409,g=>{g.books[0].admitted=false;}],[409,g=>{g.books[1].orderId=null;}]
 ]){
  await h.change(g=>{
   g.rulesPublication.contract=structuredClone(game.rulesPublication.contract);
   g.books=structuredClone(game.books);
   g.orders=structuredClone(game.orders);
   damage(g);
  });
  for(const [path,user] of paths)await h.denied(path,path===orderPath?status:409,user);
 }
 await h.change(g=>{g.technicalFixture={tag:VLAMPIE_V5_FIXTURE_TAG};});
 for(const [path,user] of paths)await h.denied(path,404,user);
});
