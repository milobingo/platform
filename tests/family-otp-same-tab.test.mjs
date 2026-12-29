// Actual Chromium and FamilyApp with real local handlers and a fictional Auth provider.
// Every request is intercepted. No Auth, mail, broadcast or participant service is contacted.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium,expect} from '@playwright/test';
import {createSqliteDatabase} from '../server/node-storage.js';
import {dispatchNodeRequest} from '../server/node-runtime.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame,generateBooks} from '../server/bingo-model.js';
import {publishGameRules} from '../server/game-rules.js';
import {HARNESS_BROWSER_SIGNAL_OPTIONS} from '../scripts/load/browser-runtime.mjs';

const root=fileURLToPath(new URL('..',import.meta.url)),origin='https://family-otp.invalid';

test('six-digit OTP survives a reload in the same tab and preserves the exact pending booklet until explicit linking',{timeout:30000},async t=>{
 const DB=createSqliteDatabase(':memory:'),store=new BingoStore(DB),accountId=crypto.randomUUID(),profileId=crypto.randomUUID();let browser;
 t.after(async()=>{try{await browser?.close();}finally{DB.close();}});
 const game=makeGame({title:'Fictieve OTP-boekjesproef',brandId:'vlampie',date:'2029-12-31T12:00',timeZone:'Europe/Amsterdam'},crypto.randomUUID(),origin);
 generateBooks(game,1,crypto.randomUUID());publishGameRules(game);await store.create(game);
 await store.editFamily(accountId,'parent@example.invalid',family=>Object.assign(family,{onboardingComplete:true,accountProfileId:profileId,profiles:[{id:profileId,name:'Fictieve ouder',age:40}]}));
 const original=structuredClone(game.books[0]),providerCalls=[],writes=[],external=[],errors=[];let signedIn=false;
 const env={DB,APP_URL:origin,NODE_ENV:'production',MILO_LOCAL_AUTH:'false',SUPABASE_URL:'https://fictional.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'};
 const authClientFactory=(_url,_key,options)=>({auth:{
  getUser:async()=>({data:{user:signedIn?{id:accountId,email:'parent@example.invalid'}:null},error:null}),
  signInWithOtp:async body=>{providerCalls.push({type:'request',body});return {error:null};},
  verifyOtp:async body=>{providerCalls.push({type:'verify',body});if(body.token!=='123456')return {data:{user:null},error:{status:400,message:'Fictieve onjuiste code'}};signedIn=true;options.cookies.setAll([{name:'sb-fixture-session',value:'fictional-session',options:{httpOnly:true,secure:true}}]);return {data:{user:{id:accountId,email:'parent@example.invalid'}},error:null};},
 }});
 const assets=await build({stdin:{contents:"import React from 'react';import {createRoot} from 'react-dom/client';import FamilyApp from './frontend/FamilyApp.jsx';createRoot(document.getElementById('root')).render(<FamilyApp/>);",resolveDir:root,loader:'jsx'},bundle:true,write:false,outfile:'/virtual/family-otp.js',format:'iife',target:'es2022',define:{__VLAMPIE_DEV__:'false'},loader:{'.css':'empty'},logLevel:'silent'});
 browser=await chromium.launch({headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS,args:['--disable-dev-shm-usage']});
 const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();
 page.on('pageerror',error=>errors.push(error.message));
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==origin){external.push(url.origin);return route.abort();}
  if(url.pathname==='/spelen')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><div id="root"></div><script src="/family-otp.js"></script>'});
  if(url.pathname==='/family-otp.js')return route.fulfill({contentType:'text/javascript',body:assets.outputFiles[0].text});
  if(!url.pathname.startsWith('/api/'))return route.fulfill({status:404});
  if(request.method()==='POST')writes.push({path:url.pathname,body:request.postDataJSON()});
  const headers=await request.allHeaders(),response=await dispatchNodeRequest(new Request(url,{method:request.method(),headers,body:request.postDataBuffer()}),{env,authClientFactory});
  for(const cookie of response.headers.getSetCookie()){
   const [pair]=cookie.split(';'),equals=pair.indexOf('=');
   await context.addCookies([{name:pair.slice(0,equals),value:pair.slice(equals+1),url:origin,httpOnly:/HttpOnly/i.test(cookie),secure:/Secure/i.test(cookie),...(/Max-Age=0(?:;|$)/i.test(cookie)?{expires:1}:{})}]);
  }
  const responseHeaders=Object.fromEntries(response.headers);delete responseHeaders['set-cookie'];
  return route.fulfill({status:response.status,headers:responseHeaders,body:Buffer.from(await response.arrayBuffer())});
 });
 await page.goto(origin+'/spelen?spel='+game.id+'&boek='+original.token);
 await page.getByLabel('E-mailadres',{exact:true}).fill('parent@example.invalid');
 await page.getByRole('button',{name:'Stuur mijn inlogcode',exact:true}).click();
 const code=page.getByLabel('Jouw inlogcode',{exact:true});await expect(code).toBeVisible();
 await expect(code).toHaveAttribute('maxlength','6');await expect(code).toHaveAttribute('autocomplete','one-time-code');
 assert.equal(providerCalls.length,1);assert.equal(writes.filter(row=>row.path.endsWith('/register')).length,0);
 await page.reload();await expect(code).toBeVisible();assert.equal(providerCalls.length,1,'Reloading the same tab must not send another code');
 await code.fill('123456');await page.getByRole('button',{name:'Kom binnen',exact:true}).click();
 await expect(page.getByText('QR-code gevonden! Kies de speler voor dit boekje.',{exact:true})).toBeVisible();
 assert.equal(context.pages().length,1);assert.deepEqual(providerCalls.map(row=>row.type),['request','verify']);
 assert.deepEqual(providerCalls[1].body,{email:'parent@example.invalid',token:'123456',type:'email'});
 assert.equal((await store.game(game.id)).data.books[0].accountId,null,'Successful sign-in must not register the booklet automatically');
 await page.getByRole('button',{name:'Koppelen',exact:true}).click();
 await page.getByRole('button',{name:'Koppel dit boekje',exact:true}).click();
 await expect.poll(async()=>(await store.game(game.id)).data.books[0].accountId).toBe(accountId);
 const saved=(await store.game(game.id)).data.books[0];assert.equal(saved.profileId,profileId);
 for(const key of ['id','token','code','ticket','cards'])assert.deepEqual(saved[key],original[key],'Printed booklet identity must remain unchanged');
 const registrations=writes.filter(row=>row.path.endsWith('/register'));
 assert.equal(registrations.length,1);assert.equal(registrations[0].body.token,original.token);assert.equal(registrations[0].body.profileId,profileId);
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('vlampie-otp')),null);
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('vlampie-pending-book')),null);
 assert.equal(new URL(page.url()).searchParams.has('boek'),false);
 assert.equal(writes.some(row=>/\/(?:start|begin|claim|participation)$/.test(row.path)),false);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
});
