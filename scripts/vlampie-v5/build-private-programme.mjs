import {build} from 'esbuild';
import {mkdir,chmod} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function buildPrivateProgramme(directory){
 const output=resolve(directory);await mkdir(output,{recursive:true,mode:0o700});
 for(const [entry,name,platform] of [['scripts/vlampie-v5/private-programme-browser.mjs','publisher.js','browser'],['scripts/load/browser-probe.mjs','receiver.js','browser'],['scripts/vlampie-v5/private-programme.mjs','run.mjs','node']]){
  const outfile=resolve(output,name);await build({entryPoints:[entry],outfile,bundle:true,format:'esm',platform,target:platform==='node'?'node24':'chrome156',external:platform==='node'?['playwright-core','@playwright/test']:[]});await chmod(outfile,0o600);
 }
 return {directory:output,files:['publisher.js','receiver.js','run.mjs']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){if(process.argv.length!==3)throw Error('Usage: node scripts/vlampie-v5/build-private-programme.mjs /private/output');console.log(JSON.stringify(await buildPrivateProgramme(process.argv[2])));}
