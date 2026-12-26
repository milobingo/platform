import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,chmod,lstat,readdir,link,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {installGeometrySource,verifyGeometrySource,canonicalGeometryRequest,prepareGeometryRequest,createGeometryWorker,runGeometryExporter} from '../scripts/vlampie-v5/geometry-worker.mjs';
import {canonicalPrivateResult,resultFingerprint,resultEntrantOrderHash,loadResultArtifact,resultSourceCapabilities,V22_RESULT_GAMES} from '../scripts/vlampie-v5/result-artifacts.mjs';
import {approveNativeGame} from '../scripts/vlampie-v5/approve-native-game.mjs';
import {ensureProtectedDirectory} from '../scripts/studio-3d/private-file.mjs';
import {nativeCapabilities} from '../scripts/vlampie-v5/adapter.mjs';

const sha=raw=>createHash('sha256').update(raw).digest('hex');
function fixture(gameCode='plingo',count=2,durationSeconds){
 const raw={version:1,profile:'duindorp-v22',mode:'native',gameId:randomUUID(),id:randomUUID(),resultId:randomUUID(),roundIndex:0,goalIndex:0,epoch:randomUUID(),gameCode,entrants:Array.from({length:count},(_,i)=>({id:randomUUID(),label:'Fictief proefkind '+(i+1),ticket:'TEST-'+(i+1)})),seed:1234,...(durationSeconds===undefined?{}:{durationSeconds}),preparedAt:1797300000000};raw.winnerId=raw.entrants.at(-1).id;
 const canonical=canonicalPrivateResult(raw,raw,raw);return {version:1,profile:'duindorp-v22',canonical,preparationHash:resultFingerprint(canonical),geometryOnly:true,localAudio:false,localWinnerSelection:false,...(durationSeconds===undefined?{}:{durationSeconds})};
}
async function setup(t){
 const temp=await mkdtemp(join(tmpdir(),'v5-geometry-worker-test-'));
 t.after(()=>rm(temp,{recursive:true,force:true}));
 const base=join(temp,'private');
 await ensureProtectedDirectory(base);
 const sourceDirectory=join(base,'source'),nativeDirectory=join(base,'native');
 await mkdir(nativeDirectory,{mode:0o700});
 await installGeometrySource(sourceDirectory);
 return {base,sourceDirectory,nativeDirectory};
}

test('all 14 original files stay byte-identical; only the separate exporter removes the end sample',async t=>{
 const f=await setup(t),source=await verifyGeometrySource(f.sourceDirectory),original=await readFile(join(f.sourceDirectory,'show/export.cjs'),'utf8'),variant=await readFile(join(f.sourceDirectory,'show/export-v5.cjs'),'utf8');
 assert.equal(source.files.length,14);for(const file of source.files)assert.equal(sha(await readFile(join(f.sourceDirectory,file.path))),file.sha256);
 assert.match(original,/cue.total\*F\+1/);assert.match(original,/fr<=cue.total\*F/);assert.equal(variant,'// V5 end-exclusive geometry export v1. Original export.cjs remains byte-identical.\n'+original.replace('cue.total*F+1','cue.total*F').replace('fr<=cue.total*F','fr<cue.total*F'));
 assert.deepEqual(await resultSourceCapabilities(f.sourceDirectory),[],'Geometry source is no integrated runtime approval.');
 await writeFile(join(f.sourceDirectory,'show/export-v5.cjs'),variant+'\n');await assert.rejects(verifyGeometrySource(f.sourceDirectory),/exporter differs/);
});

test('canonical winner mapping rejects missing/foreign winners, wrong seeds, durations and every capacity',()=>{
 for(const spec of V22_RESULT_GAMES){
  for(const [count,duration] of [[2,spec.minSeconds],[spec.max,spec.maxSeconds]]){const request=fixture(spec.id,count,duration),value=canonicalGeometryRequest(request);assert.equal(value.winner,count-1);assert.equal(value.duration,duration);}
  const request=fixture(spec.id);for(const duration of [spec.minSeconds-1,spec.maxSeconds+1,NaN,1.5])assert.throws(()=>canonicalGeometryRequest({...request,durationSeconds:duration}));
  for(const count of [1,spec.max+1])assert.throws(()=>fixture(spec.id,count),/capacity/);
 }
 const request=fixture();
 for(const mutate of [p=>delete p.winnerId,p=>p.winnerId=randomUUID(),p=>p.seed=-1,p=>p.seed=4294967296,p=>p.seed++,p=>p.entrants.reverse(),p=>p.randomWinner=true,p=>p.entrants[0].id=p.entrants[1].id]){const bad=structuredClone(request);mutate(bad.canonical);assert.throws(()=>canonicalGeometryRequest(bad));}
 for(const key of ['localAudio','localWinnerSelection'])assert.throws(()=>canonicalGeometryRequest({...request,[key]:true}));
 assert.throws(()=>canonicalGeometryRequest({...request,providerKey:'never-read'}));
});

