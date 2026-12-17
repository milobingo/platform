/** Sole-publisher WHIP signalling proxy. Importing performs no I/O.
 * Provider credentials never enter encoder argv, local SDP or public receipts.
 */
import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {V51_R4,v51R4RuntimeScope} from './rehearsal-r4-binding.mjs';
const MAX_SDP=65536,sha=v=>createHash('sha256').update(v).digest('hex');
const check=(v,code)=>{if(!v){const e=Error(code);e.code=code;throw e;}};
export const STAGING_WHIP_PROXY_CODES=Object.freeze(['whip_authority','whip_expired','whip_upstream_network','whip_upstream_status','whip_upstream_sdp','whip_local_request']);
export function validateStagingWhipPublisher(binding,publisher,{now=Date.now(),scope=v51R4RuntimeScope}={}){
 check(binding?.gameId===V51_R4.gameId&&binding.marker===V51_R4.marker&&binding.ownerId===V51_R4.ownerId&&binding.origin===V51_R4.origin&&Number.isSafeInteger(binding.generation)&&binding.generation>0&&Number.isSafeInteger(binding.expiresAt)&&binding.expiresAt>now+120000&&scope(binding,{now,minimumRemainingMs:120000}),'whip_authority');
 check(publisher?.origin===binding.origin&&publisher.gameId===binding.gameId&&publisher.generation===binding.generation&&publisher.expiresAt===binding.expiresAt&&publisher.scope==='private-broadcast-rehearsal','whip_authority');
 const value=publisher.whip;let url;try{url=new URL(value?.url);}catch{check(false,'whip_authority');}
 check(url.protocol==='https:'&&url.origin===V51_R4.origin&&!url.username&&!url.password&&!url.hash&&typeof value.bearerToken==='string'&&value.bearerToken.length>0&&value.bearerToken.length<=8192,'whip_authority');
 return {url:url.href,bearerToken:value.bearerToken};
}
function validSdp(value){return typeof value==='string'&&Buffer.byteLength(value)<=MAX_SDP&&value.startsWith('v=0\r\n')&&value.split(/\r?\n/).filter(v=>v.startsWith('m=')).length===2&&/^m=video /m.test(value)&&/^m=audio /m.test(value)&&/a=rtpmap:\d+ H264\/90000/i.test(value)&&/a=rtpmap:\d+ opus\/48000/i.test(value);}
async function boundedBody(request){let bytes=0;const chunks=[];for await(const chunk of request){bytes+=chunk.length;check(bytes<=MAX_SDP,'whip_local_request');chunks.push(chunk);}return Buffer.concat(chunks).toString('utf8');}
async function boundedAnswer(response){const reader=response.body?.getReader();check(reader,'whip_upstream_sdp');let bytes=0;const chunks=[];try{for(;;){const item=await reader.read();if(item.done)break;bytes+=item.value.length;check(bytes<=MAX_SDP,'whip_upstream_sdp');chunks.push(Buffer.from(item.value));}return Buffer.concat(chunks).toString('utf8');}finally{await reader.cancel().catch(()=>{});}}
/** Caller must provide a real fresh read-only authority check, not an ACK.
 * Only one POST is admitted. Unknown failures do not retry an uncertain POST.
 */
