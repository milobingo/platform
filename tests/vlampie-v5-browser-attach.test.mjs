import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {loopbackCdpEndpoint,privateBrowserCdpEndpoint} from '../scripts/vlampie-v5/private-browser-endpoint.mjs';

test('existing-browser observation accepts only an explicit loopback CDP endpoint',()=>{
 assert.equal(loopbackCdpEndpoint('http://127.0.0.1:34567'),'http://127.0.0.1:34567');
 for(const value of ['http://0.0.0.0:34567','http://192.0.2.1:34567','https://127.0.0.1:34567','ws://127.0.0.1:34567/browser','http://user:secret@127.0.0.1:34567','http://127.0.0.1:34567/private','http://127.0.0.1:34567/?token=secret','http://127.0.0.1','http://127.0.0.1:0'])assert.throws(()=>loopbackCdpEndpoint(value));
});
test('a real second CDP connection observes existing Chromium contexts and pages; probe close preserves their owner',async()=>{
 // Real local Chromium transport. No login, provider, staging request or
 // media/OBS proof is fabricated by this browser-management regression.
 const server=await chromium.launchServer({host:'127.0.0.1',headless:true,args:['--remote-debugging-address=127.0.0.1','--remote-debugging-port=0']});let owner,probe,isolated;
 try{
  owner=await chromium.connect(server.wsEndpoint());const context=await owner.newContext(),page=await context.newPage();await page.goto('data:text/html,<h1>Existing private document</h1>');
  isolated=await chromium.connect(server.wsEndpoint());assert.equal(isolated.contexts().length,0);await isolated.close();isolated=null;
  const endpoint=await privateBrowserCdpEndpoint(server);probe=await chromium.connectOverCDP(endpoint);assert.equal(probe.contexts().length,1);assert.equal(probe.contexts()[0].pages().length,1);assert.equal(await probe.contexts()[0].pages()[0].locator('h1').textContent(),'Existing private document');
  await probe.close();probe=null;assert.equal(owner.isConnected(),true);assert.equal(page.isClosed(),false);assert.equal(await page.locator('h1').textContent(),'Existing private document');
 }finally{await isolated?.close().catch(()=>{});await probe?.close().catch(()=>{});await owner?.close().catch(()=>{});await server.close();}
});

test('real CDP second-tab helper preserves the actual owner context across collapsed Playwright context objects',async()=>{
 const {pageInActualOwnerContext}=await import('../scripts/vlampie-v5/private-owner-context.mjs'),scope={origin:'https://milo-staging.dgwebservices.nl',gameId:'02704d1c-297c-473c-8765-0315e8a56f3d',fixtureMarker:'c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5',ownerId:'23258f80-b4b4-490b-84a3-81cf5ae0416e'};
 // Synthetic documents and cookies only. Every browser request is locally
 // fulfilled before navigation; this does not contact the staging service.
 const server=await chromium.launchServer({host:'127.0.0.1',headless:true,args:['--remote-debugging-address=127.0.0.1','--remote-debugging-port=0']});let owner,probe,created;
 try{
  owner=await chromium.connect(server.wsEndpoint());let intercepted=0,writes=0;
  const fixture=async(name,url)=>{const context=await owner.newContext();await context.addCookies([{name:'synthetic-context',value:name,domain:'milo-staging.dgwebservices.nl',path:'/',secure:true,httpOnly:true}]);await context.route('**/*',route=>{intercepted++;if(route.request().method()!=='GET'){writes++;return route.abort();}return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Labelled synthetic context</title><p>Local CDP regression</p>'});});await context.addInitScript(value=>localStorage.setItem('synthetic-context',value),name);const page=await context.newPage();await page.goto(url);const session=await context.newCDPSession(page);const info=(await session.send('Target.getTargetInfo')).targetInfo;await session.detach();return {context,page,info};};
  const a=await fixture('owner-a',scope.origin+'/#/vlampie-v5/'+scope.gameId),b=await fixture('other-b',scope.origin+'/#/synthetic-other-context');assert.notEqual(a.info.browserContextId,b.info.browserContextId);
  probe=await chromium.connectOverCDP(await privateBrowserCdpEndpoint(server));const represented=probe.contexts().flatMap(c=>c.pages()).find(p=>p.url()===a.page.url());assert.ok(represented);
  const wrong=await represented.context().newPage(),wrongSession=await wrong.context().newCDPSession(wrong),wrongInfo=(await wrongSession.send('Target.getTargetInfo')).targetInfo;await wrongSession.detach();await wrong.close();assert.notEqual(wrongInfo.browserContextId,a.info.browserContextId,'reproduce actual context collapse before checking fix');
  created=await pageInActualOwnerContext(probe,represented,scope);assert.equal(created.browserContextId,a.info.browserContextId);assert.notEqual(created.browserContextId,b.info.browserContextId);assert.equal(created.ownerCookieCount,1);assert.equal(created.newCookieCount,1);assert.equal(created.page.url(),'about:blank');
  await created.page.route('**/*',route=>{intercepted++;return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Labelled synthetic observer</title><p>Local test; no media or authority</p>'});});await created.page.routeWebSocket('**/*',socket=>socket.close());await created.page.goto(scope.origin+'/#/synthetic-observer');assert.equal(await created.page.evaluate(()=>localStorage.getItem('synthetic-context')),'owner-a');assert.equal(await b.page.evaluate(()=>localStorage.getItem('synthetic-context')),'other-b');assert.equal(writes,0);assert.ok(intercepted>=3);await created.page.close();created=null;await probe.close();probe=null;assert.equal(a.page.isClosed(),false);assert.equal(b.page.isClosed(),false);
 }finally{await created?.page.close().catch(()=>{});await probe?.close().catch(()=>{});await owner?.close().catch(()=>{});await server.close();}
});
