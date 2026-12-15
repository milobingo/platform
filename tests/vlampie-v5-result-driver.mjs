// Actual server handlers and SQL; native receipt and wall clock are local
// fixtures. These tests are not evidence of a staging or GPU rehearsal.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir,hostname} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {build} from 'esbuild';
import {createSqliteDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {handleBingo} from '../server/bingo.js';
import {handleStudio3D,handleStudio3DEngine} from '../server/studio-3d.js';
import {makeV5BroadcastFixture,seedV5PlingoFixture,seedNextV5ResultFixture,V5_RESULT_REHEARSAL_SEQUENCE,adoptV5BroadcastSession} from '../scripts/vlampie-v5/staging-fixture.mjs';
import {createV5ResultDriver} from '../scripts/vlampie-v5/staging-result-driver.mjs';
import{PRIVATE_FIXTURE_ACCOUNTS,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,privateFixtureTarget}from'../scripts/vlampie-v5/private-fixture-targets.mjs';

const origin='https://milo-staging.dgwebservices.nl',durations={plingo:60,race:55,stack:75,wheel:40,case:60,pusher:75,midnight:30};
async function fixture(t,{single=false}={}){
 let clock=Date.now();t.mock.method(Date,'now',()=>clock);const DB=createSqliteDatabase(':memory:');t.after(()=>DB.close());
 const accounts=single?PRIVATE_FIXTURE_ACCOUNTS.map(a=>({...a})):['regie','player','player'].map((role,index)=>({id:crypto.randomUUID(),role,email:'driver-'+index+'@example.invalid'})),manifest={version:1,origin,mode:'private-broadcast',status:'ready',gameId:single?PLINGO_REPEAT_PRIVATE_FIXTURE_GAME:crypto.randomUUID(),marker:single?privateFixtureTarget(PLINGO_REPEAT_PRIVATE_FIXTURE_GAME).marker:crypto.randomUUID(),accounts},made=makeV5BroadcastFixture(manifest,clock),game=made.game,store=new BingoStore(DB),control={gameId:game.id,regieId:crypto.randomUUID(),instanceId:crypto.randomUUID(),generation:1};
 seedV5PlingoFixture(game,clock);game.state.control={id:control.regieId,until:clock+3600000};await store.create(game);for(const family of made.families)await store.editFamily(family.accountId,family.family.email,current=>Object.assign(current,family.family));
 const env={DB,APP_URL:origin,VLAMPIE_V5_BROADCAST_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:game.ownerId,gameId:game.id,profile:'duindorp-v22',marker:manifest.marker,expiresAt:clock+3600000})},output={producer:{id:control.regieId,instanceId:control.instanceId,generation:1,gameId:game.id,until:clock+3600000}};
 await DB.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,1,?)').bind(game.ownerId,JSON.stringify(output)).run();
 const binding={clientId:control.regieId,instanceId:control.instanceId,generation:1},tokens={},peerIds={engine:crypto.randomUUID(),compositor:crypto.randomUUID()},sequences={engine:0,compositor:0},journal=new Map(),events=[],requests=[];let failAfterClaim=false,badReceipt=false;
 const req=(path,body,header,token)=>new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',[header||'X-Vlampie-Bingo']:'1',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const decode=async pending=>{const response=await pending,data=await response.json();if(!response.ok)throw Object.assign(Error('Isolated handler rejected'),{safeStatus:response.status,safeCode:data.error?.code});return data;};
 const rawStudio=body=>decode(handleStudio3D(req('/api/studio-3d?game='+game.id,body?{requestId:crypto.randomUUID(),...binding,...body}:undefined,'X-Milo-Studio-3D'),{...env,AUTH_IDENTITY:{user:game.ownerId,admin:true}}));
 const peer=(role,body={})=>decode(handleStudio3DEngine(req('/api/studio-3d/engine',{action:'poll',engineId:peerIds[role],sequence:++sequences[role],...body},'X-Milo-Studio-3D',tokens[role]),env));
 await rawStudio({action:'configure',enabled:true});for(const role of ['engine','compositor'])tokens[role]=(await rawStudio({action:'pair',role})).token;
 const refresh=async()=>{await decode(handleBingo(req('/api/bingo/games/'+game.id+'/heartbeat',{requestId:crypto.randomUUID(),regieId:control.regieId}),{...env,AUTH_IDENTITY:{user:game.ownerId,admin:true}}));await peer('engine',{capabilities:{functions:[{id:'camera.take',label:'Camera'}],cameras:[{id:'game',label:'Spel'}],actors:[{id:'vlampie',label:'Vlampie'}],minigames:[],rehearsalMinigames:V5_RESULT_REHEARSAL_SEQUENCE.map(id=>({id,label:id}))}});await peer('compositor');};await refresh();
 const current=async()=>(await store.game(game.id)).data;
 const apiFor=index=>async(path,body,header)=>{
  if(body)requests.push({path,body:structuredClone(body)});await refresh();
  if(path==='/api/output')return {state:output};
  if(path.startsWith('/api/studio-3d')){
   const data=await rawStudio(body);
   if(body?.action==='prepare-result'){const packet=await peer('engine',{action:'presentation',resultId:body.resultId}),p=packet.privatePresentation;await peer('engine',{action:'presentation-ack',presentationId:p.id,resultId:p.resultId,status:'accepted'});await peer('engine',{action:'presentation-ack',presentationId:p.id,resultId:p.resultId,status:'applied'});}
   if(body?.action==='source-take'){
    if(body.source==='3d'){const packet=await peer('engine'),command=packet.commands.find(value=>value.type==='camera.take');await peer('engine',{action:'ack',commandId:command.id,status:'applied',appliedVersion:packet.snapshot.version});}
    const packet=await peer('compositor'),command=packet.commands.find(value=>value.type==='source.take'),claimId=crypto.randomUUID();await peer('compositor',{action:'ack',commandId:command.id,status:'accepted',claimId});await peer('compositor',{action:'ack',commandId:command.id,status:'applied',claimId,proof:{kind:'private-whip-rehearsal',source:body.source,scene:'Synthetic receipt unit test',videoActive:true,audioOwner:'existing-output',width:1280,height:720,fps:30,frameCounter:30,receivedAt:clock,videoTrackId:'TR_UNIT_VIDEO',audioTrackId:'TR_UNIT_AUDIO'}});
   }
   return data;
  }
  const data=await decode(await handleBingo(req(path,body,header),{...env,AUTH_IDENTITY:{user:accounts[index].id,admin:index===0}}));
  if(body&&path.endsWith('/claim')&&failAfterClaim){failAfterClaim=false;throw Object.assign(Error('Simulated lost response'),{safeCode:'lost_response'});}return data;
 };
 const probes=accounts.map((_,index)=>({api:apiFor(index)})),read=async name=>{
  if(name==='engine-session')return {gameId:game.id,generation:1,engineId:peerIds.engine};
  if(name.startsWith('result-native-receipt-')){
   const driver=journal.get('result-driver'),entry=driver.cases.at(-1),elapsed=clock-entry.unpausedAt,duration=durations[entry.gameCode]*1000;
   const state={loaded:true,visible:true,released:true,frame:elapsed>=duration?30:0,frameCount:31,gameCode:entry.gameCode,presentationId:entry.presentationId,resultId:entry.resultId,geometrySha256:'a'.repeat(64),preparationHash:'b'.repeat(64),visibleMeshes:elapsed>=duration?0:12,objectCount:20,localAudio:false};
   return {version:1,capturedAt:clock,receipt:{version:1,profile:'duindorp-v22',gameId:badReceipt?crypto.randomUUID():game.id,environment:origin,engineId:peerIds.engine,generation:1,sessionId:crypto.randomUUID(),status:'applied',sequence:1,nativeBuildSha256:'c'.repeat(64),localAudio:false,audioOwner:'existing-output',programmeSource:'3d',programmeConfirmed:false,resultState:state}};
  }
  if(!journal.has(name))throw Object.assign(Error('Missing'),{code:'ENOENT'});return structuredClone(journal.get(name));
 },write=async(name,value)=>{journal.set(name,structuredClone(value));};
 const driver=()=>createV5ResultDriver({manifest,control,probes,read,write,now:()=>clock,sleep:async ms=>{clock+=ms;await refresh();const view=await rawStudio();if(view.compositor?.outputProof){const {at,...proof}=view.compositor.outputProof;await peer('compositor',{outputProof:{...proof,receivedAt:clock}});}},log:event=>events.push(event)});
 return {DB,store,manifest,control,probes,driver,current,journal,events,requests,rawStudio,peerIds,clock:()=>clock,advance:ms=>{clock+=ms;},failNextClaim:()=>{failAfterClaim=true;},breakReceipt:()=>{badReceipt=true;},setOutput:async patch=>{Object.assign(output.producer,patch);}};
}

