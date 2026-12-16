// Real isolated SQL/HTTP handlers; native ACK, receiver proof and elapsed clock
// are explicitly synthetic local fixtures, never staging or GPU evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {handleBingo} from '../server/bingo.js';
import {handleStudio3D,handleStudio3DEngine} from '../server/studio-3d.js';
import {familyDefault} from '../server/bingo-model.js';
import {makeV51RehearsalFixture,V51_REHEARSAL_TARGETS} from '../scripts/vlampie-v51/rehearsal-fixture.mjs';
import {initialiseFirstPlingo} from '../scripts/vlampie-v51/fixture-host.mjs';
import {PRIVATE_FIXTURE_ACCOUNTS} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
import {createV51ResultRehearsal} from '../scripts/vlampie-v51/rehearsal-result.mjs';
import {createV51ShowRehearsal} from '../scripts/vlampie-v51/rehearsal-show.mjs';

async function harness(t,{full=false}={}){
 let clock=1797400000000;t.mock.method(Date,'now',()=>clock);const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());const target=Object.values(V51_REHEARSAL_TARGETS).find(target=>target.kind===(full?'complete-show':'plingo82')),accounts=PRIVATE_FIXTURE_ACCOUNTS.map(account=>({...account})),manifest={version:1,origin:target.origin,mode:'private-broadcast',status:'ready',gameId:target.gameId,marker:target.marker,accounts},game=makeV51RehearsalFixture(manifest,clock).game,control={gameId:game.id,regieId:crypto.randomUUID(),instanceId:crypto.randomUUID(),generation:1};
 if(!full)initialiseFirstPlingo(game,clock);game.state.control={id:control.regieId,until:clock+4*3600000};const store=new BingoStore(DB);await store.create(game);
 for(const account of accounts.slice(1)){const family=familyDefault(account.email);family.profiles=[{id:account.profileId,name:account.name,age:9}];family.onboardingComplete=true;await store.editFamily(account.id,account.email,value=>Object.assign(value,family));}
 const env={DB,APP_URL:target.origin,MAIL_ENVIRONMENT:'staging',VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:target.origin,ownerId:target.ownerId,gameId:target.gameId,profile:'duindorp-v22',marker:target.marker,expiresAt:clock+4*3600000})},binding={clientId:control.regieId,instanceId:control.instanceId,generation:1};
 await DB.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,1,?)').bind(game.ownerId,JSON.stringify({routing:true,output:{id:crypto.randomUUID(),generation:1,audioReady:true,until:clock+4*3600000},producer:{...binding,id:binding.clientId,gameId:game.id,until:clock+4*3600000}})).run();
 const tokens={},peerIds={engine:crypto.randomUUID(),compositor:crypto.randomUUID()},sequences={engine:0,compositor:0},journal=new Map(),events=[],requests=[];let lostClaim=false,badReceipt=false,frameCounter=30;
 const request=(path,body,header,token)=>new Request(target.origin+path,{method:body?'POST':'GET',headers:{Origin:target.origin,'Content-Type':'application/json',[header||'X-Vlampie-Bingo']:'1',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const decode=async pending=>{const response=await pending,data=await response.json();if(!response.ok)throw Object.assign(Error('Isolated handler rejected'),{safeCode:data.error?.code,safeStatus:response.status});return data;};
 const rawStudio=body=>decode(handleStudio3D(request('/api/studio-3d?game='+game.id,body?{requestId:crypto.randomUUID(),...binding,...body}:undefined,'X-Milo-Studio-3D'),{...env,AUTH_IDENTITY:{user:game.ownerId,admin:true}}));
 const peer=(role,body={})=>decode(handleStudio3DEngine(request('/api/studio-3d/engine',{action:'poll',engineId:peerIds[role],sequence:++sequences[role],...body},'X-Milo-Studio-3D',tokens[role]),env));
 await rawStudio({action:'configure',enabled:true});for(const role of ['engine','compositor'])tokens[role]=(await rawStudio({action:'pair',role})).token;
 const refresh=async()=>{await decode(handleBingo(request('/api/bingo/games/'+game.id+'/heartbeat',{requestId:crypto.randomUUID(),regieId:control.regieId}),{...env,AUTH_IDENTITY:{user:game.ownerId,admin:true}}));await peer('engine',{capabilities:{functions:[{id:'camera.take',label:'Camera'}],cameras:[{id:'game',label:'Spel'}],actors:[{id:'vlampie',label:'Vlampie'}],minigames:[],rehearsalMinigames:['plingo','race','stack','wheel','case','pusher','midnight'].map(id=>({id,label:id}))}});await peer('compositor');};await refresh();
 const apiFor=index=>async(path,body,header)=>{
  if(body)requests.push({path,body:structuredClone(body)});if((await store.game(game.id)).data.status!=='finished')await refresh();
  if(path.startsWith('/api/studio-3d')){
   const data=await rawStudio(body);
   if(body?.action==='prepare-result'){const packet=await peer('engine',{action:'presentation',resultId:body.resultId}),p=packet.privatePresentation;await peer('engine',{action:'presentation-ack',presentationId:p.id,resultId:p.resultId,status:'accepted'});await peer('engine',{action:'presentation-ack',presentationId:p.id,resultId:p.resultId,status:'applied',observed:{frameCount:2460,frameRate:30,geometrySha256:'a'.repeat(64),nativeBuildSha256:'c'.repeat(64)}});}
   if(body?.action==='source-take'){
    if(body.source==='3d'){const packet=await peer('engine'),command=packet.commands.find(value=>value.type==='camera.take');await peer('engine',{action:'ack',commandId:command.id,status:'applied',appliedVersion:packet.snapshot.version});}
    const packet=await peer('compositor'),command=packet.commands.find(value=>value.type==='source.take'),claimId=crypto.randomUUID();await peer('compositor',{action:'ack',commandId:command.id,status:'accepted',claimId});await peer('compositor',{action:'ack',commandId:command.id,status:'applied',claimId,proof:{kind:'private-whip-rehearsal',source:body.source,scene:'Synthetic isolated unit test',videoActive:true,audioOwner:'existing-output',width:1280,height:720,fps:30,frameCounter:++frameCounter,receivedAt:clock,videoTrackId:'TR_LOCAL_VIDEO',audioTrackId:'TR_LOCAL_AUDIO'}});
   }
   return data;
  }
  const data=await decode(handleBingo(request(path,body,header),{...env,AUTH_IDENTITY:{user:accounts[index].id,admin:index===0}}));
  if(body&&path.endsWith('/claim')&&lostClaim){lostClaim=false;throw Object.assign(Error('Lost response unit test'),{safeCode:'lost_response'});}return data;
 };
 const read=async name=>{
  if(name==='engine-session')return {gameId:game.id,generation:1,engineId:peerIds.engine};
  if(name==='result-native-receipt-plingo'){
   const entry=journal.get('rehearsal-result').cases[0],elapsed=clock-entry.unpausedAt,frame=Math.min(2459,Math.floor(elapsed*30/1000));
   return {version:1,capturedAt:clock,receipt:{version:1,profile:'duindorp-v22',environment:target.origin,sessionId:peerIds.engine,gameId:badReceipt?crypto.randomUUID():game.id,engineId:peerIds.engine,generation:1,status:'applied',nativeBuildSha256:'c'.repeat(64),localAudio:false,audioOwner:'existing-output',programmeSource:'3d',programmeConfirmed:false,resultState:{loaded:true,visible:true,released:true,frame,frameCount:2460,gameCode:'plingo',presentationId:entry.presentationId,resultId:entry.resultId,geometrySha256:'a'.repeat(64),visibleMeshes:frame===2459?0:12,objectCount:20}}};
  }
  if(!journal.has(name))throw Object.assign(Error('Missing'),{code:'ENOENT'});return structuredClone(journal.get(name));
 };
 const driver=()=>createV51ResultRehearsal({manifest,control,probes:accounts.map((_,index)=>({api:apiFor(index)})),read,write:async(name,value)=>journal.set(name,structuredClone(value)),expiresAt:1797403600000,now:()=>clock,sleep:async ms=>{clock+=ms;await refresh();const view=await rawStudio();if(view.compositor?.outputProof){const {at:ignored,...proof}=view.compositor.outputProof;await peer('compositor',{outputProof:{...proof,receivedAt:clock}});}},log:event=>events.push(event)});
 const advance=async ms=>{clock+=ms;await refresh();const view=await rawStudio();if(view.compositor?.outputProof){const {at:ignored,...proof}=view.compositor.outputProof;await peer('compositor',{outputProof:{...proof,frameCounter:++frameCounter,receivedAt:clock}});}};
 const nativeEnd=async(resultId,presentationId)=>{const captureId=crypto.randomUUID();await peer('engine',{action:'presentation-complete',presentationId,resultId,observed:{presentationId,resultId,captureId,frame:2459,frameCount:2460,geometrySha256:'a'.repeat(64),nativeBuildSha256:'c'.repeat(64),capturedAt:clock}});await advance(1);return {version:1,method:'receiver-measurement',presentationId,resultId,captureId,confirmed:true,receivedAt:clock,sourceAt:clock,frameCounter:++frameCounter,width:1280,height:720,audioRms:.04,videoTrackId:'TR_SYNTHETIC_LOCAL_VIDEO',audioTrackId:'TR_SYNTHETIC_LOCAL_AUDIO'};};
 return {driver,advance,nativeEnd,api:apiFor(0),peer,clock:()=>clock,journal,events,requests,current:async()=>(await store.game(game.id)).data,loseClaim:()=>lostClaim=true,breakReceipt:()=>badReceipt=true,probes:accounts.map((_,index)=>({api:apiFor(index)})),config:{version:1,gameId:game.id,marker:target.marker,ownerId:game.ownerId,origin:target.origin,testOnly:true,realParticipants:0,environment:'staging',expiresAt:1797414400000,...binding,accounts},read,write:async(name,value)=>journal.set(name,structuredClone(value)),sleep:async ms=>{clock+=ms;}};
}
test('historical first driver still waits the 30s window, but its one-phase release is rejected by the new app',async t=>{
 const h=await harness(t),started=h.clock();await h.driver().run('claims');assert.equal(h.clock()-started,30000);const result=(await h.current()).results[0];assert.equal(result.acknowledged,false);assert.equal(result.entrants.length,2);assert(!JSON.stringify(h.events).includes(result.winner.bookId));
 for(const action of ['prepare','source3d'])await h.driver().run(action);await assert.rejects(h.driver().run('release'),{safeCode:'v51_result_producer'});
 const entry=h.journal.get('rehearsal-result').cases[0],path='/api/bingo/games/'+h.config.gameId;await assert.rejects(h.api(path+'/finish-result',{resultId:result.id,v5PresentationId:entry.presentationId,revealConfirmed:true,regieId:h.config.clientId,instanceId:h.config.instanceId,generation:1}),{safeCode:'v51_result_end_unconfirmed'});
 const after=await h.current();assert.equal(after.results.length,1);assert.equal(after.results[0].acknowledged,false);assert.equal(after.state.drawn.length,24);assert.equal(h.requests.filter(value=>value.path.endsWith('/reserve')||value.path.endsWith('/commit')).length,0);
});
test('lost ordinary claim response preserves the same request and cannot rechoose or duplicate an entrant',async t=>{const h=await harness(t);h.loseClaim();await assert.rejects(h.driver().run('claims'),{safeCode:'lost_response'});await h.driver().run('claims');const claims=h.requests.filter(value=>value.path.endsWith('/claim'));assert.equal(claims.length,3);assert.deepEqual(claims[0],claims[1]);assert.equal((await h.current()).results[0].entrants.length,2);});
test('foreign native end evidence cannot announce the winner after a complete two-phase timeline',async t=>{const h=await harness(t);for(const action of ['claims','prepare','source3d'])await h.driver().run(action);const entry=h.journal.get('rehearsal-result').cases[0],path='/api/bingo/games/'+h.config.gameId,body={resultId:entry.resultId,v5PresentationId:entry.presentationId,revealConfirmed:true,regieId:h.config.clientId,instanceId:h.config.instanceId,generation:1};await h.api(path+'/native-result-start',body);await h.api(path+'/pause',{paused:false,regieId:h.config.clientId});await h.advance(82000);const nativeEndEvidence=await h.nativeEnd(entry.resultId,entry.presentationId);await assert.rejects(h.api(path+'/finish-result',{...body,nativeEndEvidence:{...nativeEndEvidence,captureId:crypto.randomUUID()}}),{safeCode:'v51_result_receiver_incomplete'});assert.equal((await h.current()).results[0].acknowledged,false);await h.api(path+'/finish-result',{...body,nativeEndEvidence});assert.equal((await h.current()).results[0].acknowledged,true);});

test('complete ordinary-show orchestrator performs ten official prize steps, false/valid claims, all seven games and finale using handler APIs',async t=>{
 const h=await harness(t,{full:true}),path='/api/bingo/games/'+h.config.gameId,api=h.probes[0].api,cues=[],receipts=[];
 // A/V/native/call ports below are explicit local integration doubles. Their
 // booleans validate orchestration only and never become a public proof file.
 const measured=(extra={})=>({version:1,gameId:h.config.gameId,generation:1,simulated:false,passed:true,measuredAt:h.clock(),...extra});
 const ports={pdf:async()=>measured({localDouble:true}),ball:async input=>{cues.push(input.commit);return measured({localDouble:true});},rundown:async input=>measured({blockId:input.block.id,localDouble:true}),call:async()=>measured({localDouble:true}),result:async input=>{
  const value=await h.current(),result=value.results.find(result=>result.id===input.resultId),studioPath='/api/studio-3d?game='+value.id,prepared=await api(studioPath,{...h.config,action:'prepare-result',resultId:result.id},'X-Milo-Studio-3D'),presentationId=prepared.state.resultPresentation.id;
  await api(studioPath,{clientId:h.config.clientId,instanceId:h.config.instanceId,generation:1,action:'source-take',source:'3d',camera:'game',transition:'cut',durationMs:0},'X-Milo-Studio-3D');
  const body={resultId:result.id,v5PresentationId:presentationId,revealConfirmed:true,regieId:h.config.clientId,instanceId:h.config.instanceId,generation:1};await api(path+'/native-result-start',body);await api(path+'/pause',{paused:false,regieId:h.config.clientId});assert.equal((await h.current()).results.find(value=>value.id===result.id).acknowledged,false);await h.advance(82000);const nativeEndEvidence=await h.nativeEnd(result.id,presentationId);await api(path+'/finish-result',{...body,nativeEndEvidence});
  await api(path+'/pause',{paused:true,regieId:h.config.clientId});await api(studioPath,{clientId:h.config.clientId,instanceId:h.config.instanceId,generation:1,action:'source-take',source:'2d',transition:'cut',durationMs:0},'X-Milo-Studio-3D');
  receipts.push({resultId:result.id,minigame:result.minigame});return measured({officialResultId:result.id,winnerBookId:result.winner.bookId,fullAnimation:true,recordingSha256:'a'.repeat(64),returned2D:true,localDouble:true});
 }};
 const driver=createV51ShowRehearsal({config:h.config,probes:h.probes,read:h.read,write:h.write,ports,now:h.clock,sleep:h.sleep});
 const report=await driver.run(),after=await h.current();assert.equal(report.status,'geslaagd');assert.equal(after.status,'finished');assert.equal(after.state.phase,'complete');assert.equal(after.results.length,10);assert(after.results.every(result=>result.acknowledged&&result.delivered));assert.equal(after.orders,undefined);assert.deepEqual(receipts.slice(0,7).map(receipt=>receipt.minigame),['plingo','race','stack','wheel','case','pusher','midnight']);assert.equal(after.events.filter(event=>event.type==='result-announced').length,10);assert.equal(after.state.history.length,3);assert.equal(new Set(cues.map(cue=>cue.token)).size,cues.length);assert.equal(h.requests.filter(request=>request.path.endsWith('/delivery')).length,10);assert.equal(h.requests.filter(request=>request.path.endsWith('/finish-result')).length,10);assert(h.journal.get('rehearsal').steps['goal-'+after.plan.blocks.findIndex(block=>block.type==='round')+'-0'].invalidClaimCheckedAt);assert.equal(h.requests.filter(request=>request.path.endsWith('/begin')).length,21);
});
