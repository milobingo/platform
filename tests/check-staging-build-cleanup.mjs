import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {cp, link, lstat, mkdir, mkdtemp, readFile, readdir, readlink, rm, symlink, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {userInfo} from 'node:os';
import {cleanupStagingBuild, protectedStagingContext, removePackagedBuildInputs} from '../scripts/deploy/cleanup-staging-build.mjs';

const BUILD='node scripts/prepare-next.mjs && next build --webpack && node scripts/package-standalone.mjs';
const work='/var/lib/dg-build/milobingo-staging/52590370241-2-abcdefgh';
const facts=()=>({cwd:`${work}/source`,identity:{username:'build-mil-stg',uid:962,gid:956},cgroup:'0::/system.slice/dg-milobingo-protected-build-52590370241-2-build.service\n',env:{CI:'true',HOME:`${work}/home`,TMPDIR:`${work}/tmp`,npm_lifecycle_event:'build',npm_lifecycle_script:BUILD,npm_execpath:'/opt/pnpm/bin/pnpm.mjs'}});
const exists=path=>lstat(path).then(()=>true,error=>{if(error.code==='ENOENT')return false;throw error;});
async function snapshot(path,root=path,items=[]) {
  const info=await lstat(path),name=path.slice(root.length);
  if(info.isSymbolicLink())items.push([name,'symlink',await readlink(path)]);
  else if(info.isDirectory()) {items.push([name,'directory',info.mode]);for(const child of (await readdir(path)).sort())await snapshot(join(path,child),root,items);}
  else items.push([name,'file',info.mode,info.size,createHash('sha256').update(await readFile(path)).digest('hex')]);
  return items;
}
async function fixture() {
  const work=await mkdtemp('/dev/shm/staging-cleanup-fixture-'),originalProof=await mkdtemp('/dev/shm/staging-cleanup-original-proof-'),{uid,gid}=userInfo();
  const context={work,source:join(work,'source'),home:join(work,'home'),tmp:join(work,'tmp'),uid,gid,pnpm:'/usr/bin/true'};
  const source=context.source,modules=join(source,'node_modules'),store=join(context.home,'.local/share/pnpm/store/v11'),standalone=join(source,'.next/standalone');
  async function file(path,value) {await mkdir(join(path,'..'),{recursive:true,mode:0o700});await writeFile(path,value,{mode:0o600});}
  for(const path of [source,context.home,context.tmp,modules,store,standalone])await mkdir(path,{recursive:true,mode:0o700});
  await file(join(source,'package.json'),JSON.stringify({packageManager:'pnpm@11.25.0',scripts:{build:BUILD}}));
  await file(join(source,'pnpm-workspace.yaml'),'allowBuilds:\n  esbuild: true\n');
  await file(join(modules,'.modules.yaml'),JSON.stringify({packageManager:'pnpm@11.25.0',nodeLinker:'isolated',virtualStoreDir:'.pnpm',storeDir:store,injectedDeps:{}}));
  await file(join(store,'files/retained-twice'),'own cached dependency');
  await mkdir(join(modules,'.pnpm/pkg'),{recursive:true,mode:0o700});
  await link(join(store,'files/retained-twice'),join(modules,'.pnpm/pkg/index.js'));
  await symlink('.pnpm/pkg',join(modules,'pkg'));
  await mkdir(join(store,'projects'),{mode:0o700});
  await symlink(source,join(store,'projects/own-project'));
  for(const module of ['pg','ws'])await file(join(standalone,`node_modules/${module}/index.js`),'module.exports={}');
  await symlink('pg',join(standalone,'node_modules/pg-alias'));
  await file(join(standalone,'server.js'),'// standalone fixture');
  await file(join(standalone,'.milo/runtime-audit.mjs'),'// runtime audit fixture');
  await file(join(standalone,'.milo/schema-tables.json'),'[]\n');
  await file(join(standalone,'.milo/family-book-reminders.mjs'),"process.stderr.write('Error: Use the protected production runtime and explicit --production.\\n');process.exit(1);\n");
  await file(join(standalone,'.next/static/chunk.js'),'// static fixture');
  await file(join(standalone,'drizzle/0000.sql'),'-- migration fixture');
  await file(join(source,'public/assets/example.png'),'synthetic public image');
  await file(join(source,'verification/screenshots/example.png'),'synthetic verification image');
  await file(join(source,'verification/toolchain.json'),'{\"synthetic\":true}');
  await symlink('../toolchain.json',join(source,'verification/screenshots/toolchain-link'));
  await file(join(originalProof,'verification/original.json'),'original external proof remains');
  await file(join(standalone,'verification/retained.json'),'packaged proof remains');
  await cp(join(source,'public'),join(standalone,'public'),{recursive:true});
  await file(join(context.home,'.cache/pnpm/keep'),'not the selected store');
  await file(join(context.home,'keep'),'home remains');
  await file(join(context.tmp,'keep'),'tmp remains');
  await file(join(source,'.next/static/keep'),'compiler output remains');
  await file(join(source,'.next/cache/keep'),'independent compiler cache remains');
  return {context,source,modules,store,standalone,originalProof,file,async close(){await rm(work,{recursive:true,force:true});await rm(originalProof,{recursive:true,force:true});}};
}
async function refusing(change,pattern) {
  const fixtureData=await fixture();
  try {
    await change(fixtureData);
    const before=await snapshot(fixtureData.context.work),originalBefore=await snapshot(fixtureData.originalProof);
    await assert.rejects(removePackagedBuildInputs(fixtureData.context),pattern);
    assert.deepEqual(await snapshot(fixtureData.context.work),before,'refusal must precede every unlink');
    assert.deepEqual(await snapshot(fixtureData.originalProof),originalBefore,'original proofs outside work stay intact');
  } finally {await fixtureData.close();}
}

test('exact protected staging cgroup/run/lifecycle produces only sibling input paths',()=>{
  const context=protectedStagingContext(facts());
  assert.equal(context.work,work);assert.equal(context.source,`${work}/source`);
});
for(const [name,mutate] of [
  ['local build',f=>{f.env.CI='false';}],
  ['GitHub hosted CI',f=>{f.cwd='/home/runner/work/platform/platform';f.identity.username='runner';}],
  ['shared developer dependencies',f=>{f.cwd='/home/codex/repos/platform';f.identity.username='codex';}],
  ['production builder',f=>{f.identity.username='build-mil-prd';f.cwd=f.cwd.replace('staging','production');}],
  ['root execution',f=>{f.identity.uid=0;}],
])test(`${name} skips cleanup`,()=>{const value=facts();mutate(value);assert.equal(protectedStagingContext(value),null);});
for(const [name,mutate] of [
  ['wrong work suffix',f=>{f.cwd=f.cwd.replace('abcdefgh','another-work');}],
  ['different run unit',f=>{f.cgroup=f.cgroup.replace('52590370241-2','52590370242-1');}],
  ['install unit',f=>{f.cgroup=f.cgroup.replace('-build.service','-install.service');}],
  ['outside HOME',f=>{f.env.HOME='/home/build-mil-stg';}],
  ['outside TMPDIR',f=>{f.env.TMPDIR='/tmp';}],
  ['missing lifecycle',f=>{delete f.env.npm_lifecycle_event;}],
  ['changed build command',f=>{f.env.npm_lifecycle_script+=' && echo later';}],
  ['temporary pnpm executable',f=>{f.env.npm_execpath=`${work}/home/pnpm.mjs`;}],
])test(`${name} refuses protected cleanup`,()=>{const value=facts();mutate(value);assert.throws(()=>protectedStagingContext(value),/geweigerd/);});

test('removes own deps, store, proven public duplicate and temporary verification while artifact and original proofs stay byte-identical',async()=>{
  const f=await fixture();
  try {
    const before=await snapshot(f.standalone),originalBefore=await snapshot(f.originalProof),remaining=await readFile(join(f.context.home,'keep'),'utf8');
    const result=await removePackagedBuildInputs(f.context);
    assert.equal(result.status,'cleaned');assert.equal(result.targets,4);
    assert.equal(await exists(f.modules),false);assert.equal(await exists(f.store),false);assert.equal(await exists(join(f.source,'public')),false);assert.equal(await exists(join(f.source,'verification')),false);
    assert.deepEqual(await snapshot(f.standalone),before);
    assert.deepEqual(await snapshot(f.originalProof),originalBefore);
    assert.equal(await readFile(join(f.context.home,'keep'),'utf8'),remaining);
    for(const path of [join(f.context.tmp,'keep'),join(f.context.home,'.cache/pnpm/keep'),join(f.source,'.next/static/keep'),join(f.source,'.next/cache/keep')])assert.equal(await exists(path),true);
  } finally {await f.close();}
});
test('verification symlink escape refuses every input unlink and preserves original proof',()=>refusing(async f=>{
  await symlink(f.originalProof,join(f.source,'verification/external-proof'));
},/verlaat/));
test('verification root symlink cannot redirect cleanup to original proof',()=>refusing(async f=>{
  await rm(join(f.source,'verification'),{recursive:true});await symlink(f.originalProof,join(f.source,'verification'));
},/bouwdirectory/));
test('hardlinked verification original prevents every input unlink',()=>refusing(async f=>{
  await link(join(f.originalProof,'verification/original.json'),join(f.source,'verification/external-hardlink.json'));
},/zelfstandig/));
test('actual local invocation preserves the shared install',async()=>{
  const before=await lstat(new URL('../node_modules',import.meta.url));
  assert.equal((await cleanupStagingBuild()).status,'skipped');
  const after=await lstat(new URL('../node_modules',import.meta.url));assert.equal(after.ino,before.ino);
});
test('store outside temporary home is refused',()=>refusing(async f=>{
  const layout=JSON.parse(await readFile(join(f.modules,'.modules.yaml'),'utf8'));layout.storeDir='/home/shared/.local/share/pnpm/store/v11';
  await writeFile(join(f.modules,'.modules.yaml'),JSON.stringify(layout));
},/Pnpm-store/));
test('shared node_modules symlink is refused without touching its target',()=>refusing(async f=>{
  await rm(f.modules,{recursive:true});await symlink('../.next/standalone/node_modules',f.modules);
},/bouwdirectory/));
test('symlinked home ancestor is refused',()=>refusing(async f=>{
  await rm(join(f.context.home,'.local/share/pnpm/store'),{recursive:true});
  await symlink(f.context.tmp,join(f.context.home,'.local/share/pnpm/store'));
},/bouwdirectory/));
test('wrong builder owner is refused before deletion',()=>refusing(async f=>{f.context.uid+=1;},/bouwdirectory/));
test('wrong builder group is refused before deletion',()=>refusing(async f=>{f.context.gid+=1;},/bouwdirectory/));
test('postbuild cannot lose its dependencies',()=>refusing(async f=>{
  await f.file(join(f.source,'package.json'),JSON.stringify({packageManager:'pnpm@11.25.0',scripts:{build:BUILD,postbuild:'node check.mjs'}}));
},/buildcontract/));
test('pnpm injected dependency synchronization prevents cleanup',()=>refusing(async f=>{
  await f.file(join(f.source,'pnpm-workspace.yaml'),'syncInjectedDepsAfterScripts:\n  - build\n');
},/nabewerking/));
test('pnpm npmrc post-build synchronization prevents cleanup',()=>refusing(async f=>{await f.file(join(f.source,'.npmrc'),'sync-injected-deps-after-scripts[]=build\n');},/nabewerking/));
test('missing packaged worker refuses all cleanup',()=>refusing(async f=>{await rm(join(f.standalone,'.milo/family-book-reminders.mjs'));},/ENOENT/));
test('failed packaged worker refuses all cleanup',()=>refusing(async f=>{await f.file(join(f.standalone,'.milo/family-book-reminders.mjs'),'process.exit(0);');},/worker/));
test('artifact link outside standalone refuses all cleanup',()=>refusing(async f=>{await symlink(f.modules,join(f.standalone,'outside'));},/verlaat/));
test('artifact hardlink to build dependencies prevents input deletion',()=>refusing(async f=>{
  await link(join(f.modules,'.pnpm/pkg/index.js'),join(f.standalone,'shared-dependency'));
},/zelfstandig/));
test('input symlink outside disposable pair refuses all cleanup',()=>refusing(async f=>{await symlink(f.context.tmp,join(f.store,'outside'));},/verlaat/));
test('pnpm project backlink outside this source refuses all cleanup',()=>refusing(async f=>{await symlink(f.context.tmp,join(f.store,'projects/foreign-project'));},/verlaat/));
test('public copy mismatch prevents all cleanup',()=>refusing(async f=>{await f.file(join(f.standalone,'public/assets/example.png'),'incomplete copy');},/Publieke bronkopie/));
test('extra copied public file prevents all cleanup',()=>refusing(async f=>{await f.file(join(f.standalone,'public/unexpected'),'extra');},/Publieke bronkopie/));
test('world writable dependency prevents all cleanup',()=>refusing(async f=>{
  const {chmod}=await import('node:fs/promises');await chmod(join(f.modules,'.pnpm/pkg/index.js'),0o666);
},/Schrijfbare/));
test('packaging calls cleanup only after worker and manifest checks, with the bundler stopped',async()=>{
  const text=await readFile(new URL('../scripts/package-standalone.mjs',import.meta.url),'utf8');
  assert.ok(text.indexOf('const cleanup = await cleanupStagingBuild()')>text.indexOf("await writeFile(`${root}/.milo/schema-tables.json`"));
  assert.ok(text.indexOf('stop();')>text.indexOf('const workerSmoke='));
  assert.ok(text.indexOf('const cleanup = await cleanupStagingBuild()')>text.indexOf('stop();'));
});

// The native broker starts with env -i. CI's PNPM_HOME and config variables
// must not select a shared store for this separate source-only fixture.
function lifecycleEnvironment(context,pnpm) {
  return {PATH:[dirname(process.execPath),...(pnpm?[dirname(pnpm)]:[]),'/usr/bin','/bin'].join(':'),HOME:context.home,TMPDIR:context.tmp,LANG:'C.UTF-8',CI:'true',NEXT_TELEMETRY_DISABLED:'1',COREPACK_ENABLE_NETWORK:'0'};
}

// Exercise the real pinned runner's exit path after its child removes the
// completed install. It must not need either deleted tree to finish the build.
async function checkPnpmLifecycle() {
  const f=await fixture();
  try {
    await f.file(join(f.source,'scripts/prepare-next.mjs'),'// no preparation in this lifecycle fixture\n');
    const helper=fileURLToPath(new URL('../scripts/deploy/cleanup-staging-build.mjs',import.meta.url));
    await f.file(join(f.source,'scripts/package-standalone.mjs'),`import {removePackagedBuildInputs} from ${JSON.stringify(helper)};await removePackagedBuildInputs(${JSON.stringify(f.context)});\n`);
    // Install one source-only fixture package offline so the real before-run
    // verification and its store controller also take the normal lifecycle path.
    await f.file(join(f.source,'fixture-next/package.json'),JSON.stringify({name:'fixture-next',version:'1.0.0',bin:{next:'next.cjs'}}));
    await f.file(join(f.source,'fixture-next/next.cjs'),'#!/usr/bin/env node\nprocess.exit(0);\n');
    await f.file(join(f.source,'package.json'),JSON.stringify({name:'staging-cleanup-fixture',private:true,packageManager:'pnpm@11.25.0',scripts:{build:BUILD},dependencies:{'fixture-next':'file:./fixture-next'}}));
    const pnpm=process.env.STAGING_CLEANUP_TEST_PNPM||process.env.npm_execpath;
    assert.ok(pnpm,'Run this lifecycle check through the pinned pnpm runner or provide STAGING_CLEANUP_TEST_PNPM.');
    const executable=process.execPath,prefix=[pnpm];
    const options={cwd:f.source,env:lifecycleEnvironment(f.context,pnpm),encoding:'utf8',timeout:15000,maxBuffer:64000};
    const install=spawnSync(executable,[...prefix,'install','--offline','--ignore-scripts','--force'],options);
    assert.equal(install.error,undefined);assert.equal(install.status,0,install.stderr+install.stdout);
    const layout=JSON.parse(await readFile(join(f.modules,'.modules.yaml'),'utf8'));
    assert.equal(layout.storeDir,f.store,'the real install must use only this fixture home');
    const result=spawnSync(executable,[...prefix,'run','build'],options);
    assert.equal(result.error,undefined);assert.equal(result.signal,null);assert.equal(result.status,0,result.stderr+result.stdout);
    assert.equal(await exists(f.modules),false);assert.equal(await exists(f.store),false);
    assert.equal(await exists(join(f.context.home,'keep')),true);assert.equal(await exists(join(f.context.tmp,'keep')),true);
  } finally {await f.close();}
}

test('pnpm 11.25 lifecycle finishes after the child removes its own install and store',checkPnpmLifecycle);

test('inherited CI pnpm home and store configuration cannot redirect the isolated fixture install',async()=>{
  const foreign=await mkdtemp('/dev/shm/staging-cleanup-foreign-config-');
  const overrides={PNPM_HOME:join(foreign,'pnpm-bin'),XDG_DATA_HOME:join(foreign,'xdg-data'),pnpm_config_store_dir:join(foreign,'pnpm-store'),npm_config_store_dir:join(foreign,'npm-store'),npm_config_userconfig:join(foreign,'redirect.npmrc')};
  const original=Object.fromEntries(Object.keys(overrides).map(key=>[key,process.env[key]]));
  try {
    await writeFile(overrides.npm_config_userconfig,`store-dir=${join(foreign,'configured-store')}\n`,{mode:0o600});
    Object.assign(process.env,overrides);
    const env=lifecycleEnvironment({home:'/fixture/home',tmp:'/fixture/tmp'},'/fixed/pnpm.mjs');
    for(const key of Object.keys(overrides))assert.equal(Object.hasOwn(env,key),false);
    await checkPnpmLifecycle();
    assert.deepEqual(await readdir(foreign),['redirect.npmrc'],'none of the inherited destinations may be created or used');
  } finally {
    for(const [key,value] of Object.entries(original)) {if(value===undefined)delete process.env[key];else process.env[key]=value;}
    await rm(foreign,{recursive:true,force:true});
  }
});
