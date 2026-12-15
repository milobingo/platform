import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePrivateReceiveConfig,privateReceiveURLAllowed,summarizePrivateDecode,sanitizePrivateReceiveReport,followPrivateHls,PRIVATE_RECEIVE_ORIGIN,PRIVATE_RECEIVE_GAME} from '../scripts/vlampie-v5/private-receive-probe.mjs';

const now=Date.now(),encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url'),account='10000000-0000-4000-8000-000000000001',receiver='10000000-0000-4000-8000-000000000002',generation='a'.repeat(32),room='programme-'+PRIVATE_RECEIVE_GAME;
function fixture(){
 const claims={iss:'UNIT-CONTRACT',iat:Math.floor(now/1000),nbf:Math.floor(now/1000)-5,exp:Math.floor(now/1000)+180,sub:'viewer-'+'b'.repeat(32),video:{room,roomJoin:true,canSubscribe:true,canPublish:false,canPublishData:false,canPublishSources:[],canUpdateOwnMetadata:false}};
 const cap={v:2,g:PRIVATE_RECEIVE_GAME,n:generation,e:now+240000,a:account,r:receiver},token=encode({alg:'HS256',typ:'JWT'})+'.'+encode(claims)+'.'+'s'.repeat(43),hls=PRIVATE_RECEIVE_ORIGIN+'/api/broadcast/hls/'+encode(cap)+'.'+'h'.repeat(43)+'/live.m3u8';
 return {raw:{format:'vlampie-v5-private-receive-v1',origin:PRIVATE_RECEIVE_ORIGIN,ready:true,testOnly:true,realParticipants:0,gameId:PRIVATE_RECEIVE_GAME,generation:3,broadcastGeneration:generation,viewerAccountId:account,expiresAt:now+200000,seconds:60,workDirectory:'/private/new-receive-test',viewer:{url:PRIVATE_RECEIVE_ORIGIN.replace('https:','wss:'),token,publisherIdentity:room},hls:{url:hls},referenceSegmentSeconds:1},claims,cap};
}
function tokenWith(f,claims){return {...f.raw,viewer:{...f.raw.viewer,token:encode({alg:'HS256',typ:'JWT'})+'.'+encode(claims)+'.'+'s'.repeat(43)}};}
test('receiver configuration rejects production, other shows, publishers and non-private HLS grants',()=>{
 const f=fixture(),config=validatePrivateReceiveConfig(f.raw,{now});assert.equal(config.receiverId,receiver);assert.equal(config.viewerExpiresAt,f.claims.exp*1000);
 for(const change of [x=>x.origin='https://milo.dgwebservices.nl',x=>x.gameId=account,x=>x.ready=false,x=>x.testOnly=false,x=>x.realParticipants=1,x=>x.generation=0,x=>x.seconds=91,x=>x.expiresAt=now+1000,x=>x.whipUrl='never-allowed',x=>x.viewer.apiSecret='never-read']){const raw=structuredClone(f.raw);change(raw);assert.throws(()=>validatePrivateReceiveConfig(raw,{now}));}
 for(const change of [x=>x.video.canPublish=true,x=>x.video.canPublishData=true,x=>x.video.room='different-show',x=>x.video.roomAdmin=true,x=>x.video.canPublishSources=['camera'],x=>x.roomRecord=true,x=>x.exp=Math.floor(now/1000)-1]){const claims=structuredClone(f.claims);change(claims);assert.throws(()=>validatePrivateReceiveConfig(tokenWith(f,claims),{now}));}
 for(const change of [x=>x.v=1,x=>x.g=account,x=>x.n='c'.repeat(32),x=>x.a=receiver,x=>x.e=now+1000,x=>x.r='missing',x=>x.admin=true]){const cap=structuredClone(f.cap);change(cap);assert.throws(()=>validatePrivateReceiveConfig({...f.raw,hls:{url:PRIVATE_RECEIVE_ORIGIN+'/api/broadcast/hls/'+encode(cap)+'.'+'h'.repeat(43)+'/live.m3u8'}},{now}));}
});
test('network allowlist accepts only scoped read-only HLS and the exact viewer signalling token',()=>{
 const {raw}=fixture(),config=validatePrivateReceiveConfig(raw,{now}),rtc='wss://milo-staging.dgwebservices.nl/rtc/v1?access_token='+raw.viewer.token;
 assert.equal(privateReceiveURLAllowed(rtc,config,{websocket:true}),true);assert.equal(privateReceiveURLAllowed(raw.hls.url,config),true);assert.equal(privateReceiveURLAllowed(PRIVATE_RECEIVE_ORIGIN+config.hlsPrefix+'segment_123.ts',config),true);assert.equal(privateReceiveURLAllowed(PRIVATE_RECEIVE_ORIGIN+'/rtc/v1/validate?access_token='+raw.viewer.token,config),true);
 for(const [url,options]of [[raw.hls.url,{method:'POST'}],[raw.hls.url,{cookie:'owner=forbidden'}],[raw.hls.url,{authorization:'Bearer forbidden'}],[raw.hls.url.replace('milo-staging','milo'),{}],[PRIVATE_RECEIVE_ORIGIN+'/api/bingo',{}],[PRIVATE_RECEIVE_ORIGIN+config.hlsPrefix+'../another.ts',{}],[rtc.replace(raw.viewer.token,'wrong'),{websocket:true}],[rtc.replace('/rtc/v1','/other'),{websocket:true}]])assert.equal(privateReceiveURLAllowed(url,config,options),false);
});
test('actual decode counters and PCM determine playback; RTP or an old audio peak cannot pass',()=>{
 const start=Date.now(),sample=i=>({observedAtMs:start+i*1000,frames:i*30,connected:true,error:null,audioContextState:'running',audioSamples:i*20,audioRmsLatest:.03,audioRmsMax:.04,lastAudioAt:start+i*1000,lastFrameAt:start+i*1000,videoDimensions:{width:1280,height:720},tracks:[{kind:'video',framesDecoded:i*30,freezeCount:0,framesDropped:0}],timecodeSamples:[{sourceAtMs:start+i*1000-75,displayAtMs:start+i*1000,latencyMs:75}]});
 const samples=Array.from({length:61},(_,i)=>sample(i)),clock={method:'bounded-utc-roundtrip',measuredAt:start,sourceOffsetLowerMs:-5,sourceOffsetUpperMs:5};
 const good=summarizePrivateDecode(samples,{route:'webrtc',clock,requiredSeconds:60});assert.equal(good.playbackPassed,true);assert.equal(good.decodedFps,30);assert.equal(good.latencyTargetPassed,true);assert.equal(good.latencyUpperBoundP95Ms,80);
 const noClock=summarizePrivateDecode(samples,{route:'webrtc',requiredSeconds:60});assert.equal(noClock.clockVerified,false);assert.equal(noClock.latencyTargetPassed,false);assert.equal(noClock.latencyMs,null);
 const coarse=summarizePrivateDecode(samples,{route:'webrtc',clock:{...clock,sourceOffsetLowerMs:-265,sourceOffsetUpperMs:1193},requiredSeconds:60});assert.equal(coarse.clockVerified,true);assert.equal(coarse.clockUncertaintyMs,729);assert.equal(coarse.latencyTargetPassed,false);assert.equal(coarse.latencyUpperBoundP95Ms,1268);
 const stale=samples.map(s=>({...s,lastAudioAt:start,audioRmsLatest:0}));assert.equal(summarizePrivateDecode(stale,{route:'hls',requiredSeconds:60}).playbackPassed,false);
 const rtpOnly=samples.map(s=>({...s,frames:0}));assert.equal(summarizePrivateDecode(rtpOnly,{route:'webrtc',requiredSeconds:60}).playbackPassed,false);
 const small=samples.map(s=>({...s,videoDimensions:{width:480,height:270}}));assert.equal(summarizePrivateDecode(small,{route:'webrtc',requiredSeconds:60}).playbackPassed,false);
 const gaps=[{at:start+4000,gapMs:842,mediaTime:4}];assert.equal(summarizePrivateDecode(samples,{route:'hls',requiredSeconds:60,frameGaps:gaps}).frameGapMs.max,842);
});
test('paced HLS follower fetches live segments and refuses a sibling capability path',async()=>{
 const {raw}=fixture(),config=validatePrivateReceiveConfig(raw,{now}),controller=new AbortController(),urls=[],samples=[];let sequence=10;
 const fetchImpl=async url=>{urls.push(url);return new Response(url.endsWith('.m3u8')?'#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXT-X-MEDIA-SEQUENCE:'+(sequence++)+'\n#EXTINF:0.01,\nsegment_'+(sequence-1)+'.ts\n':Buffer.from('synthetic TS bytes'));};
 const result=await followPrivateHls(config,{signal:controller.signal,fetchImpl,onSample:s=>{samples.push(s);if(samples.filter(x=>x.kind==='hls-http').length===5)controller.abort();}});assert.equal(result.segments,5);assert.equal(result.errors,0);assert.equal(result.gaps,0);assert.equal(urls.every(url=>url.startsWith(PRIVATE_RECEIVE_ORIGIN+config.hlsPrefix)),true);assert.equal(samples.every(s=>s.decoded===false),true);
 await assert.rejects(followPrivateHls(config,{signal:new AbortController().signal,fetchImpl:async()=>new Response('#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXT-X-MEDIA-SEQUENCE:1\n#EXTINF:1,\n/api/broadcast/hls/another-token/segment_1.ts\n')}),/probe_hls_path_escape/);
});
test('reports remove bearer credentials and do not claim a verified clock without evidence',()=>{
 const {raw}=fixture(),config=validatePrivateReceiveConfig(raw,{now}),report=sanitizePrivateReceiveReport({accidentalToken:raw.viewer.token,accidentalHlsUrl:raw.hls.url,accidentalHlsCapability:raw.hls.url.split('/').at(-2),hardwareTested:false},config),text=JSON.stringify(report);assert.equal(text.includes(raw.viewer.token),false);assert.equal(text.includes(raw.hls.url),false);assert.equal(report.hardwareTested,false);
 assert.throws(()=>validatePrivateReceiveConfig({...raw,clock:{method:'pretend-ntp',measuredAt:now,sourceOffsetLowerMs:-5,sourceOffsetUpperMs:5}},{now}));
});
