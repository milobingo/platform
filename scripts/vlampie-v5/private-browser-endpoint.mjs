import {lstat,readFile,realpath} from 'node:fs/promises';
import {resolve} from 'node:path';

const fail=()=>{throw Error('De eigen lokale browsercontrole is niet bevestigd.');};
export function loopbackCdpEndpoint(value){
 let url;try{url=new URL(value);}catch{fail();}
 if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!url.port||!Number.isInteger(Number(url.port))||Number(url.port)<1||Number(url.port)>65535||url.username||url.password||url.pathname!=='/'||url.search||url.hash)fail();return url.origin;
}
/** Read only Chromium's own ephemeral endpoint; no public debug listener.
 * Playwright WS connections isolate contexts. CDP is necessary to observe the
 * already running owner/receiver documents instead of creating another client.
 */
export async function privateBrowserCdpEndpoint(server,{timeoutMs=5000}={}){
 if(process.platform!=='linux'||!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>5000)fail();
 const child=server.process(),arg=child?.spawnargs?.find(arg=>arg.startsWith('--user-data-dir=')),directory=arg?.slice('--user-data-dir='.length);
 if(!directory||!directory.startsWith('/tmp/playwright_')||resolve(directory)!==directory||await realpath(directory)!==directory)fail();
 const st=await lstat(directory);if(!st.isDirectory()||st.uid!==process.getuid()||(st.mode&0o077)||!child.spawnargs.includes('--remote-debugging-address=127.0.0.1')||!child.spawnargs.includes('--remote-debugging-port=0'))fail();
 const path=directory+'/DevToolsActivePort',end=Date.now()+timeoutMs;
 while(Date.now()<end){
  try{
   const entry=await lstat(path);if(!entry.isFile()||entry.uid!==process.getuid()||entry.size>1024||await realpath(path)!==path)fail();
   const [port,browserPath]=(await readFile(path,'utf8')).trim().split('\n');if(!/^[1-9][0-9]{0,4}$/.test(port)||Number(port)>65535||!/^\/devtools\/browser\/[a-f0-9-]{36}$/.test(browserPath))fail();
   const endpoint=loopbackCdpEndpoint('http://127.0.0.1:'+port),response=await fetch(endpoint+'/json/version',{redirect:'error',signal:AbortSignal.timeout(Math.max(100,Math.min(1500,end-Date.now())))});if(!response.ok)fail();
   const data=await response.json(),ws=new URL(data.webSocketDebuggerUrl);if(ws.protocol!=='ws:'||ws.hostname!=='127.0.0.1'||ws.port!==port||ws.pathname!==browserPath||ws.search||ws.hash||ws.username||ws.password)fail();return endpoint;
  }catch(error){if(error.code!=='ENOENT')throw error;await new Promise(resolve=>setTimeout(resolve,50));}
 }
 fail();
}
