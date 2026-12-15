import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {privateCallConfig,privateCallAudioVerdict,syntheticCallWav,privateCallStudioReady} from '../scripts/vlampie-v5/private-call-probe.mjs';
import {installPrivateCallBrowser} from '../scripts/vlampie-v5/private-call-browser.mjs';
import {privateFixtureTarget,SECOND_PRIVATE_FIXTURE_GAME} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
const now=1800000000000,gameId='e3a59cb6-f6f5-4a92-aad8-24561316915c',marker=privateFixtureTarget(gameId).marker;
const input=()=>({version:1,origin:'https://milo-staging.dgwebservices.nl',gameId,ownerId:'23258f80-b4b4-490b-84a3-81cf5ae0416e',fixtureMarker:marker,generation:4,expiresAt:now+600000,workDirectory:'/tmp/private-call',regieBrowserFile:'/tmp/regie/browser.json',receiverMetricsFile:'/tmp/receiver.json',families:privateFixtureTarget(gameId).accounts.slice(1).map((account,i)=>({accountId:account.id,profileId:account.profileId,name:account.name,storageStateFile:`/tmp/family-${i}.json`}))});
test('call probe permits only the separate bounded staging fixture and two named fictitious families',()=>{
 const config=privateCallConfig(input(),{now});assert.deepEqual(config.families.map(f=>f.tone),[1433,1877]);
 for(const change of [{origin:'https://milo.dgwebservices.nl'},{gameId:'a85974aa-534f-4598-9509-1de85e7e272f'},{generation:0},{expiresAt:now-1},{expiresAt:now+3600001},{regieBrowserFile:'/tmp/../secret'},{ownerId:input().families[0].accountId}])assert.throws(()=>privateCallConfig({...input(),...change},{now}));
 const second=privateFixtureTarget(SECOND_PRIVATE_FIXTURE_GAME);assert.equal(privateCallConfig({...input(),gameId:second.gameId,fixtureMarker:second.marker},{now}).gameId,second.gameId);for(const change of [{gameId:second.gameId},{fixtureMarker:second.marker},{gameId:crypto.randomUUID()}])assert.throws(()=>privateCallConfig({...input(),...change},{now}));
 const same=input();same.families[1].accountId=same.families[0].accountId;assert.throws(()=>privateCallConfig(same,{now}));const real=input();real.families[0].name='Een echte deelnemer';assert.throws(()=>privateCallConfig(real,{now}));const unknown=input();unknown.families[0].accountId=crypto.randomUUID();assert.throws(()=>privateCallConfig(unknown,{now}));
});
test('technical microphone files are separate bounded PCM tones, without speech or provider work',()=>{
 for(const hz of [997,1433,1877]){const wav=syntheticCallWav(hz);assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.toString('ascii',8,12),'WAVE');assert.equal(wav.readUInt32LE(24),48000);assert.equal(wav.readUInt16LE(22),1);assert.equal(wav.readUInt16LE(34),16);assert.equal(wav.length,44+48000*2*2);let energy=0;for(let i=44;i<wav.length;i+=2)energy+=(wav.readInt16LE(i)/32768)**2;assert.ok(energy>400&&energy<2000);}
 assert.throws(()=>syntheticCallWav(440));assert.notDeepEqual(syntheticCallWav(1433),syntheticCallWav(1877));
});
const samples=(tones={1433:.1},options={})=>Array.from({length:12},(_,i)=>({at:now+i*400,tracks:[{trackId:'real-sdk-track',readyState:'live',elementPlaying:true,tones,...options.track}],video:[{width:1280,playing:true,frames:100+i*12,...options.video}]}));
test('audio isolation verdict requires actual playback, measurement duration, advancing video and both positive and negative calibration',()=>{
 assert.equal(privateCallAudioVerdict(samples(),{present:[1433],absent:[997,1877],requireVideo:true}).passed,true);
 for(const data of [samples({}),samples({1433:.1,997:.02}),samples({1433:.1},{track:{elementPlaying:false}}),samples({1433:.1},{track:{readyState:'ended'}}),samples({1433:.1},{video:{frames:100}}),samples().slice(0,3)])assert.equal(privateCallAudioVerdict(data,{present:[1433],absent:[997,1877],requireVideo:true}).passed,false);
 assert.equal(privateCallAudioVerdict(samples({}, {track:{rms:0}}),{requireVideo:true,requireEnergy:true}).passed,false);assert.equal(privateCallAudioVerdict(samples({}, {track:{rms:.05}}),{requireVideo:true,requireEnergy:true}).passed,true);
});
test('safe call preflight uses the real GET studio status shape and requires fresh separate programme receipt',()=>{
 const config=privateCallConfig(input(),{now}),studio={version:1,gameId,generation:4,producer:{generation:4,until:now+10000},programme:{source:'2d',outputStatus:'verified'},compositor:{connected:true,outputProof:{kind:'private-whip-rehearsal',source:'2d',at:now,audioOwner:'existing-output'}}};assert.equal(privateCallStudioReady(studio,config,{now}),true);
 for(const change of [{state:studio},{...studio,gameId:crypto.randomUUID()},{...studio,producer:{generation:5,until:now+10000}},{...studio,programme:{source:'3d',outputStatus:'verified'}},{...studio,compositor:{...studio.compositor,connected:false}},{...studio,compositor:{...studio.compositor,outputProof:{...studio.compositor.outputProof,at:now-5001}}},{...studio,compositor:{...studio.compositor,outputProof:{...studio.compositor.outputProof,kind:'obs-websocket'}}}])assert.equal(privateCallStudioReady(change,config,{now}),false);
});
test('browser analyser reads existing received tracks without capture, publish, playback changes or synthetic receipt flags',async()=>{
 // Numerical/DOM fixtures only. This local test is deliberately not real WSS or
 // staging evidence; the deployed observer must measure the real receiver.
 let stopped=0,played=0,frames=100;const track={id:'received-sdk-track',kind:'audio',readyState:'live',muted:false,stop(){stopped++;}};
 const element={srcObject:{getAudioTracks:()=>[track]},paused:false,muted:false,readyState:4,dataset:{},play(){played++;}};
 class Stream{constructor(tracks){this.tracks=tracks;}}
 class Context{sampleRate=48000;async resume(){}async close(){}createMediaStreamSource(stream){assert.equal(stream.tracks[0],track);return {connect(){},disconnect(){}};}createAnalyser(){return {fftSize:8192,disconnect(){},getFloatTimeDomainData(data){for(let i=0;i<data.length;i++)data[i]=.1*Math.sin(2*Math.PI*1433*i/48000);}};}}
 const sandbox={window:{},AudioContext:Context,MediaStream:Stream,Date,Map,Set,Float32Array,document:{querySelectorAll:query=>query==='video'?[{videoWidth:1280,videoHeight:720,paused:false,getVideoPlaybackQuality:()=>({totalVideoFrames:frames++})}]:[element]}};
 vm.runInNewContext('('+installPrivateCallBrowser.toString()+')('+JSON.stringify({gameId,generation:4,fixtureMarker:marker,role:'receiver'})+')',sandbox);
 const read=await sandbox.window.vlampiePrivateCallProbe.sample();assert.ok(read.tracks[0].tones[1433]>.099&&read.tracks[0].tones[1433]<.101);assert.ok(read.tracks[0].tones[997]<.0001);assert.equal(read.role,'receiver');assert.equal(read.tracks[0].elementPlaying,true);assert.equal(stopped,0);assert.equal(played,0);await sandbox.window.vlampiePrivateCallProbe.dispose();assert.equal(stopped,0);
});
test('browser actions reject an old producer generation before invoking the existing show or media controllers',async()=>{
 let mutations=0;const engine={demo:false,isOutput:false,clientId:'real-tab',game:{id:gameId,ownerId:input().ownerId,brandId:'vlampie',vlampieV5:{profile:'duindorp-v22'},technicalFixture:{marker,broadcastTag:'vlampie-v5-private-broadcast-v1'},state:{control:{id:'real-tab',until:Date.now()+10000}}},bridge:{latest:{producer:{id:'real-tab',generation:3,until:Date.now()+10000}}},liveCalls:{prepare:()=>mutations++}};
 const element={'__reactFiber$test':{memoizedProps:{engine}}},sandbox={window:{},Map,Set,Date,document:{querySelector:()=>element}};
 vm.runInNewContext('('+installPrivateCallBrowser.toString()+')('+JSON.stringify({gameId,generation:4,fixtureMarker:marker,role:'host'})+')',sandbox);
 await assert.rejects(sandbox.window.vlampiePrivateCallProbe.hostAction({action:'prepare',profileId:input().families[0].profileId}));assert.equal(mutations,0);
});
test('neutral return test uses only the existing programme test after resources close and never releases the draw hold',async()=>{
 let sounds=0;const id='50000000-0000-4000-8000-000000000001',call={id,phase:'live',callProfile:'vlampie-v5-prepared-v1',privateProgramme:true,mode:'prepared',resourcesClosed:false};
 const engine={demo:false,isOutput:false,clientId:'real-tab',game:{id:gameId,ownerId:input().ownerId,brandId:'vlampie',vlampieV5:{profile:'duindorp-v22'},technicalFixture:{marker,broadcastTag:'vlampie-v5-private-broadcast-v1'},state:{control:{id:'real-tab',until:Date.now()+10000},paused:true,drawn:[1],drawHold:{id}}},bridge:{latest:{producer:{id:'real-tab',generation:4,until:Date.now()+10000},snapshot:{}},testSound:async()=>{sounds++;return {id,status:'played',at:Date.now()};}},liveCalls:{call,busy:false,getSnapshot:()=>({call,queue:[],media:{}})}};
 const element={'__reactFiber$test':{memoizedProps:{engine}}},sandbox={window:{},Map,Set,Date,document:{querySelector:()=>element}};
 vm.runInNewContext('('+installPrivateCallBrowser.toString()+')('+JSON.stringify({gameId,generation:4,fixtureMarker:marker,role:'host'})+')',sandbox);
 const request={action:'test-sound',expectedCallId:id};await assert.rejects(sandbox.window.vlampiePrivateCallProbe.hostAction(request));call.phase='returning';await assert.rejects(sandbox.window.vlampiePrivateCallProbe.hostAction(request));call.resourcesClosed=true;engine.bridge.latest.snapshot.liveCall={id};await assert.rejects(sandbox.window.vlampiePrivateCallProbe.hostAction(request));assert.equal(sounds,0);
 delete engine.bridge.latest.snapshot.liveCall;const result=await sandbox.window.vlampiePrivateCallProbe.hostAction(request);assert.equal(result.programmeTest.status,'played');assert.equal(result.holdId,id);assert.equal(engine.game.state.paused,true);assert.equal(sounds,1);
});
test('muted transport attempt uses two normal server actions once and stops when the normal live transition fails',async()=>{
 const id='50000000-0000-4000-8000-000000000001';
 for(const failLive of [false,true]){
  const actions=[],call={id,phase:'staged',callProfile:'vlampie-v5-prepared-v1',privateProgramme:true,mode:'prepared',aiMuted:false},state={control:{id:'real-tab',until:Date.now()+10000},paused:true,drawn:[1],drawHold:{id}};
  const runtime={call,busy:false,getSnapshot:()=>({call,queue:[],media:{}}),async action(action,body){actions.push({action,body});if(action==='go-live')call.phase=failLive?'returning':'live';if(action==='ai-mute')call.aiMuted=body.muted;}};
  const engine={demo:false,isOutput:false,clientId:'real-tab',game:{id:gameId,ownerId:input().ownerId,brandId:'vlampie',vlampieV5:{profile:'duindorp-v22'},technicalFixture:{marker,broadcastTag:'vlampie-v5-private-broadcast-v1'},state},bridge:{latest:{producer:{id:'real-tab',generation:4,until:Date.now()+10000}}},liveCalls:runtime};
  const element={'__reactFiber$test':{memoizedProps:{engine}}},sandbox={window:{},Map,Set,Date,document:{querySelector:()=>element}};
  vm.runInNewContext('('+installPrivateCallBrowser.toString()+')('+JSON.stringify({gameId,generation:4,fixtureMarker:marker,role:'host'})+')',sandbox);
  const run=()=>sandbox.window.vlampiePrivateCallProbe.hostAction({action:'live-muted',expectedCallId:id});if(failLive){await assert.rejects(run());assert.deepEqual(actions.map(x=>x.action),['go-live']);assert.equal(call.aiMuted,false);}else{const result=await run();assert.deepEqual(actions.map(x=>x.action),['go-live','ai-mute']);assert.equal(actions[0].body.contextConfirmed,true);assert.equal(actions[1].body.muted,true);assert.equal(result.call.aiMuted,true);}
  assert.equal(state.paused,true);assert.equal(state.drawHold.id,id);assert.deepEqual(state.drawn,[1]);
 }
});
