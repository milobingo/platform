import test from 'node:test';
import assert from 'node:assert/strict';
import {WebSocketServer} from 'ws';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm,unlink,lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {connectObs,validateObsConfig,applySourceTake,verifyObsLink,runCompositor,acquireCompositorLock} from '../scripts/studio-3d/obs-compositor.mjs';
import {prepareObs} from '../scripts/studio-3d/prepare-obs.mjs';
import {ensureProtectedDirectory,readPrivateFile} from '../scripts/studio-3d/private-file.mjs';
const config={origin:'https://milo-staging.dgwebservices.nl',obsUrl:'ws://127.0.0.1:4455',gameId:crypto.randomUUID(),engineId:crypto.randomUUID(),generation:1,grantTokenFile:'/private/grant',obsPasswordFile:'/private/password',obsLinkFile:'/private/link',journalFile:'/private/journal',audioInput:'Milo browser',unrealWindow:'Milo Grand:UnrealWindow:Milo.exe',scenes:{'2d':{scene:'Milo 2D',videoInput:'Milo browser'},'3d':{scene:'Milo 3D',videoInput:'Milo Unreal'}}};
const apply=(obs,cfg,cmd)=>{let clock=Date.now();return applySourceTake(obs,cfg,cmd,{verifyLink:async()=>true,now:()=>clock,delay:async ms=>{clock+=ms;}});};
const command=(source='3d')=>({type:'source.take',gameId:config.gameId,generation:1,expiresAt:Date.now()+15000,payload:{source,transition:'blend',durationMs:1400}});
// OBS RPC simulator. These tests are explicitly not a physical OBS rehearsal.
function fixture(){
 const state={program:'Milo 2D',preview:null,transitions:0,muted:{'Milo browser':false,'Milo Unreal':true},global:{},badFrame:false,failAfterTake:false,calls:[]};
 const obs={async request(type,data={}){
  state.calls.push({type,data});
  if(type==='GetCurrentProgramScene')return {currentProgramSceneName:state.program};
  if(type==='GetCurrentPreviewScene')return {currentPreviewSceneName:state.preview};
  if(type==='GetSceneItemList')return {sceneItems:(data.sceneName==='Milo 2D'?['Milo browser']:['Milo Unreal','Milo browser']).map((sourceName,sceneItemId)=>({sourceName,sceneItemId,sceneItemEnabled:true}))};
  if(type==='GetSpecialInputs')return state.global;
  if(type==='GetInputSettings')return {inputSettings:data.inputName==='Milo browser'?{url:'https://milo-staging.dgwebservices.nl/uitzending#obs=fixture'}:{capture_mode:'window',window:config.unrealWindow,capture_audio:false}};
  if(type==='GetVideoSettings')return {baseWidth:1280,baseHeight:720};
  if(type==='GetSceneItemTransform')return {sceneItemTransform:{positionX:data.sceneItemId===1?1280:0,positionY:0,width:1280,height:720,alignment:5,rotation:0,scaleX:1,scaleY:1}};
  if(type==='GetInputMute')return {inputMuted:state.muted[data.inputName]};
  if(type==='GetInputAudioMonitorType')return {monitorType:'OBS_MONITORING_TYPE_NONE'};
  if(type==='GetSourceActive')return {videoActive:true,videoShowing:true};
  if(type==='GetSourceScreenshot'){if(state.failAfterTake&&state.program==='Milo 3D')throw Error('Capture lost');return {imageData:state.badFrame?'': 'data:image/png;base64,'+Buffer.alloc(500,1).toString('base64')};}
  if(type==='GetStudioModeEnabled')return {studioModeEnabled:true};
  if(type==='GetSceneTransitionList')return {transitions:[{transitionKind:'cut_transition',transitionName:'Direct wisselen'},{transitionKind:'fade_transition',transitionName:'Overvloeien'}]};
  if(type==='SetCurrentSceneTransition'||type==='SetCurrentSceneTransitionDuration')return {};
  if(type==='GetCurrentSceneTransitionCursor')return {transitionCursor:1};
  if(type==='SetCurrentPreviewScene'){state.preview=data.sceneName;return {};}
  if(type==='TriggerStudioModeTransition'){state.program=state.preview;state.transitions++;return {};}
  if(type==='SetCurrentProgramScene'){state.program=data.sceneName;return {};}
  throw Error('Unexpected OBS RPC '+type);
 }};
 return {state,obs};
}
test('OBS config permits only exact HTTPS environment, loopback RPC and a shared single audio input',()=>{
 assert.equal(validateObsConfig(config).audioInput,'Milo browser');
 for(const patch of [{obsUrl:'ws://public.example:4455'},{origin:'http://milo.example'},{audioInput:'Second audio'},{generation:0},{gameId:'wrong'}])assert.throws(()=>validateObsConfig({...config,...patch}));
});
test('simulated 2D–3D–2D verifies real RPC scene/frame/audio signals and duplicate target does not repeat transition',async()=>{
 const h=fixture();assert.deepEqual(await apply(h.obs,config,command()),{kind:'obs-websocket',source:'3d',scene:'Milo 3D',videoActive:true,audioOwner:'existing-output'});
 assert.equal(h.state.program,'Milo 3D');await apply(h.obs,config,command());assert.equal(h.state.transitions,1);
 await apply(h.obs,config,command('2d'));assert.equal(h.state.program,'Milo 2D');assert.equal(h.state.transitions,2);
 assert(h.state.calls.some(call=>call.type==='GetSourceScreenshot'));assert(!h.state.calls.some(call=>/CreateInput|SetInputMute|StartStream/.test(call.type)));
 assert(h.state.calls.some(call=>call.type==='SetCurrentSceneTransition'&&call.data.transitionName==='Overvloeien'));assert(h.state.calls.some(call=>call.type==='SetCurrentSceneTransitionDuration'&&call.data.transitionDuration===1400));assert(h.state.calls.filter(call=>call.type==='TriggerStudioModeTransition').every(call=>Object.keys(call.data).length===0));
});
test('missing video, extra global microphone, muted mix and unmuted Unreal fail before switching',async()=>{
 for(const change of [h=>h.state.badFrame=true,h=>{h.state.global={mic1:'backstage'};h.state.muted.backstage=false;},h=>h.state.muted['Milo browser']=true,h=>h.state.muted['Milo Unreal']=false]){
  const h=fixture();change(h);await assert.rejects(apply(h.obs,config,command()));assert.equal(h.state.program,'Milo 2D');assert.equal(h.state.transitions,0);
 }
});
test('video loss during transition restores the previous programme and returns failure',async()=>{
 const h=fixture();h.state.failAfterTake=true;await assert.rejects(apply(h.obs,config,command()));assert.equal(h.state.program,'Milo 2D');assert(h.state.calls.some(call=>call.type==='SetCurrentProgramScene'));
});

