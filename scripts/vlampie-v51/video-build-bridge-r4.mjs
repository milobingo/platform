import {build} from 'esbuild';
import {mkdir,readFile,chmod,writeFile,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

// Imported CLI modules must keep their original module identity after bundling.
// Only the selected entry may execute a process.argv main block.
export async function buildVideoBridge(directory){
 const output=resolve(directory);await mkdir(output,{recursive:false,mode:0o700});const files=[];
 for(const [entry,name]of[['scripts/studio-3d/sidecar.mjs','sidecar.mjs'],['scripts/vlampie-v5/adapter-r4.mjs','adapter.mjs'],['scripts/vlampie-v5/geometry-worker.mjs','geometry-worker.mjs']]){
  const selected=resolve(entry),outfile=resolve(output,name);
  await build({entryPoints:[selected],outfile,bundle:true,format:'esm',platform:'node',target:'node24',banner:{js:"import {createRequire as v51CreateRequire} from 'node:module';const require=v51CreateRequire(import.meta.url);"},plugins:[{name:'isolate-imported-main',setup(b){b.onLoad({filter:/\.mjs$/},async args=>{if(args.path===selected)return;const source=await readFile(args.path,'utf8');return{contents:source.replace(/if\s*\(process\.argv\[1\]\s*&&\s*import\.meta\.url\s*===\s*pathToFileURL\(resolve\(process\.argv\[1\]\)\)\.href\s*\)/g,'if (false)'),loader:'js'};});}}]});
  await chmod(outfile,0o600);const bytes=await readFile(outfile);files.push({name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 await mkdir(resolve(output,'vendor/duindorp-v22-20261215'),{recursive:true,mode:0o700});await copyFile('scripts/vlampie-v5/vendor/duindorp-v22-20261215/source-v22.json',resolve(output,'vendor/duindorp-v22-20261215/source-v22.json'));await chmod(resolve(output,'vendor/duindorp-v22-20261215/source-v22.json'),0o600);
 const sandbox=resolve(output,'geometry-sandbox.py');await copyFile('scripts/vlampie-v5/geometry-sandbox.py',sandbox);await chmod(sandbox,0o600);const bytes=await readFile(sandbox);files.push({name:'geometry-sandbox.py',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
 const receipt={version:1,profile:'vlampie-v51-r4-native-source-only',gameId:'6927c706-5b2c-4170-8499-9d9a90af449e',scopeIssuedByBuild:false,processesStarted:0,node:process.version,importedCliEntrypoints:'disabled; selected entry only',files};await writeFile(resolve(output,'tools-build.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});return receipt;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)console.log(JSON.stringify(await buildVideoBridge(process.argv[2])));
