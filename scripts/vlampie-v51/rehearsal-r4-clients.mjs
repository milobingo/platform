/** New R4 fictional contexts before ordinary authority; never claims control. */
import {v51FullRehearsalTarget} from './rehearsal-targets.mjs';
import {mkdir,writeFile,unlink,lstat,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {PRIVATE_FIXTURE_ACCOUNTS,PRIVATE_FIXTURE_ORIGIN} from '../vlampie-v5/private-fixture-targets.mjs';
import {syntheticCallWav} from '../vlampie-v5/private-call-probe.mjs';
import {privateBrowserCdpEndpoint} from '../vlampie-v5/private-browser-endpoint.mjs';
import {readV51PrivateJson as readV51RuntimeJson} from './rehearsal-private-json.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
import {V51_RECEIVER_BROWSER_SIGNALS} from './rehearsal-r4-local-receiver.mjs';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function v51RehearsalClientsConfig(raw,{now=Date.now()}={}){
 check(raw?.gameId==='6927c706-5b2c-4170-8499-9d9a90af449e'&&raw?.version===1&&raw.origin===PRIVATE_FIXTURE_ORIGIN&&v51FullRehearsalTarget(raw.gameId)&&raw.marker===v51FullRehearsalTarget(raw.gameId).marker&&Number.isInteger(raw.generation)&&raw.generation>0&&Number.isSafeInteger(raw.expiresAt)&&raw.expiresAt>now+30000&&raw.expiresAt<=now+4*3600000&&raw.realParticipants===0&&raw.syntheticFamilies===true&&Array.isArray(raw.familyStorageStateFiles)&&raw.familyStorageStateFiles.length===2,'v51_clients_scope');for(const file of [raw.workDirectory,raw.ownerStorageStateFile,...raw.familyStorageStateFiles])check(typeof file==='string'&&file.startsWith('/')&&resolve(file)===file,'v51_clients_path');return raw;
}
export async function v51OwnedBrowserMetadata(server,{audio,index}){
 const pid=server.process()?.pid;check(Number.isSafeInteger(pid)&&pid>1&&typeof audio==='string'&&Number.isInteger(index)&&index>=0&&index<=2,'v51_clients_owned_process');const command=await readFile('/proc/'+pid+'/cmdline'),stat=await readFile('/proc/'+pid+'/stat','utf8'),tail=stat.slice(stat.lastIndexOf(')')+2).trim().split(/\s+/);check(command.toString().split(/\0|\s+/).includes('--use-file-for-fake-audio-capture='+audio)&&/^\d+$/.test(tail[19]||''),'v51_clients_owned_process');return {pid,uid:process.getuid(),startTimeTicks:tail[19],cmdlineSha256:createHash('sha256').update(command).digest('hex'),syntheticAudioFile:audio,role:index===0?'owner':'family',familyIndex:index===0?null:index-1};
}
/** Opens only the already authenticated fictional sessions supplied by root.
 * It never logs in, obtains ownership, takes over or extends the fixed expiry. */
export async function keepV51RehearsalClients(raw,{signal}={}){
 const config=v51RehearsalClientsConfig(raw),parent=await lstat(dirname(config.workDirectory));check(parent.isDirectory()&&parent.uid===process.getuid()&&!(parent.mode&0o077),'v51_clients_parent');await mkdir(config.workDirectory,{mode:0o700});const {chromium}=await import('@playwright/test'),owned=[],files=[];
 try{
  for(const [index,storageFile]of [config.ownerStorageStateFile,...config.familyStorageStateFiles].entries()){
   const state=await readV51RuntimeJson(storageFile),expected=PRIVATE_FIXTURE_ACCOUNTS[index];check(Array.isArray(state.cookies)&&state.cookies.length&&state.cookies.every(cookie=>cookie.domain==='milo-staging.dgwebservices.nl'&&cookie.secure&&cookie.httpOnly)&&!state.origins?.length,'v51_clients_existing_login');const audio=join(config.workDirectory,'synthetic-'+index+'.wav');await writeFile(audio,syntheticCallWav([997,1433,1877][index]),{mode:0o600,flag:'wx'});
   const server=await chromium.launchServer({host:'127.0.0.1',headless:true,...V51_RECEIVER_BROWSER_SIGNALS,args:['--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+audio,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=0']}),browser=await chromium.connect(server.wsEndpoint());owned.push({server,browser});const context=await browser.newContext({storageState:state,viewport:index===0?{width:1920,height:1080}:index===1?{width:1366,height:900}:{width:390,height:844},permissions:['microphone']});await context.addInitScript(()=>localStorage.setItem('mf-production','vlampie'));const page=await context.newPage();await page.goto(config.origin+(index===0?'/#/vlampie-v5/'+config.gameId:'/spelen?spel='+config.gameId+'&brand=vlampie'),{waitUntil:'domcontentloaded'});await page.locator(index===0?'.v5-workspace[data-vlampie-v5-show="'+config.gameId+'"]':'.family-app').waitFor({timeout:30000});
   const identity=await page.evaluate(async()=>{const r=await fetch('/api/player/session',{credentials:'same-origin',cache:'no-store'});return {ok:r.ok,data:await r.json()};});check(identity.ok&&identity.data.authenticated&&identity.data.accountId===expected.id&&identity.data.host===(index===0)&&(index===0||identity.data.family?.profiles.some(p=>p.id===expected.profileId&&p.name===expected.name)),'v51_clients_wrong_identity');
   const file=join(config.workDirectory,index===0?'owner-browser.json':'family-'+(index-1)+'-browser.json');await writeFile(file,JSON.stringify({version:1,gameId:config.gameId,marker:config.marker,origin:config.origin,generation:config.generation,accountId:expected.id,...(index?{profileId:expected.profileId}:{}),cdpEndpoint:await privateBrowserCdpEndpoint(server),ownedBrowser:await v51OwnedBrowserMetadata(server,{audio,index}),startedAt:Date.now(),expiresAt:config.expiresAt})+'\n',{mode:0o600,flag:'wx'});files.push(file);
  }
  process.stdout.write(JSON.stringify({version:1,ready:true,gameId:config.gameId,generation:config.generation,expiresAt:config.expiresAt,clients:3,realParticipants:0,automaticTakeover:false,credentialsPrinted:false})+'\n');
  while(!signal?.aborted&&Date.now()<config.expiresAt){check(owned.every(value=>value.browser.isConnected()),'v51_clients_browser_disconnected');await sleep(500);}
 }finally{for(const value of owned){await value.browser.close().catch(()=>{});await value.server.close().catch(()=>{});}for(const file of files)await unlink(file).catch(()=>{});}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{check(process.argv.length===3,'v51_clients_usage');await keepV51RehearsalClients(await readV51RuntimeJson(resolve(process.argv[2])),{signal:abort.signal});}catch(error){process.stderr.write(JSON.stringify({version:1,stopped:true,code:/^v51_[a-z0-9_]+$/.test(error.safeCode||'')?error.safeCode:'v51_clients_unconfirmed',automaticTakeover:false,credentialsPrinted:false})+'\n');process.exitCode=1;}}
