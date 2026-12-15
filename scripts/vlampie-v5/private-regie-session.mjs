import {mkdir,writeFile,stat,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readPrivateFile} from '../studio-3d/sidecar.mjs';

const origin='https://milo-staging.dgwebservices.nl',gameId='e3a59cb6-f6f5-4a92-aad8-24561316915c';
/** Real deployed UI, with the fictitious owner session kept on the dev VPS. */
export async function privateRegieSession(config,{signal}={}){
 if(config?.version!==1||config.origin!==origin||config.gameId!==gameId||!Number.isInteger(config.seconds)||config.seconds<60||config.seconds>1800)throw Error('Use the separate staging rehearsal only.');
 for(const key of ['storageStateFile','workDirectory'])if(typeof config[key]!=='string'||!config[key].startsWith('/')||resolve(config[key])!==config[key])throw Error('Use canonical private paths.');
 const storageState=JSON.parse(await readPrivateFile(config.storageStateFile));
 if(!Array.isArray(storageState.cookies)||!storageState.cookies.length||storageState.cookies.some(cookie=>cookie.domain!=='milo-staging.dgwebservices.nl'||!cookie.secure||!cookie.httpOnly)||storageState.origins?.length)throw Error('Use only the fictitious staging login.');
 await mkdir(config.workDirectory,{mode:0o700});if((await stat(config.workDirectory)).mode&0o077)throw Error('Private directory required.');
 const {chromium}=await import('@playwright/test'),server=await chromium.launchServer({host:'127.0.0.1',headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage']});let browser;
 try{
  browser=await chromium.connect(server.wsEndpoint());const context=await browser.newContext({storageState,viewport:{width:1920,height:1080}}),page=await context.newPage();
  await context.addInitScript(()=>localStorage.setItem('mf-production','vlampie'));
  await page.goto(origin+'/#/vlampie-v5/'+gameId,{waitUntil:'domcontentloaded'});await page.locator('.v5-workspace[data-vlampie-v5-show="'+gameId+'"]').waitFor({timeout:30000});
  await writeFile(resolve(config.workDirectory,'browser.json'),JSON.stringify({version:1,gameId,origin,wsEndpoint:server.wsEndpoint(),startedAt:Date.now(),expiresAt:Date.now()+config.seconds*1000})+'\n',{mode:0o600,flag:'wx'});
  process.stdout.write(JSON.stringify({ready:true,gameId,deployedUI:true,automaticTakeover:false,credentialsPrinted:false})+'\n');
  const end=Date.now()+config.seconds*1000;
  while(!signal?.aborted&&Date.now()<end){if(!browser.isConnected()||page.isClosed())throw Error('The real regie browser disconnected.');await new Promise(r=>setTimeout(r,500));}
 }finally{await browser?.close();await server.close();await unlink(resolve(config.workDirectory,'browser.json')).catch(()=>{});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{await privateRegieSession(JSON.parse(await readPrivateFile(resolve(process.argv[2]))),{signal:abort.signal});}catch{process.stderr.write('De besloten regiesessie is gestopt. Controleer aanmelding en officiële lease; er is geen automatische overname uitgevoerd.\n');process.exitCode=1;}}
