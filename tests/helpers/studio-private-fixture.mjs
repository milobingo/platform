import {execFile} from 'node:child_process';
import {mkdtemp, rm, chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import {ensureProtectedDirectory} from '../../scripts/studio-3d/private-file.mjs';

const execFileAsync = promisify(execFile);

async function setFixtureAcl(path, script) {
  const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const command = Buffer.from(`$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; ${script}`, 'utf16le').toString('base64');
  await execFileAsync(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', command], {
    env: {...process.env, MILO_TEST_PRIVATE_PATH:path}, timeout:10000, windowsHide:true,
  });
}

export async function makeStudioPrivateFixture(prefix) {
  if (process.platform !== 'win32') return mkdtemp(join(tmpdir(), prefix));
  const directory = join(tmpdir(), prefix + randomUUID());
  try {
    await ensureProtectedDirectory(directory);
    return directory;
  } catch (error) {
    await rm(directory, {recursive:true, force:true});
    throw error;
  }
}

export async function grantFixtureEveryoneRead(path) {
  if (process.platform !== 'win32') {
    await chmod(path, 0o644);
    return;
  }
  await setFixtureAcl(path, `
    $path = $env:MILO_TEST_PRIVATE_PATH
    $item = if ([IO.Directory]::Exists($path)) { [IO.DirectoryInfo]::new($path) } else { [IO.FileInfo]::new($path) }
    $acl = $item.GetAccessControl()
    $everyone = [Security.Principal.SecurityIdentifier]::new('S-1-1-0')
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($everyone, 'ReadAndExecute', 'Allow'))
    $item.SetAccessControl($acl)
  `);
}
