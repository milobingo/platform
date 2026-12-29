// Real Chromium and production React with isolated fictitious responses.
// This does not prove provider transmission or physical OBS/TV playback.
import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium,expect} from '@playwright/test';
import {preShowRemaining,preShowClock,preShowStartIndex,preShowBlocksStart} from '../frontend/preshow-view.js';
import {HARNESS_BROWSER_SIGNAL_OPTIONS} from '../scripts/load/browser-runtime.mjs';
const origin='https://preshow-ui.invalid',gameId=crypto.randomUUID(),clientId=crypto.randomUUID();
const root=new URL('../',import.meta.url).pathname;
let compiled;
async function assets(){
 if(compiled)return compiled;
 const result=await build({stdin:{resolveDir:root,loader:'jsx',contents:`
  import React from 'react';import {createRoot} from 'react-dom/client';
  import PreShowControls from './frontend/PreShowControls.jsx';
  import {connect} from './momenten/live.js';
  connect('${gameId}','${clientId}');
  const root=createRoot(document.getElementById('root'));window.__unmount=()=>root.unmount();root.render(<main className="rn"><PreShowControls s={{game:{id:'${gameId}',brandId:'vlampie',status:'draft'},working:false}} engine={window.__engine} readOnly={window.__readOnly} onStart={()=>window.__starts++} startBlocked={false}/></main>);
 `},bundle:true,format:'iife',write:false,outfile:'/tmp/preshow-ui.js',target:'es2022',logLevel:'silent'});
 return compiled={js:result.outputFiles.find(file=>file.path.endsWith('.js')).text,css:result.outputFiles.find(file=>file.path.endsWith('.css'))?.text||''};
}
async function fixture(t,{width=390,readOnly=false}={}){
 const bundle=await assets(),browser=await chromium.launch({headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width,height:1000},serviceWorkers:'block'}),requests=[],errors=[],external=[];
 let fail=false,hold=null,holdMedia=null;
 const mediaRequests=[],assetId='a'.repeat(64),media={version:1,gameId,revision:1,assets:[{id:'a'.repeat(64),name:'Fictieve introfilm',kind:'video',mime:'video/mp4',size:1024}],queue:[]};
 const preShow={version:1,revision:0,available:true,active:false,mode:'wait',countdown:{durationMs:300000,status:'idle',remainingMs:300000,endsAt:null,startedAt:null,pausedAt:null},intro:null};
 const response=()=>({serverTime:Date.now(),moment:{preShow:structuredClone(preShow),screens:{start:{title:'Welkom',line:'We beginnen zo.'}},cues:[],messages:[]}});
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==origin){external.push(url.origin);return route.abort();}
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:#111b2c;color:white;font:14px system-ui}main{padding:10px;max-width:1000px}button{max-width:100%}</style><link rel="stylesheet" href="/ui.css"><div id="root"></div><script>window.__starts=0;window.__readOnly='+JSON.stringify(readOnly)+';window.__controlActions=[];window.__engine={game:{id:"'+gameId+'",brandId:"vlampie",status:"draft"},clientId:"'+clientId+'",bridge:{id:"'+crypto.randomUUID()+'",generation:7,routing:false,async connect(){window.__controlActions.push("producer-connect")},async route(value){this.routing=value;window.__controlActions.push("route")}},async post(action){window.__controlActions.push(action)},emit(){},async flushPreparation(){}};</script><script src="/ui.js"></script>'});
  if(url.pathname==='/ui.js')return route.fulfill({contentType:'text/javascript',body:bundle.js});
  if(url.pathname==='/ui.css')return route.fulfill({contentType:'text/css',body:bundle.css});
  if(url.pathname==='/api/bingo/games/'+gameId+'/moments'){
   if(request.method()==='GET')return route.fulfill({json:response()});
   const body=request.postDataJSON();requests.push(body);assert.equal(request.headers()['x-vlampie-bingo'],'1');assert.equal(body.regieId,clientId);assert.match(body.requestId,/^[a-f0-9-]{36}$/);
   if(fail){fail=false;return route.fulfill({status:409,json:{error:{code:'moment_state',message:'Een ander venster heeft de voorfase gewijzigd.'}}});}
   if(hold){hold.route=route;return;}
   assert.equal(body.action.type,'preshow');assert.equal(body.action.expectedRevision,preShow.revision);const command=body.action.command;preShow.revision++;preShow.active=true;
   if(command==='intro'){preShow.mode='intro';preShow.intro={intentId:crypto.randomUUID(),requestedAt:Date.now(),status:'requested'};}
   else if(command==='wait'){preShow.mode='wait';if(preShow.countdown.status==='running')Object.assign(preShow.countdown,{status:'paused',remainingMs:Math.max(0,preShow.countdown.endsAt-Date.now()),endsAt:null});}
   else if(command==='countdown-start'||command==='countdown-resume'){preShow.mode='countdown';Object.assign(preShow.countdown,{status:'running',endsAt:Date.now()+preShow.countdown.remainingMs});}
   else if(command==='countdown-pause')Object.assign(preShow.countdown,{status:'paused',remainingMs:Math.max(0,preShow.countdown.endsAt-Date.now()),endsAt:null});
   else if(command==='countdown-reset'){preShow.mode='countdown';Object.assign(preShow.countdown,{status:'idle',remainingMs:300000,endsAt:null});}
   else throw Error('Unexpected pre-show command '+command);
   return route.fulfill({json:response()});
  }
  if(url.pathname==='/api/vlampie-v5/media'){
   if(request.method()==='GET')return route.fulfill({json:media});
   const body=request.postDataJSON();mediaRequests.push(body);assert.equal(request.headers()['x-vlampie-v5'],'1');assert.equal(body.clientId,clientId);assert.equal(body.generation,7);assert.match(body.requestId,/^[a-f0-9-]{36}$/);
   assert.equal(body.cueId,'preshow-intro:'+preShow.intro.intentId);let entry=media.queue.find(item=>item.cueId===body.cueId);
   if(body.action==='queue'){assert.equal(body.assetId,assetId);assert.equal(body.target,'program');if(!entry){entry={id:crypto.randomUUID(),cueId:body.cueId,assetId,target:'program',status:'queued',requestedStatus:null};media.queue.push(entry);}}
   else if(body.action==='prepare'){entry.preparation={id:crypto.randomUUID(),status:'requested'};}
   else if(body.action==='take'){assert.equal(body.preparationId,entry.preparation.id);assert.equal(entry.preparation.status,'ready');entry.playbackId=crypto.randomUUID();entry.requestedStatus='playing';}
   else if(body.action==='abort'){entry.status='aborted';entry.requestedStatus='paused';}
   else throw Error('Unexpected media action '+body.action);media.revision++;if(holdMedia?.action===body.action){holdMedia.route=route;return;}return route.fulfill({json:media});
  }
  return route.fulfill({status:404,json:{error:{message:'Only isolated pre-show HTTP is allowed.'}}});
 });
 await page.goto(origin);await expect(page.getByRole('button',{name:'WACHTBEELD',exact:true})).toBeVisible();
 return {page,requests,mediaRequests,media,holdMedia:action=>{holdMedia={action};},heldMedia:()=>holdMedia?.route,releaseMedia:async()=>{if(holdMedia?.route)await holdMedia.route.fulfill({json:media}).catch(()=>{});holdMedia=null;},errors,external,preShow,confirmIntro:state=>{const entry=media.queue.at(-1);entry.status=state;entry.requestedStatus=state==='playing'?'playing':null;preShow.intro.status=state;if(state==='playing')preShow.intro.startedAt=Date.now();if(state==='ended')preShow.intro.endedAt=Date.now();preShow.revision++;media.revision++;},failNext:()=>{fail=true;},holdNext:()=>{hold={};},held:()=>hold?.route,release:async()=>{if(hold?.route)await hold.route.fulfill({json:response()});hold=null;}};
}