export async function createStagingWhipProxy({binding,publisher,assertAuthority,fetchImpl=fetch,now=Date.now,scope=v51R4RuntimeScope,lifetimeMs=100000}){
 check(typeof assertAuthority==='function'&&Number.isSafeInteger(lifetimeMs)&&lifetimeMs>=1000&&lifetimeMs<=100000,'whip_authority');
 const target=validateStagingWhipPublisher(binding,publisher,{now:now(),scope});
 let phase='ready',closed=false,sessionUrl=null,offerHash=null,answerHash=null,postCount=0,deleteCount=0,upstreamStatus=null,failureCode=null,timer,watcher,activeAbort,requestTimer,checking=false,closePromise;
 const startedAt=now(),deadline=Math.min(startedAt+lifetimeMs,binding.expiresAt),nonce=randomBytes(24).toString('base64url'),localPath='/whip/'+nonce;
 const events=[];
 const event=(action,status,elapsedMs,code)=>{if(events.length<16)events.push({at:now(),action,status,elapsedMs,code});};
 async function authority(){check(now()<deadline&&now()<binding.expiresAt,'whip_expired');let budget;try{const result=await Promise.race([assertAuthority({gameId:binding.gameId,generation:binding.generation,expiresAt:binding.expiresAt}),new Promise((_ok,no)=>{budget=setTimeout(()=>{const e=Error('whip_authority');e.code='whip_authority';no(e);},Math.max(1,Math.min(1000,deadline-now())));})]);check(result===true,'whip_authority');}finally{clearTimeout(budget);}check(now()<deadline&&now()<binding.expiresAt,'whip_expired');}
 async function deleteSession(){if(!sessionUrl)return;const url=sessionUrl;sessionUrl=null;deleteCount++;const at=now();try{const r=await fetchImpl(url,{method:'DELETE',redirect:'error',headers:{Authorization:'Bearer '+target.bearerToken},signal:AbortSignal.timeout(5000)});event('delete',r.status,now()-at,null);}catch{event('delete',null,now()-at,'whip_upstream_network');}}
 const server=createServer(async(request,response)=>{
  const local=request.socket.remoteAddress==='127.0.0.1'||request.socket.remoteAddress==='::ffff:127.0.0.1';
  if(!local||request.url!==localPath||closed){response.writeHead(404).end();return;}
  if(request.method==='DELETE'){await deleteSession();phase='ended';response.writeHead(200).end();return;}
  if(request.method!=='POST'||postCount!==0||phase!=='ready'){response.writeHead(405).end();return;}
  postCount++;phase='offering';const at=now();
  try{
   check(request.headers['content-type']?.split(';')[0]==='application/sdp','whip_local_request');const offer=await boundedBody(request);check(validSdp(offer),'whip_local_request');offerHash=sha(offer);await authority();
   activeAbort=new AbortController();requestTimer=setTimeout(()=>activeAbort?.abort(),Math.min(12000,Math.max(1,deadline-now())));
   let upstream;try{upstream=await fetchImpl(target.url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/sdp',Authorization:'Bearer '+target.bearerToken},body:offer,signal:activeAbort.signal});}catch{check(false,'whip_upstream_network');}
   upstreamStatus=upstream.status;check(upstream.status===201,'whip_upstream_status');
   const location=upstream.headers.get('Location');check(typeof location==='string'&&location.length<=8192,'whip_upstream_sdp');const resource=new URL(location,target.url);check(resource.origin===binding.origin&&!resource.username&&!resource.password&&!resource.hash,'whip_upstream_sdp');sessionUrl=resource.href;
   const length=Number(upstream.headers.get('Content-Length'));check(!Number.isFinite(length)||length<=MAX_SDP,'whip_upstream_sdp');const answer=await boundedAnswer(upstream);check(validSdp(answer),'whip_upstream_sdp');await authority();answerHash=sha(answer);phase='negotiated';event('post',201,now()-at,null);
   response.writeHead(201,{'Content-Type':'application/sdp',Location:localPath});response.end(answer);
  }catch(e){failureCode=STAGING_WHIP_PROXY_CODES.includes(e.code)?e.code:'whip_upstream_sdp';phase='failed';event('post',upstreamStatus,now()-at,failureCode);await deleteSession();if(!response.headersSent)response.writeHead(502);response.end(failureCode);}finally{clearTimeout(requestTimer);activeAbort=null;}
 });
 server.requestTimeout=15000;server.headersTimeout=15000;server.maxConnections=2;
 await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',()=>{server.removeListener('error',no);ok();});});
 timer=setTimeout(()=>{void close();},Math.max(1,deadline-now()));
 watcher=setInterval(async()=>{if(closed||checking||phase!=='negotiated')return;checking=true;try{await authority();}catch(e){failureCode=STAGING_WHIP_PROXY_CODES.includes(e.code)?e.code:'whip_authority';phase='failed';event('authority',null,0,failureCode);await close();}finally{checking=false;}},500);
 function read(){return {version:1,profile:'vlampie-v51-r4-private-whip-signalling',gameId:binding.gameId,generation:binding.generation,expiresAt:binding.expiresAt,at:now(),phase,postCount,deleteCount,upstreamStatus,failureCode,offerSha256:offerHash,answerSha256:answerHash,events:[...events],credentialsLogged:false,providerAddressLogged:false,scopeExtended:false,mediaConfirmed:false};}
 function close(){if(closePromise)return closePromise;closePromise=(async()=>{closed=true;clearTimeout(timer);clearInterval(watcher);activeAbort?.abort();await deleteSession();server.closeIdleConnections();await new Promise(ok=>server.close(ok));phase=phase==='failed'?'failed':'closed';return read();})();return closePromise;}
 return {endpoint:'http://127.0.0.1:'+server.address().port+localPath,read,close};
}
