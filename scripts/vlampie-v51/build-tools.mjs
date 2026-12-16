import {build} from 'esbuild';
import {mkdir,readFile,writeFile,chmod} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
/** Includes pg's CJS bridge and suppresses only the legacy fixture CLI entry.
 * Imported model/factory functions still run normally; exactly the selected
 * V5.1 administrative entry handles the arguments. */
export const V51_NODE_BANNER="import {createRequire as v51CreateRequire} from 'node:module';const require=v51CreateRequire(import.meta.url);globalThis[Symbol.for('vlampie.v5.private-broadcast-helper-entry')]=true;";
export async function buildV51Tools(directory){
 const root=resolve(directory);await mkdir(root,{mode:0o700,recursive:true});const files=[];
 for(const [entry,name]of [['fixture-host.mjs','fixture-host.mjs'],['rehearsal-result-cli.mjs','result.mjs']]){
  const outfile=resolve(root,name),result=await build({entryPoints:['scripts/vlampie-v51/'+entry],bundle:true,format:'esm',platform:'node',target:'node24',external:['pg-native'],banner:{js:V51_NODE_BANNER},metafile:true,outfile,logLevel:'silent'});await chmod(outfile,0o600);
  const data=await readFile(outfile),sources={};for(const path of Object.keys(result.metafile.inputs))if(!path.startsWith('node_modules/'))sources[path]=createHash('sha256').update(await readFile(path)).digest('hex');
  files.push({name,sha256:createHash('sha256').update(data).digest('hex'),bytes:data.length,sources});
 }
 const receipt={version:1,node:process.version,banner:V51_NODE_BANNER,files};await writeFile(resolve(root,'build.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});return receipt;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){if(process.argv.length!==3)throw Error('Use one new private build directory.');console.log(JSON.stringify(await buildV51Tools(process.argv[2])));}
