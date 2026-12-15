import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGame,familyDefault,assertOwnedBook} from '../server/bingo-model.js';
import {createOrder,setPaymentLink,confirmOrderPayment,fulfillOrder,reconcileOrderPayment,assertOrderBookIntegrity,assertOrderStartReady,orderDownloadReady} from '../server/bingo-order-model.js';
import {publishGameRules} from '../server/game-rules.js';
import {BingoStore} from '../server/bingo-store.js';
import {createSqliteDatabase} from '../server/node-storage.js';

function fixture(brandId){
 const owner=crypto.randomUUID(),accountId=crypto.randomUUID(),game=makeGame({title:'Besloten restitutieproef',brandId,date:new Date(Date.now()+86400000).toISOString()},owner,'https://milo-staging.dgwebservices.nl'),family=familyDefault('fictief@example.invalid');family.profiles.push({id:crypto.randomUUID(),name:'Proefkind',age:9});game.ordering={enabled:true,unitPriceCents:250,maxQuantity:30};publishGameRules(game);
 const order=createOrder(game,family,{accountId,email:family.email,requestId:crypto.randomUUID(),quantity:1,profileIds:[family.profiles[0].id],fulfillmentChoice:'print'});
 setPaymentLink(game,order,{paymentUrl:'https://bunq.me/o/fictieve-proef',amountCents:250});confirmOrderPayment(game,order,{confirm:true,hostId:owner});fulfillOrder(game,family,order,{hostId:owner});
 return {game,family,owner,accountId,order,book:game.books[0]};
}
for(const brand of ['milo','vlampie'])test(brand+': refund withdraws issued card atomically, preserves identity, cannot reprint/claim/reissue, and verified retry never reopens refund',async t=>{
 const h=fixture(brand),DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const store=new BingoStore(DB);await store.create(h.game);const identity=structuredClone(h.book);
 assert(orderDownloadReady(h.game,h.order));
 const start=()=>store.mutate(h.game.id,{requestId:'same-refund-start'},game=>reconcileOrderPayment(game,game.orders[0],{operation:'refund-start',hostId:h.owner}));
 await Promise.all([start(),start()]);let game=(await store.game(h.game.id)).data,order=game.orders[0];assert.equal(order.status,'cancelled');assert.equal(order.refund.state,'processing');assert.equal(order.financialHistory.filter(e=>e.operation==='refund-start').length,1);assert(!orderDownloadReady(game,order));assert.equal(game.books[0].admitted,false);assert(game.books[0].revokedAt);assert.equal(game.books[0].token,identity.token);assert.deepEqual(game.books[0].cards,identity.cards);assert.equal(game.books[0].accountId,identity.accountId);
 assert.throws(()=>assertOwnedBook(game,h.accountId,h.book.id));assert.throws(()=>assertOrderBookIntegrity(game,game.books[0],{download:true}));assert.throws(()=>assertOrderStartReady(game),{code:'orders_unresolved'});
 assert.throws(()=>fulfillOrder(game,h.family,order,{hostId:h.owner}));
 await store.mutate(game.id,{},g=>reconcileOrderPayment(g,g.orders[0],{operation:'refund-confirm',hostId:h.owner,evidence:{reference:'fictieve-terugbetaling',amountCents:250,currency:'EUR',orderNumber:order.number}}));
 game=(await store.game(game.id)).data;assert.equal(game.orders[0].refund.state,'verified');assertOrderStartReady(game);
 const before=JSON.stringify(game);reconcileOrderPayment(game,game.orders[0],{operation:'refund-start',hostId:h.owner});assert.equal(JSON.stringify(game),before);assert(!orderDownloadReady(game,game.orders[0]));assert.equal(game.books.length,1);
});
test('refund does not mutate an active game or its existing card; legacy unsafe refund state fails integrity checks',()=>{
 const h=fixture('vlampie');h.game.status='running';const before=JSON.stringify(h.game);assert.throws(()=>reconcileOrderPayment(h.game,h.order,{operation:'refund-start',hostId:h.owner}),{code:'refund_show_running'});assert.equal(JSON.stringify(h.game),before);
 h.order.refund={state:'verified',amountCents:250,currency:'EUR'};assert.throws(()=>assertOrderBookIntegrity(h.game,h.book),{code:'order_refund'});assert.equal(orderDownloadReady(h.game,h.order),false);
});
