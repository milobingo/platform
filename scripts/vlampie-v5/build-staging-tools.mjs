import {build} from 'esbuild';
import {mkdir,readFile,chmod,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

/** Includes locked dependencies: /opt must not depend on a global node_modules. */
export async function buildStagingV5Tools(directory){
 const output=resolve(directory);await mkdir(output,{recursive:true,mode:0o700});const files=[];
 for(const [entry,name]of[['staging-broadcast-fixture.mjs','fixture.mjs'],['staging-result-driver-cli.mjs','result.mjs'],['staging-broadcast-fixture-r2.mjs','fixture-r2.mjs'],['staging-result-driver-r2-cli.mjs','result-r2.mjs'],['staging-broadcast-fixture-r3.mjs','fixture-r3.mjs'],['staging-result-driver-r3-cli.mjs','result-r3.mjs'],['staging-broadcast-fixture-r4.mjs','fixture-r4.mjs']]){
  const outfile=resolve(output,name);await build({entryPoints:['scripts/vlampie-v5/'+entry],bundle:true,format:'esm',platform:'node',target:'node24',external:['pg-native'],banner:{js:"import {createRequire as v5CreateRequire} from 'node:module';const require=v5CreateRequire(import.meta.url);"},outfile});
  await chmod(outfile,0o600);const bytes=await readFile(outfile);files.push({name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 const receipt={version:1,node:'24.18.0',dependencies:'package.json and pnpm-lock.yaml; bundled except optional pg-native',files};await writeFile(resolve(output,'build.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600});return receipt;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){if(process.argv.length!==3)throw Error('Usage: node scripts/vlampie-v5/build-staging-tools.mjs /private/output');console.log(JSON.stringify(await buildStagingV5Tools(process.argv[2])));}
