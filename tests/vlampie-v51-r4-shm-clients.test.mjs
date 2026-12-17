import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,lstat} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {deriveR4ShmClients,R4_CLIENT_SOURCE_SHA,R4_ORIGINAL_CDP_SHA} from '../scripts/vlampie-v51/build-r4-shm-clients.mjs';
import {privateBrowserCdpEndpoint,R4_CLIENT_TMPDIR} from '../scripts/vlampie-v51/rehearsal-r4-shm-cdp.mjs';
import {privateBrowserCdpEndpoint as originalCdp} from '../scripts/vlampie-v5/private-browser-endpoint.mjs';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
test('R4 supplement changes only seven import paths from exact preserved client/CDP sources',async()=>{
 const original=await readFile(new URL('../scripts/vlampie-v51/rehearsal-r4-clients.mjs',import.meta.url)),cdp=await readFile(new URL('../scripts/vlampie-v5/private-browser-endpoint.mjs',import.meta.url)),sourceDirectory='/private/r4-unissued-source-c978556-node2418-20261216/package/source',helperFile='/private/full-runtime-r4/client-shm-source-attempt2/rehearsal-r4-shm-cdp.mjs';assert.equal(sha(original),R4_CLIENT_SOURCE_SHA);assert.equal(sha(cdp),R4_ORIGINAL_CDP_SHA);
 const plan=deriveR4ShmClients(original,{sourceDirectory,helperFile});assert.equal(plan.imports.length,7);assert(plan.derived.includes("from '"+helperFile+"'"));let inverse=plan.derived;for(const entry of [...plan.imports].reverse())inverse=inverse.replace(entry.derived,entry.original);assert.equal(inverse,original.toString());
 assert.throws(()=>deriveR4ShmClients(Buffer.concat([original,Buffer.from('changed')]),{sourceDirectory,helperFile}));assert.throws(()=>deriveR4ShmClients(original,{sourceDirectory:'/arbitrary/source',helperFile}));
});
test('R4 CDP refuses old tmp profiles, arbitrary shm paths, duplicated profiles and public debugging',async()=>{
 for(const args of [[],['--user-data-dir=/tmp/playwright_profile'],['--user-data-dir=/dev/shm/arbitrary/playwright_profile'],['--user-data-dir='+R4_CLIENT_TMPDIR+'/playwright_a','--user-data-dir='+R4_CLIENT_TMPDIR+'/playwright_b']])await assert.rejects(privateBrowserCdpEndpoint({process:()=>({spawnargs:args})}));
});
test('actual blank Chromium uses owned R4 shm profile; original helper rejects and exact new helper verifies private CDP',{timeout:15000},async()=>{
 await mkdir(R4_CLIENT_TMPDIR,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});const s=await lstat(R4_CLIENT_TMPDIR);assert.equal(s.uid,process.getuid());assert.equal(s.mode&0o777,0o700);assert(!s.isSymbolicLink());const prior=process.env.TMPDIR;process.env.TMPDIR=R4_CLIENT_TMPDIR;let server,browser;
 try{server=await chromium.launchServer({host:'127.0.0.1',headless:true,handleSIGINT:false,handleSIGTERM:false,handleSIGHUP:false,args:['--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0']});browser=await chromium.connect(server.wsEndpoint());const context=await browser.newContext(),page=await context.newPage();await page.goto('about:blank');assert.equal(page.url(),'about:blank');await assert.rejects(originalCdp(server));const endpoint=await privateBrowserCdpEndpoint(server);const u=new URL(endpoint);assert.equal(u.origin,endpoint);assert.equal(u.hostname,'127.0.0.1');assert.equal(u.protocol,'http:');assert(server.process().spawnargs.find(a=>a.startsWith('--user-data-dir=')).startsWith('--user-data-dir='+R4_CLIENT_TMPDIR+'/playwright_'));
  const actualArgs=server.process().spawnargs;await assert.rejects(privateBrowserCdpEndpoint({process:()=>({spawnargs:actualArgs.map(a=>a==='--remote-debugging-address=127.0.0.1'?'--remote-debugging-address=0.0.0.0':a)})}));
 }finally{await browser?.close();await server?.close();if(prior===undefined)delete process.env.TMPDIR;else process.env.TMPDIR=prior;}
});
