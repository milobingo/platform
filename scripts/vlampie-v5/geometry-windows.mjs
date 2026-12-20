/** Windows containment for the pinned V22 Node exporter. */
import {execFile} from 'node:child_process';
import {lstat,realpath} from 'node:fs/promises';
import {isAbsolute,join} from 'node:path';
import {promisify} from 'node:util';

const execFileAsync=promisify(execFile);
const emptyVariables=['HOMEDRIVE','HOMEPATH','LOGONSERVER','PATH','SYSTEMDRIVE','TEMP','USERDOMAIN','USERNAME','USERPROFILE'];
const fail=message=>{throw Object.assign(Error(message),{safeForLog:true});};
let verifiedRuntime;

const permissionProbe=`
const fs=require('node:fs'), net=require('node:net');
const denied=action=>{
  try { action(); } catch(error) { if(error.code==='ERR_ACCESS_DENIED') return; }
  process.exit(2);
};
if (!process.versions.node.startsWith('26.') || !process.permission) process.exit(2);
const allowedEmpty=new Set(${JSON.stringify(emptyVariables)});
if(Object.entries(process.env).some(([key,value])=>
  !['SYSTEMROOT','WINDIR'].includes(key) && (!allowedEmpty.has(key)||value!==''))) process.exit(2);
denied(()=>fs.readFileSync(process.execPath));
denied(()=>fs.openSync(process.execPath,'r+'));
denied(()=>require('node:child_process').spawn(process.execPath,['--version']));
denied(()=>new (require('node:worker_threads').Worker)('',{eval:true}));
const networkDenied=error=>{
  if(error.code!=='ERR_ACCESS_DENIED')process.exit(2);
  process.stdout.write(process.versions.node);
};
try {
  const socket=net.createConnection({host:'127.0.0.1',port:9});
  socket.once('error',networkDenied);
  socket.once('connect',()=>{socket.destroy();process.exit(2);});
} catch(error) { networkDenied(error); }
`;

export async function verifyWindowsGeometryRuntime(candidate=process.execPath){
 if(typeof candidate!=='string'||!isAbsolute(candidate))fail('An absolute Windows Node 26 geometry runtime is required.');
 const executable=await realpath(candidate),info=await lstat(executable,{bigint:true});
 if(!info.isFile()||info.size<1n)fail('The Windows geometry runtime is unavailable.');
 const identity=[executable,info.size,info.mtimeNs,info.ctimeNs].join('|');
 if(verifiedRuntime?.identity===identity)return verifiedRuntime;
 const systemRoot=process.env.SystemRoot||'C:\\Windows';
 // libuv supplies these essential variables on Windows if they are omitted.
 // Blank all but the system directory needed by the Windows crypto provider.
 const env=Object.freeze({...Object.fromEntries(emptyVariables.map(key=>[key,''])),SYSTEMROOT:systemRoot,WINDIR:systemRoot});
 let version;
 try{
  const {stdout}=await execFileAsync(executable,['--permission','--eval',permissionProbe],
   {env,windowsHide:true,timeout:30000,maxBuffer:16384});
  version=stdout.trim();
 }catch(error){
  if(error.killed)fail('The Windows geometry permission probe did not finish within 30 seconds.');
  fail('Windows geometry requires Node 26 with verified filesystem, process, worker and network permission denial.');
 }
 if(!/^26\.\d+\.\d+$/.test(version))fail('The Windows geometry permission probe returned an invalid runtime version.');
 verifiedRuntime=Object.freeze({identity,executable,version,env});return verifiedRuntime;
}

export async function windowsProcessIdentity(pid){
 const root=process.env.SystemRoot||'C:\\Windows';
 const powershell=join(root,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const script=`
  $ErrorActionPreference='Stop'
  try { $process=[Diagnostics.Process]::GetProcessById([int]$env:VLAMPIE_GEOMETRY_PID) }
  catch [ArgumentException] { exit 0 }
  try { [Console]::Write($process.StartTime.ToUniversalTime().Ticks) }
  finally { $process.Dispose() }
  exit 0
 `;
 let identity;
 try{
  const {stdout}=await execFileAsync(powershell,['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],
   {env:{SYSTEMROOT:root,VLAMPIE_GEOMETRY_PID:String(pid)},windowsHide:true,timeout:10000,maxBuffer:16384});
  identity=stdout.trim();
 }catch{fail('The Windows geometry process identity could not be verified.');}
 if(!identity)return null;
 if(!/^\d{17,19}$/.test(identity))fail('The Windows geometry process identity could not be verified.');
 return identity;
}
