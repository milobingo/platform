// Actual local subprocess, no private config or network listener.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {buildV51TelemetryBundle} from '../scripts/vlampie-v51/build-r3-telemetry.mjs';
const execute=promisify(execFile);
test('executing the R3 telemetry bundle runs one CLI and never an imported native CLI',async t=>{const dir=await mkdtemp(join(tmpdir(),'v51-r3-telemetry-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'run.mjs'),manifest=await buildV51TelemetryBundle(file);assert(manifest.libraryEntryInert);assert(manifest.inputs.some(n=>n.endsWith('video-native-observation-r3.mjs')));assert(!manifest.inputs.some(n=>n.endsWith('/video-native-observation.mjs')));try{await execute(process.execPath,[file],{timeout:8000});assert.fail('missing config must refuse');}catch(e){assert.equal(e.code,1);assert.equal(e.stdout,'');const lines=e.stderr.trim().split('\n');assert.equal(lines.length,1);assert.equal(JSON.parse(lines[0]).code,'v51_telemetry_unconfirmed');assert(!e.stderr.includes('native observation'));}});
