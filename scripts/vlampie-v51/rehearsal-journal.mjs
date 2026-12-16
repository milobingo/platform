import {createHash,randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {open,lstat,realpath,mkdir,rename,unlink,rmdir} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';

export const rehearsalHash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const rehearsalError=code=>Object.assign(Error('De besloten V5.1-repetitie is niet bevestigd.'),{safeCode:code});
export const rehearsalRequire=(condition,code)=>{if(!condition)throw rehearsalError(code);};
/** Private durable intent before any external mutation. A stale lock is never
 * stolen; the operator must first establish that its recorded PID is gone. */
export async function openRehearsalJournal(directory){
 rehearsalRequire(typeof directory==='string'&&directory.startsWith('/')&&resolve(directory)===directory,'v51_journal_path');
 const st=await lstat(directory);rehearsalRequire(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&!(st.mode&0o077)&&await realpath(directory)===directory,'v51_journal_directory');
 const lock=join(directory,'rehearsal.lock');await mkdir(lock,{mode:0o700});let closed=false;
 async function write(name,value){
  rehearsalRequire(!closed&&/^[a-z][a-z0-9-]{0,80}$/.test(name),'v51_journal_name');
  const destination=join(directory,name+'.json'),temporary=destination+'.'+randomUUID()+'.tmp';
  try{const prior=await lstat(destination);rehearsalRequire(prior.isFile()&&!prior.isSymbolicLink()&&prior.nlink===1&&prior.uid===process.getuid()&&!(prior.mode&0o077),'v51_journal_file');}catch(error){if(error.code!=='ENOENT')throw error;}
  const file=await open(temporary,constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW|constants.O_WRONLY,0o600);
  try{await file.writeFile(JSON.stringify(value,null,2)+'\n');await file.sync();}finally{await file.close();}
  try{await rename(temporary,destination);const parent=await open(dirname(destination),constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);try{await parent.sync();}finally{await parent.close();}}finally{await unlink(temporary).catch(()=>{});}
 }
 async function read(name){
  rehearsalRequire(!closed&&/^[a-z][a-z0-9-]{0,80}$/.test(name),'v51_journal_name');
  const file=await open(join(directory,name+'.json'),constants.O_RDONLY|constants.O_NOFOLLOW);
  try{const info=await file.stat();rehearsalRequire(info.isFile()&&info.nlink===1&&info.uid===process.getuid()&&!(info.mode&0o077)&&info.size<=8*1024*1024,'v51_journal_file');return JSON.parse(await file.readFile('utf8'));}finally{await file.close();}
 }
 try{await write('lock-owner',{version:1,pid:process.pid,startedAt:Date.now(),directory,automaticTakeover:false});}catch(error){await rmdir(lock);throw error;}
 return {read,write,close:async()=>{if(closed)return;closed=true;await rmdir(lock);}};
}
