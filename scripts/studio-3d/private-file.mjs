/** Pure private-file reader. Safe to bundle into another CLI; no entry point. */
import {lstat,mkdir,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const execFileAsync=promisify(execFile),MAX_PRIVATE_FILE=64*1024;
const problem=message=>Object.assign(new Error(message),{status:500});

const checkAcl = `
$ErrorActionPreference = 'Stop'
$me = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$trusted = @($me, 'S-1-5-18', 'S-1-5-32-544')
function Check-PrivateAcl($path) {
 $attributes = [IO.File]::GetAttributes($path)
 if ($attributes -band [IO.FileAttributes]::ReparsePoint) { exit 2 }
 if ($attributes -band [IO.FileAttributes]::Directory) { $acl = [IO.Directory]::GetAccessControl($path) }
 else { $acl = [IO.File]::GetAccessControl($path) }
 $descriptor = [Security.AccessControl.RawSecurityDescriptor]::new($acl.GetSecurityDescriptorBinaryForm(), 0)
 if ($null -eq $descriptor.DiscretionaryAcl -or $descriptor.Owner.Value -notin $trusted) { exit 2 }
 foreach ($rule in $acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier])) {
  if ($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Value -notin $trusted) { exit 2 }
 }
}
Check-PrivateAcl $env:MILO_PRIVATE_PATH
if ($env:MILO_PRIVATE_CHILDREN) {
 $checked = @{}
 foreach ($name in $env:MILO_PRIVATE_CHILDREN.Split('|')) {
  $child = $env:MILO_PRIVATE_PATH
  foreach ($part in $name.Split('/')) {
   $child = [IO.Path]::Combine($child, $part)
   if ($checked.ContainsKey($child)) { continue }
   try { Check-PrivateAcl $child }
   catch [IO.FileNotFoundException] { break }
   $checked[$child] = $true
  }
 }
}
exit 0
`;

async function runWindowsAclScript(path, script, children = []) {
 const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
 try {
  // Pass the path as data. Never interpolate a path into the command.
  const command = Buffer.from(`$ProgressPreference = 'SilentlyContinue'; ${script}`, 'utf16le').toString('base64');
  await execFileAsync(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', command], {
   env: {...process.env, MILO_PRIVATE_PATH:resolve(path), MILO_PRIVATE_CHILDREN:children.join('|')}, timeout:12000, windowsHide:true,
  });
 } catch (error) {
  const message = error.code === 2 ? 'Private path has a broad or untrusted Windows ACL.' : 'The private Windows ACL could not be verified.';
  throw problem(message);
 }
}

export async function assertPrivateWindowsAcl(path, children = []) {
 if (process.platform !== 'win32') return;
 if(children.length>128||children.some(name=>typeof name!=='string'||name.length>240||
  name.split('/').some(part=>part.endsWith('.')||!/^[a-z0-9._-]+$/i.test(part))))throw problem('Invalid private Windows child name.');
 await runWindowsAclScript(path, checkAcl, children);
}

export async function ensureProtectedDirectory(path) {
 if (process.platform === 'win32') {
  // Create the directory with its final DACL. An existing directory is only inspected.
  await runWindowsAclScript(path, `
$ErrorActionPreference = 'Stop'
$path = $env:MILO_PRIVATE_PATH
if (-not (Test-Path -LiteralPath $path)) {
 $parent = [IO.Path]::GetDirectoryName($path)
 if (-not [IO.Directory]::Exists($parent)) { exit 3 }
 $acl = [Security.AccessControl.DirectorySecurity]::new()
 $acl.SetAccessRuleProtection($true, $false)
 $owner = [Security.Principal.WindowsIdentity]::GetCurrent().User
 $acl.SetOwner($owner)
 foreach ($sid in @($owner.Value, 'S-1-5-18', 'S-1-5-32-544')) {
  $identity = [Security.Principal.SecurityIdentifier]::new($sid)
  $rule = [Security.AccessControl.FileSystemAccessRule]::new($identity, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
  $acl.AddAccessRule($rule)
 }
 [IO.Directory]::CreateDirectory($path, $acl) | Out-Null
}
if (-not [IO.Directory]::Exists($path)) { exit 3 }
${checkAcl}
`);
  return;
 }
 await mkdir(path,{mode:0o700}).catch(error=>{if(error.code!=='EEXIST')throw error;});
 const entry=await lstat(path);
 if(!entry.isDirectory()||(entry.mode&0o077)||process.getuid&&entry.uid!==process.getuid())throw problem('Private directory must be owned and have mode 0700.');
}

export async function readPrivateFile(path){
 const entry=await lstat(path);
 if(!entry.isFile()||(process.platform==='win32' ? entry.nlink!==1 : (entry.mode&0o077)||(process.getuid&&entry.uid!==process.getuid())))throw problem(process.platform==='win32' ? 'Private configuration must be an owned private regular file.' : 'Private configuration must be an owned regular file with mode 0600.');
 if(entry.size>MAX_PRIVATE_FILE)throw problem('Private configuration is too large.');
 await assertPrivateWindowsAcl(path);
 return (await readFile(path,'utf8')).trim();
}