test('confirmed clock follows server deadline, stays paused and never derives show start from zero',()=>{
 const value={countdown:{status:'running',remainingMs:300000,endsAt:61000}};
 assert.equal(preShowClock(value,1000),'01:00');assert.equal(preShowClock(value,61000),'00:00');assert.equal(preShowRemaining(value,90000),0);
 value.countdown={status:'paused',remainingMs:10999,endsAt:null};assert.equal(preShowClock(value,1000),'00:11');assert.equal(preShowClock(value,100000000),'00:11');
 const game={plan:{blocks:[{type:'countdown'},{type:'welcome'},{type:'round'}]}};
 assert.equal(preShowStartIndex(game,null),0);assert.equal(preShowStartIndex(game,{active:true}),1);assert.equal(game.plan.blocks[1].type,'welcome');
 assert.equal(preShowBlocksStart({mode:'intro',intro:{status:'requested'}}),true);assert.equal(preShowBlocksStart({mode:'intro',intro:{status:'playing'}}),true);assert.equal(preShowBlocksStart({mode:'intro',intro:{status:'paused'}}),true);assert.equal(preShowBlocksStart({mode:'intro',intro:{status:'ended'}}),false);assert.equal(preShowBlocksStart({mode:'wait',intro:{status:'paused'}}),false);
});
for(const width of [320,390,1366])test(`pre-show ${width}px keeps wait, countdown and official bingo start separate`,async t=>{
 const h=await fixture(t,{width}),{page}=h,region=page.getByRole('region',{name:'Voor de bingo'}),clock=region.getByLabel('Aftelklok');
 await expect(region.getByRole('button',{name:'WACHTBEELD',exact:true})).toBeEnabled();await expect(clock).toHaveText('05:00');
 await region.getByRole('button',{name:'WACHTBEELD',exact:true}).click();await expect(region).toContainText('Wachtbeeld bevestigd.');
 await region.getByRole('button',{name:'AFTELLEN 5 MIN',exact:true}).click();await expect(region).toContainText('Aftellen loopt.');
 assert.equal(await page.evaluate(()=>window.__starts),0);
 await region.getByRole('button',{name:'Pauze aftellen',exact:true}).click();await expect(region).toContainText('Aftellen gepauzeerd.');const paused=await clock.textContent();await page.waitForTimeout(650);await expect(clock).toHaveText(paused);
 await region.getByRole('button',{name:'Hervat aftellen',exact:true}).click();await expect(region).toContainText('Aftellen loopt.');
 await region.getByRole('button',{name:'Reset aftellen',exact:true}).click();await expect(clock).toHaveText('05:00');await expect(region).toContainText('Aftellen staat klaar');
 await page.reload();await expect(clock).toHaveText('05:00');await expect(region).toContainText('Aftellen staat klaar');assert.equal(await page.evaluate(()=>window.__starts),0);
 await region.getByRole('button',{name:'START BINGO',exact:true}).focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>window.__starts),1);
 assert.deepEqual(h.requests.map(item=>item.action.command),['wait','countdown-start','countdown-pause','countdown-resume','countdown-reset']);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(h.errors,[]);assert.deepEqual(h.external,[]);
});
test('a rejected revision is visible and a pending action blocks duplicate clicks',async t=>{
 const h=await fixture(t),region=h.page.getByRole('region',{name:'Voor de bingo'}),wait=region.getByRole('button',{name:'WACHTBEELD',exact:true});
 await expect(wait).toBeEnabled();h.failNext();await wait.click();await expect(region.getByRole('alert')).toHaveText('Een ander venster heeft de voorfase gewijzigd.');assert.equal(await h.page.evaluate(()=>window.__starts),0);
 h.holdNext();await wait.click({clickCount:2});await expect.poll(()=>!!h.held()).toBe(true);await expect(wait).toBeDisabled();assert.equal(h.requests.length,2);await h.release();await expect(wait).toBeEnabled();assert.deepEqual(h.errors,[]);
});
test('read-only cannot change the pre-show or start bingo',async t=>{
 const h=await fixture(t,{readOnly:true}),region=h.page.getByRole('region',{name:'Voor de bingo'});await expect(region.getByRole('button',{name:'WACHTBEELD',exact:true})).toBeDisabled();await expect(region.getByRole('button',{name:'START BINGO',exact:true})).toBeDisabled();assert.equal(h.requests.length,0);assert.equal(await h.page.evaluate(()=>window.__starts),0);
});

