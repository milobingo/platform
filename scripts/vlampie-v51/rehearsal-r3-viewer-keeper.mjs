/** R3 source-only variant of rehearsal-viewer-keeper.mjs; original SHA256 59bfe3f986f50e45697590102674d1836af7ebea79965932b608e53fb882c244. No R2 runtime bytes are changed. */
import {v51R3RuntimeScope as v51FullRuntimeScope} from './rehearsal-r3-binding.mjs';
/** One ordinary fixed family's short-lived receive-only tokens for the existing
 * independent full-show receiver. No owner cookie, session export or publisher. */
import {open,lstat,realpath,rename,unlink} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join,basename} from 'node:path';
import {hostname} from 'node:os';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {PRIVATE_FIXTURE_ACCOUNTS} from '../vlampie-v5/private-fixture-targets.mjs';
import {loopbackCdpEndpoint} from '../vlampie-v5/private-browser-endpoint.mjs';
import {localV51ViewerSession} from './rehearsal-r3-local-receiver.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const ORIGIN='https://milo-staging.dgwebservices.nl';
const canonical=p=>typeof p==='string'&&p.startsWith('/')&&resolve(p)===p&&!p.includes('\0');
export function v51ViewerKeeperConfig(c,{now=Date.now()}={}){
 check(c?.version===1&&c.origin===ORIGIN&&v51FullRuntimeScope(c,{now})&&c.expiresAt>now+125000&&c.realParticipants===0&&c.syntheticFamilies===true&&canonical(c.familyBrowserFile)&&canonical(c.workDirectory)&&basename(c.workDirectory)==='full-runtime-r3','v51_viewer_keeper_scope');return c;
}
export function v51ViewerKeeperSession(raw,c,{now=Date.now()}={}){
 const session=localV51ViewerSession({...raw,origin:c.origin,gameId:c.gameId},c,{now});let claims;try{claims=JSON.parse(Buffer.from(raw.token.split('.')[1],'base64url'));}catch{check(false,'v51_viewer_keeper_token');}
 check(raw.identity===claims.sub&&Number.isSafeInteger(raw.expiresAt)&&raw.expiresAt>now+110000&&raw.expiresAt<=now+125000&&session.expiresAt>=now+110000&&session.expiresAt<=now+125000&&session.expiresAt<=c.expiresAt&&Number.isSafeInteger(claims.nbf)&&claims.nbf*1000>=now-10000,'v51_viewer_keeper_token');
 return {version:1,origin:c.origin,gameId:c.gameId,marker:c.marker,generation:c.generation,...session,rehearsalExpiresAt:c.expiresAt,receiveOnly:true,publisher:false};
}
export async function collectV51ViewerSession(page,raw,{now=Date.now()}={}){
 const c=v51ViewerKeeperConfig(raw,{now}),account=PRIVATE_FIXTURE_ACCOUNTS[1],u=new URL(page.url());check(u.origin===c.origin&&u.pathname==='/spelen'&&u.searchParams.get('spel')===c.gameId,'v51_viewer_keeper_page');
 return page.evaluate(async({gameId,account,expiresAt,href})=>{
  if(location.href!==href)throw Error('v51_viewer_keeper_page');
  async function request(path,post=false){if(location.href!==href)throw Error('v51_viewer_keeper_page');const r=await fetch(path,{method:post?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),...(post?{headers:{'Content-Type':'application/json','X-Milo-Broadcast':'1'},body:'{}'}:{})}),value=await r.json();if(!r.ok)throw Error('v51_viewer_keeper_route');return value;}
  const identity=await request('/api/player/session');if(identity.authenticated!==true||identity.host!==false||identity.accountId!==account.id||!identity.family?.profiles.some(p=>p.id===account.profileId&&p.name===account.name))throw Error('v51_viewer_keeper_identity');
  const status=await request('/api/broadcast/'+gameId+'/status');if(status.scope!=='private-broadcast-rehearsal'||status.adapterProfile!=='duindorp-v22'||status.distributionEnabled!==true||status.enabled!==true||status.state==='ended'||status.rehearsalExpiresAt!==expiresAt||status.publisherIdentity!=='programme-'+gameId||status.programTrackNames?.video!=='synthesized-camera'||status.programTrackNames?.audio!=='synthesized-microphone')throw Error('v51_viewer_keeper_broadcast');
  return request('/api/broadcast/'+gameId+'/token',true);
 },{gameId:c.gameId,account,expiresAt:c.expiresAt,href:page.url()});
}
/** Injectable local test loop; only the real ordinary viewer route can supply
 * a credential. Never retries an owner/control mutation or mints HLS links. */
