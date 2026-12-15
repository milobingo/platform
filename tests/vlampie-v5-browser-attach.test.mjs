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