test('adoption pairs only the existing browser authority; no heartbeat, producer claim, publication or takeover',async t=>{
 const h=await fixture(t),saved={},before=await h.current();const control=await adoptV5BroadcastSession(h.probes[0],{gameId:h.manifest.gameId,saveControl:async value=>{saved.control=value;},saveEngine:async value=>{saved.engine=value;}});
 assert.equal(control.regieId,h.control.regieId);assert.equal(control.instanceId,h.control.instanceId);assert.equal(control.generation,1);assert.equal(saved.engine.grantId,control.engineGrantId);assert.deepEqual((await h.current()).state,before.state);
 assert(h.requests.every(request=>request.path.startsWith('/api/studio-3d')&&['configure','pair'].includes(request.body.action)));
 await h.setOutput({until:h.clock()-1});await assert.rejects(adoptV5BroadcastSession(h.probes[0],{gameId:h.manifest.gameId,saveControl:()=>assert.fail(),saveEngine:()=>assert.fail()}));
});
test('driver uses ordinary two-family claims and complete windows, seven server decisions and native/output checkpoints without winner leakage',async t=>{
 const h=await fixture(t);for(let index=0;index<7;index++){
  const started=h.clock();await h.driver().run('claims');assert.equal(h.clock()-started,30000);const before=await h.current(),canonical=structuredClone(before.results[index]);assert.equal(canonical.acknowledged,false);assert.equal(canonical.entrants.length,2);
  assert(!JSON.stringify(h.events.filter(event=>event.case===index+1)).includes(canonical.winner.bookId));const privateCase=h.journal.get('result-driver').cases[index];assert.equal(privateCase.publicWinner,undefined);assert.equal(privateCase.winner,undefined);assert.equal(privateCase.winnerId,undefined);assert.equal(privateCase.seed,undefined);
  await h.driver().run('prepare');await h.driver().run('source3d');await h.driver().run('release');await h.driver().run('observe');await h.driver().run('return2d');
  const after=await h.current();assert(after.results.every(result=>result.acknowledged));assert.equal(after.results.length,index+1);assert.equal(after.state.drawn.length,24);assert.equal(after.state.paused,true);assert.equal(h.journal.get('result-driver').cases[index].gameCode,V5_RESULT_REHEARSAL_SEQUENCE[index]);
  if(index<6)await h.store.mutate(h.manifest.gameId,{},game=>seedNextV5ResultFixture(game));
 }
 assert.equal(h.requests.filter(request=>request.path.endsWith('/claim')).length,14);assert.equal(h.requests.filter(request=>request.path.endsWith('/finish-result')).length,7);assert.equal(h.requests.filter(request=>request.path.endsWith('/reserve')||request.path.endsWith('/commit')).length,0);
});
test('lost claim response reuses the saved operation and context instead of adding a new claim or choosing another child',async t=>{
 const h=await fixture(t);h.failNextClaim();await assert.rejects(h.driver().run('claims'),{safeCode:'lost_response'});const first=h.requests.find(request=>request.path.endsWith('/claim'));await h.driver().run('claims');const retries=h.requests.filter(request=>request.path.endsWith('/claim')&&request.body.bookId===first.body.bookId);assert.equal(retries.length,2);assert.deepEqual(retries[0].body,retries[1].body);assert.equal((await h.current()).results[0].entrants.length,2);
});
test('wrong native receipt cannot mark final observation or return to 2D; source and result holds remain unchanged',async t=>{
 const h=await fixture(t);for(const action of ['claims','prepare','source3d','release'])await h.driver().run(action);h.breakReceipt();await assert.rejects(h.driver().run('observe'),{safeCode:'driver_native_receipt_binding'});await assert.rejects(h.driver().run('return2d'),{safeCode:'driver_observe_first'});assert.equal(h.journal.get('result-driver').cases[0].nativeFinalAt,undefined);assert.equal((await h.rawStudio()).programme.source,'3d');
});
test('bundled result CLI has one fail-closed entry on a development host and never invokes provisioning',async t=>{
 assert.notEqual(hostname(),'dg-nxttrack-01');const directory=await mkdtemp(join(tmpdir(),'v5-result-cli-'));t.after(()=>rm(directory,{recursive:true,force:true}));const bundle=join(directory,'staging-result-driver-cli.mjs');await build({entryPoints:['scripts/vlampie-v5/staging-result-driver-cli.mjs'],bundle:true,format:'esm',platform:'node',target:'node24',packages:'external',outfile:bundle,logLevel:'silent'});
 const child=spawnSync(process.execPath,['--experimental-loader',new URL('./fixtures/repo-loader.mjs',import.meta.url).pathname,bundle,'inspect'],{encoding:'utf8',timeout:10000,env:{PATH:process.env.PATH,CODEX_V5_CLI_NODE_MODULES:new URL('../node_modules',import.meta.url).pathname}});assert.equal(child.status,1);assert.equal(child.stdout,'');const lines=child.stderr.split('\n').filter(line=>line.startsWith('{'));assert.equal(lines.length,1,child.stderr);assert.equal(JSON.parse(lines[0]).message,'De besloten V5-uitslagproef is niet bevestigd.');
});

test('R3 driver releases only one canonical Plingo result and never advances to a second round',async t=>{const h=await fixture(t,{single:true});for(const action of ['claims','prepare','source3d','release','observe','return2d'])await h.driver().run(action);const g=await h.current();assert.equal(g.results.length,1);assert.equal(g.results[0].minigame,'plingo');assert.equal(g.results[0].acknowledged,true);assert.equal(h.events.at(-1).nextAction,'single-plingo-completed');assert.throws(()=>seedNextV5ResultFixture(g));await h.store.mutate(g.id,{},game=>{game.technicalFixture.resultRehearsalIndex=1;game.state.roundIndex=1;game.settings.minigames=['race'];});await assert.rejects(h.driver().run('claims'),{safeCode:'driver_wrong_round'});});
