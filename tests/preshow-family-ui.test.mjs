// Real FamilyApp and real in-memory player/Bingo handlers. The YouTube API
// and iframe response are synthetic. No external provider is contacted.
import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium,expect} from '@playwright/test';
import {makeGame,generateBooks} from '../server/bingo-model.js';
import {BingoStore} from '../server/bingo-store.js';
import {handleBingo} from '../server/bingo.js';
import {handleLiveFeed} from '../server/live-feed.js';
import {handlePlayerAuth} from '../server/player-auth.js';
import {createSqliteDatabase} from '../server/node-storage.js';
import {publishGameRules} from '../server/game-rules.js';
import {HARNESS_BROWSER_SIGNAL_OPTIONS} from '../scripts/load/browser-runtime.mjs';
import qrcode from 'qrcode-generator';
const origin='https://preshow-family.invalid',root=new URL('../',import.meta.url).pathname;
let compiled;
async function assets(){
 if(compiled)return compiled;
 const result=await build({stdin:{resolveDir:root,loader:'jsx',contents:`import React from 'react';import {createRoot} from 'react-dom/client';import Family from './components/FamilyEntry.jsx';createRoot(document.getElementById('root')).render(<Family/>);`},bundle:true,minify:true,write:false,external:['/assets/*'],outdir:'out',format:'esm',target:'es2022',logLevel:'silent',define:{'process.env.NODE_ENV':'"production"'}});
 return compiled=result.outputFiles;
}
const scenarios=[{width:360,showState:'draft'},{width:650,showState:'draft'},{width:651,showState:'draft'},{width:390,showState:'draft'},{width:1366,showState:'draft'},{width:390,showState:'running'},{width:390,showState:'archived'},{width:390,showState:'finished'},{width:390,showState:'cancelled'},{width:390,showState:'webrtc'},{width:390,showState:'other-brand-draft'}];
for(const {width,showState} of scenarios)test(`family ${width}px ${showState} keeps the correct single receiver and original book history`,async t=>{
 const bundle=await assets(),browser=await chromium.launch({headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS});
 const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'}),DB=createSqliteDatabase(':memory:'),store=new BingoStore(DB),accountId=crypto.randomUUID(),profileId=crypto.randomUUID();
 t.after(async()=>{try{await page.unrouteAll({behavior:'wait'});}finally{try{await browser.close();}finally{DB.close();}}});
 const env={DB,AUTH_IDENTITY:{user:accountId,email:'fictieve-ouder@example.invalid',method:'supabase'}};
 await store.editFamily(accountId,'fictieve-ouder@example.invalid',family=>Object.assign(family,{ownerName:'Testouder',onboardingComplete:true,accountProfileId:profileId,profiles:[{id:profileId,name:'Testouder',age:38}]}));
 const game=makeGame({title:'Fictieve voorfase',brandId:showState==='webrtc'?'milo':showState==='other-brand-draft'?'milo':'vlampie',date:'2029-12-31T11:00',timeZone:'Europe/Amsterdam'},crypto.randomUUID(),origin);
 game.settings.youtubeId='QA012345678';publishGameRules(game);generateBooks(game,2,crypto.randomUUID());Object.assign(game.books[0],{accountId,profileId,name:'Testouder',age:38});
 if(showState==='archived')game.v5Operations={revision:1,archive:{at:Date.now(),by:game.ownerId}};
 if(showState==='running'){game.status='running';game.startedAt=Date.now();}
 if(['finished','cancelled'].includes(showState)){game.status='finished';game.finishedAt=Date.now();if(showState==='cancelled')game.cancelledAt=Date.now();}
 if(showState==='webrtc')game.programBroadcast={version:1,enabled:true,status:'prepared'};
 await store.create(game);
 const errors=[],external=[],writes=[],iframes=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{window.YT={Player:class{constructor(_frame,{events}){queueMicrotask(()=>events.onReady());}getPlayerState(){return 2;}isMuted(){return true;}getVolume(){return 100;}getCurrentTime(){return 0;}getDuration(){return 0;}destroy(){}pauseVideo(){}mute(){}}};});
 await page.routeWebSocket('**/*',socket=>socket.close());
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;
  if(url.origin==='https://www.youtube-nocookie.com'&&path==='/embed/QA012345678'){iframes.push(url.href);return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fictieve uitzending</title><p>Lokale iframefixture</p>'});}
  if(url.origin!==origin){external.push(url.origin);return route.abort();}
  const file=bundle.find(item=>item.path.endsWith(path));if(file)return route.fulfill({contentType:path.endsWith('.css')?'text/css':'text/javascript',body:Buffer.from(file.contents)});
  if(path==='/spelen')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/stdin.css"><div id="root"></div><script src="/stdin.js" type="module"></script></html>'});
  if(path.startsWith('/assets/'))return route.fulfill({path:'public'+path}).catch(()=>route.fulfill({status:404}));
  if(path==='/api/auth/session')return route.fulfill({json:{authenticated:true,role:'player',configured:true}});
  if(path==='/api/broadcast/'+game.id+'/status')return route.fulfill({json:{enabled:true,providerConfigured:true,state:'waiting',hls:{available:false},serverTime:Date.now()}});
  if(path==='/api/broadcast/'+game.id+'/token'){writes.push({path,method:request.method()});return route.fulfill({status:503,json:{error:{message:'Fictieve WebRTC is onderbroken. Geen providercontact.'}}});}
  if(path==='/api/live-calls')return route.fulfill({json:{calls:[],call:null,serverTime:Date.now()}});
  if(!path.startsWith('/api/'))return route.fulfill({status:404});
  if(request.method()!=='GET')writes.push({path,method:request.method()});
  // Keep the QR refresh in flight long enough to expose a receiver unmount.
  if(width===390&&showState==='draft'&&path.endsWith('/live'))await new Promise(resolve=>setTimeout(resolve,150));
  const handler=path.startsWith('/api/player/')?handlePlayerAuth:path.endsWith('/live')?handleLiveFeed:handleBingo;
  const response=await handler(new Request(request.url(),{method:request.method(),headers:await request.allHeaders(),body:request.postDataBuffer()}),env);
  return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 });
 await page.goto(origin+'/spelen?spel='+game.id);
 const stream=page.locator('iframe[src*="youtube-nocookie.com/embed/QA012345678"]');
 if(showState==='running'){
  await expect(stream).toBeVisible();const receiverElement=await stream.elementHandle();
  await page.getByRole('navigation',{name:'Familie-app'}).getByRole('button',{name:'Boekjes',exact:true}).click();
  await page.getByRole('button',{name:'Open QR-scanner',exact:true}).click();
  const photo=qrcode(0,'M');photo.addData(origin+'/spelen?spel='+game.id+'&boek='+encodeURIComponent(game.books[0].token));photo.make();
  await page.locator('input[type=file][accept="image/*"]').setInputFiles({name:'eigen-proefboekje.gif',mimeType:'image/gif',buffer:Buffer.from(photo.createDataURL(6,4).split(',')[1],'base64')});
  const dialog=page.getByRole('dialog',{name:'Een eigen boekje voor iedere speler.',exact:true});
  await expect(dialog.getByRole('button',{name:'Koppel dit boekje',exact:true})).toBeEnabled();
  await dialog.getByRole('button',{name:'Koppel dit boekje',exact:true}).click();await expect(dialog).toBeHidden();
  assert(await stream.evaluate((el,original)=>el===original,receiverElement),'a running-show rescan returns through the existing receiver');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('vlampie-pending-book')),null);
  await page.getByRole('navigation',{name:'Familie-app'}).getByRole('button',{name:'Spelen',exact:true}).click();
  await expect(page.getByRole('region',{name:'Jouw speelkaart',exact:true})).toBeVisible();
  const saved=(await store.game(game.id)).data;assert.deepEqual(saved.books,game.books);assert.deepEqual(saved.state,game.state);assert.equal(saved.status,'running');assert.equal(saved.startedAt,game.startedAt);assert.deepEqual(writes,[{path:'/api/bingo/games/'+game.id+'/register',method:'POST'}]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);return;
 }
 if(showState!=='draft'){
  await expect(page.getByRole('navigation',{name:'Familie-app'})).toBeVisible();
  if(showState==='webrtc'){const receiver=page.getByLabel('Rechtstreekse showuitzending');await expect(receiver).toBeVisible();await expect(receiver).toContainText('Fictieve WebRTC is onderbroken');await expect(page.locator('.fam-program-video')).toHaveCount(1);}
  await page.getByRole('navigation',{name:'Familie-app'}).getByRole('button',{name:'Boekjes',exact:true}).click();await expect(page.getByRole('heading',{name:'Mijn boekjes',exact:true})).toBeVisible();await expect(page.locator('.fam-book')).toHaveCount(1);
  await expect(stream).toHaveCount(0);assert.equal(iframes.length,0);assert.deepEqual((await store.game(game.id)).data.books,game.books);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert(writes.every(write=>showState==='webrtc'&&write.path==='/api/broadcast/'+game.id+'/token'));return;
 }
 await expect(stream).toHaveCount(1);await expect(stream).toBeVisible();const receiverElement=await stream.elementHandle();
 assert(Date.parse(game.date)>Date.now(),'the player is available before the future scheduled show time');
 assert.equal((await store.game(game.id)).data.status,'draft');assert.equal((await store.game(game.id)).data.startedAt,undefined);
 await page.getByRole('navigation',{name:'Familie-app'}).getByRole('button',{name:'Boekjes',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Mijn boekjes',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Boekje koppelen',exact:true})).toBeEnabled();await expect(stream).toHaveCount(1);
 await expect(stream).toBeVisible();assert(await stream.evaluate((el,original)=>el===original,receiverElement),'book navigation retains the actual receiver element');
 const qr=page.getByRole('button',{name:'Open QR-scanner',exact:true});await qr.scrollIntoViewIfNeeded();
 assert(await qr.evaluate(el=>{const r=el.getBoundingClientRect();return [[r.x+r.width/2,r.y+r.height/2],[r.x+r.width/2,r.y+4],[r.right-4,r.y+r.height/2],[r.x+r.width/2,r.bottom-4],[r.x+4,r.y+r.height/2]].every(([x,y])=>{const hit=document.elementFromPoint(x,y);return hit===el||el.contains(hit);});}),'QR centre and edges must reach the control rather than the receiver');

 await page.getByRole('button',{name:'Boekje koppelen',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Een eigen boekje voor iedere speler.',exact:true});await expect(dialog.getByRole('button',{name:'Koppel dit boekje',exact:true})).toBeEnabled();await dialog.getByRole('button',{name:'Sluiten',exact:true}).click();
 await page.getByRole('navigation',{name:'Familie-app'}).getByRole('button',{name:'Spelen',exact:true}).click();await expect(stream).toBeVisible();await expect(stream).toHaveCount(1);await expect(page.locator('.fam-program-video')).toHaveCount(0);
 if(width===390){
  await page.getByRole('navigation',{name:'Familie-app'}).getByRole('button',{name:'Boekjes',exact:true}).click();
  await qr.click();
  const photo=qrcode(0,'M');photo.addData(origin+'/spelen?spel='+game.id+'&boek='+encodeURIComponent(game.books[0].token));photo.make();
  await page.locator('input[type=file][accept="image/*"]').setInputFiles({name:'eigen-proefboekje.gif',mimeType:'image/gif',buffer:Buffer.from(photo.createDataURL(6,4).split(',')[1],'base64')});
  const link=page.getByRole('dialog',{name:'Een eigen boekje voor iedere speler.',exact:true});
  await expect(link.getByRole('button',{name:'Koppel dit boekje',exact:true})).toBeEnabled();
  assert(await stream.evaluate((el,original)=>el===original,receiverElement),'same-show QR refresh must retain the programme receiver');
  await link.getByRole('button',{name:'Koppel dit boekje',exact:true}).click();await expect(link).toBeHidden();
  await page.getByRole('navigation',{name:'Familie-app'}).getByRole('button',{name:'Spelen',exact:true}).click();
  assert(await stream.evaluate((el,original)=>el===original,receiverElement),'registration confirmation must retain the same receiver');
  assert.deepEqual(writes,[{path:'/api/bingo/games/'+game.id+'/register',method:'POST'}]);
 }else assert.deepEqual(writes,[]);
 assert.equal((await store.game(game.id)).data.status,'draft');assert.equal(iframes.length,1,'book navigation and a same-show QR keep the one programme receiver');assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
});
