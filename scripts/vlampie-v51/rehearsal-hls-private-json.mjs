import {open,lstat,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve} from 'node:path';

/** Preserve HLS file guards while handling a real atomic replacement between
 * open and fstat. Only an unlinked inode with a different, equally private
 * replacement permits reopening; malformed data and access failures do not. */
export async function readStrictHlsJson(file,maximumBytes=4*1024*1024,{
 openFile=open,lstatFile=lstat,realpathFile=realpath,minimumBytes=3,
 failureCode='v51_hls_watch_private_file'
}={}){
 const fail=()=>{throw Object.assign(Error('Strict private HLS file required'),{safeCode:failureCode});};
 if(!['v51_hls_watch_private_file','v51_hls_private_file'].includes(failureCode))throw TypeError('Unknown HLS file context');
 if(typeof file!=='string'||!file.startsWith('/')||resolve(file)!==file||file.includes('\0')||!Number.isSafeInteger(maximumBytes)||maximumBytes<3||maximumBytes>4*1024*1024||![2,3].includes(minimumBytes))fail();
 const valid=s=>s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o777)===0o600&&s.size>=minimumBytes&&s.size<=maximumBytes;
 for(let attempt=0;attempt<3;attempt++){
  const input=await openFile(file,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
   const st=await input.stat();if(!valid(st))fail();
   if(st.nlink===0){
    let next,canonical;try{next=await lstatFile(file);canonical=await realpathFile(file);}catch{fail();}
    if(!valid(next)||next.nlink!==1||(next.ino===st.ino&&next.dev===st.dev)||canonical!==file)fail();
    continue;
   }
   if(st.nlink!==1||await realpathFile(file)!==file)fail();
   return JSON.parse(await input.readFile('utf8'));
  }finally{await input.close();}
 }
 throw Object.assign(Error('Actual HLS file replaced repeatedly'),{safeCode:failureCode.replace(/file$/,'replaced')});
}
