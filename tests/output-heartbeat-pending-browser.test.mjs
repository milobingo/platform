import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {HARNESS_BROWSER_SIGNAL_OPTIONS} from '../scripts/load/browser-runtime.mjs';

// Real Chromium timers, fetch/AbortSignal and the actual OutputBridge constructor.
// This isolated synthetic HTTP fixture has no provider, account or audio output.
const GAME='11111111-1111-4111-8111-111111111111',TOKEN='a'.repeat(43)+'.'+'b'.repeat(43),ORIGIN='https://output-heartbeat.invalid';
for(const expired of [false,true])test('real browser pending heartbeat '+(expired?'stops at its actual lease':'survives a 5.75-second successful request'),{timeout:20000},async t=>{
 const bundle=await build({entryPoints:[new URL('../public/output-bridge.js',import.meta.url).pathname],bundle:true,format:'esm',write:false,logLevel:'silent'}),browser=await chromium.launch({headless:true,...HARNESS_BROWSER_SIGNAL_OPTIONS});t.after(()=>browser.close());const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();let requests=0,unexpected=0;
 await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==ORIGIN){unexpected++;return route.abort();}if(u.pathname==='/bridge.js')return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});if(u.pathname==='/uitzending')return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});if(u.pathname==='/api/obs/output'){
  requests++;assert.equal(route.request().method(),'POST');assert.equal(route.request().headers()['x-milo-obs-token'],TOKEN);await new Promise(r=>setTimeout(r,expired?6500:5750));const state=await page.evaluate(()=>window.__heartbeatPacket);return route.fulfill({contentType:'application/json',body:JSON.stringify({state,serverTime:Date.now()})});
 }unexpected++;return route.abort();});
 await page.goto(ORIGIN+'/uitzending?show='+GAME+'#obs='+TOKEN);await page.evaluate(async({gameId,expired})=>{
  const {OutputBridge}=await import('/bridge.js'),audio={meters:{},setMuted(){},stop(){},setLevels(){},enableBackground(){}};window.__programmeStops=0;const b=window.__heartbeatBridge=new OutputBridge({isOutput:true,showAudio:audio});const now=Date.now();window.__heartbeatPacket={producer:{id:'producer',instanceId:'instance',gameId,generation:1,until:now+15000},seq:1,publishedAt:now,snapshot:{gameId},output:{id:b.id,generation:1,seq:1,audioReady:true,until:now+(expired?6000:7000)},routing:true,events:[],voice:null};
  Object.assign(b,{active:true,audioReady:true,lastHeartbeat:now,receivedGeneration:1,renderedGeneration:1,renderedSeq:1,context:{state:'running'},latest:window.__heartbeatPacket,nextAutomaticAt:now+60000,programMedia:{stop(){window.__programmeStops++;},dispose(){}}});window.__heartbeatPending=b.tick();
 },{gameId:GAME,expired});
 await page.waitForTimeout(5400);const waiting=await page.evaluate(()=>({active:window.__heartbeatBridge.active,audioReady:window.__heartbeatBridge.audioReady,busy:window.__heartbeatBridge.busy,stops:window.__programmeStops}));assert.deepEqual(waiting,{active:true,audioReady:true,busy:true,stops:0});assert.equal(requests,1,'pending fetch must not create parallel requests');
 if(expired){await page.waitForTimeout(800);const lost=await page.evaluate(()=>({active:window.__heartbeatBridge.active,audioReady:window.__heartbeatBridge.audioReady,stops:window.__programmeStops}));assert.equal(lost.active,false);assert.equal(lost.audioReady,false);assert(lost.stops>0);}
 await page.evaluate(async()=>{clearInterval(window.__heartbeatBridge.timer);await window.__heartbeatPending;});const final=await page.evaluate(()=>({active:window.__heartbeatBridge.active,audioReady:window.__heartbeatBridge.audioReady,busy:window.__heartbeatBridge.busy,stops:window.__programmeStops}));if(!expired)assert.deepEqual(final,{active:true,audioReady:true,busy:false,stops:0});assert.equal(requests,1);assert.equal(unexpected,0);t.diagnostic(JSON.stringify({syntheticFixture:true,providerCalls:0,waiting,final,requests,actualAudioMeasured:false}));
});
