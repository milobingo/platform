import test from 'node:test';
import assert from 'node:assert/strict';
import {buildV51Tools} from '../scripts/vlampie-v51/build-tools.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
test('bundled V5.1 entries run once, initialize pg and refuse the development host before side effects',async t=>{
 const root=await mkdtemp(join(tmpdir(),'vlampie-v51-cli-'));t.after(()=>rm(root,{recursive:true,force:true}));const receipt=await buildV51Tools(root);assert.equal(receipt.files.length,2);
 for(const file of receipt.files){const args=file.name==='fixture-host.mjs'?['inspect','d4d434d0-1339-475c-b207-36c41fbbb735']:['d4d434d0-1339-475c-b207-36c41fbbb735','inspect'];const p=spawnSync(process.execPath,[join(root,file.name),...args],{encoding:'utf8'});assert.equal(p.status,1);assert.equal(p.stdout,'');const lines=p.stderr.trim().split('\n');assert.equal(lines.length,1,p.stderr);assert.ok(!p.stderr.includes('Dynamic require'));assert.ok(!p.stderr.includes('De besloten V5-fixture'));assert.equal(JSON.parse(lines[0]).credentialsPrinted,false);}
});
