import {store as localStorage} from '../storage.js';
/** Shared browser-local order examples. Never sends mail, fetches payment links
 * or creates a valid game entitlement. The real order server is independent. */
export const ORDER_DEMO_KEY='bingoshow-sites-bestellingen-v3';
export const ORDER_DEMO_EVENT='mf-orders-demo-change';
export const ORDER_DEMO_ACCOUNT='family-demo-account';
export const ORDER_DEMO_SHOW='vlampie-order-demo-show';
const copy=value=>structuredClone(value);
let fallback;
const now=()=>Date.now();
const profileInfo=id=>id==='noor-demo'?{name:'Noor',age:8}:id==='sem-demo'?{name:'Sem',age:6}:{name:'',age:null};
function demoCard(seed){
 let n=seed>>>0;const next=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;},card=Array(25);
 for(let col=0;col<5;col++){
  const nums=Array.from({length:15},(_,i)=>col*15+i+1);
  for(let i=nums.length-1;i>0;i--){const j=Math.floor(next()*(i+1));[nums[i],nums[j]]=[nums[j],nums[i]];}
  for(let row=0;row<5;row++)card[row*5+col]=row===2&&col===2?0:nums[row];
 }return card;
}
export function makeOrderDemoBooks(order,startTicket=2041){
 const seed=[...order.id].reduce((sum,c)=>(Math.imul(sum,31)+c.charCodeAt(0))>>>0,17);
 return Array.from({length:order.quantity},(_,i)=>{
  const profileId=order.profileIds?.[i]||null,profile=profileInfo(profileId),id=order.id+'-boek-'+(i+1),ticket=String(startTicket+i);
  return {id,ticket,code:'DEMO'+ticket,token:'ongeldig-voorbeeld-'+id,accountId:order.accountId,profileId,name:order.profileNames?.[i]||profile.name,age:order.profileAges?.[i]??profile.age,admitted:!!profileId,issueStatus:profileId?'assigned':'paid-ready',batchId:'demo-batch-'+order.id,orderId:order.id,cards:Array.from({length:4},(_,r)=>demoCard(seed+i*137+r*311)),simulated:true};
 });
}
export function demoShowDate(brandId, now=Date.now()){
 const day=offset=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now+offset*86400000));
 if(brandId==='finished')return day(-7)+'T13:30';
 if(brandId==='vlampie'){
   const year=Math.max(2026,Number(day(0).slice(0,4)));
   const passed=Date.parse(year+'-12-31T14:00:00+01:00')<=now;
   return (year+Number(passed))+'-12-31T14:00';
 }
 return day(14)+'T14:00';
}
function seedState(){
 const time=now(),config={enabled:true,unitPriceCents:350,maxQuantity:30,description:'Eén boekje bevat vier bingokaarten voor vier rondes. Kies zelf printen of ophalen.'};
 const show={id:ORDER_DEMO_SHOW,title:'Vlampie’s Oudejaarsbingo',date:demoShowDate('vlampie',time),status:'draft',brandId:'vlampie',roundCount:4,config:copy(config),ordering:copy(config),available:true};
 const common={accountId:ORDER_DEMO_ACCOUNT,customerName:'Familie Jansen',email:'familie.jansen@voorbeeld.invalid',show:{id:show.id,title:show.title,date:show.date,brandId:show.brandId,roundCount:4},quantity:2,profileIds:['noor-demo','sem-demo'],amountCents:700,bookIds:[],books:[],note:'',paymentUrl:'',paymentMail:{status:'queued'},readyMail:{status:'queued'},simulated:true};
 const requested={fulfillmentChoice:'print',status:'requested'},
       pending={fulfillmentChoice:'pickup',status:'payment_pending'},
       reported={fulfillmentChoice:'both',status:'payment_reported',paymentReportedAt:time-10*60000,paymentMail:{status:'simulated',sentAt:time-43*60000}},
       fulfilled={fulfillmentChoice:'pickup',status:'fulfilled',createdAt:time-86400000,approvedAt:time-23*3600000,paymentMail:{status:'simulated',sentAt:time-86400000},readyMail:{status:'simulated',sentAt:time-23*3600000}};
 const rows=[
   {...requested,id:'vlampie-order-nieuw',reference:'VL-DEMO-1046',createdAt:time-8*60000,fulfillmentChoice:'both'},
   {...pending,id:'vlampie-order-betalen',reference:'VL-DEMO-1047',createdAt:time-33*60000,paymentUrl:'https://bunq.me/o/VoorbeeldCode1047',paymentMail:{status:'simulated',sentAt:time-28*60000}},
   {...fulfilled,id:'vlampie-order-klaar',reference:'VL-DEMO-1048',profileIds:['noor-demo',null],paymentUrl:'https://bunq.me/o/VoorbeeldCode1048'},
   {...reported,id:'vlampie-order-controle',accountId:'demo-1',customerName:'Familie Bakker',email:'familie.bakker@example.invalid',reference:'VL-DEMO-1049',profileIds:[null,null],createdAt:time-49*60000,paymentUrl:'https://bunq.me/o/VoorbeeldCode1049'},
   {...requested,id:'vlampie-order-print',accountId:'demo-2',customerName:'Familie Vermeer',email:'familie.vermeer@example.invalid',reference:'VL-DEMO-1050',quantity:3,amountCents:1050,profileIds:[null,null,null],createdAt:time-18*60000},
   {...fulfilled,id:'vlampie-order-uitgifte',accountId:'demo-3',customerName:'Familie Visser',email:'familie.visser@example.invalid',reference:'VL-DEMO-1051',quantity:1,amountCents:350,profileIds:[null],createdAt:time-20*3600000,approvedAt:time-17*3600000,paymentUrl:'https://bunq.me/o/VoorbeeldCode1051',paymentMail:{status:'simulated',sentAt:time-19*3600000},readyMail:{status:'simulated',sentAt:time-17*3600000}}
 ];
 const orders=rows.map(row=>({...copy(common),...row})),booksByOrder={};
 for(const ready of orders.filter(o=>o.status==='fulfilled')){const books=makeOrderDemoBooks(ready,2041+Object.values(booksByOrder).flat().length);
 booksByOrder[ready.id]=books;ready.bookIds=books.map(b=>b.id);ready.payment={state:'verified',verifiedAt:ready.approvedAt,verifiedBy:'demo-beheer'};ready.issuance={state:'ready',error:null,canRetry:false};ready.downloadReady=true;ready.books=books.map(({cards,token,code,...book})=>book);
 }
 return {version:1,orders,shows:[show],booksByOrder,manualBooks:{}};
}
export function readOrderDemo(_context={}){
 try{const stored=JSON.parse(localStorage?.getItem(ORDER_DEMO_KEY)||'null');if(stored?.version===1&&Array.isArray(stored.orders)&&Array.isArray(stored.shows)&&stored.booksByOrder)return projectState(stored);}catch{}
 fallback??=seedState();return projectState(fallback);
}
function projectState(state){const projected=copy(state);
 projected.shows=projected.shows.filter(row=>row.brandId==='vlampie');
 projected.orders=projected.orders.filter(row=>row.show?.brandId==='vlampie');
 for(const show of projected.shows){
   if(show.status==='draft'&&Date.parse(show.date)<Date.now()){
     show.date=demoShowDate(show.brandId);
     for(const order of projected.orders)if(order.show.id===show.id)order.show.date=show.date;
   }
 }
 for(const show of projected.shows){
   const cutoff=show.config?.deadline;
   if(cutoff&&Date.parse(cutoff)<=Date.now())show.available=false;
 }
 for(const order of projected.orders){order.fulfillmentChoice=['print','pickup','both'].includes(order.fulfillmentChoice)?order.fulfillmentChoice:'unknown';if(order.status==='fulfilled'&&!order.payment){order.payment={state:'verified',verifiedAt:order.approvedAt,verifiedBy:'demo-beheer'};order.issuance={state:'ready',error:null,canRetry:false};order.downloadReady=order.books?.length===order.quantity;}}return projected;}
function persist(state){
 fallback=copy(state);try{localStorage?.setItem(ORDER_DEMO_KEY,JSON.stringify(state));}catch{}
 if(typeof globalThis.dispatchEvent==='function'&&typeof CustomEvent==='function')globalThis.dispatchEvent(new CustomEvent(ORDER_DEMO_EVENT));
 return copy(state);
}
export function mutateOrderDemo(operation,context={}){const state=readOrderDemo(context);operation(state);return persist(state);}
export function resetOrderDemo(){return persist(seedState());}
