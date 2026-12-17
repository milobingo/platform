import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TECHNICAL_WHIP_ROOT,validateTechnicalAuthority,validateTechnicalWhipConfig,technicalWhipArguments,makeTechnicalTone} from '../scripts/vlampie-v51/video-direct-whip-staging-probe.mjs';
import {createHash} from 'node:crypto';
import {makeSyntheticTone} from '../scripts/vlampie-v51/video-direct-whip-consent-probe.mjs';
import {V51_R4} from '../scripts/vlampie-v51/rehearsal-r4-binding.mjs';
const at=1900000000000,b={...V51_R4,generation:112,clientId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',instanceId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',expiresAt:at+240000},h='f'.repeat(64),id='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const proof=()=>({version:1,profile:'vlampie-v51-r4-technical-whip-authority',...b,at,publicationAt:at,controlUntil:at+12000,producerUntil:at+12000,status:'running',paused:true,drawnCount:0,results:0,programmeSource:'2d',relayVoicePhase:'stop',officialAudioStarted:false,pending:false,resultHold:false,windowOpen:false,call:false,drawHold:false,hiddenPreparedResult:false,authoritySource:'ordinary-owner-and-readonly-store',ownerObservationSha256:h,storeObservationSha256:h,scopeExtended:false});
const config=()=>({version:1,profile:'vlampie-v51-r4-technical-whip-before-show',gameId:b.gameId,marker:b.marker,ownerId:b.ownerId,origin:b.origin,generation:b.generation,expiresAt:b.expiresAt,issuedScopeSha256:h,publisherSessionSha256:h,sourceSha256:h,proxySourceSha256:h,workDirectory:TECHNICAL_WHIP_ROOT+'/run-'+id});
const encoder={width:1280,height:720,fps:30,videoBitrate:1186000,audioBitrate:64000,simulcast:false,videoCodec:'H264',audioCodec:'opus',keyframeSeconds:2};
test('standalone technical tone is byte-identical to the labelled83s offline source',()=>{
 const hash=v=>createHash('sha256').update(v).digest('hex');assert.equal(hash(makeTechnicalTone()),hash(makeSyntheticTone()));assert.equal(makeTechnicalTone().length,15936044);
});
test('technical guard binds actual original owner/session and forbids any official cue or prepared result',()=>{
 assert.equal(validateTechnicalAuthority(proof(),b,{now:at}),true);
 for(const field of ['gameId','marker','ownerId','generation','clientId','instanceId','expiresAt']){const p=proof();p[field]='wrong';assert.throws(()=>validateTechnicalAuthority(p,b,{now:at}));}
 for(const [field,value] of [['paused',false],['drawnCount',1],['results',1],['relayVoicePhase','play'],['officialAudioStarted',true],['programmeSource','3d'],...['pending','resultHold','windowOpen','call','drawHold','hiddenPreparedResult'].map(k=>[k,true])]){const p=proof();p[field]=value;assert.throws(()=>validateTechnicalAuthority(p,b,{now:at}));}
});
test('freshness, publication and both real leases remain separate immutable checks',()=>{
 for(const [field,value] of [['at',at-5001],['at',at+501],['publicationAt',at-8001],['controlUntil',at],['producerUntil',at],['scopeExtended',true],['storeObservationSha256',null]]){const p=proof();p[field]=value;assert.throws(()=>validateTechnicalAuthority(p,b,{now:at}));}
 assert.throws(()=>validateTechnicalAuthority({...proof(),expiresAt:at},{...b,expiresAt:at},{now:at}));
});
test('config cannot inject provider URL, credentials, another fixture or a reused arbitrary work directory',()=>{
 assert.equal(validateTechnicalWhipConfig(config()).gameId,b.gameId);
 for(const edit of [v=>v.providerUrl='https://secret',v=>v.token='secret',v=>v.gameId='fe57ac30-6154-4f65-8c5a-59709715438b',v=>v.workDirectory='/tmp/old-run',v=>v.publisherSessionSha256=null]){const c=config();edit(c);assert.throws(()=>validateTechnicalWhipConfig(c));}
});
test('actual operator encoder fields feed sole loopback encoder with source timestamps and no forced output fps',()=>{
 const args=technicalWhipArguments({audioFile:TECHNICAL_WHIP_ROOT+'/run-'+id+'/synthetic-tone.wav',endpoint:'http://127.0.0.1:12345/whip/'+'a'.repeat(32),encoder});assert.ok(args.includes('h264_nvenc'));assert.ok(args.includes('1186000'));assert.ok(args.includes('64000'));assert.ok(args.includes('demux'));assert.ok(args.includes('passthrough'));assert.equal(args.includes('-r'),false);assert.equal(args.includes('-vf'),false);assert.equal(args.some(v=>v.includes('Bearer')||v.includes(V51_R4.origin)),false);
 assert.throws(()=>technicalWhipArguments({audioFile:TECHNICAL_WHIP_ROOT+'/run-'+id+'/synthetic-tone.wav',endpoint:'https://remote.example/whip/secret',encoder}));
 assert.throws(()=>technicalWhipArguments({audioFile:TECHNICAL_WHIP_ROOT+'/run-'+id+'/synthetic-tone.wav',endpoint:'http://127.0.0.1:12345/whip/'+'a'.repeat(32),encoder:{...encoder,width:640}}));
});
