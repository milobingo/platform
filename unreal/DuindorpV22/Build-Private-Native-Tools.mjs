#!/usr/bin/env node
/** Builds private operators only; does not launch or connect to a runtime. */
import {build} from 'esbuild';
import {mkdir,lstat,realpath,readFile,writeFile,chmod} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {PRIVATE_NATIVE_BUILD} from '../../scripts/vlampie-v5/private-native-targets.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function buildPrivateNativeTools(destination){
 const output=resolve(destination);await mkdir(output,{mode:0o700,recursive:true});
 const info=await lstat(output);if(info.isSymbolicLink()||!info.isDirectory()||info.uid!==process.getuid()||(info.mode&0o777)!==0o700||await realpath(output)!==output)throw Error('Private native tools require an owned canonical 0700 directory');
 const files=[];
 async function record(name,source){const bytes=await readFile(join(output,name));files.push({name,source,sha256:hash(bytes),bytes:bytes.length});}
 for(const [source,name]of[
  ['unreal/DuindorpV22/Import-Private-Staging-Grants.mjs','Import-Private-Staging-Grants.mjs'],
  ['unreal/DuindorpV22/tests/sample-native-receipt.mjs','sample-native-receipt.mjs'],
  ['scripts/vlampie-v5/private-native-receipt.mjs','private-native-receipt.mjs'],
  ['unreal/DuindorpV22/tests/duplicate-native-result.mjs','duplicate-native-result.mjs']
 ]){
  await build({entryPoints:[join(root,source)],outfile:join(output,name),bundle:true,format:'esm',platform:'node',target:'node24',logLevel:'silent'});
  await chmod(join(output,name),0o600);await record(name,source);
 }
 for(const [source,name]of[
  ...['private_native_targets.py','private-jpeg-capture.py','observe-native-rehearsal.py','observe-native-media.py','observe-programme-origin.py','measure-private-capture.py','restart-private-native.py'].map(name=>['unreal/DuindorpV22/tests/'+name,name]),
  ...['studio-3d/sidecar.mjs','studio-3d/private-file.mjs','vlampie-v5/adapter.mjs','vlampie-v5/native-controls.mjs','vlampie-v5/result-artifacts.mjs','vlampie-v5/geometry-worker.mjs','vlampie-v5/geometry-sandbox.py','vlampie-v5/duplicate-result-probe.mjs','vlampie-v5/private-fixture-targets.mjs','vlampie-v5/vendor/duindorp-v22-20261215/source-v22.json'].map(name=>['scripts/'+name,'scripts/'+name]),
  ['scripts/vlampie-v5/private-native-targets.json','private-native-targets.json'],
  ['unreal/DuindorpV22/Start-Private-Rehearsal.sh','Start-Private-Rehearsal.sh'],
  ['unreal/DuindorpV22/runtime-deps/dependency-manifest.json','runtime-deps/dependency-manifest.json']
 ]){
  const path=join(output,name);await mkdir(dirname(path),{mode:0o700,recursive:true});await writeFile(path,await readFile(join(root,source)),{mode:name.endsWith('.sh')?0o700:0o600});await record(name,source);
 }
 const manifest={version:1,nativeBuildSha256:PRIVATE_NATIVE_BUILD,node:'24.18.0',sessionStarted:false,networkUsed:false,files};
 await writeFile(join(output,'native-tools-build.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600});return manifest;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){if(process.argv.length!==3)throw Error('Usage: node Build-Private-Native-Tools.mjs /private/output');console.log(JSON.stringify(await buildPrivateNativeTools(process.argv[2])));}
