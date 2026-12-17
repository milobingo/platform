import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,lstat,rmdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {chromium} from '@playwright/test';
import {privateBrowserCdpEndpoint,R4_CLIENT_TMPDIR as receiverTmpdir} from '../scripts/vlampie-v51/rehearsal-r4-receiver-shm-cdp.mjs';
test('receiver CDP variant differs only by its one exact private R4 directory',async()=>{
 const client=await readFile(new URL('../scripts/vlampie-v51/rehearsal-r4-shm-cdp.mjs',import.meta.url),'utf8'),receiver=await readFile(new URL('../scripts/vlampie-v51/rehearsal-r4-receiver-shm-cdp.mjs',import.meta.url),'utf8');assert.equal(receiverTmpdir,'/dev/shm/vlampie-v51-full-receiver-r4-20261216/private-tmp-attempt1');assert.equal(receiver.replace(receiverTmpdir,'/dev/shm/vlampie-v51-r4-client-temporary-20261216'),client);
 await assert.rejects(privateBrowserCdpEndpoint({process:()=>({spawnargs:['--user-data-dir=/dev/shm/vlampie-v51-r4-client-temporary-20261216/playwright_profile']})}));await assert.rejects(privateBrowserCdpEndpoint({process:()=>({spawnargs:['--user-data-dir=/dev/shm/arbitrary/playwright_profile']})}));
});
test('actual blank receiver Chromium verifies its exact private shm DevTools endpoint without account or show access',{timeout:15000},async()=>{
 const made=[];for(const p of [dirname(receiverTmpdir),receiverTmpdir]){try{await mkdir(p,{mode:0o700});made.push(p);}catch(e){if(e.code!=='EEXIST')throw e;}const s=await lstat(p);assert(s.isDirectory()&&!s.isSymbolicLink());assert.equal(s.uid,process.getuid());assert.equal(s.mode&0o777,0o700);}
 const prior=process.env.TMPDIR;process.env.TMPDIR=receiverTmpdir;let server,browser;
 try{server=await chromium.launchServer({host:'127.0.0.1',headless:true,handleSIGINT:false,handleSIGTERM:false,handleSIGHUP:false,args:['--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0']});browser=await chromium.connect(server.wsEndpoint());const context=await browser.newContext(),page=await context.newPage();await page.goto('about:blank');const endpoint=await privateBrowserCdpEndpoint(server);assert.equal(new URL(endpoint).hostname,'127.0.0.1');assert.equal(page.url(),'about:blank');assert(server.process().spawnargs.some(a=>a.startsWith('--user-data-dir='+receiverTmpdir+'/playwright_')));
 }finally{await browser?.close();await server?.close();if(prior===undefined)delete process.env.TMPDIR;else process.env.TMPDIR=prior;for(const p of made.reverse())await rmdir(p).catch(e=>{if(e.code!=='ENOTEMPTY')throw e;});}
});
