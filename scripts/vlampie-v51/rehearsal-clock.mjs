import {open,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {loopbackCdpEndpoint} from '../vlampie-v5/private-browser-endpoint.mjs';
const origin='https://milo-staging.dgwebservices.nl',gameId='25adab81-caf4-4f25-b6c0-2cc3a30ba93a';
const check=ok=>{if(!ok)throw Error('De klokgrens van deze besloten proef is niet bevestigd.');};
export function boundedClockOffset(samples){
 check(Array.isArray(samples)&&samples.length>=3&&samples.length<=20);
 const bounds=samples.map(s=>{check(Number.isSafeInteger(s.sentAt)&&Number.isSafeInteger(s.receivedAt)&&Number.isSafeInteger(s.serverTime)&&s.receivedAt>=s.sentAt&&s.receivedAt-s.sentAt<=10000);return {lower:s.serverTime-s.receivedAt,upper:s.serverTime-s.sentAt,rtt:s.receivedAt-s.sentAt};});
 const lower=Math.max(...bounds.map(b=>b.lower)),upper=Math.min(...bounds.map(b=>b.upper));check(lower<=upper);
 return {lowerMs:lower,upperMs:upper,uncertaintyMs:upper-lower,minRoundtripMs:Math.min(...bounds.map(b=>b.rtt)),samples:samples.length};
}
export function sourceReceiverClockBounds({source,receiver}){
 const pod=boundedClockOffset(source),dev=boundedClockOffset(receiver);
 return {method:'bounded-utc-roundtrip',sourceOffsetLowerMs:dev.lowerMs-pod.upperMs,sourceOffsetUpperMs:dev.upperMs-pod.lowerMs,sourceServerOffset:pod,receiverServerOffset:dev,assumptions:['same protected staging server clock for both routes','no clock step during this short sample window'],physicalLatencyProven:false};
}
async function privateJson(path){check(typeof path==='string'&&path.startsWith('/')&&resolve(path)===path);const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const st=await file.stat();check(st.isFile()&&st.uid===process.getuid()&&st.nlink===1&&!(st.mode&0o077)&&st.size<65536);return JSON.parse(await file.readFile('utf8'));}finally{await file.close();}}
export async function measureRehearsalClocks(config){
 check(config?.version===1&&config.origin===origin&&config.gameId===gameId&&config.expiresAt>Date.now()+30000&&config.expiresAt<=Date.now()+4*3600000&&Number.isSafeInteger(config.generation));
 const metas=await Promise.all([config.outputBrowserFile,config.ownerBrowserFile].map(privateJson)),browsers=[];
 const {chromium}=await import('@playwright/test');
 try{
  const pages=[];for(const [index,meta]of metas.entries()){
   check(meta.gameId===gameId&&meta.generation===config.generation&&meta.expiresAt===config.expiresAt);const browser=await chromium.connectOverCDP(loopbackCdpEndpoint(meta.cdpEndpoint));browsers.push(browser);
   const page=browser.contexts().flatMap(c=>c.pages()).find(p=>{const u=new URL(p.url());return u.origin===origin&&(index===0?u.pathname==='/uitzending'&&u.searchParams.get('show')===gameId:u.pathname==='/'&&u.hash==='#/vlampie-v5/'+gameId);});check(page);pages.push(page);
  }
  const startedAt=Date.now(),samples=[[],[]];
  for(let n=0;n<8;n++)for(const [index,page]of pages.entries()){
   const result=await page.evaluate(async({gameId,generation,output})=>{
    if(location.origin!=='https://milo-staging.dgwebservices.nl')throw Error('Foreign clock page');
    const fetcher=output?(await import('/obs-access.js')).obsFetch:fetch,sentAt=Date.now(),r=await fetcher(output?'/api/output':'/api/bingo/games/'+gameId,{credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)}),data=await r.json(),receivedAt=Date.now();
    if(!r.ok||!Number.isSafeInteger(data.serverTime)||(output?data.state?.producer?.gameId!==gameId||data.state.producer.generation!==generation:data.game?.id!==gameId))throw Error('Clock response does not fit the active show');
    return {sentAt,receivedAt,serverTime:data.serverTime};
   },{gameId,generation:config.generation,output:index===0});samples[index].push(result);
  }
  return {version:1,gameId,generation:config.generation,startedAt,measuredAt:Date.now(),...sourceReceiverClockBounds({source:samples[0],receiver:samples[1]}),samples:{source:samples[0],receiver:samples[1]},credentialsPrinted:false,apiWrites:0};
 }finally{for(const browser of browsers)await browser.close();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{check(process.argv.length===4);const value=await measureRehearsalClocks(await privateJson(resolve(process.argv[2])));await writeFile(resolve(process.argv[3]),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});console.log(JSON.stringify({version:1,measuredAt:value.measuredAt,sourceOffsetLowerMs:value.sourceOffsetLowerMs,sourceOffsetUpperMs:value.sourceOffsetUpperMs,apiWrites:0,credentialsPrinted:false}));}catch{console.error('De besloten klokmeting is niet bevestigd; geen spel- of rechtenwijzigingen.');process.exitCode=1;}}