export async function keepV51ViewerSessionLoop(c,{page,save,signal,now=Date.now,sleep=ms=>delay(ms,undefined,{signal}),collect=collectV51ViewerSession,onRenew=()=>{}}={}){
 v51ViewerKeeperConfig(c,{now:now()});check(page&&typeof save==='function','v51_viewer_keeper_dependencies');let sessions=0,lastTokenExpiresAt=null;
 while(!signal?.aborted&&now()<c.expiresAt-125000){
  const token=await collect(page,c,{now:now()});check(!signal?.aborted&&now()<c.expiresAt-125000,'v51_viewer_keeper_stopped');const session=v51ViewerKeeperSession(token,c,{now:now()});await save(session);sessions++;lastTokenExpiresAt=session.expiresAt;await onRenew({version:1,gameId:c.gameId,generation:c.generation,at:now(),sessions,tokenExpiresAt:session.expiresAt,receiveOnly:true,publication:false,credentialsPrinted:false});
  try{await sleep(Math.min(50000,Math.max(1,c.expiresAt-125000-now())));}catch(error){if(!signal?.aborted)throw error;}
 }
 return {version:1,gameId:c.gameId,generation:c.generation,sessions,lastTokenExpiresAt,stopped:true,stoppedAt:now(),scopeExtended:false,receiveOnly:true,publication:false,credentialsPrinted:false};
}
async function privateJson(path){check(canonical(path),'v51_viewer_keeper_private_path');const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const st=await file.stat();check(st.isFile()&&st.uid===process.getuid()&&st.nlink===1&&(st.mode&0o777)===0o600&&st.size>2&&st.size<=65536&&await realpath(path)===path,'v51_viewer_keeper_private_file');return JSON.parse(await file.readFile('utf8'));}finally{await file.close();}}
export async function writeV51ViewerSession(c,session){
 const dir=await lstat(c.workDirectory);check(dir.isDirectory()&&!dir.isSymbolicLink()&&dir.uid===process.getuid()&&(dir.mode&0o777)===0o700&&await realpath(c.workDirectory)===c.workDirectory,'v51_viewer_keeper_directory');const file=join(c.workDirectory,'viewer-session.json');
 try{const prior=await privateJson(file);check(prior.gameId===c.gameId&&prior.marker===c.marker&&prior.generation===c.generation&&prior.rehearsalExpiresAt===c.expiresAt,'v51_viewer_keeper_existing_scope');}catch(error){if(error.code!=='ENOENT')throw error;}
 const temporary=file+'.'+randomUUID()+'.tmp',fd=await open(temporary,constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW|constants.O_WRONLY,0o600);try{await fd.writeFile(JSON.stringify(session)+'\n');await fd.sync();}finally{await fd.close();}try{await rename(temporary,file);const parent=await open(c.workDirectory,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);try{await parent.sync();}finally{await parent.close();}}finally{await unlink(temporary).catch(()=>{});}
}
export async function runV51ViewerKeeper(raw,{signal}={}){
 const c=v51ViewerKeeperConfig(raw);check(hostname()==='codex-worker-01','v51_viewer_keeper_dev_host');const dir=await lstat(c.workDirectory);check(dir.isDirectory()&&!dir.isSymbolicLink()&&dir.uid===process.getuid()&&(dir.mode&0o777)===0o700&&await realpath(c.workDirectory)===c.workDirectory,'v51_viewer_keeper_directory');
 const lockPath=join(c.workDirectory,'viewer-keeper.lock'),lock=await open(lockPath,constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW|constants.O_WRONLY,0o600);await lock.writeFile(JSON.stringify({version:1,pid:process.pid,gameId:c.gameId,generation:c.generation,expiresAt:c.expiresAt})+'\n');await lock.sync();let browser;
 try{
  const meta=await privateJson(c.familyBrowserFile),account=PRIVATE_FIXTURE_ACCOUNTS[1];check(meta.gameId===c.gameId&&meta.generation===c.generation&&meta.expiresAt===c.expiresAt&&meta.accountId===account.id&&meta.profileId===account.profileId,'v51_viewer_keeper_browser_scope');const {chromium}=await import('@playwright/test');browser=await chromium.connectOverCDP(loopbackCdpEndpoint(meta.cdpEndpoint));const pages=browser.contexts().flatMap(context=>context.pages()).filter(page=>{const u=new URL(page.url());return u.origin===c.origin&&u.pathname==='/spelen'&&u.searchParams.get('spel')===c.gameId;});check(pages.length===1,'v51_viewer_keeper_one_family');
  return await keepV51ViewerSessionLoop(c,{page:pages[0],signal,save:session=>writeV51ViewerSession(c,session),onRenew:value=>process.stdout.write(JSON.stringify(value)+'\n')});
 }finally{await browser?.close().catch(()=>{});const own=await lock.stat();await lock.close();try{const current=await lstat(lockPath);if(current.ino===own.ino&&current.dev===own.dev)await unlink(lockPath);}catch(error){if(error.code!=='ENOENT')throw error;}}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{check(process.argv.length===3,'v51_viewer_keeper_usage');process.stdout.write(JSON.stringify(await runV51ViewerKeeper(await privateJson(resolve(process.argv[2])),{signal:abort.signal}))+'\n');}catch(error){process.stderr.write(JSON.stringify({version:1,stopped:true,code:/^v51_[a-z0-9_]+$/.test(error.safeCode||'')?error.safeCode:'v51_viewer_keeper_unconfirmed',publication:false,credentialsPrinted:false})+'\n');process.exitCode=1;}}
