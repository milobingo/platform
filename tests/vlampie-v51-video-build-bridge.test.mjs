import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {buildVideoBridge} from '../scripts/vlampie-v51/video-build-bridge.mjs';

test('standalone native bridge executes only its selected CLI and includes the pinned source contract',async()=>{
 const root=await mkdtemp(join(tmpdir(),'vlampie-v51-bridge-test-'));await chmod(root,0o700);
 try{
  const receipt=await buildVideoBridge(join(root,'tools'));
  for(const entry of receipt.files){const raw=await readFile(join(root,'tools',entry.name));assert.equal(createHash('sha256').update(raw).digest('hex'),entry.sha256);}
  assert.deepEqual(await readFile(join(root,'tools/vendor/duindorp-v22-20261215/source-v22.json')),await readFile('scripts/vlampie-v5/vendor/duindorp-v22-20261215/source-v22.json'));
  const config=join(root,'config.json');await writeFile(config,'{}',{mode:0o600});
  const result=spawnSync(process.execPath,[join(root,'tools/adapter.mjs'),config],{encoding:'utf8'});
  assert.equal(result.status,1);assert.match(result.stderr,/Invalid show\/engine\/generation binding/);
  assert.doesNotMatch(result.stderr,/Sidecar startup failed|geometry worker configuration|listening on/);
  assert.equal(result.stdout,'');
 }finally{await rm(root,{recursive:true,force:true});}
});
