import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
import {mkdir,writeFile} from 'node:fs/promises';
import {deckFixture} from '../helpers/regiedeck-fixture.mjs';
import {handleVlampieV5Remote} from '../../server/vlampie-v5-remote.js';
const origin='https://milo-staging.dgwebservices.nl';
let bundle;
async function mount(page,info,{draft=false,paired=true,studio=null}={}){
 const cleanups=[];const h=await deckFixture({after:fn=>cleanups.push(fn)},{draft}),errors=[],writes=[],proof={realHandlers:true,realSqlite:true,syntheticAuthentication:true,physicalTablet:false,Windows:false,OBS:false,Unreal:false};
 if(!bundle)bundle=build({entryPoints:['tests/browser/fixtures/regiedeck.jsx'],bundle:true,write:false,outfile:'/tmp/regiedeck-browser.js',target:'es2022',logLevel:'silent'});
 const files=(await bundle).outputFiles,js=files.find(f=>f.path.endsWith('.js')).text,css=files.find(f=>f.path.endsWith('.css')).text;
 const status={offline:false,loseBefore:false,loseAfter:false,wrongShow:false,studio};proof.syntheticStudioReadback=!!studio;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname==='/regiedeck')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="nl"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style><link rel="stylesheet" href="/deck.css"><body><div id="root"></div><script src="/deck.js"></script>'});
  if(url.pathname==='/deck.js')return route.fulfill({contentType:'text/javascript',body:js});if(url.pathname==='/deck.css')return route.fulfill({contentType:'text/css',body:css});
  if(url.pathname==='/api/regiedeck'){
   if(status.offline)return route.fulfill({status:503,json:{error:{message:'Proefverbinding onderbroken'}}});
   const body=request.method()==='POST'?request.postDataJSON():undefined;
   if(body?.action==='command'){writes.push(body);if(status.loseBefore){status.loseBefore=false;return route.abort();}}
   const req=new Request(request.url(),{method:request.method(),headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-V5':'1'},...(body?{body:JSON.stringify(body)}:{})});
   const response=await handleVlampieV5Remote(req,h.env),json=await response.json();
   if(status.studio&&!body&&json.deck)json.deck.studio=status.studio;
   if(status.wrongShow&&!body)json.gameId='10000000-0000-4000-8000-000000000001';
   if(body?.action==='command'&&status.loseAfter){status.loseAfter=false;return route.abort();}
   return route.fulfill({status:response.status,json});
  }
  return route.fulfill({status:404,json:{error:{message:'Geen proefroute'}}});
 });
 let token;if(paired){const view=await h.view();token=(await h.remote({action:'grant',expectedRevision:view.revision,expectedStateVersion:view.stateVersion})).token;}
 await page.goto(origin+'/regiedeck?game='+h.game.id);await expect(page.locator('.regiedeck')).toHaveAttribute('data-connection','fresh');
 if(paired){await page.getByRole('button',{name:'TECHNIEK',exact:true}).click();await page.getByLabel('Eenmalige tabletcode').fill(token);await page.getByRole('button',{name:'Koppel dit tablet',exact:true}).click();await expect(page.locator('.deck-footer')).toContainText('Bediening via regietafel');await page.getByRole('button',{name:'TERUG / HOME',exact:true}).click();}
 const finish=async name=>{const directory='/dev/shm/vlampie-regiedeck-qa/browser';await mkdir(directory,{recursive:true});await page.screenshot({path:directory+'/'+name+'.png',fullPage:true});proof.errors=errors;proof.writes=writes.map(({token:secret,...body})=>body);proof.viewport=page.viewportSize();await writeFile(directory+'/'+name+'.json',JSON.stringify(proof,null,2));expect(errors).toEqual([]);for(const cleanup of cleanups)cleanup();};
 return {...h,status,writes,finish};
}
for(const viewport of [{width:1280,height:800},{width:1024,height:600},{width:1920,height:1080},{width:390,height:844},{width:320,height:740}])test('actual deck responsive touch layout '+viewport.width,async({page},info)=>{
 await page.setViewportSize(viewport);const h=await mount(page,info,{paired:false});await expect(page.locator('.deck-grid .deck-key')).toHaveCount(15);expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
 if(viewport.width>=900)expect(await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight)).toBeLessThanOrEqual(1);
 const boxes=await page.locator('.deck-key').evaluateAll(nodes=>nodes.map(n=>({width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height})));for(const box of boxes){expect(box.width).toBeGreaterThanOrEqual(48);expect(box.height).toBeGreaterThanOrEqual(48);}
 await expect(page.getByRole('button',{name:'VOLGENDE BAL',exact:true})).toBeDisabled();await expect(page.locator('.deck-monitor')).toContainText(['Geen videofeed gemeld','Geen videofeed gemeld']);await h.finish('viewport-'+viewport.width);
});
test('double tap needs confirmation and creates one real durable command, then actual server commit becomes visible',async({page},info)=>{
 await page.setViewportSize({width:1280,height:800});const h=await mount(page,info);const draw=page.getByRole('button',{name:'VOLGENDE BAL',exact:true});await expect(draw).toBeEnabled();await draw.evaluate(n=>{n.click();n.click();});expect(h.writes).toHaveLength(0);await expect(page.getByRole('dialog')).toBeVisible();const confirm=page.getByRole('button',{name:'Bevestig één nieuwe bal trekken',exact:true});await confirm.evaluate(n=>{n.click();n.click();});await expect.poll(()=>h.writes.length).toBe(1);await expect(draw).toBeDisabled();
 const id=h.writes[0].requestId;await h.remote({action:'claim',commandId:id});const reserved=await h.bingo('reserve',{requestId:id+'-reserve',remoteCommandId:id});await h.bingo('commit',{requestId:id+'-commit',remoteCommandId:id,token:reserved.pending.token});await h.remote({action:'ack',commandId:id,outcome:'applied'});
 await page.getByRole('button',{name:'BEVESTIGINGEN',exact:true}).click();await expect(page.locator('.deck-receipts')).toContainText('spelserver');await expect(page.locator('.deck-receipts')).toContainText('committed');expect((await h.read()).state.drawn.length).toBe(1);await h.finish('draw-confirmation-one-commit');
});
test('lost response after acceptance is reconciled by ID without replaying a draw',async({page},info)=>{
 const h=await mount(page,info);h.status.loseAfter=true;await page.getByRole('button',{name:'VOLGENDE BAL',exact:true}).click();await page.getByRole('button',{name:'Bevestig één nieuwe bal trekken',exact:true}).click();await expect.poll(()=>h.writes.length).toBe(1);await expect.poll(async()=>(await h.read()).v5Remote.commands.length).toBe(1);await expect(page.getByRole('button',{name:'VOLGENDE BAL',exact:true})).toBeDisabled();await h.finish('lost-response-reconciled');
});
test('request lost before receipt stays locked and explicit retry reuses the same ID',async({page},info)=>{
 const h=await mount(page,info);h.status.loseBefore=true;await page.getByRole('button',{name:'VOLGENDE BAL',exact:true}).click();await page.getByRole('button',{name:'Bevestig één nieuwe bal trekken',exact:true}).click();await expect(page.getByRole('button',{name:'Controleer met dezelfde ID',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'VOLGENDE BAL',exact:true})).toBeDisabled();await page.getByRole('button',{name:'Controleer met dezelfde ID',exact:true}).click();await expect.poll(()=>h.writes.length).toBe(2);expect(h.writes[0].requestId).toBe(h.writes[1].requestId);expect((await h.read()).v5Remote.commands).toHaveLength(1);await h.finish('uncertain-explicit-same-id-retry');
});
test('disconnect and wrong-show response lock all risky controls, reconnect never auto-replays',async({page},info)=>{
 const h=await mount(page,info);await expect(page.getByRole('button',{name:'VOLGENDE BAL',exact:true})).toBeEnabled();h.status.offline=true;await expect(page.locator('.regiedeck')).toHaveAttribute('data-connection','stale');await expect(page.getByRole('button',{name:'VOLGENDE BAL',exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'NOODTERUGVAL',exact:true})).toBeDisabled();h.status.offline=false;h.status.wrongShow=true;await expect(page.locator('.deck-alerts')).toContainText('andere show');h.status.wrongShow=false;await expect(page.locator('.regiedeck')).toHaveAttribute('data-connection','fresh');await expect(page.getByRole('button',{name:'VOLGENDE BAL',exact:true})).toBeEnabled();expect(h.writes).toHaveLength(0);await h.finish('disconnect-wrong-show-reconnect');
});
test('manual preshow commands keep the official game draft and permit all direct subscreens',async({page},info)=>{
 const h=await mount(page,info,{draft:true});await expect(page.getByRole('button',{name:'START BINGO',exact:true})).toBeEnabled();await page.getByRole('button',{name:'AFTELLEN',exact:true}).click();await expect.poll(()=>h.writes.length).toBe(1);expect(h.writes[0]).toMatchObject({command:'preshow',payload:{command:'countdown-start',expectedRevision:0}});expect((await h.read()).status).toBe('draft');
 for(const name of ['CAMERA’S','AUDIO & JINGLES','MEDIA','BINGO / CLAIMS','PRIJZEN & LOTINGEN','BELMOMENTEN','LED & CHAT','TECHNIEK']){await page.getByRole('button',{name,exact:true}).click();await expect(page.locator('.deck-subhead')).toBeVisible();await page.getByRole('button',{name:'TERUG / HOME',exact:true}).click();}
 await h.finish('preshow-and-direct-navigation');
});
test('draft 3D fallback submits one 2D source intent without starting or pausing bingo',async({page},info)=>{
 const h=await mount(page,info,{draft:true,studio:{engine:{connected:false},compositor:{connected:true},programme:{source:'3d',outputStatus:'disconnected'}}});
 const fallback=page.getByRole('button',{name:'NOODTERUGVAL',exact:true});await expect(fallback).toBeEnabled();await expect(page.getByRole('button',{name:'HOLD SPEL',exact:true})).toBeDisabled();
 await fallback.evaluate(n=>{n.click();n.click();});await expect.poll(()=>h.writes.length).toBe(1);
 expect(h.writes[0]).toMatchObject({action:'command',command:'source.take',payload:{source:'2d'},confirmed:false});
 // This ordinary fixture deliberately has no native grant. Its real handler
 // refuses the source intent; the synthetic studio readback proves only UI routing.
 await expect(page.locator('.deck-alerts')).toContainText('Windows-studio');
 const game=await h.read();expect(game.status).toBe('draft');expect(game.state.drawn).toHaveLength(0);expect(game.state.paused).toBe(false);await h.finish('draft-3d-fallback-intent');
});
test('draft already on 2D keeps fallback disabled and never changes the game',async({page},info)=>{
 const h=await mount(page,info,{draft:true,studio:{programme:{source:'2d'}}});const fallback=page.getByRole('button',{name:'NOODTERUGVAL',exact:true});await expect(fallback).toBeDisabled();await fallback.evaluate(n=>n.click());expect(h.writes).toHaveLength(0);await h.finish('draft-2d-no-fallback');
});
test('draft 3D fallback locks on disconnect and never replays automatically after reconnect',async({page},info)=>{
 const h=await mount(page,info,{draft:true,studio:{programme:{source:'3d'}}});const fallback=page.getByRole('button',{name:'NOODTERUGVAL',exact:true});await expect(fallback).toBeEnabled();h.status.offline=true;await expect(page.locator('.regiedeck')).toHaveAttribute('data-connection','stale');await expect(fallback).toBeDisabled();h.status.offline=false;await expect(fallback).toBeEnabled();expect(h.writes).toHaveLength(0);await h.finish('draft-fallback-reconnect');
});
test('running emergency keeps the existing game-hold action',async({page},info)=>{
 const h=await mount(page,info,{studio:{programme:{source:'3d'}}});await page.getByRole('button',{name:'NOODTERUGVAL',exact:true}).click();await expect.poll(()=>h.writes.length).toBe(1);expect(h.writes[0]).toMatchObject({command:'emergency',payload:{}});expect((await h.read()).status).toBe('running');await h.finish('running-emergency-stays-hold');
});
