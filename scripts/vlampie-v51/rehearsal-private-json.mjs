import {open,lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve} from 'node:path';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';

/** Read an exact private JSON path. Atomic writers may unlink the inode after
 * open; only a different equally private regular replacement allows reopening.
 * Permission, symlink, hardlink, owner and size failures never trigger a retry. */
export async function readV51PrivateJson(file,{maximumBytes=8*1024*1024,openFile=open,lstatFile=lstat}={}){
 check(typeof file==='string'&&file.startsWith('/')&&resolve(file)===file,'v51_full_private_path');
 check(Number.isSafeInteger(maximumBytes)&&maximumBytes>0&&maximumBytes<=8*1024*1024,'v51_full_private_size');
 const privateFile=st=>st.isFile()&&st.uid===process.getuid()&&!(st.mode&0o077)&&st.size<=maximumBytes;
 for(let attempt=0;attempt<3;attempt++){
  const input=await openFile(file,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
   const st=await input.stat();check(privateFile(st),'v51_full_private_file');
   if(st.nlink===0){const next=await lstatFile(file);check(privateFile(next)&&next.nlink===1&&(next.ino!==st.ino||next.dev!==st.dev),'v51_full_private_file');continue;}
   check(st.nlink===1,'v51_full_private_file');return JSON.parse(await input.readFile('utf8'));
  }finally{await input.close();}
 }
 check(false,'v51_full_private_replaced');
}
