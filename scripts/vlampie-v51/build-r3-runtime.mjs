/** Offline source packaging. Never installs, logs in, issues, pairs or starts.
 * Runtime access stays closed until a NEW actual R3 scope has been pinned. */
import {readFile,open,mkdir,lstat,symlink,realpath,readdir} from 'node:fs/promises';
import {resolve,dirname,join,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
import {V51_R3} from './rehearsal-r3-binding.mjs';
const repository=fileURLToPath(new URL('../..',import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
export const V51_R3_RUNTIME_ENTRIES=Object.freeze(['rehearsal-r3-pin-runtime.mjs','rehearsal-r3-bootstrap.mjs','rehearsal-r3-clients.mjs','rehearsal-r3-materialize.mjs','rehearsal-r3-normal-cleanup.mjs','build-r3-programme.mjs','video-build-bridge-r3.mjs','rehearsal-r3-registration-preservation.mjs','rehearsal-r3-full.mjs','rehearsal-r3-file-faults.mjs','rehearsal-r3-authority.mjs','rehearsal-r3-auth-refresh.mjs','rehearsal-r3-first-seven-films.mjs','rehearsal-r3-local-receiver.mjs','rehearsal-r3-presenter.mjs','rehearsal-r3-hls-watch.mjs','rehearsal-r3-viewer-keeper.mjs','rehearsal-r3-telemetry.mjs','rehearsal-r3-auth-export.mjs','rehearsal-r3-call-import.mjs','rehearsal-r3-call-cache.mjs','rehearsal-r3-hls-control.mjs','build-r3-telemetry.mjs','rehearsal-fault-soak-gate.mjs','rehearsal-media-inspect.mjs','rehearsal-r3-full-clock.mjs']);
const companions=['scripts/load/browser-probe.mjs','scripts/vlampie-v51/private-full-strip-candidate-r3-entry.mjs','scripts/vlampie-v5/private-programme-browser-r3.mjs','scripts/vlampie-v51/rehearsal-r3-telemetry-entry.mjs','scripts/vlampie-v51/rehearsal-local-receiver-browser.mjs','scripts/vlampie-v51/rehearsal-receiver-browser.mjs','scripts/vlampie-v5/private-clock-ntp.py','scripts/vlampie-v51/video-r3-receiver-stop.py','scripts/vlampie-v51/video-r3-end-cleanup.py','scripts/vlampie-v51/prepare-native-r3-bundle.py','scripts/vlampie-v51/video-r3-resource-sample.py','scripts/vlampie-v51/video-r3-process-control.py','scripts/vlampie-v51/video-postshow-native-preflight.py','scripts/vlampie-v51/video-postshow-native-config.json','scripts/vlampie-v5/geometry-sandbox.py'];
async function put(file,bytes){const f=await open(file,'wx',0o600);try{await f.writeFile(bytes);await f.sync();}finally{await f.close();}}
/** Build a small self-contained source tree, retaining browser companion source
 * paths used by the existing esbuild-at-runtime code. Dependencies are the
 * existing pinned node_modules via an explicit symlink, never a new install. */
export async function buildV51R3Runtime(directory){
 check(typeof directory==='string'&&directory.startsWith('/')&&resolve(directory)===directory,'v51_r3_build_directory');
 const parent=await lstat(dirname(directory));check(parent.isDirectory()&&!parent.isSymbolicLink()&&parent.uid===process.getuid()&&!(parent.mode&0o077),'v51_r3_build_parent');
 const entries=V51_R3_RUNTIME_ENTRIES.map(n=>join(repository,'scripts/vlampie-v51',n));
 for(const file of entries)check((await lstat(file)).isFile(),'v51_r3_build_missing_entry');
 const {build}=await import('esbuild');const graph=await build({entryPoints:[...entries,...['scripts/studio-3d/sidecar.mjs','scripts/vlampie-v5/adapter-r3.mjs','scripts/vlampie-v5/geometry-worker.mjs'].map(n=>join(repository,n)),...companions.filter(n=>n.endsWith('.mjs')).map(n=>join(repository,n))],bundle:true,packages:'external',platform:'node',format:'esm',target:'node24',metafile:true,write:false,outdir:'unused-build-validation',logLevel:'silent'});
 const files=new Map();for(const input of Object.keys(graph.metafile.inputs)){const absolute=resolve(repository,input),name=relative(repository,absolute);check(!name.startsWith('../')&&!name.includes('/node_modules/'),'v51_r3_build_external_source');files.set(name,await readFile(absolute));}
 for(const name of companions)if(!files.has(name))files.set(name,await readFile(join(repository,name)));
 async function includeTree(directory){for(const item of await readdir(join(repository,directory),{withFileTypes:true})){const name=directory+'/'+item.name;check(!item.isSymbolicLink(),'v51_r3_build_source_symlink');if(item.isDirectory()){if(item.name!=='__pycache__')await includeTree(name);}else if(item.isFile())files.set(name,await readFile(join(repository,name)));}}
 await includeTree('unreal/DuindorpV22/runtime-v51-full-r3');await includeTree('scripts/vlampie-v5/vendor/duindorp-v22-20261215');
 // No historical incident-import/recovery execution is an R3 entry point.
 check(!V51_R3_RUNTIME_ENTRIES.some(n=>/observed-ball|official-ball-recovery/.test(n)),'v51_r3_build_historical_entry');
 await mkdir(directory,{mode:0o700});await mkdir(join(directory,'source'),{mode:0o700});
 for(const [name,bytes]of files){await mkdir(dirname(join(directory,'source',name)),{mode:0o700,recursive:true});await put(join(directory,'source',name),bytes);}
 await put(join(directory,'source/package.json'),JSON.stringify({type:'module',private:true})+'\n');
 const dependencyRoot=await realpath(join(repository,'node_modules'));await symlink(dependencyRoot,join(directory,'source/node_modules'));
 const baseCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:repository,encoding:'utf8'}).trim(),graphStatus=execFileSync('git',['status','--porcelain','--',...files.keys()],{cwd:repository,encoding:'utf8'});check(/^[a-f0-9]{40}$/.test(baseCommit),'v51_r3_build_commit');const manifest={version:1,baseCommit,sourceGraphCleanAtBuild:graphStatus.length===0,gameId:V51_R3.gameId,marker:V51_R3.marker,origin:V51_R3.origin,scopeIssued:false,processesStarted:0,providerRequests:0,hostWrites:0,productionChanged:false,node:process.version,sourceOnly:true,generation:null,issuedAt:null,expiresAt:null,dependencies:{existingPinnedNodeModules:true,realpath:dependencyRoot},entries:Object.fromEntries(V51_R3_RUNTIME_ENTRIES.map(name=>[name,join(directory,'source/scripts/vlampie-v51',name)])),files:Object.fromEntries([...files].sort(([a],[b])=>a.localeCompare(b)).map(([name,bytes])=>[name,{bytes:bytes.length,sha256:sha(bytes)}])),runtimeInstructions:'Rebuild after a future actual R3 central scope pin. This UNISSUED package cannot start R3; no previous show completion is inherited.'};
 await put(join(directory,'build.json'),JSON.stringify(manifest,null,2)+'\n');const d=await open(directory,'r');try{await d.sync();}finally{await d.close();}return manifest;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{check(process.argv.length===3,'v51_r3_build_usage');const m=await buildV51R3Runtime(resolve(process.argv[2]));process.stdout.write(JSON.stringify({version:1,built:true,gameId:m.gameId,scopeIssued:false,sourceFiles:Object.keys(m.files).length,processesStarted:0,hostWrites:0,providerRequests:0})+'\n');}catch(error){process.stderr.write(JSON.stringify({version:1,built:false,code:error.safeCode||'v51_r3_build_unconfirmed',scopeIssued:false,credentialsPrinted:false})+'\n');process.exitCode=1;}}
