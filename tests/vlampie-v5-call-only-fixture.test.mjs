import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {randomBytes} from 'node:crypto';
import {makeGame,generateBooks} from '../server/bingo-model.js';
import {CALL_AUDIO_PRIVATE_FIXTURE_GAME as gameId,PRIVATE_FIXTURE_ORIGIN as origin,PRIVATE_FIXTURE_OWNER as ownerId,PRIVATE_FIXTURE_ACCOUNTS,privateFixtureTarget,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
import {PRIVATE_2D_CALL_PROFILE as profile,private2dCallScope,privateProgrammeSourceAllowed} from '../scripts/vlampie-v5/private-programme-contract.mjs';
import {privateProgrammeConfig} from '../scripts/vlampie-v5/private-programme.mjs';
import {privateCallConfig,privateCallPauseSafe} from '../scripts/vlampie-v5/private-call-probe.mjs';
import {seedV5CallFixture,safeV5CallFixture,adoptV5CallBroadcastSession,closeV5CallBroadcastSession} from '../scripts/vlampie-v5/private-call-fixture-lifecycle.mjs';
import {installPrivateCallBrowser} from '../scripts/vlampie-v5/private-call-browser.mjs';
import {main} from '../scripts/vlampie-v5/staging-fixture.mjs';

const now=Date.now(),fixtureMarker=privateFixtureTarget(gameId).marker,id=()=>crypto.randomUUID();
const scope={profile,gameId,ownerId,fixtureMarker};
function fixture(){const g=makeGame({brandId:'vlampie',roundCount:1,title:'Besloten audio-test',date:new Date(now+86400000).toISOString(),settings:{mode:'manual'}},ownerId,origin,now);g.id=gameId;g.testOnly=true;g.technicalFixture={tag:'vlampie-v5-rehearsal-v1',hidden:true,gameId,ownerId,marker:fixtureMarker,broadcastTag:'vlampie-v5-private-broadcast-v1',callOnly2d:true,resultRehearsalSequence:[]};g.rehearsalAccounts=PRIVATE_FIXTURE_ACCOUNTS.slice(1).map(a=>a.id);g.vlampieV5={version:1,profile:'duindorp-v22',rehearsal:true,gameId,ownerId};g.ordering={enabled:false};generateBooks(g,4,id(),now);for(let n=0;n<4;n++){const a=PRIVATE_FIXTURE_ACCOUNTS[n<2?1:2];Object.assign(g.books[n],{accountId:a.id,profileId:a.profileId,name:a.name,age:9});}return g;}
function publisher(){return{version:1,...scope,origin,engineId:id(),generation:4,expiresAt:now+3600000,outputUrl:origin+'/uitzending?show='+gameId+'#obs=limited-output-link',whip:{url:origin+'/whip/private-key',bearerToken:'test-only'},viewer:{url:origin.replace('https:','wss:'),room:'programme-'+gameId,token:'test-only',publisherIdentity:'programme-'+gameId},workDirectory:'/tmp/private/r4',grantTokenFile:'/tmp/private/grant',publisherBundleFile:'/tmp/private/publisher.js',receiverBundleFile:'/tmp/private/receiver.js'};}
function callConfig(){return{version:1,...scope,origin,generation:4,expiresAt:now+10000,workDirectory:'/tmp/private/r4',regieBrowserFile:'/tmp/private/regie.json',receiverMetricsFile:'/tmp/private/received.json',families:PRIVATE_FIXTURE_ACCOUNTS.slice(1).map((a,i)=>({accountId:a.id,profileId:a.profileId,name:a.name,storageStateFile:'/tmp/private/family-'+i+'.json'}))};}
function control(){return{profile,gameId,regieId:id(),instanceId:id(),generation:4,createdAt:now,compositorGrantId:id(),outputAccessId:randomBytes(32).toString('base64url')};}
function authority(g,c){g.state.control={id:c.regieId,until:now+10000};return{id:c.regieId,instanceId:c.instanceId,generation:c.generation,gameId,until:now+10000};}

test('only the new exact R4 scope admits a 2D publisher, without a native identity or directory',()=>{
 const good=publisher();assert.equal(privateProgrammeConfig(good,now),good);assert.equal(private2dCallScope(good),true);assert.equal(privateProgrammeSourceAllowed(good,'2d'),true);assert.equal(privateProgrammeSourceAllowed(good,'3d'),false);
 for(const change of [p=>delete p.profile,p=>{delete p.profile;p.nativeEngineId=id();p.nativeBuildSha256='a'.repeat(64);p.nativeDirectory='/tmp/native';},p=>p.gameId=PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,p=>p.fixtureMarker=id(),p=>p.ownerId=id(),p=>p.nativeEngineId=id(),p=>p.nativeBuildSha256='a'.repeat(64),p=>p.nativeDirectory='/tmp/native',p=>p.nativeScopeFile='/tmp/native-scope',p=>p.receiptPath='/tmp/receipt.json',p=>p.hls={url:'https://staging.invalid/playlist'},p=>p.viewer.nativeScopeFile='/tmp/scope',p=>p.expiresAt=now+7200001,p=>p.origin='https://milo.dgwebservices.nl']){const bad=structuredClone(good);change(bad);assert.throws(()=>privateProgrammeConfig(bad,now));}
 assert.equal(privateProgrammeSourceAllowed({...scope,fixtureMarker:id()},'3d'),false,'a malformed 2D scope cannot fall back to legacy 3D');assert.equal(privateProgrammeSourceAllowed({},'3d'),true,'legacy rehearsal source semantics stay intact');
});
test('R4 call probe requires its new explicit profile and exact existing fake accounts',()=>{
 const input=callConfig();assert.equal(privateCallConfig(input,{now}).profile,profile);for(const change of [c=>delete c.profile,c=>c.profile='other',c=>c.fixtureMarker=id(),c=>c.families[0].profileId=id(),c=>c.ownerId=id()]){const bad=structuredClone(input);change(bad);assert.throws(()=>privateCallConfig(bad,{now}));}
});
test('technical init activates only an exact new draft at zero balls, without fabricating a result or goalWon',()=>{
 const g=fixture(),books=JSON.stringify(g.books);assert.deepEqual(seedV5CallFixture(g,now),{seeded:true,balls:0,results:0});assert.equal(g.status,'running');assert.equal(g.state.phase,'running');assert.equal(g.state.paused,true);assert.equal(g.state.goalWon,false);assert.equal(g.state.drawn.length,0);assert.equal(g.results.length,0);assert.equal(JSON.stringify(g.books),books);assert.deepEqual(seedV5CallFixture(g,now+1),{seeded:false,balls:0,results:0});
 for(const change of [x=>x.id=PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,x=>x.technicalFixture.marker=id(),x=>x.technicalFixture.callOnly2d=false,x=>x.status='running',x=>x.results.push({id:id()}),x=>x.orders=[{id:id()}],x=>x.state.drawHold={id:id()},x=>x.state.pending={number:1},x=>x.state.window={status:'open'},x=>x.books[0].accountId=id()]){const bad=fixture();change(bad);assert.throws(()=>seedV5CallFixture(bad,now));}
});
test('only R4 can safely release without goalWon, preserving all paused phase/media/claim and matching-return checks',()=>{
 const config=callConfig(),callId=id(),state={status:'running',phase:'running',paused:true,goalWon:false,drawn:[],autoDraw:false,pending:false,windowOpen:false,resultOpen:false,mediaHold:false,claimsPresent:false,holdId:callId,call:{id:callId,phase:'returned',resourcesClosed:true}};
 assert.equal(privateCallPauseSafe(state,config),true);assert.equal(privateCallPauseSafe(state,config,{release:true}),true);for(const change of [{drawn:[1]},{drawn:undefined},{goalWon:true},{paused:false},{autoDraw:true},{phase:'result'},{status:'draft'},{pending:true},{windowOpen:true},{resultOpen:true},{mediaHold:true},{claimsPresent:true},{holdId:id()},{call:{...state.call,resourcesClosed:false}},{call:{...state.call,phase:'returning'}},{holdId:null}])assert.equal(privateCallPauseSafe({...state,...change},config,{release:true}),false);
 assert.equal(privateCallPauseSafe(state,{...config,gameId:PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,profile:undefined},{release:true}),false,'the old rehearsal still requires goalWon');
});
test('adoption reads the real current browser authority and configures 2D without pairing or renewing an engine',async()=>{
 const g=fixture();seedV5CallFixture(g,now);const c=control(),producer=authority(g,c),calls=[],studio={programme:{source:'2d'},grants:{},engine:null};let saved;
 const api=async(path,body)=>{calls.push({path,body});if(path==='/api/bingo/games/'+gameId)return{game:g};if(path==='/api/output')return{state:{producer}};if(path.startsWith('/api/studio-3d'))return studio;throw Error('unexpected');};
 const result=await adoptV5CallBroadcastSession({api},{gameId,now:()=>now,saveControl:x=>{saved=x;}});assert.equal(result.generation,4);assert.equal(saved.profile,profile);assert.equal(Object.hasOwn(saved,'engineGrantId'),false);assert.deepEqual(calls.filter(c=>c.body).map(c=>c.body.action),['configure']);assert.equal(calls.some(c=>c.body?.role==='engine'||c.body?.action==='producer-claim'||c.path.endsWith('/heartbeat')),false);
});
test('adoption rejects another show, stale producer, 3D or existing native grant before any control mutation',async()=>{
 for(const variant of ['old-show','expired','3d','engine','pending','media','claims','drawn','missing-drawn','goal-won','missing-producer-until','nan-producer-until','missing-control-until','nan-control-until','book-shape']){const g=fixture();seedV5CallFixture(g,now);const c=control(),producer=authority(g,c),studio={programme:{source:'2d'},grants:{},engine:null},writes=[];if(variant==='missing-producer-until')delete producer.until;if(variant==='nan-producer-until')producer.until=NaN;if(variant==='missing-control-until')delete g.state.control.until;if(variant==='nan-control-until')g.state.control.until=NaN;if(variant==='book-shape')g.books[0].cards.push(g.books[0].cards[0]);if(variant==='drawn')g.state.drawn=[1];if(variant==='missing-drawn')delete g.state.drawn;if(variant==='goal-won')g.state.goalWon=true;if(variant==='old-show')g.id=PLINGO_REPEAT_PRIVATE_FIXTURE_GAME;if(variant==='expired')producer.until=now;if(variant==='3d')studio.programme.source='3d';if(variant==='engine')studio.grants.engine={id:id()};if(variant==='pending')g.state.pending={number:3};if(variant==='claims')g.state.window={status:'closed',claims:[{id:id()}]};if(variant==='media')g.vlampieV5Media={queue:[{target:'program',status:'playing'}]};
  const api=async(path,body)=>{if(body)writes.push(body);return path==='/api/output'?{state:{producer}}:path.startsWith('/api/bingo/')?{game:g}:studio;};await assert.rejects(adoptV5CallBroadcastSession({api},{gameId,now:()=>now,saveControl:()=>{}}),undefined,variant);assert.equal(writes.length,0,variant);}
});
test('closure stops only R4 broadcast and revokes compositor/OBS scopes without an engine session or changing the game',async()=>{
 const g=fixture();seedV5CallFixture(g,now);const before=JSON.stringify(g),c=control(),producer=authority(g,c),writes=[],studio={programme:{source:'2d'},grants:{compositor:{id:c.compositorGrantId}},engine:null};let outputId=c.outputAccessId,confirmed=false;
 const api=async(path,body)=>{if(body){writes.push({path,body});if(body.role==='compositor')delete studio.grants.compositor;if(path==='/api/obs/access')outputId=null;return{};}if(path.startsWith('/api/bingo/'))return{game:g};if(path==='/api/output')return{state:{producer}};if(path.startsWith('/api/obs/access'))return{currentAccessId:outputId};return studio;};
 const result=await closeV5CallBroadcastSession(api,c,{now:()=>now,onConfirmed:()=>{confirmed=true;}});assert.equal(result.closed,true);assert.equal(result.enginePaired,false);assert.equal(confirmed,true);assert.deepEqual(writes.map(x=>[x.body.action,x.body.role||null]),[['stop',null],['revoke','compositor'],['revoke',null]]);delete g.state.control;assert.equal(JSON.stringify(g),before);
});
test('closure rejects malformed OBS locators before any API or provider action',async()=>{
 for(const locator of [undefined,null,id(),'a'.repeat(42),'a'.repeat(44),'a'.repeat(42)+'=','a'.repeat(42)+'/',{},43]){
  let requests=0;await assert.rejects(closeV5CallBroadcastSession(async()=>{requests++;}, {...control(),outputAccessId:locator},{now:()=>now}));assert.equal(requests,0);
 }
});
test('closure refuses an active call, wrong limited grant or native engine and never invokes provider stop',async()=>{
 for(const variant of ['call','hold','wrong-grant','native','wrong-generation']){const g=fixture();seedV5CallFixture(g,now);const c=control(),producer=authority(g,c),studio={programme:{source:'2d'},grants:{compositor:{id:c.compositorGrantId}},engine:null},writes=[];if(variant==='call')g.state.callId=id();if(variant==='hold')g.state.drawHold={id:id()};if(variant==='wrong-grant')studio.grants.compositor.id=id();if(variant==='native')studio.engine={id:id()};if(variant==='wrong-generation')producer.generation++;
  const api=async(path,body)=>{if(body)writes.push(body);return path.startsWith('/api/bingo/')?{game:g}:path==='/api/output'?{state:{producer}}:path.startsWith('/api/obs/access')?{currentAccessId:c.outputAccessId}:studio;};await assert.rejects(closeV5CallBroadcastSession(api,c,{now:()=>now}));assert.equal(writes.length,0,variant);assert.equal(safeV5CallFixture(g),!['call','hold'].includes(variant));}
});
test('R4 CLI refuses native/result/auth-provisioning routes before any host access',async()=>{
 for(const action of ['prepare','create','bind-legacy-auth','prepare-families','seed-plingo','seed-next','session','session-maintain','session-broadcast','session-broadcast-maintain','close-session','maintain','rehearse'])await assert.rejects(main([action],{privateBroadcast:true,targetGameId:gameId}));
 await assert.rejects(main(['seed-call-fixture'],{privateBroadcast:true,targetGameId:PLINGO_REPEAT_PRIVATE_FIXTURE_GAME}));
});
test('the serialized ordinary browser controller releases only R4 matching closed hold and preserves manual pause',async()=>{
 for(const variant of ['safe','auto','claims','media','result','other-hold','unclosed','drawn','missing-drawn','goal-won']){
  const g=fixture();seedV5CallFixture(g,now);const c=control(),producer=authority(g,c),call={id:id(),phase:'returned',resourcesClosed:true,callProfile:'vlampie-v5-prepared-v1',privateProgramme:true,mode:'prepared'};g.state.drawHold={id:call.id};let mutations=0,pauses=0;
  const liveCalls={call,busy:false,getSnapshot:()=>({call,queue:[],media:{}}),async action(action){assert.equal(action,'resume-draw');mutations++;g.state.drawHold=null;call.phase='completed';}};
  const engine={game:g,clientId:c.regieId,bridge:{latest:{producer},routing:true,connected:true},runner:{autoDraw:false},liveCalls,async pause(){pauses++;}};
  if(variant==='drawn')g.state.drawn=[1];if(variant==='missing-drawn')delete g.state.drawn;if(variant==='goal-won')g.state.goalWon=true;if(variant==='auto')engine.runner.autoDraw=true;if(variant==='claims')g.state.window={status:'closed',claims:[{id:id()}]};if(variant==='media')g.vlampieV5Media={queue:[{target:'program',status:'playing'}]};if(variant==='result')g.state.resultId=id();if(variant==='other-hold')g.state.drawHold.id=id();if(variant==='unclosed')call.resourcesClosed=false;
  const el={'__reactFiber$test':{memoizedProps:{engine}}},sandbox={window:{},Map,Set,Date,document:{querySelector:()=>el}};
  vm.runInNewContext('('+installPrivateCallBrowser.toString()+')('+JSON.stringify({gameId,generation:4,fixtureMarker,role:'host',callOnly2d:true})+')',sandbox);
  if(variant==='safe'){const result=await sandbox.window.vlampiePrivateCallProbe.hostAction({action:'release-hold',expectedCallId:call.id});assert.equal(result.paused,true);assert.equal(result.call.phase,'completed');assert.equal(mutations,1);assert.equal(pauses,0);}else{await assert.rejects(sandbox.window.vlampiePrivateCallProbe.hostAction({action:'release-hold',expectedCallId:call.id}));assert.equal(mutations,0,variant);}
 }
});