test('intro loads separately from TAKE and playing/ended require an output receipt',async t=>{
 const h=await fixture(t),region=h.page.getByRole('region',{name:'Voor de bingo'});
 await region.getByRole('button',{name:'WACHTBEELD',exact:true}).click();
 await region.getByLabel('Opgeslagen introfilm').selectOption('a'.repeat(64));
 const take=region.getByRole('button',{name:'Speel introfilm',exact:true});await expect(take).toBeDisabled();
 await region.getByRole('button',{name:'Intro laden',exact:true}).click();await expect(region).toContainText('Intro wordt ingeladen');
 assert.deepEqual(h.mediaRequests.map(body=>body.action),['queue','prepare']);await expect(region.getByRole('button',{name:'START BINGO',exact:true})).toBeDisabled();assert.equal(await h.page.evaluate(()=>window.__starts),0);
 await expect(take).toBeDisabled();h.media.queue.at(-1).preparation.status='ready';h.media.revision++;
 await expect(take).toBeEnabled();await expect(region).toContainText('Intro ingeladen');await take.click();
 await expect(region).toContainText('Afspelen aangevraagd.');await expect(region).not.toContainText('Intro speelt · bevestigd');
 assert.deepEqual(h.mediaRequests.map(body=>body.action),['queue','prepare','take']);assert.equal(h.requests.filter(body=>body.action.command==='intro').length,1);
 h.confirmIntro('playing');await expect(region).toContainText('Intro speelt · bevestigd door het uitzendvenster.');await expect(take).toBeDisabled();
 h.confirmIntro('ended');await expect(region).toContainText('Intro afgelopen · bevestigd door het uitzendvenster.');await expect(take).toBeDisabled();await expect(region.getByRole('button',{name:'START BINGO',exact:true})).toBeEnabled();
 assert.equal(await h.page.locator('video,audio').count(),0,'the control creates no second media player or programme audio owner');
 assert.equal(await h.page.evaluate(()=>window.__starts),0);assert.deepEqual(h.errors,[]);assert.deepEqual(h.external,[]);
});
test('a paused intro needs a new explicit intent and preparation, with no automatic replay after reload',async t=>{
 const h=await fixture(t),region=h.page.getByRole('region',{name:'Voor de bingo'});
 await region.getByRole('button',{name:'WACHTBEELD',exact:true}).click();await region.getByLabel('Opgeslagen introfilm').selectOption('a'.repeat(64));
 await region.getByRole('button',{name:'Intro laden',exact:true}).click();await expect.poll(()=>h.media.queue.at(-1)?.preparation?.status).toBe('requested');h.media.queue.at(-1).preparation.status='ready';h.media.revision++;
 const take=region.getByRole('button',{name:'Speel introfilm',exact:true});await expect(take).toBeEnabled();await take.click();h.confirmIntro('playing');await expect(region).toContainText('Intro speelt · bevestigd');
 const oldIntent=h.preShow.intro.intentId;h.confirmIntro('paused');await expect(region).toContainText('Kies Intro opnieuw voorbereiden');await expect(take).toBeDisabled();
 const writes=h.mediaRequests.length;await h.page.reload();await expect(region.getByRole('button',{name:'Intro opnieuw voorbereiden',exact:true})).toBeVisible();await expect(take).toBeDisabled();assert.equal(h.mediaRequests.length,writes);
 await region.getByLabel('Opgeslagen introfilm').selectOption('a'.repeat(64));await region.getByRole('button',{name:'Intro opnieuw voorbereiden',exact:true}).click();await expect.poll(()=>h.preShow.intro.intentId!==oldIntent).toBe(true);
 await expect.poll(()=>h.mediaRequests.slice(writes).map(body=>body.action)).toEqual(['queue','prepare']);assert.equal(h.requests.filter(body=>body.action.command==='intro').length,2);assert.equal(await h.page.evaluate(()=>window.__starts),0);assert.deepEqual(h.errors,[]);
});

test('closing while queue acknowledgement is pending cannot start another preparation or TAKE',async t=>{
 const h=await fixture(t),region=h.page.getByRole('region',{name:'Voor de bingo'});
 await region.getByRole('button',{name:'INTROFILM',exact:true}).click();await region.getByLabel('Opgeslagen introfilm').selectOption('a'.repeat(64));
 h.holdMedia('queue');await region.getByRole('button',{name:'Intro laden',exact:true}).click();await expect.poll(()=>!!h.heldMedia()).toBe(true);
 await h.page.evaluate(()=>window.__unmount());await h.releaseMedia();await h.page.waitForTimeout(100);
 assert.deepEqual(h.mediaRequests.map(body=>body.action),['queue']);assert.equal(await h.page.evaluate(()=>window.__starts),0);assert.deepEqual(h.errors,[]);
});
