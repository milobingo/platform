/** R3-only telemetry builder; no upload or runtime start. */
import {build} from 'esbuild';
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
/** An explicit entry calls only telemetry's CLI. All standalone-library URL
 * guards are inert; no imported native inspection CLI may execute in a bundle. */
export async function buildV51TelemetryBundle(destination){
 check(typeof destination==='string'&&destination.startsWith('/')&&resolve(destination)===destination&&destination.endsWith('.mjs'),'v51_telemetry_bundle_path');
 const result=await build({absWorkingDir:root,entryPoints:['scripts/vlampie-v51/rehearsal-r3-telemetry-entry.mjs'],bundle:true,platform:'node',format:'esm',target:'node24',external:['playwright-core','@playwright/test'],define:{'import.meta.url':JSON.stringify('file:///vlampie-v51-r3-library-only')},write:false,metafile:true,logLevel:'silent'}),bytes=result.outputFiles[0].contents;
 check(bytes.length<131072,'v51_telemetry_bundle_size');await writeFile(destination,bytes,{mode:0o600,flag:'wx'});return {version:1,destination,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),libraryEntryInert:true,inputs:Object.keys(result.metafile.inputs),providerRequests:0,credentialsPrinted:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{check(process.argv.length===3,'v51_telemetry_bundle_usage');process.stdout.write(JSON.stringify(await buildV51TelemetryBundle(resolve(process.argv[2])))+'\n');}catch{process.stderr.write(JSON.stringify({version:1,code:'v51_telemetry_bundle_unconfirmed',credentialsPrinted:false})+'\n');process.exitCode=1;}}
