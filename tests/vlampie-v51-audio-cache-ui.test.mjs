// Real component, synthetic read-only status and preparation callback. No audio,
// provider, authentication, server mutation or listening approval is exercised.
import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium,expect} from '@playwright/test';
import {HARNESS_BROWSER_SIGNAL_OPTIONS} from '../scripts/load/browser-runtime.mjs';
const origin='https://audio-cache-ui.invalid',gameId='d4d434d0-1339-475c-b207-36c41fbbb735';
const root=new URL('../',import.meta.url).pathname;
let compiled;
async function assets(){
 if(compiled)return compiled;
 const result=await build({stdin:{resolveDir:root,loader:'jsx',contents:`import React from 'react';import {createRoot} from 'react-dom/client';import Panel from './frontend/VlampieV51CallSpeech.jsx';const f=window.__fixture;window.__prepares=0;window.__actions=[];createRoot(document.getElementById('root')).render(<Panel data={f.data} assets={[]} disabled={f.disabled} gameId="${gameId}" audioPreparation={f.bank} prepareAudio={()=>{window.__prepares++;return new Promise(resolve=>{window.__finish=resolve;});}} reload={async()=>{}} action={async(...args)=>{window.__actions.push(args);}}/>);`},bundle:true,write:false,outdir:'out',format:'esm',target:'es2022',logLevel:'silent',define:{'process.env.NODE_ENV':'"production"'}});
 return compiled=result.outputFiles;
}
const cases=[
 {name:'new document without a loaded bank',bank:{gameId:null,phase:'idle',ready:0,total:0,complete:false},enabled:true},
 {name:'12 ready call lines do not prove 745 show clips',bank:{gameId,phase:'idle',ready:0,total:0,complete:false},enabled:true},
 {name:'partially loaded bank',bank:{gameId,phase:'loading',ready:12,total:745,complete:false},enabled:false},
 {name:'complete current bank',bank:{gameId,phase:'ready',ready:745,total:745,complete:true},enabled:false},
 {name:'failed bank can be explicitly retried',bank:{gameId,phase:'error',ready:12,total:745,complete:false,error:'Opgeslagen fragment ontbreekt.'},enabled:true},
 {name:'another show is never presented as ready',bank:{gameId:'another-show',phase:'ready',ready:745,total:745,complete:true},enabled:false},
 {name:'observer cannot prepare',bank:{gameId,phase:'idle',ready:0,total:0,complete:false},enabled:false,disabled:true},
];
for(const scenario of cases)test('V5 cache control: '+scenario.name,async t=>{
 const browser=await chromium.launch({headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1280,height:800},serviceWorkers:'block'}),files=await assets(),errors=[],unexpected=[];
 const f={bank:scenario.bank,disabled:!!scenario.disabled,data:{cacheOnly:true,allowAI:false,presenters:['vlampie'],approved:0,entries:Array.from({length:12},(_,i)=>({characterId:'vlampie',callKey:'test'+i,label:'Fictieve regel '+i,text:'Neutrale testtekst.',ready:true,approved:false,status:'review'}))}};
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{
  const url=new URL(route.request().url()),file=files.find(item=>item.path.endsWith(url.pathname));
  if(url.origin===origin&&file)return route.fulfill({contentType:url.pathname.endsWith('.css')?'text/css':'text/javascript',body:Buffer.from(file.contents)});
  if(url.origin===origin&&url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/stdin.css"><div id="root"></div><script>window.__fixture='+JSON.stringify(f)+'</script><script type="module" src="/stdin.js"></script>'});
  unexpected.push(url.pathname);return route.abort();
 });
 await page.goto(origin);
 const button=page.getByRole('button',{name:'Gecontroleerde audio laden',exact:true});
 await expect(page.getByRole('article')).toHaveCount(12);assert.equal(await page.evaluate(()=>__prepares),0);
 if(scenario.enabled){
  await expect(button).toBeEnabled();await button.dblclick();
  assert.equal(await page.evaluate(()=>__prepares),1,'a double tap starts one preparation');
  await expect(button).toBeDisabled();await page.evaluate(()=>__finish());await expect(button).toBeEnabled();
 }else{await expect(button).toBeDisabled();await button.evaluate(el=>el.click());assert.equal(await page.evaluate(()=>__prepares),0);}
 const full=page.getByText('Volledige showaudio: 745 van 745 fragmenten ingeladen in deze regie.',{exact:true});
 if(scenario.name==='complete current bank')await expect(full).toBeVisible();else await expect(full).toHaveCount(0);
 for(const approve of await page.getByRole('button',{name:'Tekst, stem en timing goedkeuren',exact:true}).all())await expect(approve).toBeDisabled();
 assert.deepEqual(await page.evaluate(()=>__actions),[]);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
});