test('real Plingo export is hidden, exact, bounded, atomic, idempotent and safe after worker restart',async t=>{
 const f=await setup(t),request=fixture('plingo',2,45),p=request.canonical,path=join(f.nativeDirectory,'artifact-preparation-request.json');await writeFile(path,JSON.stringify(request),{mode:0o600});
 const worker=await createGeometryWorker({version:1,profile:'duindorp-v22',...Object.fromEntries(['sourceDirectory','nativeDirectory'].map(k=>[k,f[k]]))});
 const first=await worker.step();assert.equal(first.status,'ready');assert.equal(first.reused,false);
 const artifact=await loadResultArtifact(join(f.nativeDirectory,'results'),p);assert.equal(artifact.frameCount,67*30);assert.equal(artifact.winnerIndex,1);assert.equal(artifact.entrantOrderHash,resultEntrantOrderHash(p));assert.equal(artifact.winnerId,p.winnerId);assert.equal(artifact.seed,1234);
 const manifest=JSON.parse(await readFile(join(f.nativeDirectory,'results',p.id,'manifest.json'),'utf8'));assert.equal(manifest.sandbox.network,'seccomp-sockets-denied');assert.equal(manifest.sandbox.environment,'empty');assert.equal(manifest.sandbox.maxFileBytes,268435456);
 const status=JSON.parse(await readFile(join(f.nativeDirectory,'artifact-preparation-status.json'),'utf8'));assert.equal(status.visible,false);assert.equal(status.localAudio,false);assert.equal(JSON.stringify(status).includes(p.winnerId),false);assert.equal(JSON.stringify(status).includes(p.entrants[1].label),false);
 const before=await lstat(artifact.path);assert.equal((await worker.step()).reused,true);assert.equal((await lstat(artifact.path)).mtimeMs,before.mtimeMs);
 const restarted=await createGeometryWorker({version:1,profile:'duindorp-v22',sourceDirectory:f.sourceDirectory,nativeDirectory:f.nativeDirectory});assert.equal((await restarted.step()).reused,true);
 for(const changed of [{...p,seed:1235},{...p,winnerId:p.entrants[0].id}])await assert.rejects(loadResultArtifact(join(f.nativeDirectory,'results'),changed),/exact official result/);
 const bytes=await readFile(artifact.path);bytes[bytes.length-1]^=1;await writeFile(artifact.path,bytes);await assert.rejects(restarted.step());
 assert.equal(JSON.parse(await readFile(join(f.nativeDirectory,'artifact-preparation-status.json'),'utf8')).visible,false);
 await chmod(path,0o644);await assert.rejects(worker.step(),/private regular files/);
});

test('seccomp blocks actual network syscalls while Node denies files, child processes and workers',async t=>{
 const f=await setup(t),isolated=join(f.base,'isolation-probe'),show=join(isolated,'show'),out=join(f.base,'probe-output');await mkdir(show,{recursive:true,mode:0o700});await mkdir(out,{mode:0o700});
 await writeFile(join(show,'export-v5.cjs'),`const fs=require('node:fs'),net=require('node:net');const answer={env:Object.keys(process.env),file:null,child:null,worker:null,network:null};try{fs.readFileSync('/etc/passwd')}catch(e){answer.file=e.code}try{require('node:child_process').spawnSync('/usr/bin/true')}catch(e){answer.child=e.code}try{new(require('node:worker_threads').Worker)('0',{eval:true})}catch(e){answer.worker=e.code}const socket=net.connect({host:'127.0.0.1',port:9});socket.once('error',e=>{answer.network=e.code;fs.writeFileSync(process.argv[2]+'.bin',JSON.stringify(answer));});`,{mode:0o600});
 await runGeometryExporter(isolated,out,{});const proof=JSON.parse(await readFile(join(out,'geometry.bin'),'utf8'));assert.deepEqual(proof,{env:[],file:'ERR_ACCESS_DENIED',child:'ERR_ACCESS_DENIED',worker:'ERR_ACCESS_DENIED',network:'EPERM'});
});

