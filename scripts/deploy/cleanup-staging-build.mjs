import {constants} from 'node:fs';
import {open, lstat, readFile, readdir, readlink, realpath, rmdir, statfs, unlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {userInfo} from 'node:os';
import {dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {spawnSync} from 'node:child_process';

const BASE='/var/lib/dg-build/milobingo-staging';
const BUILD='node scripts/prepare-next.mjs && next build --webpack && node scripts/package-standalone.mjs';
const DIRECTORY=constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW;
const inside=(root,path)=>path===root||(!relative(root,path).startsWith(`..${sep}`)&&relative(root,path)!=='..'&&!isAbsolute(relative(root,path)));
const requireSafe=(ok,message)=>{if(!ok)throw new Error(`Tijdelijke bouwopruiming geweigerd. ${message}`);};

// Pure detection also makes the ordinary CI/local skip boundary independently testable.
export function protectedStagingContext({cwd,env,identity,cgroup}) {
  if(env.CI!=='true'||identity.username!=='build-mil-stg'||identity.uid===0||!cwd.startsWith(`${BASE}/`))return null;
  const match=cwd.match(/^\/var\/lib\/dg-build\/milobingo-staging\/([1-9][0-9]{0,19}-[1-9][0-9]{0,9})-([a-z0-9_]{8})\/source$/);
  requireSafe(match,'Onverwachte stagingbouwmap.');
  const work=dirname(cwd),run=match[1];
  requireSafe(env.HOME===`${work}/home`&&env.TMPDIR===`${work}/tmp`,'HOME of TMPDIR wijkt af.');
  requireSafe(cgroup.trim()===`0::/system.slice/dg-milobingo-protected-build-${run}-build.service`,'Verkeerde beschermde bouwunit.');
  requireSafe(env.npm_lifecycle_event==='build'&&env.npm_lifecycle_script===BUILD,'Onverwachte pnpm-lifecycle.');
  requireSafe(isAbsolute(env.npm_execpath||'')&&!inside(work,resolve(env.npm_execpath)),'Pnpm draait vanuit de tijdelijke bouwmap.');
  return {work,source:cwd,home:env.HOME,tmp:env.TMPDIR,uid:identity.uid,gid:identity.gid,pnpm:env.npm_execpath};
}

const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.mode===b.mode&&a.uid===b.uid&&a.gid===b.gid&&a.size===b.size&&a.mtimeMs===b.mtimeMs;
async function directory(path,uid,gid,privateMode=false) {
  const info=await lstat(path);
  requireSafe(info.isDirectory()&&!info.isSymbolicLink()&&info.uid===uid&&(gid===undefined||info.gid===gid)&&!(info.mode&0o022)&&(!privateMode||!(info.mode&0o077)), 'Onveilige bouwdirectory.');
  requireSafe(await realpath(path)===path,'Directory bevat een symbolische omleiding.');
  return info;
}
async function trustedTool(path) {
  const canonical=await realpath(path);
  for(let current=canonical;;current=dirname(current)) {
    const info=await lstat(current);
    requireSafe(info.uid===0&&!(info.mode&0o022)&&!info.isSymbolicLink(),'Pnpm is geen vaste rootbeheerde tool.');
    if(current==='/')break;
  }
}
async function hashFile(path) {
  const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try {
    const before=await handle.stat(),hash=createHash('sha256');
    requireSafe(before.isFile(),'Verwacht een gewoon bestand.');
    for await(const chunk of handle.createReadStream({autoClose:false}))hash.update(chunk);
    requireSafe(same(before,await handle.stat()),'Bestand veranderde tijdens de controle.');
    return hash.digest('hex');
  } finally {await handle.close();}
}

// All input trees are inspected before the first unlink. Symlinks may only refer
// to the disposable node_modules/store pair or its exact project root. They
// are themselves unlinked, so the project root is never followed or removed.
async function inspectTree(path,{uid,gid,allowedLinks=[],allowedExactLinks=[],independent=false,hashes=false}) {
  const info=await lstat(path);
  requireSafe(info.uid===uid&&info.gid===gid,'Verkeerde eigenaar in de bouwboom.');
  if(info.isSymbolicLink()) {
    const target=await realpath(path);
    requireSafe(allowedLinks.some(root=>inside(root,target))||allowedExactLinks.includes(target),'Symbolische link verlaat de toegestane boom.');
    return {path,info,link:await readlink(path)};
  }
  requireSafe(!(info.mode&0o022),'Schrijfbare bouwinhoud voor andere accounts.');
  if(info.isDirectory()) {
    const children=[];
    for(const name of (await readdir(path)).sort())children.push(await inspectTree(join(path,name),{uid,gid,allowedLinks,allowedExactLinks,independent,hashes}));
    return {path,info,children};
  }
  requireSafe(info.isFile()&&(!independent||info.nlink===1),'Geen zelfstandig gewoon bouwbestand.');
  return {path,info,...(hashes?{hash:await hashFile(path)}:{})};
}
function manifest(tree,root=tree.path,result=[]) {
  result.push([relative(root,tree.path),tree.link!==undefined?'link':tree.children?'directory':'file',tree.link??tree.hash??null,tree.children?null:tree.info.size]);
  for(const child of tree.children||[])manifest(child,root,result);
  return result;
}

// Use directory descriptors for unlink/rmdir so a changed ancestor can never
// redirect removal to a different tree. Each observed entry keeps its inode.
async function removeTree(tree,parentHandle,name) {
  const path=`/proc/self/fd/${parentHandle.fd}/${name}`;
  requireSafe(same(tree.info,await lstat(path)),'Bouwinhoud veranderde na de controle.');
  if(!tree.children) {await unlink(path);return;}
  const handle=await open(path,DIRECTORY);
  try {
    requireSafe(same(tree.info,await handle.stat()),'Bouwdirectory werd vervangen.');
    const names=(await readdir(`/proc/self/fd/${handle.fd}`)).sort();
    requireSafe(JSON.stringify(names)===JSON.stringify(tree.children.map(child=>child.path.split(sep).at(-1))),'Directory-inhoud veranderde na de controle.');
    for(const child of tree.children)await removeTree(child,handle,child.path.split(sep).at(-1));
  } finally {await handle.close();}
  // Its own children changed the directory mtime/size, so only bind the inode.
  const final=await lstat(path);
  requireSafe(final.isDirectory()&&final.dev===tree.info.dev&&final.ino===tree.info.ino,'Bouwdirectory werd tijdens opruimen vervangen.');
  await rmdir(path);
}

// This function takes an already detected context. Exported for filesystem
// fixtures, without an environment switch that could enable production cleanup.
export async function removePackagedBuildInputs(context) {
  const {work,source,home,tmp,uid,gid,pnpm}=context;
  requireSafe(source===join(work,'source')&&home===join(work,'home')&&tmp===join(work,'tmp'),'Geen afzonderlijke tijdelijke bouwmappen.');
  await directory(work,uid,gid,true);
  for(const path of [source,home,tmp])await directory(path,uid,gid,true);
  await trustedTool(pnpm);
  const packageJson=JSON.parse(await readFile(join(source,'package.json'),'utf8'));
  requireSafe(packageJson.packageManager==='pnpm@11.25.0'&&packageJson.scripts?.build===BUILD&&!packageJson.scripts?.postbuild,'Pnpm-buildcontract is gewijzigd.');
  const workspace=await readFile(join(source,'pnpm-workspace.yaml'),'utf8');
  const extraLifecycle=/syncInjectedDepsAfterScripts|sync-injected-deps-after-scripts|injectWorkspacePackages|inject-workspace-packages/i;
  requireSafe(!extraLifecycle.test(workspace)&&!extraLifecycle.test(JSON.stringify(packageJson.pnpm||{})),'Pnpm heeft aanvullende nabewerking.');
  for(const path of [join(source,'.npmrc'),join(home,'.npmrc'),join(home,'.config/pnpm/rc')]) {
    try {requireSafe(!extraLifecycle.test(await readFile(path,'utf8')),'Pnpm heeft aanvullende nabewerking.');}
    catch(error) {if(error.code!=='ENOENT')throw error;}
  }
  const modules=join(source,'node_modules'),store=join(home,'.local/share/pnpm/store/v11');
  await directory(modules,uid,gid);
  const layout=JSON.parse(await readFile(join(modules,'.modules.yaml'),'utf8'));
  requireSafe(layout.packageManager==='pnpm@11.25.0'&&layout.nodeLinker==='isolated'&&layout.virtualStoreDir==='.pnpm'&&layout.storeDir===store&&Object.keys(layout.injectedDeps||{}).length===0,'Pnpm-store is niet uitsluitend van deze tijdelijke bouw.');
  for(const part of ['.local','.local/share','.local/share/pnpm','.local/share/pnpm/store','.local/share/pnpm/store/v11'])await directory(join(home,part),uid,gid);
  const next=join(source,'.next'),standalone=join(next,'standalone');
  await directory(next,uid,gid);
  await directory(standalone,uid,gid);
  for(const entry of ['server.js','.milo/runtime-audit.mjs','.milo/family-book-reminders.mjs','.milo/schema-tables.json']) {
    const info=await lstat(join(standalone,entry));
    requireSafe(info.isFile()&&!info.isSymbolicLink(),'Verpakte runtime is onvolledig.');
  }
  for(const entry of ['public','.next/static','drizzle'])await directory(join(standalone,entry),uid,gid);
  const runtime=await inspectTree(standalone,{uid,gid,allowedLinks:[standalone],independent:true});
  const requireFromRelease=createRequire(join(standalone,'server.js'));
  for(const dependency of ['pg','ws'])requireSafe(inside(standalone,await realpath(requireFromRelease.resolve(dependency))),'Runtime-dependency ligt buiten standalone.');
  const smoke=spawnSync(process.execPath,[join(standalone,'.milo/family-book-reminders.mjs')],{cwd:standalone,env:{NODE_ENV:'production'},encoding:'utf8',timeout:10000,maxBuffer:64000});
  requireSafe(!smoke.error&&!smoke.signal&&smoke.status===1&&!smoke.stdout&&/^Error: Use the protected production runtime and explicit --production\.$/m.test(smoke.stderr||''),'Verpakte worker is niet zelfstandig.');
  const publicSource=await inspectTree(join(source,'public'),{uid,gid,hashes:true});
  const publicTarget=await inspectTree(join(standalone,'public'),{uid,gid,independent:true,hashes:true});
  requireSafe(JSON.stringify(manifest(publicSource))===JSON.stringify(manifest(publicTarget)),'Publieke bronkopie wijkt af van standalone.');
  // These committed proofs are disposable copies from the protected source
  // archive. Original Git/workspace proofs and the sealed artifact stay intact.
  const verification=join(source,'verification');
  await directory(verification,uid,gid);
  const trees=[await inspectTree(modules,{uid,gid,allowedLinks:[modules,store]}),await inspectTree(store,{uid,gid,allowedLinks:[modules,store],allowedExactLinks:[source]}),publicSource,await inspectTree(verification,{uid,gid,allowedLinks:[verification],independent:true})];
  // Keep the inspected artifact descriptor alive throughout disposal. No runtime
  // path is a removal target, including .next/static and the standalone cache.
  const artifactHandle=await open(standalone,DIRECTORY),parents=[];
  try {
    requireSafe(same(runtime.info,await artifactHandle.stat()),'Standalone is vervangen.');
    for(const tree of trees)parents.push(await open(dirname(tree.path),DIRECTORY));
    const before=await statfs(work,{bigint:true});
    for(let i=0;i<trees.length;i++)await removeTree(trees[i],parents[i],trees[i].path.split(sep).at(-1));
    const after=await statfs(work,{bigint:true});
    const current=await lstat(standalone);
    requireSafe(current.dev===runtime.info.dev&&current.ino===runtime.info.ino,'Standalone is vervangen tijdens opruimen.');
    return {status:'cleaned',targets:4,freedBytes:String((after.bavail-before.bavail)*after.bsize)};
  } finally {await artifactHandle.close();for(const handle of parents)await handle.close();}
}

export async function cleanupStagingBuild() {
  const identity=userInfo();
  if(process.env.CI!=='true'||identity.username!=='build-mil-stg'||!process.cwd().startsWith(`${BASE}/`))return {status:'skipped'};
  try {
    requireSafe(process.getuid()===process.geteuid()&&process.getgid()===process.getegid(),'Afwijkende procesidentiteit.');
    const context=protectedStagingContext({cwd:process.cwd(),env:process.env,identity,cgroup:await readFile('/proc/self/cgroup','utf8')});
    if(!context)return {status:'skipped'};
    for(let current=BASE;;current=dirname(current)) {
      await directory(current,0);
      if(current==='/')break;
    }
    return await removePackagedBuildInputs(context);
  } catch(error) {
    // Refusal keeps all not-yet-removed input files. The unchanged native seal
    // capacity check still decides whether enough real space is available.
    return {status:'refused',reason:error.message};
  }
}
