/** R4-only private Chromium profiles. The original /tmp helper stays intact. */
import {lstat,readFile,realpath} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {loopbackCdpEndpoint} from '../vlampie-v5/private-browser-endpoint.mjs';

export const R4_CLIENT_TMPDIR='/dev/shm/vlampie-v51-full-receiver-r4-20261216/private-tmp-attempt1';
const fail=()=>{throw Error('De eigen lokale R4-browsercontrole is niet bevestigd.');};
export async function privateBrowserCdpEndpoint(server,{timeoutMs=5000}={}){
 if(process.platform!=='linux'||!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>5000)fail();
 const child=server.process(),args=child?.spawnargs||[],profiles=args.filter(a=>a.startsWith('--user-data-dir=')),directory=profiles[0]?.slice('--user-data-dir='.length);
 if(profiles.length!==1||!directory||dirname(directory)!==R4_CLIENT_TMPDIR||!directory.startsWith(R4_CLIENT_TMPDIR+'/playwright_')||resolve(directory)!==directory||await realpath(directory)!==directory)fail();
 const parent=await lstat(R4_CLIENT_TMPDIR),st=await lstat(directory);
 if(!parent.isDirectory()||parent.isSymbolicLink()||parent.uid!==process.getuid()||(parent.mode&0o777)!==0o700||await realpath(R4_CLIENT_TMPDIR)!==R4_CLIENT_TMPDIR||!st.isDirectory()||st.uid!==process.getuid()||(st.mode&0o077)||!args.includes('--remote-debugging-address=127.0.0.1')||!args.includes('--remote-debugging-port=0'))fail();
 const path=directory+'/DevToolsActivePort',end=Date.now()+timeoutMs;
 while(Date.now()<end){
  try{
   const entry=await lstat(path);if(!entry.isFile()||entry.uid!==process.getuid()||entry.nlink!==1||entry.size>1024||await realpath(path)!==path)fail();
   const [port,browserPath]=(await readFile(path,'utf8')).trim().split('\n');if(!/^[1-9][0-9]{0,4}$/.test(port)||Number(port)>65535||!/^\/devtools\/browser\/[a-f0-9-]{36}$/.test(browserPath))fail();
   const endpoint=loopbackCdpEndpoint('http://127.0.0.1:'+port),response=await fetch(endpoint+'/json/version',{redirect:'error',signal:AbortSignal.timeout(Math.max(100,Math.min(1500,end-Date.now())))});if(!response.ok)fail();
   const data=await response.json(),ws=new URL(data.webSocketDebuggerUrl);if(ws.protocol!=='ws:'||ws.hostname!=='127.0.0.1'||ws.port!==port||ws.pathname!==browserPath||ws.search||ws.hash||ws.username||ws.password)fail();return endpoint;
  }catch(error){if(error.code!=='ENOENT')throw error;await new Promise(r=>setTimeout(r,50));}
 }
 fail();
}