test('only explicit full integrated proof approves one game for the exact native build',async t=>{
 const f=await setup(t),source=await verifyGeometrySource(f.sourceDirectory),proofDir=join(f.base,'incoming'),nativeBuildSha256='a'.repeat(64);
 await ensureProtectedDirectory(proofDir);
 const proofFile=join(proofDir,'synthetic-contract-proof.json'),alias=join(proofDir,'alias.json');
 await writeFile(proofFile,'{}',{mode:0o600});
 await link(proofFile,alias);
 await assert.rejects(approveNativeGame({sourceDirectory:f.sourceDirectory,proofFile,approve:true}),/private regular files/);
 await unlink(alias);
 // This unit fixture exercises record validation; it is not saved as a runtime proof.
 const proof={version:1,profile:'duindorp-v22',gameCode:'plingo',status:'passed',simulated:false,syntheticUnitContract:true,nativeBuildSha256,sourceFingerprint:source.sourceFingerprint,exporterSha256:source.exporter.sha256,localAudio:false,checks:Object.fromEntries(['privateHidden','officialServerResult','officialWinner','lastFrame','paused','duplicateNoReplay','restartNoReplay','gpuFrames'].map(k=>[k,true]))};
 await writeFile(proofFile,JSON.stringify({...proof,checks:{...proof.checks,officialServerResult:false}}),{mode:0o600});await assert.rejects(approveNativeGame({sourceDirectory:f.sourceDirectory,proofFile,approve:true}),/before every/);assert.deepEqual(await resultSourceCapabilities(f.sourceDirectory),[]);
 await writeFile(proofFile,JSON.stringify(proof));await assert.rejects(approveNativeGame({sourceDirectory:f.sourceDirectory,proofFile,approve:false}),/explicit/);assert.deepEqual((await approveNativeGame({sourceDirectory:f.sourceDirectory,proofFile,approve:true})).approvedGames,['plingo']);
 const games=await resultSourceCapabilities(f.sourceDirectory);assert.equal(games.length,1);
 for(const receipt of [{resultProtocolVersion:1,supportedResultGames:['plingo'],nativeBuildSha256:'b'.repeat(64)},{resultProtocolVersion:1,supportedResultGames:[],nativeBuildSha256},{resultProtocolVersion:0,supportedResultGames:['plingo'],nativeBuildSha256}])assert.deepEqual(nativeCapabilities(receipt,{minigames:games}).minigames,[]);
 assert.deepEqual(nativeCapabilities({resultProtocolVersion:1,supportedResultGames:['plingo'],nativeBuildSha256},{minigames:games}).minigames,[{id:'plingo',label:'plingo'}]);
 await writeFile(join(f.sourceDirectory,'proofs/plingo.json'),JSON.stringify({...proof,status:'failed'}));await assert.rejects(resultSourceCapabilities(f.sourceDirectory),/changed after approval/);
});

test('a full store starts no export and interrupted work recovers only for the same abandoned identity',async t=>{
 const f=await setup(t),request=fixture('plingo',2,45),p=request.canonical,results=join(f.nativeDirectory,'results');await mkdir(results,{mode:0o700});
 for(let i=0;i<32;i++){const dir=join(results,randomUUID());await mkdir(dir,{mode:0o700});for(const name of ['geometry.bin','manifest.json'])await writeFile(join(dir,name),'fixture',{mode:0o600});}
 await assert.rejects(prepareGeometryRequest(request,f),/storage capacity/);assert.equal((await readdir(results)).some(n=>n.startsWith('.tmp-')||n.startsWith('.lock-')),false);
 await rm(results,{recursive:true});await mkdir(results,{mode:0o700});const fingerprint=request.preparationHash,owner={version:1,id:p.id,pid:2147483647,processIdentity:'dead-fixture',fingerprint},work=join(results,'.tmp-'+p.id+'-'+randomUUID());await mkdir(work,{mode:0o700});await writeFile(join(work,'.work-owner.json'),JSON.stringify(owner),{mode:0o600});await writeFile(join(work,'geometry.bin'),'incomplete',{mode:0o600});await writeFile(join(results,'.lock-'+p.id),JSON.stringify(owner),{mode:0o600});
 const recovered=await prepareGeometryRequest(request,f);assert.equal(recovered.status,'ready');assert.equal(recovered.reused,false);assert.equal((await readdir(results)).some(n=>n.startsWith('.tmp-')||n.startsWith('.lock-')),false);
});

test('wall timeout kills an isolated exporter without publishing an artifact',async t=>{
 const f=await setup(t),source=join(f.base,'timeout-probe'),show=join(source,'show'),out=join(f.base,'timeout-output');await mkdir(show,{recursive:true,mode:0o700});await mkdir(out,{mode:0o700});await writeFile(join(show,'export-v5.cjs'),'while(true){}',{mode:0o600});
 await assert.rejects(runGeometryExporter(source,out,{}, {timeoutMs:100}),/wall-clock bound/);assert.deepEqual(await readdir(out),[]);
});
