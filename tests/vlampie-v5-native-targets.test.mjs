import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {PRIVATE_FIXTURE_TARGETS,CALL_AUDIO_PRIVATE_FIXTURE_GAME,BROADCAST_READY_PLINGO_GAME,BROADCAST_READY_FULL_GAME} from '../scripts/vlampie-v5/private-fixture-targets.mjs';
import {PRIVATE_NATIVE_BUILD,privateNativeTarget,privateNativeRuntime} from '../scripts/vlampie-v5/private-native-targets.mjs';
import {nativeReceiptConfig} from '../scripts/vlampie-v5/private-native-receipt.mjs';
import {buildPrivateNativeTools} from '../unreal/DuindorpV22/Build-Private-Native-Tools.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const historicalNativeIds=['e3a59cb6-f6f5-4a92-aad8-24561316915c','c71bcd73-bc2b-4e05-b98a-34fc8b844a40','02704d1c-297c-473c-8765-0315e8a56f3d'];
test('native companions exactly intersect the three immutable staging fixtures and bind each runtime',async()=>{
 const raw=await readFile(new URL('../scripts/vlampie-v5/private-native-targets.json',import.meta.url)),data=JSON.parse(raw);
 assert.equal(data.nativeBuildSha256,PRIVATE_NATIVE_BUILD);
 assert.equal(data.targets.length,3);
 assert.equal(createHash('sha256').update(JSON.stringify(data.targets.slice(0,2))).digest('hex'),'ec6890d676da027595284ea7b8c3544f2322dae2d2f5c7260667b12a955e91e1');
 assert.deepEqual(data.targets.map(t=>t.gameId),['e3a59cb6-f6f5-4a92-aad8-24561316915c','c71bcd73-bc2b-4e05-b98a-34fc8b844a40','02704d1c-297c-473c-8765-0315e8a56f3d']);
 assert.equal(data.targets[2].marker,'c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5');
 assert.equal(data.targets[2].runtime,'/tmp/vlampie-v5-staging-broadcast-20261215-r3');
 assert.deepEqual(data.targets.map(t=>t.gameId).sort(),[...historicalNativeIds].sort());
 for(const item of data.targets){
  const target=privateNativeTarget(item.gameId),central=PRIVATE_FIXTURE_TARGETS[item.gameId];
  assert(Object.isFrozen(target));assert.strictEqual(privateNativeRuntime(item.runtime),target);
  for(const key of ['gameId','marker','ownerId','origin','root'])assert.equal(target[key],central[key]);
  assert.equal(target.nativeBuildSha256,PRIVATE_NATIVE_BUILD);
  for(const runtime of [item.runtime+'/',item.runtime+'/../other',item.runtime+'-copy','/workspace/'+item.runtime.slice(5)])assert.equal(privateNativeRuntime(runtime),null);
 }
 assert.equal(privateNativeTarget('__proto__'),null);assert.equal(privateNativeTarget('00000000-0000-4000-8000-000000000000'),null);
 const python=execFileSync('python3',['-B','-c',"import sys,json;sys.path.insert(0,sys.argv[1]);import private_native_targets as t;print(json.dumps({'build':t.BUILD,'hash':t.COMPANION_SHA256,'targets':[t.native_target(p) for p in sys.argv[2:]]}))",root+'unreal/DuindorpV22/tests',...data.targets.map(t=>t.runtime)],{encoding:'utf8'});
 const companion=JSON.parse(python);assert.equal(companion.build,PRIVATE_NATIVE_BUILD);assert.equal(companion.hash,createHash('sha256').update(raw).digest('hex'));assert.deepEqual(companion.targets,data.targets);
});
test('result receipt config accepts each protected fixture and refuses other shows or native builds',()=>{
 const now=Date.now();
 for(const target of historicalNativeIds.map(id=>PRIVATE_FIXTURE_TARGETS[id])){
  const config={version:1,origin:target.origin,gameId:target.gameId,engineId:'10000000-0000-4000-8000-000000000001',generation:1,epoch:'10000000-0000-4000-8000-000000000002',nativeBuildSha256:PRIVATE_NATIVE_BUILD,expiresAt:now+60000,nativeDirectory:'/tmp/native-target-test'};
  assert.strictEqual(nativeReceiptConfig(config,{now}),config);
  for(const edit of [v=>v.gameId='10000000-0000-4000-8000-000000000003',v=>v.origin='https://milo.dgwebservices.nl',v=>v.nativeBuildSha256='b'.repeat(64)]){const bad={...config};edit(bad);assert.throws(()=>nativeReceiptConfig(bad,{now}));}
 }
});
test('bundled duplicate operator does not execute its generic sampler dependency as a second CLI',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'v5-native-tools-test-'));
 try{
  const manifest=await buildPrivateNativeTools(directory);assert.equal(manifest.sessionStarted,false);assert.equal(manifest.networkUsed,false);
  assert(manifest.files.some(file=>file.name==='observe-native-media.py'));
  assert(manifest.files.some(file=>file.name==='observe-programme-origin.py'));
  // A standalone /tmp bundle is intentionally shallower than a repo checkout.
  // Its pinned adjacent companion must load without indexing a missing parent.
  const imported=execFileSync('python3',['-B','-c',"import sys,json;sys.path.insert(0,sys.argv[1]);import private_native_targets as t;print(json.dumps([t.native_game(i) for i in sys.argv[2:]]))",directory,...[...historicalNativeIds]],{encoding:'utf8'});
  assert.deepEqual(JSON.parse(imported).map(item=>item.gameId),[...historicalNativeIds]);
  const duplicate=spawnSync(process.execPath,[join(directory,'duplicate-native-result.mjs'),'inspect','/tmp/not-an-allowed-fixture'],{encoding:'utf8'});
  assert.equal(duplicate.status,1);assert.equal(duplicate.stdout,'');
  assert.deepEqual(duplicate.stderr.trim().split('\n').map(line=>JSON.parse(line).code),['duplicate_operator_scope']);
  const generic=spawnSync(process.execPath,[join(directory,'sample-native-receipt.mjs')],{encoding:'utf8'});
  assert.equal(generic.status,1);assert.equal(generic.stdout,'');assert.equal(JSON.parse(generic.stderr).code,'native_sample_usage');
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('the exact 2D call-only target is deliberately absent from every native runtime catalog',()=>{assert.equal(privateNativeTarget(CALL_AUDIO_PRIVATE_FIXTURE_GAME),null);assert.equal(privateNativeRuntime('/tmp/vlampie-v5-staging-broadcast-20261215-r4'),null);const now=Date.now();assert.throws(()=>nativeReceiptConfig({version:1,origin:'https://milo-staging.dgwebservices.nl',gameId:CALL_AUDIO_PRIVATE_FIXTURE_GAME,engineId:'10000000-0000-4000-8000-000000000001',generation:1,epoch:'10000000-0000-4000-8000-000000000002',nativeBuildSha256:PRIVATE_NATIVE_BUILD,expiresAt:now+60000,nativeDirectory:'/tmp/native-target-test'},{now}));});

test('new V5.1 targets cannot reuse the historical a6 native grant catalog',()=>{for(const id of [BROADCAST_READY_PLINGO_GAME,BROADCAST_READY_FULL_GAME])assert.equal(privateNativeTarget(id),null);});
