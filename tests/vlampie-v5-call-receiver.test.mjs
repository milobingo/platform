import test from 'node:test';
import assert from 'node:assert/strict';
import {privateCallReceiverConfig,privateCallReceiverURLAllowed,privateCallRecordingChunkSize} from '../scripts/vlampie-v5/private-call-receiver.mjs';
import {privateFixtureTarget,SECOND_PRIVATE_FIXTURE_GAME} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
const now=1800000000000,gameId='e3a59cb6-f6f5-4a92-aad8-24561316915c',room='programme-'+gameId,origin='https://milo-staging.dgwebservices.nl';
function fixture(patch={},targetId=gameId){const target=privateFixtureTarget(targetId),room='programme-'+targetId;const claims={iss:'server-project',nbf:now/1000-1,exp:now/1000+120,sub:'viewer-'+'a'.repeat(32),video:{room,roomJoin:true,canSubscribe:true,canPublish:false,canPublishData:false,canUpdateOwnMetadata:false,canPublishSources:[]},...patch};const token=[{alg:'HS256',typ:'JWT'},claims].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.'+'s'.repeat(43);return {format:'vlampie-v5-call-receiver-v1',origin,ready:true,testOnly:true,realParticipants:0,gameId:targetId,generation:7,fixtureMarker:target.marker,viewerAccountId:target.accounts[1].id,expiresAt:now+110000,workDirectory:'/tmp/private-call-receiver',metricsFile:'/tmp/private-call-receiver/metrics.json',viewer:{url:origin.replace('https:','wss:'),token,room,identity:claims.sub,expiresAt:now+120000,publisherIdentity:room,programTrackNames:{video:'synthesized-camera',audio:'synthesized-microphone'}}};}
test('receiver limits process and credentials to the exact private staging show with no account session or longer token',()=>{
 assert.equal(privateCallReceiverConfig(fixture(),{now}).viewerExpiresAt,now+120000);
 for(const patch of [{origin:'https://milo.dgwebservices.nl'},{gameId:'a85974aa-534f-4598-9509-1de85e7e272f'},{ready:false},{realParticipants:1},{generation:0},{expiresAt:now+110001},{metricsFile:'/tmp/other.json'},{storageStateFile:'/tmp/login.json'}])assert.throws(()=>privateCallReceiverConfig({...fixture(),...patch},{now}));
 const second=fixture({},SECOND_PRIVATE_FIXTURE_GAME);assert.equal(privateCallReceiverConfig(second,{now}).viewer.room,'programme-'+SECOND_PRIVATE_FIXTURE_GAME);for(const patch of [{gameId:gameId},{fixtureMarker:fixture().fixtureMarker},{viewerAccountId:crypto.randomUUID()}])assert.throws(()=>privateCallReceiverConfig({...second,...patch},{now}));assert.throws(()=>privateCallReceiverConfig({...second,viewer:fixture().viewer},{now}));
 assert.throws(()=>privateCallReceiverConfig(fixture({exp:now/1000+600}),{now}));assert.throws(()=>privateCallReceiverConfig(fixture({exp:now/1000+100}),{now}));assert.throws(()=>privateCallReceiverConfig(fixture({metadata:'private context'}),{now}));
 assert.equal(privateCallReceiverConfig({...fixture(),purpose:'result-race'},{now}).purpose,'result-race');for(const purpose of ['../production','winner-chosen','result-other'])assert.throws(()=>privateCallReceiverConfig({...fixture(),purpose},{now}));
});
test('a publisher, data sender, other room, or unapproved track cannot be used as a receiver credential',()=>{
 const base=fixture(),claims=JSON.parse(Buffer.from(base.viewer.token.split('.')[1],'base64url'));
 for(const video of [{...claims.video,canPublish:true},{...claims.video,canPublishData:true},{...claims.video,canPublishSources:['microphone']},{...claims.video,canUpdateOwnMetadata:true},{...claims.video,room:'other-room'},{...claims.video,roomAdmin:true}])assert.throws(()=>privateCallReceiverConfig(fixture({video}),{now}));
 const wrong=fixture();wrong.viewer.programTrackNames.audio='backstage';assert.throws(()=>privateCallReceiverConfig(wrong,{now}));
});
test('receiver network permits only the server WSS/validation handshake and denies cookies, writes, HLS and broader endpoints',()=>{
 const config=privateCallReceiverConfig(fixture(),{now}),token=encodeURIComponent(config.viewer.token),rtc=config.viewer.url+'/rtc/v1?access_token='+token;
 assert.equal(privateCallReceiverURLAllowed(rtc,config,{websocket:true}),true);assert.equal(privateCallReceiverURLAllowed(origin+'/rtc/v1/validate?access_token='+token,config,{authorization:'Bearer '+config.viewer.token}),true);
 for(const [url,options] of [[rtc,{websocket:true,cookie:'owner=x'}],[rtc.replace('/rtc/v1','/api/owner'),{websocket:true}],[rtc.replace('milo-staging','milo'),{websocket:true}],[rtc.replace(token,'different'),{websocket:true}],[origin+'/rtc/v1/validate?access_token='+token,{method:'POST'}],[origin+'/rtc/v1/validate?access_token='+token,{authorization:'Bearer owner'}],[origin+'/api/broadcast/hls/cap/live.m3u8',{}],[origin+'/api/bingo?game='+gameId,{}]])assert.equal(privateCallReceiverURLAllowed(url,config,options),false);
});
test('received recording is bounded by decoded chunk bytes, including the final permitted byte',()=>{
 const chunk=Buffer.from([1,2,3]).toString('base64'),limit=20*1024*1024;assert.deepEqual(privateCallRecordingChunkSize(chunk,0),Buffer.from([1,2,3]));assert.equal(privateCallRecordingChunkSize(chunk,limit-3).length,3);assert.throws(()=>privateCallRecordingChunkSize(chunk,limit-2));
 for(const [value,bytes] of [['',0],['data:video;base64,AAAA',0],['AAAA',-1],['AAAA',1.5],['A'.repeat(4*1024*1024+4),0]])assert.throws(()=>privateCallRecordingChunkSize(value,bytes));
});
