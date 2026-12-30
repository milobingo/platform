import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
import {HARNESS_BROWSER_SIGNAL_OPTIONS} from '../scripts/load/browser-runtime.mjs';

const origin='https://spreekkaarten.example.invalid',root=fileURLToPath(new URL('..',import.meta.url));let bundle;
async function assets(){
 if(bundle)return bundle;
 const source=`import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import ManualCueBank from './frontend/ManualCueBank.jsx';import './frontend/studio.css';import './frontend/premium.css';import './frontend/broadcast-shell.css';import './frontend/workspace-system.css';function Harness(){const [s,setS]=useState(window.__fixture);window.__played=[];window.__setFixture=setS;const run=async fn=>fn(),operator={editPlan(fn){setS(previous=>{const next=structuredClone(previous);fn(next.game.plan);return next;});},playManualCue(id){window.__played.push(id);}};return <main className="mf-broadcast-shell" data-brand="vlampie"><ManualCueBank s={s} operator={operator} run={run} live={window.__live}/></main>;}createRoot(document.getElementById('root')).render(<Harness/>);`;
 const result=await build({stdin:{contents:source,resolveDir:root,loader:'jsx'},bundle:true,write:false,outfile:'/dev/shm/vlampie-spreekkaarten-ui.js',format:'iife',target:'es2022',logLevel:'silent'});
 return bundle={js:result.outputFiles.find(file=>file.path.endsWith('.js')).text,css:result.outputFiles.find(file=>file.path.endsWith('.css'))?.text||''};
}
function state({live=false,paused=false}={}){return {
 production:'vlampie',demo:false,working:false,voicePhase:'idle',characters:[{id:'milo',name:'Milo'},{id:'vlampie',name:'Vlampie'}],
 game:{id:'fictieve-show',status:live?'running':'draft',plan:{leadId:'vlampie',blocks:[],manualCues:[
  {id:'reserve-pauze',title:'Aankondiging pauze',text:'Fictieve pauze. De trekking staat stil.',speakerId:'vlampie',condition:'always',notes:'Privé aanwijzing voor de regie.'},
  {id:'reserve-gelijkspel',title:'Gelijkspel',text:'Een fictief gelijkspel is bevestigd.',speakerId:'vlampie',condition:'confirmed-tie',notes:''},
 ]},state:{paused,roundIndex:0,goalIndex:0},results:[]},
};}
async function fixture(t,{width=390,height=960,live=false,paused=false}={}){
 const data=await assets(),browser=await chromium.launch({headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS});t.after(()=>browser.close());
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width,height}}),page=await context.newPage(),errors=[],external=[],writes=[];
 page.on('pageerror',error=>errors.push(error.message));
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(request.method()!=='GET'){writes.push(url.pathname);return route.abort();}
  if(url.origin!==origin){external.push(url.origin);return route.abort();}
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;background:#0b0e14;color:#fff;font:14px system-ui}main{margin:8px}button,input,textarea,select{max-width:100%}p{overflow-wrap:anywhere}</style><link rel="stylesheet" href="/ui.css"><div id="root"></div><script>window.__fixture='+JSON.stringify(state({live,paused}))+';window.__live='+JSON.stringify(live)+'</script><script src="/ui.js"></script>'});
  if(url.pathname==='/ui.js')return route.fulfill({contentType:'text/javascript',body:data.js});
  if(url.pathname==='/ui.css')return route.fulfill({contentType:'text/css',body:data.css});
  return route.fulfill({status:404});
 });
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 return {page,errors,external,writes};
}

for(const width of [320,390,1440])test('Vlampies spreekkaarten zijn bewerkbaar en tonen alleen Vlampie op '+width+' pixels',async t=>{
 const h=await fixture(t,{width}),{page}=h;
 await expect(page.getByRole('heading',{name:'Spreekkaarten voor live regie'})).toBeVisible();
 const speaker=page.getByRole('combobox',{name:/^Spreker/});
 await expect(speaker).toBeVisible();
 assert.deepEqual(await speaker.locator('option').allTextContents(),['Vlampie']);
 await expect(speaker).toHaveValue('vlampie');
 await expect(page.locator('body')).not.toContainText('Milo');
 const text=page.getByLabel('Spreektekst',{exact:false}).first();
 await text.fill('Een nieuwe fictieve reservetekst voor Vlampie.');
 await expect(text).toHaveValue('Een nieuwe fictieve reservetekst voor Vlampie.');
 await page.getByRole('button',{name:'Spreekkaart toevoegen',exact:true}).click();
 await expect(page.getByLabel('Naam van de spreekkaart')).toHaveValue('Nieuwe spreekkaart');
 await expect(speaker).toHaveValue('vlampie');
 await expect(page.getByLabel('Voorbereide tekst')).toContainText('Nieuwe spreekkaart');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
 assert.deepEqual(h.errors,[]);assert.deepEqual(h.external,[]);assert.deepEqual(h.writes,[]);
});

test('De tablet toont het showpersonage als stille regie-informatie zonder een cue te starten',async t=>{
 const h=await fixture(t,{width:1024,height:768}),{page}=h;
 await page.evaluate(()=>window.__setFixture(previous=>({...previous,game:{...previous.game,plan:{...previous.game.plan,presenterProfile:{version:1,characterId:'vlampie',source:'Fictieve gids',fields:{persona:'Fictief jongvolwassen personage voor uitsluitend deze show.',conversationStyle:'Stel één vraag, wacht op het antwoord. Tweede zwaai in stilte.'}}}}})));
 const card=page.getByText('Personage voor deze show',{exact:true});await expect(card).toBeVisible();
 await expect(page.getByText('Fictief jongvolwassen personage voor uitsluitend deze show.',{exact:true})).not.toBeVisible();await card.click();
 await expect(page.getByText('Fictief jongvolwassen personage voor uitsluitend deze show.',{exact:true})).toBeVisible();await expect(page.getByText('Stel één vraag, wacht op het antwoord. Tweede zwaai in stilte.',{exact:true})).toBeVisible();
 assert.deepEqual(await page.evaluate(()=>window.__played),[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
 assert.deepEqual(h.errors,[]);assert.deepEqual(h.external,[]);assert.deepEqual(h.writes,[]);
});
test('Een live Vlampie-reserve wordt alleen bewust afgespeeld bij een pauze en geldige voorwaarde',async t=>{
 const h=await fixture(t,{live:true}),{page}=h;
 await page.locator('summary').click();
 const play=page.getByRole('button',{name:'Afspelen',exact:true});
 await expect(page.getByText('Fictieve pauze. De trekking staat stil.',{exact:true})).toBeVisible();
 await expect(play).toBeDisabled();
 await expect(page.getByText('Pauzeer eerst de show om een spreekkaart af te spelen.',{exact:true})).toBeVisible();
 assert.deepEqual(await page.evaluate(()=>window.__played),[]);
 await page.evaluate(()=>window.__setFixture(previous=>({...previous,game:{...previous.game,state:{...previous.game.state,paused:true}}})));
 await expect(play).toBeEnabled();await play.click();
 assert.deepEqual(await page.evaluate(()=>window.__played),['reserve-pauze']);
 await page.getByLabel('Voorbereide tekst').selectOption('reserve-gelijkspel');
 await expect(play).toBeDisabled();
 await expect(page.getByRole('status')).toContainText('geen gelijke vroegste bingo');
 assert.deepEqual(h.errors,[]);assert.deepEqual(h.external,[]);assert.deepEqual(h.writes,[]);
});
