/** Pure private-file reader. Safe to bundle into another CLI; no entry point. */
import {lstat,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const execFileAsync=promisify(execFile),MAX_PRIVATE_FILE=64*1024;
const problem=message=>Object.assign(new Error(message),{status:500});
export async function readPrivateFile(path){
 const entry=await lstat(path);
 if(!entry.isFile()||(process.platform!=='win32'&&((entry.mode&0o077)||(process.getuid&&entry.uid!==process.getuid()))))throw problem('Private configuration must be an owned regular file with mode 0600.');
 if(process.platform==='win32'){
  // The path is passed through the environment, never interpolated into PowerShell.
  const script='$ErrorActionPreference="Stop"; $acl=Get-Acl -LiteralPath $env:MILO_PRIVATE_FILE; $me=[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value; foreach($r in $acl.Access){ if($r.AccessControlType -eq "Allow"){ $sid=$r.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value; if($sid -ne $me -and $sid -ne "S-1-5-18" -and $sid -ne "S-1-5-32-544"){ exit 2 } } }; exit 0';
  await execFileAsync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{env:{...process.env,MILO_PRIVATE_FILE:resolve(path)},timeout:5000}).catch(()=>{throw problem('Private configuration has a broad Windows ACL.');});
 }
 if(entry.size>MAX_PRIVATE_FILE)throw problem('Private configuration is too large.');
 return (await readFile(path,'utf8')).trim();
}
