import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStagingWhipProxy,validateStagingWhipPublisher} from '../scripts/vlampie-v51/video-direct-whip-staging-proxy.mjs';
import {V51_R4} from '../scripts/vlampie-v51/rehearsal-r4-binding.mjs';
const origin=V51_R4.origin,secret='never-log-whip-bearer',pathSecret='never-log-resource';
const binding=()=>({...V51_R4,generation:112,expiresAt:Date.now()+240000});
const publisher=b=>({origin,gameId:b.gameId,generation:b.generation,expiresAt:b.expiresAt,scope:'private-broadcast-rehearsal',whip:{url:origin+'/whip/'+pathSecret,bearerToken:secret}});
const sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=rtpmap:96 H264/90000\r\na=ice-pwd:never-log-ice-password\r\n';
const accepted=()=>new Response(sdp,{status:201,headers:{Location:origin+'/whip/'+pathSecret+'/session','Content-Type':'application/sdp'}});
const post=endpoint=>fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/sdp'},body:sdp});
const scope=()=>true;
function privacy(v){const text=JSON.stringify(v);for(const value of [secret,pathSecret,'never-log-ice-password',origin+'/whip'])assert.equal(text.includes(value),false);}

test('registered R4 identity without its actual issued scope cannot construct a publisher',()=>{
 const b=binding();assert.throws(()=>validateStagingWhipPublisher(b,publisher(b)),{code:'whip_authority'});
});
test('production URL, wrong generation, original expiry mismatch and foreign fixture are rejected',()=>{
 const b=binding();for(const edit of [v=>v.whip.url='https://milo.example/whip/key',v=>v.generation++,v=>v.expiresAt++,v=>v.gameId='fe57ac30-6154-4f65-8c5a-59709715438b']){const p=publisher(b);edit(p);assert.throws(()=>validateStagingWhipPublisher(b,p,{scope}),{code:'whip_authority'});}
 assert.throws(()=>validateStagingWhipPublisher({...b,marker:'foreign'},publisher(b),{scope}),{code:'whip_authority'});
});
test('real loopback HTTP forwards one private POST, returns only local Location and redacts all credentials',async()=>{
 const b=binding(),calls=[];const proxy=await createStagingWhipProxy({binding:b,publisher:publisher(b),scope,assertAuthority:async()=>true,fetchImpl:async(url,options)=>{calls.push({url,options});return options.method==='POST'?accepted():new Response(null,{status:200});}});
 try{const response=await post(proxy.endpoint);assert.equal(response.status,201);assert.equal(new URL(response.headers.get('Location'),proxy.endpoint).href,proxy.endpoint);assert.equal(await response.text(),sdp);assert.equal(calls[0].options.headers.Authorization,'Bearer '+secret);assert.equal((await post(proxy.endpoint)).status,405);privacy(proxy.read());assert.equal(proxy.read().mediaConfirmed,false);assert.equal((await fetch(proxy.endpoint,{method:'DELETE'})).status,200);assert.equal(calls.filter(v=>v.options.method==='POST').length,1);assert.equal(calls.filter(v=>v.options.method==='DELETE').length,1);}finally{await proxy.close();}
});
test('failed fresh authority refuses publication before any upstream request',async()=>{
 const b=binding();let calls=0;const proxy=await createStagingWhipProxy({binding:b,publisher:publisher(b),scope,assertAuthority:async()=>false,fetchImpl:async()=>{calls++;return accepted();}});
 try{assert.equal((await post(proxy.endpoint)).status,502);assert.equal(calls,0);assert.equal(proxy.read().failureCode,'whip_authority');privacy(proxy.read());}finally{await proxy.close();}
});
test('unknown upstream409 is terminal and never retries an uncertain publication',async()=>{
 const b=binding();let calls=0;const proxy=await createStagingWhipProxy({binding:b,publisher:publisher(b),scope,assertAuthority:async()=>true,fetchImpl:async()=>{calls++;return new Response('private-error-body',{status:409});}});
 try{assert.equal((await post(proxy.endpoint)).status,502);assert.equal((await post(proxy.endpoint)).status,405);assert.equal(calls,1);assert.equal(proxy.read().failureCode,'whip_upstream_status');assert.equal(proxy.read().upstreamStatus,409);privacy(proxy.read());}finally{await proxy.close();}
});
test('foreign management destination is refused and never followed',async()=>{
 const b=binding();let calls=0;const proxy=await createStagingWhipProxy({binding:b,publisher:publisher(b),scope,assertAuthority:async()=>true,fetchImpl:async()=>{calls++;return new Response(sdp,{status:201,headers:{Location:'https://foreign.example/secret'}});}});
 try{assert.equal((await post(proxy.endpoint)).status,502);assert.equal(calls,1);assert.equal(proxy.read().failureCode,'whip_upstream_sdp');privacy(proxy.read());}finally{await proxy.close();}
});
test('answer exceeding64KiB is bounded and deletes only its exact created resource',async()=>{
 const b=binding();let deletes=0;const proxy=await createStagingWhipProxy({binding:b,publisher:publisher(b),scope,assertAuthority:async()=>true,fetchImpl:async(_url,o)=>o.method==='DELETE'?(deletes++,new Response(null,{status:200})):new Response(sdp+'x'.repeat(65536),{status:201,headers:{Location:'/whip/'+pathSecret+'/session'}})});
 try{assert.equal((await post(proxy.endpoint)).status,502);assert.equal(deletes,1);assert.equal(proxy.read().failureCode,'whip_upstream_sdp');}finally{await proxy.close();}
});
test('successful response arriving after original deadline is not accepted as negotiated',async()=>{
 const b=binding();let clock=Date.now(),deletes=0;const proxy=await createStagingWhipProxy({binding:b,publisher:publisher(b),scope,now:()=>clock,assertAuthority:async()=>true,fetchImpl:async(_url,o)=>{if(o.method==='DELETE'){deletes++;return new Response(null,{status:200});}clock=b.expiresAt+1;return accepted();}});
 try{assert.equal((await post(proxy.endpoint)).status,502);assert.equal(proxy.read().failureCode,'whip_expired');assert.equal(deletes,1);}finally{await proxy.close();}
});
test('revoked authority after negotiation closes only its own session without extending the scope',async()=>{
 const b=binding();let authorized=true,deletes=0;const proxy=await createStagingWhipProxy({binding:b,publisher:publisher(b),scope,assertAuthority:async()=>authorized,fetchImpl:async(_url,o)=>o.method==='DELETE'?(deletes++,new Response(null,{status:200})):accepted()});
 try{assert.equal((await post(proxy.endpoint)).status,201);authorized=false;await new Promise(ok=>setTimeout(ok,650));assert.equal(deletes,1);assert.equal(proxy.read().failureCode,'whip_authority');assert.equal(proxy.read().phase,'failed');privacy(proxy.read());}finally{await proxy.close();}
});
test('concurrent own closes both await the same one resource deletion and server shutdown',async()=>{
 const b=binding();let deletes=0,release;const settled=new Promise(ok=>{release=ok;});const proxy=await createStagingWhipProxy({binding:b,publisher:publisher(b),scope,assertAuthority:async()=>true,fetchImpl:async(_url,o)=>{if(o.method==='DELETE'){deletes++;await settled;return new Response(null,{status:200});}return accepted();}});
 assert.equal((await post(proxy.endpoint)).status,201);const first=proxy.close(),second=proxy.close();assert.equal(first,second);release();await Promise.all([first,second]);assert.equal(deletes,1);assert.equal(proxy.read().phase,'closed');
});
test('a hung later authority read cannot leave negotiated media authorized until the100s probe deadline',async()=>{
 const b=binding();let checks=0,deletes=0;const proxy=await createStagingWhipProxy({binding:b,publisher:publisher(b),scope,assertAuthority:async()=>++checks<=2?true:new Promise(()=>{}),fetchImpl:async(_url,o)=>o.method==='DELETE'?(deletes++,new Response(null,{status:200})):accepted()});
 try{assert.equal((await post(proxy.endpoint)).status,201);await new Promise(ok=>setTimeout(ok,1700));assert.equal(deletes,1);assert.equal(proxy.read().failureCode,'whip_authority');assert.equal(proxy.read().phase,'failed');}finally{await proxy.close();}
});
