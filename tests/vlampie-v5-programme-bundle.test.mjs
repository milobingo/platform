import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile,readFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {build} from 'esbuild';
import {buildPrivateProgramme} from '../scripts/vlampie-v5/build-private-programme.mjs';
import {readPrivateFile} from '../scripts/studio-3d/private-file.mjs';
import {readPrivateFile as legacyReadPrivateFile} from '../scripts/studio-3d/sidecar.mjs';
import {grantFixtureEveryoneRead,makeStudioPrivateFixture} from './helpers/studio-private-fixture.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
async function execute(file,args=[]){return new Promise((ok,bad)=>{const child=spawn(process.execPath,[file,...args],{stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',data=>{stdout+=data;});child.stderr.on('data',data=>{stderr+=data;});child.once('error',bad);const timer=setTimeout(()=>child.kill('SIGKILL'),15000);child.once('exit',(code,signal)=>{clearTimeout(timer);ok({code,signal,stdout,stderr});});});}
test('extracted pure reader preserves the existing sidecar export and private-file guards',async t=>{
 const directory=await makeStudioPrivateFixture('v5-pure-file-');t.after(()=>rm(directory,{recursive:true,force:true}));const path=join(directory,'fixture.json'),oversized=join(directory,'oversized');await writeFile(path,'  {"synthetic":true}  \n',{mode:0o600});assert.equal(legacyReadPrivateFile,readPrivateFile);assert.equal(await readPrivateFile(path),'{"synthetic":true}');await grantFixtureEveryoneRead(path);await assert.rejects(readPrivateFile(path),process.platform==='win32'?/Windows ACL/:/mode 0600/);await writeFile(oversized,Buffer.alloc(65537),{mode:0o600});await assert.rejects(readPrivateFile(oversized),/too large/);
});
test('executed programme bundle runs only its own entry; no imported sidecar or result tool can start',async t=>{
 const directory=await makeStudioPrivateFixture('v5-programme-bundle-');t.after(()=>rm(directory,{recursive:true,force:true}));const output=join(directory,'output');const built=await buildPrivateProgramme(output);assert.ok(built);const entry=join(output,'run.mjs'),config=join(directory,'invalid-owned-fixture.json');await writeFile(config,JSON.stringify({version:1,testOnly:true,ready:false,deliberatelyInvalidFixture:true}),{mode:0o600});
 const result=await execute(entry,[config]);assert.equal(result.signal,null);assert.equal(result.code,1);assert.equal(result.stdout,'');assert.deepEqual(JSON.parse(result.stderr),{ok:false,code:'programme_runtime_failed',status:null,serverCode:null,credentialsPrinted:false,gameStatePreserved:true});
 const code=await readFile(entry,'utf8');for(const unwanted of ['A sidecar configuration is required.','The grant must be bound to one show','The native artifact is not bound to this exact official result.'])assert.equal(code.includes(unwanted),false,'unrelated CLI dependency is absent: '+unwanted);
 const dependencyCheck=await build({entryPoints:[resolve(root,'scripts/vlampie-v5/private-programme.mjs')],platform:'node',bundle:true,format:'esm',write:false,packages:'external',metafile:true,logLevel:'silent'});assert.equal(Object.keys(dependencyCheck.metafile.inputs).some(path=>path.endsWith('/sidecar.mjs')||path.endsWith('/result-artifacts.mjs')),false);assert.equal(Object.keys(dependencyCheck.metafile.inputs).some(path=>path.endsWith('/private-file.mjs')),true);
});
