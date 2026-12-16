/** Passive attachment to the one already existing R2 output page. This process
 * owns only its listeners and journal; it never closes a browser/page/context. */
import {readFile,lstat,realpath} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {installV51OutputTimingObserver,v51OutputTimingConfig} from './rehearsal-output-timing.mjs';
const ROOT='/tmp/vlampie-v51-output-observer-r2-20261216';
const BROWSER='/tmp/vlampie-v51-programme-full-r2-recovery2-20261216/run/browser.json';
const EXPIRY=1797448310363;
const check=(condition,code)=>{if(!condition)throw Error(code);};
export function v51OutputTimingAttachConfig(c,now=Date.now()){
 check(c?.version===1&&c.generation===9&&c.expiresAt===EXPIRY&&c.workDirectory===ROOT+'/run'&&c.browserFile===BROWSER,'v51_output_timing_attach_binding');
 v51OutputTimingConfig(c,{now});return c;
}
export function v51OutputTimingLoopback(value){
 const u=new URL(value);check(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.port&&u.pathname==='/'&&!u.username&&!u.password&&!u.search&&!u.hash,'v51_output_timing_attach_loopback');return u.href;
}
async function readPrivate(path){const s=await lstat(path);check(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.uid===1000&&(s.mode&0o777)===0o600&&s.size<=4096&&await realpath(path)===path,'v51_output_timing_attach_private');return JSON.parse(await readFile(path,'utf8'));}
export async function runV51OutputTimingAttach(configFile){
 check(process.getuid()===1000&&resolve(configFile)===ROOT+'/private/config.json','v51_output_timing_attach_file');
 const c=v51OutputTimingAttachConfig(await readPrivate(configFile));
 const meta=await readPrivate(c.browserFile);check(meta.gameId===c.gameId&&meta.generation===9&&meta.expiresAt===EXPIRY,'v51_output_timing_attach_browser_binding');
 const {chromium}=await import('playwright-core').catch(()=>import('@playwright/test'));
 const browser=await chromium.connectOverCDP(v51OutputTimingLoopback(meta.cdpEndpoint),{timeout:10000});
 const pages=browser.contexts().flatMap(context=>context.pages()).filter(page=>{const u=new URL(page.url());return u.origin===c.origin&&u.pathname==='/uitzending'&&u.searchParams.get('show')===c.gameId;});
 check(pages.length===1,'v51_output_timing_attach_existing_page');
 const observer=await installV51OutputTimingObserver({page:pages[0],config:c,workDirectory:c.workDirectory});
 process.stdout.write(JSON.stringify({version:1,at:Date.now(),ready:true,gameId:c.gameId,generation:9,expiresAt:EXPIRY,observerId:observer.read().observerId,existingOutputPage:true,additionalHttpRequests:0,requestMutation:false,ownsBrowser:false})+'\n');
 const firstCheckpoint=setTimeout(()=>{void observer.checkpoint('manual');},5000);firstCheckpoint.unref?.();
 await new Promise(resolveDone=>{let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);process.off('SIGINT',finish);process.off('SIGTERM',finish);browser.off('disconnected',finish);resolveDone();};const timer=setTimeout(finish,Math.max(1,EXPIRY-Date.now()));process.once('SIGINT',finish);process.once('SIGTERM',finish);browser.once('disconnected',finish);});
 clearTimeout(firstCheckpoint);const receipt=await observer.dispose();process.stdout.write(JSON.stringify({version:1,at:Date.now(),finished:true,gameId:c.gameId,generation:9,observer:receipt,existingBrowserClosed:false,additionalHttpRequests:0})+'\n');
 // The CLI exits its own process/transport. No browser/context/page closing API
 // is called: ownership stays with the existing programme process.
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{await runV51OutputTimingAttach(process.argv[2]);process.exit(0);}catch{process.stderr.write(JSON.stringify({version:1,ok:false,code:'v51_output_timing_attach_failed',credentialsPrinted:false,existingBrowserClosed:false})+'\n');process.exit(1);}}
