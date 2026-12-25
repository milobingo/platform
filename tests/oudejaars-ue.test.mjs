import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,realpath,readdir,lstat,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {oudejaarsExport,oefenExport} from '../frontend/oudejaars-ue.js';
import {defaultGamePlan,settleWindow} from '../server/bingo-model.js';
import {maakOudejaarsplan} from '../server/oudejaarsplan.js';
import {oudejaarsRequest,prepareOudejaarsUE} from '../scripts/vlampie-v5/oudejaars-ue.mjs';
import {previewSession,reservePreview,PREVIEW_ORIGIN} from '../scripts/vlampie-v5/oudejaars-preview.mjs';
import {publishWorkerOutput} from '../scripts/vlampie-v5/oudejaars-wsl.mjs';
import {canonicalGeometryRequest} from '../scripts/vlampie-v5/geometry-worker.mjs';
import {loadResultArtifact,resultEntrantOrderHash,V22_RESULT_GAMES} from '../scripts/vlampie-v5/result-artifacts.mjs';

const linux={skip:process.platform!=='linux'||process.versions.node.split('.')[0]!=='24'};
const id=n=>'11111111-2222-4333-8444-'+String(n).padStart(12,'0');
function fixture(code='plingo',count=3){
 const entrantIds=Array.from({length:count},(_,i)=>id(1000+i));
 return {version:1,gameId:id(1),resultId:id(10+V22_RESULT_GAMES.findIndex(g=>g.id===code)),
  epoch:id(3),roundIndex:3,goalIndex:0,gameCode:code,preparedAt:1797244555123,
  entrantIds,winnerId:entrantIds[1],acknowledged:false};
}
async function temp(t){
 const scratch=await realpath('.local').catch(()=>realpath(tmpdir()));
 const root=await mkdtemp(join(scratch,'oudejaars-ue-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 return root;
}
function cli(name,args,stdin,scratch){
 return new Promise((ok,fail)=>{
  const path=fileURLToPath(new URL('../scripts/vlampie-v5/'+name+'.mjs',import.meta.url));
  const child=execFile(process.execPath,[path,...args],{env:{...process.env,TMPDIR:scratch},encoding:'buffer',timeout:145000,maxBuffer:268451841},
   (error,stdout,stderr)=>error?fail(new Error(stderr.toString())):ok(stdout));
  child.stdin.end(stdin?JSON.stringify(stdin):'');
 });
}

test('real tie settlement, operator export and V22 agree through the final full card',()=>{
 const game={id:id(101),brandId:'vlampie',status:'running',plan:maakOudejaarsplan(defaultGamePlan(4)),
  settings:{},results:[],events:[]};
 const rounds=game.plan.blocks.filter(b=>b.type==='round');
 const seen=new Set(),now=Date.now();
 for(const [roundIndex,round] of rounds.entries()){
  for(const [goalIndex] of round.goals.entries()){
   const claims=[24,24,24,25].map(completeAt=>({id:crypto.randomUUID(),accountId:crypto.randomUUID(),
    profileId:crypto.randomUUID(),bookId:crypto.randomUUID(),ticket:'privé-boekje',name:'privé-kind',status:'valid',completeAt}));
   game.state={roundIndex,goalIndex,blockIndex:game.plan.blocks.indexOf(round),epoch:crypto.randomUUID(),
    window:{id:crypto.randomUUID(),status:'open',endsAt:now,announcements:[],claims}};
   const result=settleWindow(game,now);
   const before=oudejaarsExport(game,result.id),request=oudejaarsRequest(before),{p,winner}=canonicalGeometryRequest(request);
   seen.add(p.gameCode);
   assert.equal(p.gameCode,result.oudejaarsSpel);
   assert.deepEqual(p.entrants.map(e=>e.id),claims.slice(0,3).map(e=>e.id));
   assert.equal(p.entrants[winner].id,result.winner.id);
   assert.equal(p.id,result.id);
   assert.equal(before.acknowledged,false);
   for(const c of claims){
    for(const key of ['accountId','profileId','bookId','name','ticket'])assert.ok(!JSON.stringify(request).includes(c[key]));
   }
   result.acknowledged=true;game.state.resultId=null;
   const after=oudejaarsExport(game,result.id);
   assert.equal(after.acknowledged,true);
   assert.deepEqual(oudejaarsRequest(after),request);
   if(roundIndex===3)assert.equal(p.gameCode,'midnight');
  }
 }
 assert.equal(game.results.length,10);
 assert.deepEqual(seen,new Set(V22_RESULT_GAMES.map(g=>g.id)));
 for(const code of seen){
  const trial=oefenExport(code);
  assert.notEqual(trial.gameId,game.id);
  assert.equal(oudejaarsRequest(trial).canonical.gameCode,code);
 }
});

test('one presentation per official decision, including after the announcement',()=>{
 const input=fixture(),request=oudejaarsRequest(input),{p,winner}=canonicalGeometryRequest(request);
 assert.equal(p.id,input.resultId);
 assert.equal(winner,1);
 assert.deepEqual(p.entrants.map(e=>e.id),input.entrantIds);
 assert.equal(p.winnerId,input.winnerId);
 assert.deepEqual(oudejaarsRequest({...input,acknowledged:true}),request);
 assert.equal(oudejaarsRequest({...input,winnerId:input.entrantIds[0]}).canonical.id,p.id);
 assert.notEqual(oudejaarsRequest({...input,entrantIds:input.entrantIds.toReversed()}).preparationHash,request.preparationHash);
 assert.equal(request.localWinnerSelection,false);
 assert.equal(request.localAudio,false);
 for(const patch of [{winnerId:id(588)},{entrantIds:[id(1),id(1)]},{name:'kind'},{ticket:'0001'},
  {accountId:id(1)},{books:[]},{bookId:id(2)},{gameId:'../map'},{resultId:null},{epoch:''},{roundIndex:-1},
  {goalIndex:1.1},{gameCode:'unknown'},{preparedAt:0},{seed:567},{acknowledged:'true'}]){
  assert.throws(()=>oudejaarsRequest({...input,...patch}));
 }
 for(const spec of V22_RESULT_GAMES){
  assert.throws(()=>oudejaarsRequest(fixture(spec.id,spec.max+1)));
  assert.throws(()=>oudejaarsRequest(fixture(spec.id,1)));
 }
});

test('preview packets stay on the private 2D route and use the exact announced alias, never a fake ACK',async t=>{
 const input=fixture(),request=oudejaarsRequest(input);
 const binding={version:1,profile:'duindorp-v22',environment:PREVIEW_ORIGIN,engineId:id(5),gameId:input.gameId,generation:1};
 assert.throws(()=>previewSession({...binding,environment:'https://example.com'},request));
 const session=previewSession(binding,request);
 const hidden=session.frame('hidden');
 assert.equal(hidden.snapshot.result,undefined);
 assert.equal(hidden.resultPresentation,undefined);
 assert.equal(hidden.programmeSource,'2d');
 assert.equal(hidden.privateBroadcast,undefined);
 session.frame('hidden');
 const last=session.frame('hidden'),resume=previewSession(binding,request,last).frame('hidden');
 assert.equal(resume.sessionId,last.sessionId);
 assert.equal(resume.sequence,last.sequence+1);
 assert.equal(resume.recovery,false);
 const another=oudejaarsRequest({...input,epoch:id(500)});
 assert.notEqual(previewSession(binding,another,last).frame('hidden').sessionId,last.sessionId);
 assert.throws(()=>session.frame('start',false));
 assert.throws(()=>session.frame('continue',false));
 const start=session.frame('start',true);
 assert.equal(start.snapshot.result.winner.name,request.canonical.entrants[1].label);
 assert.equal(start.snapshot.result.winner.ticket,request.canonical.entrants[1].ticket);
 assert.deepEqual(start.resultPresentation,{id:request.canonical.id,resultId:input.resultId,mode:'start'});
 assert.equal(start.programmeSource,'2d');
 assert.equal(start.replayAudio,false);
 assert.notEqual(previewSession(binding,request,start).frame('hidden').sessionId,start.sessionId);
 const root=await temp(t);
 await assert.rejects(prepareOudejaarsUE(root,input,{action:'preview-once'}),/aankondiging/);
 assert.deepEqual(await readdir(root),[]);
 await mkdir(join(root,'results',input.resultId),{recursive:true,mode:0o700});
 await reservePreview(root,request);
 await assert.rejects(reservePreview(root,request),{code:'EEXIST'});
});

test('all seven real private exports fit V22 at maximum capacity and reuse exactly the same geometry after acknowledgement',linux,async t=>{
 const root=await temp(t),results=join(root,'native','results');
 assert.deepEqual(V22_RESULT_GAMES.map(g=>g.id),['plingo','race','stack','wheel','case','pusher','midnight']);
 for(const spec of V22_RESULT_GAMES){
  const input=fixture(spec.id,spec.max);
  input.winnerId=input.entrantIds.at(-1);
  const initial=await prepareOudejaarsUE(root,input),request=oudejaarsRequest(input),p=request.canonical;
  assert.equal(initial.nativeLoaded,false);
  assert.equal(initial.previewCompleted,false);
  assert.equal(initial.programmeConfirmed,false);
  assert.equal(initial.frames,(spec.seconds+22)*30);
  assert.ok(!JSON.stringify(initial).includes(input.winnerId));
  const artifact=await loadResultArtifact(results,p);
  assert.equal(artifact.entrantOrderHash,resultEntrantOrderHash(p));
  assert.equal(artifact.winnerIndex,spec.max-1);
  assert.equal(artifact.winnerId,input.winnerId);
  assert.equal(artifact.preparationHash,request.preparationHash);
  assert.equal(artifact.frameCount,initial.frames);
  const dir=join(results,p.id),before=await lstat(artifact.path);
  assert.deepEqual(JSON.parse(await readFile(join(dir,'preparation.json'),'utf8')),request);
  const manifest=JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
  assert.equal(manifest.sandbox.network,'seccomp-sockets-denied');
  assert.equal(manifest.localWinnerSelection,false);
  assert.equal(manifest.localAudio,false);
  const after=await prepareOudejaarsUE(root,{...input,acknowledged:true});
  assert.deepEqual(after,{...initial,acknowledged:true});
  assert.equal((await lstat(artifact.path)).mtimeMs,before.mtimeMs);
  await assert.rejects(prepareOudejaarsUE(root,{...input,winnerId:input.entrantIds[0]}),/exact official result/);
  await assert.rejects(prepareOudejaarsUE(root,{...input,entrantIds:input.entrantIds.toReversed()}),/exact official result/);
  assert.deepEqual((await readdir(dir)).sort(),['geometry.bin','manifest.json','preparation.json']);
  t.diagnostic(spec.id+' · '+spec.max+' finalisten · '+initial.frames+' frames');
 }
 assert.deepEqual(await readdir(join(root,'native')),['results']);
 await assert.rejects(prepareOudejaarsUE(root,{...fixture(),gameId:id(9875)}),/per show/);
});

test('file and stdin CLI prepare the same result, no native renderer means no playback or success',linux,async t=>{
 const scratch=await temp(t),root=join(scratch,'studio'),file=join(scratch,'export.json');
 const input=fixture('race',2);
 await writeFile(file,JSON.stringify(input),{mode:0o600});
 const initialized=JSON.parse(await cli('oudejaars-ue',[root,'--init'],null,scratch));
 assert.equal(initialized.status,'initialized');
 assert.equal(initialized.nativeLoaded,false);
 assert.deepEqual((await readdir(root)).sort(),['capture','native','oudejaars-init.json']);
 await assert.rejects(cli('oudejaars-ue',[root,'--init'],null,scratch),/lege privémap/);
 const foreign=join(root,'native','binding-v5.json');
 await writeFile(foreign,'existing studio');
 await assert.rejects(prepareOudejaarsUE(root,input),/andere studio/);
 assert.equal(await readFile(foreign,'utf8'),'existing studio');
 await rm(foreign);
 const prepared=JSON.parse(await cli('oudejaars-ue',[root,file],null,scratch));
 assert.equal(prepared.status,'prepared');
 assert.deepEqual(JSON.parse(await cli('oudejaars-ue',[root],input,scratch)),prepared);
 await assert.rejects(cli('oudejaars-ue',[root,'--preview-once'],{...input,acknowledged:true},scratch),/Geen bevestiging van Unreal/);
 const files=await readdir(join(root,'native'));
 assert.equal(files.includes('response-v5.json'),false);
 assert.equal(files.includes('private-result-v5.json'),false);
 assert.equal((await readdir(join(root,'native','results',input.resultId))).includes('preview-started.json'),false);
});

test('Linux subprocess and binary IPC transfer verify private geometry again on import',linux,async t=>{
 const root=await temp(t),request=oudejaarsRequest(fixture('wheel'));
 const output=await cli('oudejaars-wsl',['--pipe'],request,root);
 const results=join(root,'results');await mkdir(results,{mode:0o700});
 await publishWorkerOutput(request,results,output);
 const artifact=await loadResultArtifact(results,request.canonical);
 assert.equal(artifact.winnerIndex,1);
 assert.equal(artifact.frameCount,1860);
 const fresh=join(root,'different');await mkdir(fresh,{mode:0o700});
 await assert.rejects(publishWorkerOutput(request,fresh,output.subarray(0,-1)));
 assert.deepEqual(await readdir(fresh),[]);
});