test('a concurrent operator preview change blocks the reserved TAKE',async()=>{
 const h=fixture(),request=h.obs.request.bind(h.obs);
 h.obs.request=(type,data)=>type==='GetCurrentPreviewScene'?{currentPreviewSceneName:'Another scene'}:request(type,data);
 await assert.rejects(apply(h.obs,config,command()),/preview changed/);
 assert.equal(h.state.transitions,0);
});
test('wrong show, old producer and expired command never reach OBS',async()=>{
 for(const patch of [{gameId:crypto.randomUUID()},{generation:0},{expiresAt:0}]){const h=fixture();await assert.rejects(apply(h.obs,config,{...command(),...patch}));assert.deepEqual(h.state.calls,[]);}
});
test('OBS capability must authenticate the same show before any scene change',async()=>{
 const link=config.origin+'/uitzending#obs='+'a'.repeat(43)+'.'+'b'.repeat(43),calls=[];
 const fetcher=async(url,options)=>{calls.push({url,options});return Response.json({authenticated:true,role:'output',gameId:config.gameId,expiresAt:Date.now()+60000});};
 assert.equal(await verifyObsLink(config,link,fetcher),true);assert.equal(calls[0].url,config.origin+'/api/obs/session');assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[0].options.headers['X-Milo-OBS-Token'],link.split('#obs=')[1]);
 await assert.rejects(verifyObsLink(config,link,async()=>Response.json({authenticated:true,role:'output',gameId:crypto.randomUUID(),expiresAt:Date.now()+60000})),/another show/);
 const h=fixture();await assert.rejects(applySourceTake(h.obs,config,command(),{verifyLink:async()=>{throw Error('wrong show');}}));assert.equal(h.state.transitions,0);
});
test('wrong capture window, shifted anchors, rotation and an on-canvas 2D overlay fail without taking programme',async()=>{
 for(const wrong of ['window','overlay','anchor','rotation']){
  const h=fixture(),request=h.obs.request.bind(h.obs);h.obs.request=async(type,data)=>{
   if(wrong==='window'&&type==='GetInputSettings'&&data.inputName==='Milo Unreal')return {inputSettings:{capture_mode:'window',window:'Other project'}};
   if(['overlay','anchor','rotation'].includes(wrong)&&type==='GetSceneItemTransform')return {sceneItemTransform:{positionX:wrong==='overlay'?0:1280,positionY:0,width:1280,height:720,alignment:wrong==='anchor'?0:5,rotation:wrong==='rotation'?90:0,scaleX:1,scaleY:1}};
   return request(type,data);
  };
  await assert.rejects(apply(h.obs,config,command()));assert.equal(h.state.program,'Milo 2D');assert.equal(h.state.transitions,0);
 }
});
test('actual loopback WebSocket uses OBS v5 challenge auth and request correlation',async t=>{
 const server=new WebSocketServer({host:'127.0.0.1',port:0});await new Promise(resolve=>server.once('listening',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const sha=value=>createHash('sha256').update(value).digest('base64');let identified=false;
 server.on('connection',socket=>{socket.send(JSON.stringify({op:0,d:{rpcVersion:1,authentication:{salt:'salt',challenge:'challenge'}}}));socket.on('message',raw=>{const message=JSON.parse(raw);if(message.op===1){assert.equal(message.d.authentication,sha(sha('private-password'+'salt')+'challenge'));identified=true;socket.send(JSON.stringify({op:2,d:{negotiatedRpcVersion:1}}));}else if(message.op===6)socket.send(JSON.stringify({op:7,d:{requestId:message.d.requestId,requestStatus:{result:message.d.requestType==='GetCurrentProgramScene',code:message.d.requestType==='GetCurrentProgramScene'?100:601},responseData:{currentProgramSceneName:'Milo 2D'}}}));});});
 const obs=await connectObs('ws://127.0.0.1:'+server.address().port,'private-password');t.after(()=>obs.close());assert(identified);assert.equal((await obs.request('GetCurrentProgramScene')).currentProgramSceneName,'Milo 2D');await assert.rejects(obs.request('InvalidRequest'),/OBS rejected/);obs.close();
});
test('OBS preparation creates one shared browser input, never changes programme or starts streaming',async()=>{
 const calls=[],items=new Map([['Milo 2D',[]],['Milo 3D',[]]]);
 const obs={async request(type,data={}){calls.push({type,data});if(type==='GetCurrentProgramScene')return {currentProgramSceneName:'Existing scene'};if(type==='GetInputList')return {inputs:[]};if(type==='GetVideoSettings')return {baseWidth:1280,baseHeight:720};if(type==='GetSceneList')return {scenes:[]};if(type==='GetSceneItemList')return {sceneItems:items.get(data.sceneName)};if(type==='CreateInput'||type==='CreateSceneItem'){const id=items.get(data.sceneName).length;items.get(data.sceneName).push({sourceName:data.inputName||data.sourceName,sceneItemId:id});return {sceneItemId:id};}return {};}};
 const result=await prepareObs(obs,config,config.origin+'/uitzending#obs=isolated-capability',{verifyLink:async()=>true});assert.equal(result.programmeUnchanged,true);assert.equal(calls.filter(call=>call.type==='CreateInput'&&call.data.inputKind==='browser_source').length,1);assert(!calls.some(call=>/^(StartStream|SetCurrentProgramScene|TriggerStudioModeTransition)$/.test(call.type)));
});

async function runnerFixture(t){
 const root=await mkdtemp(join(tmpdir(),'milo-obs-reservation-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const directory=join(root,'private');await ensureProtectedDirectory(directory);
 const settings={...config,engineId:crypto.randomUUID(),grantTokenFile:join(directory,'grant'),obsPasswordFile:join(directory,'password'),obsLinkFile:join(directory,'link'),journalFile:join(directory,'journal')},link=config.origin+'/uitzending#obs='+'a'.repeat(43)+'.'+'b'.repeat(43);
 await Promise.all([[settings.grantTokenFile,'private-grant-for-isolated-tests'],[settings.obsPasswordFile,'private-obs-password'],[settings.obsLinkFile,link]].map(([path,value])=>writeFile(path,value,{mode:0o600})));
 const h=fixture(),requests=[],events=[],abort=new AbortController(),cmd={...command(),id:crypto.randomUUID(),sequence:1,version:{game:1,studio:1},payload:{source:'3d',transition:'cut',durationMs:0}},remote={accepted:false,final:null,polls:0},options={};
 const base=h.obs.request.bind(h.obs);h.obs.close=()=>events.push('closed');h.obs.request=async(type,data)=>{
  if(type==='GetInputSettings'&&data.inputName===settings.audioInput)return {inputSettings:{url:link}};
  if(/^(Set|Trigger)/.test(type)){
   const journal=JSON.parse(await readFile(settings.journalFile,'utf8')),entry=journal.commands.find(value=>value.command.id===cmd.id);
   assert.equal(remote.accepted,true,'OBS may change only after a persisted server reservation');assert.equal(entry.phase,'applying','in-progress intent is durable before the first OBS mutation');assert.equal(entry.claimId,remote.claimId);events.push('obs:'+type);
  }
  return base(type,data);
 };
 const fetcher=async(url,input={})=>{
  if(url.endsWith('/api/obs/session'))return Response.json({authenticated:true,role:'output',gameId:settings.gameId,expiresAt:Date.now()+60000});
  assert.equal(url,settings.origin+'/api/studio-3d/engine');const body=JSON.parse(input.body);requests.push(body);
  const packet={version:1,gameId:settings.gameId,environment:settings.origin,generation:settings.generation,serverTime:Date.now(),grant:{role:'compositor',expiresAt:Date.now()+60000},commands:[]};
  if(body.action==='poll'){remote.polls++;packet.commands=options.duplicateQueue?[cmd,cmd]:remote.accepted?[]:[cmd];}
  if(body.action==='ack'){
   assert.match(body.claimId,/^[a-f0-9-]{36}$/);const entry=JSON.parse(await readFile(settings.journalFile,'utf8')).commands.find(value=>value.command.id===body.commandId);assert.equal(entry.claimId,body.claimId);
   if(body.status==='accepted'){
    assert.equal(entry.phase,'accepting');events.push('server:accepted');
    if(options.rejectAccepted)return Response.json({error:'already claimed'},{status:409});
    remote.accepted=true;remote.claimId=body.claimId;if(options.stopAfterAccepted)abort.abort();
   }else{
    assert.equal(remote.accepted,true);assert.equal(body.claimId,remote.claimId);assert.equal(entry.phase,body.status);events.push('server:'+body.status);
    if(options.loseFinalResponse)throw Error('Synthetic final ACK outage');remote.final=body.status;if(options.stopAfterFinal!==false)abort.abort();
   }
   packet.ack={commandId:body.commandId,status:body.status,claimId:body.claimId};if(options.missingReceipt)delete packet.ack;if(options.wrongReceipt)packet.ack.claimId=crypto.randomUUID();
  }
  return Response.json(packet);
 };
 const run=extra=>runCompositor(settings,{signal:abort.signal,fetcher,connect:async()=>h.obs,delay:async()=>{if(options.stopOnDelay)abort.abort();},...extra});
 return {...h,settings,requests,events,abort,cmd,remote,options,fetcher,run,journal:async()=>JSON.parse(await readFile(settings.journalFile,'utf8'))};
}

test('compositor reserves on the server and journals applying before any OBS mutation; repeated queue does not repeat TAKE',async t=>{
 const h=await runnerFixture(t);Object.assign(h.options,{duplicateQueue:true,stopAfterFinal:false,stopOnDelay:true});await h.run();
 assert.equal(h.state.transitions,1);assert(h.events.indexOf('server:accepted')<h.events.findIndex(value=>value.startsWith('obs:')));const journal=await h.journal();assert.equal(journal.commands.length,1);assert.equal(journal.commands[0].phase,'applied');assert.equal(journal.commands[0].acknowledged,true);assert.equal(journal.commands[0].claimId,h.remote.claimId);assert.deepEqual(JSON.parse(await readPrivateFile(h.settings.journalFile)),journal);await assert.rejects(lstat(h.settings.journalFile+'.lock'),{code:'ENOENT'});
});

test('desktop OBS link and grant stay in memory while the private TAKE journal recovers',async t=>{
 const h=await runnerFixture(t),proofs=[];
 const credentials={token:await readPrivateFile(h.settings.grantTokenFile),link:await readPrivateFile(h.settings.obsLinkFile)};
 for(const field of ['grantTokenFile','obsPasswordFile','obsLinkFile']){await unlink(h.settings[field]);delete h.settings[field];}
 await h.run({credentials,onPoll:proof=>proofs.push(proof)});
 assert.equal(h.state.transitions,1);assert.equal(proofs[0].source,'2d');
 const journal=await readPrivateFile(h.settings.journalFile);
 assert(!journal.includes(credentials.token));assert(!journal.includes(credentials.link));
});

for(const refusal of ['rejectAccepted','missingReceipt','wrongReceipt'])test(`compositor never mutates OBS when accepted reservation is ${refusal}`,async t=>{
 const h=await runnerFixture(t);h.options[refusal]=true;await assert.rejects(h.run(),/platform did not/);assert.equal(h.state.transitions,0);assert.equal(h.events.some(value=>value.startsWith('obs:')),false);assert.equal((await h.journal()).commands[0].phase,'accepting');await assert.rejects(lstat(h.settings.journalFile+'.lock'),{code:'ENOENT'});
});

test('lost final ACK persists applied outcome and restart confirms real OBS without replaying TAKE or rollback',async t=>{
 const h=await runnerFixture(t);h.options.loseFinalResponse=true;await assert.rejects(h.run(),/Synthetic final ACK outage/);assert.equal(h.state.transitions,1);const before=(await h.journal()).commands[0];assert.equal(before.phase,'applied');assert.equal(before.acknowledged,false);const mutations=h.events.filter(value=>value.startsWith('obs:')).length;
 h.options.loseFinalResponse=false;await h.run();assert.equal(h.state.transitions,1);assert.equal(h.events.filter(value=>value.startsWith('obs:')).length,mutations);const recovered=(await h.journal()).commands[0];assert.equal(recovered.claimId,before.claimId);assert.equal(recovered.phase,'applied');assert.equal(recovered.acknowledged,true);assert(recovered.recoveredAt);assert.equal(h.remote.final,'applied');assert.equal(h.requests.filter(value=>value.status==='accepted').length,1);
});

test('restart after accepted intent observes the old OBS scene and fails safely without performing or rolling back TAKE',async t=>{
 const h=await runnerFixture(t);h.options.stopAfterAccepted=true;await h.run();assert.equal((await h.journal()).commands[0].phase,'accepted');assert.equal(h.state.transitions,0);
 const resumed=new AbortController();h.options.stopAfterAccepted=false;h.options.stopAfterFinal=false;h.options.stopOnDelay=true;await h.run({signal:resumed.signal,delay:async()=>resumed.abort()});assert.equal(h.remote.final,'failed');assert.equal(h.state.transitions,0);assert.equal(h.events.some(value=>value.startsWith('obs:')),false);assert.equal((await h.journal()).commands[0].phase,'failed');
});

test('recovery of an applied-but-unconfirmed TAKE never rolls back a later manual OBS selection or claims the absent target',async t=>{
 const h=await runnerFixture(t);h.options.loseFinalResponse=true;await assert.rejects(h.run());h.state.program='Milo 2D';const mutations=h.events.filter(value=>value.startsWith('obs:')).length;
 h.options.loseFinalResponse=false;await h.run();assert.equal(h.remote.final,'failed');assert.equal(h.state.program,'Milo 2D');assert.equal(h.state.transitions,1);assert.equal(h.events.filter(value=>value.startsWith('obs:')).length,mutations);assert.equal((await h.journal()).commands[0].phase,'failed');
});

test('a second actual compositor process cannot acquire the same journal; a dead PID needs explicit stale-lock cleanup',{timeout:45000},async t=>{
 const root=await mkdtemp(join(tmpdir(),'milo-obs-process-lock-'));t.after(()=>rm(root,{recursive:true,force:true}));const directory=join(root,'private');await ensureProtectedDirectory(directory);const journal=join(directory,'journal');
 const script=`import {acquireCompositorLock} from ${JSON.stringify(new URL('../scripts/studio-3d/obs-compositor.mjs',import.meta.url).href)};await acquireCompositorLock(process.argv[1]);process.stdout.write('locked\\n');setInterval(()=>{},1000);`;
 const child=spawn(process.execPath,['--input-type=module','-e',script,journal],{stdio:['ignore','pipe','pipe']});t.after(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');});
 let stderr='';child.stderr.setEncoding('utf8').on('data',data=>{stderr+=data;});
 const timeout=setTimeout(()=>child.kill('SIGKILL'),15000);
 try{
  const [data]=await Promise.race([once(child.stdout,'data'),once(child,'close').then(()=>{throw Error('Local compositor lock process stopped before readiness. '+stderr);})]);
  assert.equal(data.toString(),'locked\n');
 }finally{clearTimeout(timeout);}
 await assert.rejects(acquireCompositorLock(journal),{code:'COMPOSITOR_LOCKED'});const exited=once(child,'exit');child.kill('SIGKILL');await exited;await assert.rejects(acquireCompositorLock(journal),{code:'COMPOSITOR_LOCK_STALE'});await lstat(journal+'.lock');
 // This explicit removal is the operator action; acquisition itself never
 // removes a lock merely because the recorded PID no longer exists.
 await unlink(journal+'.lock');const acquired=await acquireCompositorLock(journal);await acquired.release();await assert.rejects(lstat(journal+'.lock'),{code:'ENOENT'});
});

test('a used legacy journal cannot silently replay work whose previous outcome was never recorded',async t=>{
 const h=await runnerFixture(t);await writeFile(h.settings.journalFile,JSON.stringify({gameId:h.settings.gameId,engineId:h.settings.engineId,generation:h.settings.generation,sequence:12}),{mode:0o600});await assert.rejects(h.run(),/old compositor journal has no durable command outcomes/);assert.equal(h.requests.length,0);assert.equal(h.state.calls.length,0);await assert.rejects(lstat(h.settings.journalFile+'.lock'),{code:'ENOENT'});
});
