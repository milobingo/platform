import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const result=spawnSync('python3',['-I','tests/check-vlampie-v5-installer.py'],{encoding:'utf8'});
process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');
assert.equal(result.status,0,'Protected V5 installer rollback or retry failed.');
