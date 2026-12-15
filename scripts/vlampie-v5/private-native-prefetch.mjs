/** At most one read overlaps the current decode; never a growing frame queue. */
export async function runNativeFramePrefetch({read,apply,current,onError=()=>{},dispose=()=>{},cancel=()=>{},now=()=>performance.now(),sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),intervalMs=33}){
 if(typeof read!=='function'||typeof apply!=='function'||typeof current!=='function'||!Number.isFinite(intervalMs)||intervalMs<1||intervalMs>1000)throw Error('Invalid bounded native frame pipeline.');
 const receive=()=>Promise.resolve().then(()=>current()?read():null).then(value=>({value}),error=>({error}));
 let pending=receive();
 try{
  while(current()){
   const began=now(),result=await pending;pending=null;
   if(!current()){if(!result.error)dispose(result.value);break;}
   // Start only one subsequent read before decoding this frame. Its result stays
   // in this promise until the current decode is finished; there is no queue.
   pending=receive();
   try{if(result.error)onError(result.error);else if(result.value!==null)await apply(result.value);}catch(error){if(current())onError(error);}
   if(current())await sleep(Math.max(1,intervalMs-(now()-began)));
  }
 }finally{
  cancel();
  // A stopped browser run cannot commit a late frame or leak a bitmap returned
  // by a reader that completed despite its AbortSignal.
  if(pending)void pending.then(result=>{if(!result.error)dispose(result.value);});
 }
}
