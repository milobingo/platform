/** Explicit local-file materialization only. No app API, host write, login,
 * provider, pairing, process or inherited completed show step is performed. */
import {open,lstat,readFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {readV51PrivateJson} from './rehearsal-private-json.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
import {v51R4IssuedBinding,v51R4RuntimeConfigurations} from './rehearsal-r4-binding.mjs';
async function write(file,value){const f=await open(file,'wx',0o600);try{await f.writeFile(JSON.stringify(value,null,2)+'\n');await f.sync();}finally{await f.close();}}
export async function materializeV51R4Runtime(raw,{now=Date.now()}={}){
 check(raw?.version===1&&raw.confirmNewR4LocalFiles===true&&typeof raw.workDirectory==='string'&&raw.workDirectory.startsWith('/')&&resolve(raw.workDirectory)===raw.workDirectory&&raw.workDirectory.endsWith('/full-runtime-r4'),'v51_r4_materialize_scope');
 const d=await lstat(raw.workDirectory);check(d.isDirectory()&&!d.isSymbolicLink()&&d.uid===process.getuid()&&!(d.mode&0o077),'v51_r4_materialize_private_directory');
 for(const field of ['installedFile','authorityFile','preservationFile','telemetrySecretFile','runtimeManifestFile'])check(typeof raw[field]==='string'&&raw[field].startsWith('/')&&resolve(raw[field])===raw[field]&&raw[field].startsWith(raw.workDirectory+'/'),'v51_r4_materialize_source_path');
 const [installed,authority,preservation,secret,runtimeManifest]=await Promise.all(['installedFile','authorityFile','preservationFile','telemetrySecretFile','runtimeManifestFile'].map(k=>readV51PrivateJson(raw[k],{maximumBytes:200000})));
 check(runtimeManifest?.profile==='vlampie-v51-r4-private-runtime-source-pin'&&runtimeManifest.baseCommit===raw.provenance?.helpers&&runtimeManifest.repositorySourceModified===false&&runtimeManifest.scopeExtended===false&&createHash('sha256').update(await readFile(raw.runtimeManifestFile)).digest('hex')===raw.provenance.runtimeManifestSha256,'v51_r4_materialize_runtime_manifest');
 const binding=v51R4IssuedBinding({installed,authority,preservation},{now});check(['gameId','marker','ownerId','generation','clientId','instanceId','expiresAt'].every(k=>runtimeManifest[k]===binding[k]),'v51_r4_materialize_runtime_binding');const files=v51R4RuntimeConfigurations(binding,{workDirectory:raw.workDirectory,receiverDirectory:raw.receiverDirectory,provenance:raw.provenance,telemetrySecret:secret?.secret},{now});
 // The complete plan is checked before the first local write. A prior uncertain
 // attempt is not overwritten or resumed automatically.
 for(const name of ['materialize-intent.json',...Object.keys(files),'materialize-completed.json']){try{await lstat(join(raw.workDirectory,name));check(false,'v51_r4_materialize_existing_file');}catch(error){if(error.code!=='ENOENT')throw error;}}
 const intent={version:1,gameId:binding.gameId,generation:binding.generation,expiresAt:binding.expiresAt,at:now,installationSha256:binding.installationSha256,authoritySha256:binding.authoritySha256,preservationSha256:binding.preservationSha256,files:Object.keys(files),serverWrites:0,providerRequests:0,processesStarted:0,scopeExtended:false};
 await write(join(raw.workDirectory,'materialize-intent.json'),intent);for(const [name,value]of Object.entries(files))await write(join(raw.workDirectory,name),value);
 const receipt={...intent,status:'local-configurations-materialized-from-actual-receipts',runtimeStarted:false};await write(join(raw.workDirectory,'materialize-completed.json'),receipt);const folder=await open(raw.workDirectory,'r');try{await folder.sync();}finally{await folder.close();}return receipt;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{check(process.argv.length===4&&process.argv[3]==='--materialize','v51_r4_materialize_usage');const config=await readV51PrivateJson(resolve(process.argv[2]));process.stdout.write(JSON.stringify(await materializeV51R4Runtime(config))+'\n');}catch(error){process.stderr.write(JSON.stringify({version:1,materialized:false,code:error.safeCode||'v51_r4_materialize_unconfirmed',automaticRetry:false,credentialsPrinted:false})+'\n');process.exitCode=1;}}
