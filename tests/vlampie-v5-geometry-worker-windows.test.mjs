import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {test} from 'node:test';
import {ensureProtectedDirectory} from '../scripts/studio-3d/private-file.mjs';
import {createGeometryWorker,installGeometrySource} from '../scripts/vlampie-v5/geometry-worker.mjs';
import {verifyWindowsGeometryRuntime,windowsProcessIdentity} from '../scripts/vlampie-v5/geometry-windows.mjs';
import {canonicalPrivateResult,loadResultArtifact,resultFingerprint,resultSourceCapabilities,V22_RESULT_GAMES} from '../scripts/vlampie-v5/result-artifacts.mjs';

const runtime=process.env.VLAMPIE_TEST_NODE26||(process.versions.node.startsWith('26.')?process.execPath:null);
const unavailable=process.platform!=='win32'?'requires Windows':!runtime?'requires a local official Node 26 executable':false;

test('Windows exporter refuses a legacy runtime before it can run geometry', {skip:unavailable}, async()=>{
 if(process.versions.node.startsWith('26.'))return;
 await assert.rejects(verifyWindowsGeometryRuntime(process.execPath),/verified filesystem, process, worker and network permission denial/);
});

test('Windows process identity distinguishes a live process from an abandoned geometry lock', {skip:process.platform!=='win32'}, async()=>{
 assert.match(await windowsProcessIdentity(process.pid),/^\d{17,19}$/);
 assert.equal(await windowsProcessIdentity(2147483647),null);
});

test('all seven pinned V22 games produce valid private Windows geometry with the supplied result', {skip:unavailable,timeout:600000}, async t=>{
 const temp=resolve(tmpdir()),base=join(temp,'vlampie-geometry-'+randomUUID());
 await ensureProtectedDirectory(base);
 t.after(async()=>{
  assert.ok(base.startsWith(temp+sep));
  await rm(base,{recursive:true,force:true});
 });
 const sourceDirectory=join(base,'source'),nativeDirectory=join(base,'native');
 const results=join(nativeDirectory,'results');
 await ensureProtectedDirectory(nativeDirectory);
 await ensureProtectedDirectory(results);
 const source=await installGeometrySource(sourceDirectory);
 const abort=new AbortController();
 const worker=await createGeometryWorker({version:1,profile:'duindorp-v22',nativeDirectory,sourceDirectory},
  {exporterExecutable:runtime,signal:abort.signal});
 const games=[];

 for(const spec of V22_RESULT_GAMES){
  const entrants=['A','B'].map(label=>({id:randomUUID(),label:'Fictieve deelnemer '+label,ticket:'PROEF-'+label}));
  const result={mode:'native',version:1,profile:'duindorp-v22',gameId:randomUUID(),id:randomUUID(),resultId:randomUUID(),
   epoch:randomUUID(),roundIndex:0,goalIndex:0,gameCode:spec.id,winnerId:entrants[1].id,seed:1941,
   durationSeconds:spec.id==='plingo'?60:spec.minSeconds,preparedAt:1797300000000,entrants};
  const canonical=canonicalPrivateResult(result,result,result),request={version:1,profile:'duindorp-v22',canonical,
   preparationHash:resultFingerprint(canonical),geometryOnly:true,localAudio:false,localWinnerSelection:false,
   durationSeconds:canonical.durationSeconds};
  if(spec.id==='plingo'){
   const abandoned=join(results,'.tmp-'+canonical.id+'-'+randomUUID());
   const owner={version:1,id:canonical.id,fingerprint:request.preparationHash,pid:2147483647,processIdentity:'abandoned-fixture'};
   await ensureProtectedDirectory(abandoned);
   await writeFile(join(abandoned,'.work-owner.json'),JSON.stringify(owner),{mode:0o600});
   await writeFile(join(abandoned,'geometry.bin'),'incomplete',{mode:0o600});
   await writeFile(join(results,'.lock-'+canonical.id),JSON.stringify(owner),{mode:0o600});
  }
  await writeFile(join(nativeDirectory,'artifact-preparation-request.json'),JSON.stringify(request),{mode:0o600});
  assert.deepEqual(await worker.step(),{status:'ready',id:canonical.id,gameCode:spec.id,reused:false});
  const geometry=await loadResultArtifact(results,canonical);
  assert.equal(geometry.frameCount,(canonical.durationSeconds+22)*30);
  assert.equal(geometry.winnerId,entrants[1].id);
  assert.equal(geometry.winnerIndex,1);
  const manifest=JSON.parse(await readFile(join(results,canonical.id,'manifest.json'),'utf8'));
  assert.equal(manifest.sandbox.network,'node-permission-denied');
  assert.equal(manifest.sandbox.environment,'windows-system-root-only');
  assert.equal(manifest.sandbox.fileSizeChecks,'polled-and-final');
  assert.equal(manifest.localAudio,false);
  assert.equal(manifest.localWinnerSelection,false);
  assert.equal((await worker.step()).reused,true);
  games.push({game:spec.id,frames:geometry.frameCount,fps:geometry.fps,objects:geometry.objectCount,
   bytes:geometry.bytes,sha256:geometry.sha256,canonicalWinnerIndex:geometry.winnerIndex,sandbox:manifest.sandbox});
  t.diagnostic(`${spec.id}: ${geometry.frameCount} frames, ${geometry.objectCount} objects, ${geometry.bytes} bytes`);
 }
 assert.equal((await readdir(results)).length,V22_RESULT_GAMES.length);
 assert.deepEqual(await resultSourceCapabilities(sourceDirectory),[]);
 abort.abort();
 await assert.rejects(worker.step(),/cancelled/);
 if(process.env.VLAMPIE_GEOMETRY_TEST_RECEIPT){
  const receipt={version:1,profile:'duindorp-v22',platform:'win32',synthetic:true,timestamp:new Date().toISOString(),
   officialServerResult:false,nativePlaybackVerified:false,programmeConfirmed:false,localAudio:false,
   ...source,games};
  await writeFile(process.env.VLAMPIE_GEOMETRY_TEST_RECEIPT,JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
 }
});
