/** Offline isolated R4 programme build. No publish, provider or grant action. */
import {build} from 'esbuild';
import {open,mkdir,readFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {V51_R4} from './rehearsal-r4-binding.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),sha=b=>createHash('sha256').update(b).digest('hex');
async function put(file,bytes){const f=await open(file,'wx',0o600);try{await f.writeFile(bytes);await f.sync();}finally{await f.close();}}
export async function buildPrivateProgramme(directory){
 if(typeof directory!=='string'||!directory.startsWith('/')||resolve(directory)!==directory)throw Error('Use a new private absolute R4 programme directory.');
 // Non-recursive creation makes every build immutable and preserves all failed
 // candidates; this action never overwrites an earlier executable or manifest.
 await mkdir(directory,{mode:0o700});const files=[],sources=new Map();
 for(const [entry,name,platform]of [['scripts/vlampie-v5/private-programme-browser-r4.mjs','publisher.js','browser'],['scripts/load/browser-probe.mjs','receiver.js','browser'],['scripts/vlampie-v51/private-full-strip-candidate-r4-entry.mjs','run.mjs','node']]){
  const result=await build({absWorkingDir:root,entryPoints:[entry],bundle:true,format:'esm',platform,target:platform==='node'?'node24':'chrome156',external:platform==='node'?['playwright-core','@playwright/test']:[],...(platform==='node'?{define:{'import.meta.url':JSON.stringify('file:///vlampie-v51-r4-programme-library-only')}}:{}),metafile:true,write:false,logLevel:'silent'}),bytes=result.outputFiles[0].contents;
  await put(resolve(directory,name),bytes);files.push({name,bytes:bytes.length,sha256:sha(bytes)});for(const path of Object.keys(result.metafile.inputs)){if(path.includes('node_modules/'))continue;const content=await readFile(resolve(root,path));sources.set(path,{bytes:content.length,sha256:sha(content)});}
 }
 const manifest={version:1,gameId:V51_R4.gameId,marker:V51_R4.marker,origin:V51_R4.origin,sourceOnly:true,scopeIssuedByBuild:false,generation:null,expiresAt:null,processesStarted:0,providerRequests:0,productionChanged:false,libraryCliGuardsInert:true,files,sources:Object.fromEntries([...sources].sort(([a],[b])=>a.localeCompare(b)))};await put(resolve(directory,'build.json'),JSON.stringify(manifest,null,2)+'\n');const d=await open(directory,'r');try{await d.sync();}finally{await d.close();}return manifest;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{if(process.argv.length!==3)throw Error();const m=await buildPrivateProgramme(resolve(process.argv[2]));process.stdout.write(JSON.stringify({version:1,built:true,gameId:m.gameId,scopeIssuedByBuild:false,files:m.files,processesStarted:0,providerRequests:0})+'\n');}catch{process.stderr.write(JSON.stringify({version:1,built:false,credentialsPrinted:false,scopeIssuedByBuild:false})+'\n');process.exitCode=1;}}
