import {test,expect} from '@playwright/test';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';

const ids=['plingo','race','stack','wheel','case','pusher','midnight'];
const attempts=new WeakMap();
let bundle;
test.beforeAll(async()=>{
 const root=fileURLToPath(new URL('../..',import.meta.url));
 const source=`
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import {OefenSpellen,oefenSpellen} from './frontend/OefenSpellen.jsx';
  const root=createRoot(document.getElementById('root'));
  window.steps=oefenSpellen;
  window.completed=[];
  window.exercise=id=>root.render(<React.StrictMode>
    <OefenSpellen id={id} onDone={(done=true)=>{if(done)window.completed.push(id)}}/>
  </React.StrictMode>);
 `;
 const {outputFiles}=await build({stdin:{contents:source,resolveDir:root,loader:'jsx'},bundle:true,write:false,outfile:'exercise.js',format:'iife',target:'es2022'});
 bundle={css:outputFiles.find(file=>file.path.endsWith('.css')).text,js:outputFiles.find(file=>file.path.endsWith('.js')).text};
});
test.beforeEach(async({page})=>{
 const failures=[];
 attempts.set(page,failures);
 page.on('pageerror',error=>failures.push(error.message));
 await page.route('**/*',route=>{failures.push(route.request().url());return route.abort();});
 await page.setContent('<!doctype html><html lang="nl"><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;background:#071635"><div id="root"></div></body></html>');
 await page.evaluate(()=>{
  window.contacts=[];
  const block=name=>()=>{window.contacts.push(name);throw new Error(name);};
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:block('media'),enumerateDevices:block('devices')}});
  window.WebSocket=block('WebSocket');
  window.RTCPeerConnection=block('WebRTC');
 });
 await page.addStyleTag({content:bundle.css});
 await page.addScriptTag({content:bundle.js});
 await page.setViewportSize({width:265,height:320});
});
test.afterEach(async({page})=>{
 expect(attempts.get(page)).toEqual([]);
 expect(await page.evaluate(()=>window.contacts)).toEqual([]);
});
async function open(page,id){
 await page.evaluate(step=>window.exercise(step),id);
 await expect(page.locator('[data-oefening="'+id+'"]')).toBeVisible();
}
const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function fits(page){
 const size=await page.locator('[data-oefening]').evaluate(element=>({width:document.documentElement.scrollWidth,height:element.offsetHeight}));
 expect(size.width).toBeLessThanOrEqual(page.viewportSize().width+1);
 expect(size.height).toBeLessThanOrEqual(265);
}
test('Zeven afzonderlijke beslisspellen tonen alleen de oefenuitslag',async({page})=>{
 const steps=await page.evaluate(()=>window.steps);
 expect(steps.map(step=>step.id)).toEqual(ids);
 for(const step of steps){
  expect(step.text.length).toBeLessThanOrEqual(180);
  await open(page,step.id);
  await fits(page);
  const frame=()=>page.locator('canvas').evaluate(canvas=>canvas.toDataURL());
  const before=await frame();
  await button(page,'Toon uitslag').click();
  await expect(page.getByRole('status')).toContainText('wint met');
  await fits(page);
  expect(await frame()===before).toBe(false);
  await button(page,'Opnieuw').click();
  await expect(button(page,'Start oefenspel')).toBeVisible();
 }
 expect(await page.evaluate(()=>window.completed)).toEqual(ids);
});
test('Pauzeren, hervatten, stap wisselen en beweging beperken',async({page})=>{
 await page.setViewportSize({width:560,height:290});
 await open(page,'midnight');
 await fits(page);
 await button(page,'Start oefenspel').click();
 await button(page,'Pauzeer spel').click();
 await button(page,'Verder spelen').click();
 await expect(page.getByRole('status')).toHaveText('Sam wint met 002!',{timeout:8000});
 await open(page,'race');
 await button(page,'Start oefenspel').click();
 await page.emulateMedia({reducedMotion:'reduce'});
 await open(page,'pusher');
 await button(page,'Start oefenspel').click();
 await expect(page.getByRole('status')).toHaveText('Luna wint met 003!',{timeout:1500});
 expect(await page.evaluate(()=>window.completed)).toEqual(['midnight','pusher']);
});
test('Rode knop wacht op het sein en kan maar één keer worden ingedrukt',async({page})=>{
 await open(page,'rood');
 await expect(button(page,'Wacht even')).toBeDisabled();
 await fits(page);
 const press=button(page,'Druk hier!');
 await press.press('Enter');
 await expect(page.getByRole('status')).toContainText('Je hebt gedrukt!');
 await expect(press).toHaveCount(0);
 await fits(page);
 expect(await page.evaluate(()=>window.completed)).toEqual(['rood']);
});
test('Een oefenoproep weigeren, opnemen, beëindigen en terugkeren',async({page})=>{
 const checks=page.getByRole('checkbox');
 async function confirm(buttonName){
  const next=button(page,buttonName);
  await expect(next).toBeDisabled();
  await checks.first().check();
  await expect(next).toBeDisabled();
  await checks.last().check();
  await next.click();
 }
 for(const answer of [false,true]){
  await open(page,'bellen');
  await fits(page);
  if(answer){
   await confirm('Opnemen');
   await expect(page.getByRole('status')).toContainText('Privé met de regie');
   await expect(page.getByRole('status')).toContainText('Live met Vlampie');
   await fits(page);
   await button(page,'Gesprek beëindigen').click();
  }else{
   await button(page,'Weigeren').click();
   await expect(page.getByRole('status')).toContainText('Oproep geweigerd');
  }
  await button(page,'Uitzending met geluid openen').click();
  await fits(page);
  await confirm('Ja, ik ben terug bij de uitzending');
  await expect(page.getByRole('status')).toContainText('Terugkeer bevestigd!');
  await button(page,'Opnieuw oefenen').click();
 }
 expect(await page.evaluate(()=>window.completed)).toEqual(['bellen','bellen']);
});
