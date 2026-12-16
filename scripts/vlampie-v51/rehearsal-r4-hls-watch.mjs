/** R4 source-only variant of rehearsal-hls-watch.mjs; original SHA256 95b1e05878e01b57fe0750e17f15c05d7e9a7e43a02527693a19d0de2ab6ab5f. No R2 runtime bytes are changed. */
/** Bounded private decoder coordinator. Starts no broadcast and never mutates
 * game state: waits for the real committed qualifying ball and normal TAKE. */
import {open,lstat,realpath,readdir,rename,unlink,link} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {hostname} from 'node:os';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {v51R4RuntimeScope as v51FullRuntimeScope} from './rehearsal-r4-binding.mjs';
import {v51HlsRehearsalConfig,runV51HlsRehearsal} from './rehearsal-r4-hls.mjs';
import {commonNtpClockBounds} from '../vlampie-v5/private-clock-bounds.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const R4='6927c706-5b2c-4170-8499-9d9a90af449e',ORIGIN='https://milo-staging.dgwebservices.nl';
const path=v=>typeof v==='string'&&v.startsWith('/')&&resolve(v)===v&&!v.includes('\0'),uuid=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v||'');
export function v51HlsWatchConfig(c,{now=Date.now()}={}){
 check(c?.version===1&&c.gameId===R4&&c.origin===ORIGIN&&v51FullRuntimeScope(c,{now})&&c.expiresAt>now+150000&&c.realParticipants===0&&c.syntheticFamilies===true&&path(c.workDirectory)&&c.workDirectory.endsWith('/full-runtime-r4')&&c.showJournalFile===join(c.workDirectory,'show-journal/rehearsal.json')&&c.portsJournalFile===join(c.workDirectory,'show-journal/full-show-ports.json')&&c.pointerFile===join(c.workDirectory,'hls-first-native-observation.json')&&c.firstWindowConfigFile===join(c.workDirectory,'hls-window1-config.json')&&c.secondWindowConfigFile===join(c.workDirectory,'hls-window2-config.json'),'v51_hls_watch_scope');return c;
}
export function v51HlsQualifyingMarker(journal,c,{now=Date.now()}={}){
 const b=journal?.binding;check(b?.gameId===c.gameId&&b.generation===c.generation&&b.expiresAt===c.expiresAt,'v51_hls_watch_journal_binding');
 const value=journal.steps?.['goal-3-0']?.firstQualifyingBall;if(!value)return null;
 check(value.firstQualifyingBall===true&&uuid(value.epoch)&&uuid(value.commit?.token)&&Number.isSafeInteger(value.commit.number)&&value.commit.number>=1&&value.commit.number<=75&&Number.isSafeInteger(value.commit.index)&&value.commit.index>=1&&value.commit.index<=75&&Number.isSafeInteger(value.commit.at)&&value.commit.at<=now+500&&Number.isSafeInteger(value.notBefore)&&value.notBefore<=value.commit.at&&now-value.commit.at<=60000,'v51_hls_watch_qualifying_stale');
 return {version:1,gameId:c.gameId,generation:c.generation,notBefore:value.notBefore,committedAt:value.commit.at,commitId:value.commit.token,epoch:value.epoch,actualOfficialCommit:true};
}
export function v51HlsSecondWindowAt({source3DAt,holdStartedAt,now=Date.now()}){
 check(Number.isSafeInteger(source3DAt)&&Number.isSafeInteger(holdStartedAt)&&holdStartedAt<=source3DAt+1000&&source3DAt<=now+500,'v51_hls_watch_take_time');
 // The first window already spent the ordinary claim window in 2D. Start the
 // second early enough to overlap despite its real decoder warmup, never later
 // than10s after actual3D and never by predicting or repeating the result.
 return Math.max(source3DAt,Math.min(source3DAt+10000,holdStartedAt+55000));
}
export function v51HlsClockPair(pair,c,{now=Date.now()}={}){
 check(pair?.version===1&&pair.gameId===c.gameId&&pair.marker===c.marker&&pair.generation===c.generation&&pair.expiresAt===c.expiresAt&&Number.isSafeInteger(pair.recordedAt)&&pair.recordedAt<=now+500&&now-pair.recordedAt<=240000,'v51_hls_watch_clock_pair');
 commonNtpClockBounds(pair.receiverProbe,pair.sourceProbe,{now});return {receiver:pair.receiverProbe,source:pair.sourceProbe,recordedAt:pair.recordedAt};
}
async function readPrivate(file,max=4*1024*1024){check(path(file),'v51_hls_watch_path');const f=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);try{const st=await f.stat();check(st.isFile()&&st.uid===process.getuid()&&st.nlink===1&&(st.mode&0o777)===0o600&&st.size>2&&st.size<=max&&await realpath(file)===file,'v51_hls_watch_private_file');return JSON.parse(await f.readFile('utf8'));}finally{await f.close();}}
async function privateDir(file){const st=await lstat(file);check(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o777)===0o700&&await realpath(file)===file,'v51_hls_watch_directory');}
async function atomicPrivate(file,value,{replace=false}={}){const temporary=file+'.'+randomUUID()+'.tmp',f=await open(temporary,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);try{await f.writeFile(JSON.stringify(value)+'\n');await f.sync();}finally{await f.close();}try{if(replace)await rename(temporary,file);else await link(temporary,file);const d=await open(dirname(file),constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);try{await d.sync();}finally{await d.close();}}finally{await unlink(temporary).catch(()=>{});}}
export function v51HlsClockArchiveFiles(names){const files=names.filter(n=>/^\d+\.json$/.test(n)).sort((a,b)=>Number(b.slice(0,-5))-Number(a.slice(0,-5)));check(files.length&&files.length<=96,'v51_hls_watch_clock_missing');return files;}
async function pairFiles(c,windowConfig){const dir=join(c.workDirectory,'clock-samples');await privateDir(dir);const files=v51HlsClockArchiveFiles(await readdir(dir));const pair=v51HlsClockPair(await readPrivate(join(dir,files[0]),131072),c);await atomicPrivate(windowConfig.receiverClockFile,pair.receiver);await atomicPrivate(windowConfig.sourceClockFile,pair.source);return pair.recordedAt;}
/** Caller must explicitly start the ordinary own HLS feed beforehand. This
 * process only starts two normal receive-only decoders and records their real
 * progress; timeout/failure leaves the official result untouched. */
export async function runV51HlsWatch(raw,{signal,onStatus=value=>process.stdout.write(JSON.stringify(value)+'\n')}={}){
 const c=v51HlsWatchConfig(raw);check(hostname()==='codex-worker-01','v51_hls_watch_dev_host');await privateDir(c.workDirectory);const startedAt=Date.now(),reportFile=join(c.workDirectory,'hls-watch-attempt-'+startedAt+'.json'),report={version:1,gameId:c.gameId,generation:c.generation,startedAt,scopeExtended:false,gameActions:0,publisher:false,physicalDevices:false,windows:[]};let lock,first;
 const live=()=>check(!signal?.aborted&&Date.now()<c.expiresAt-130000,'v51_hls_watch_expired'),sleep=()=>delay(250,undefined,{signal});
 try{
  const lockFile=join(c.workDirectory,'hls-watch.lock');lock=await open(lockFile,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);await lock.writeFile(JSON.stringify({version:1,pid:process.pid,gameId:c.gameId,generation:c.generation,expiresAt:c.expiresAt})+'\n');await lock.sync();
  const [one,two]=await Promise.all([readPrivate(c.firstWindowConfigFile),readPrivate(c.secondWindowConfigFile)]);for(const w of [one,two]){v51HlsRehearsalConfig(w);check(w.gameId===c.gameId&&w.generation===c.generation&&w.expiresAt===c.expiresAt,'v51_hls_watch_window_binding');await privateDir(w.workRoot);}
  let marker;while(!marker){live();try{marker=v51HlsQualifyingMarker(await readPrivate(c.showJournalFile),c);}catch(error){if(error.code!=='ENOENT')throw error;}if(!marker)await sleep();}report.qualifyingBall={...marker};await onStatus({version:1,gameId:c.gameId,generation:c.generation,stage:'qualifying-ball-observed',committedAt:marker.committedAt,gameActions:0});
  report.firstClockAt=await pairFiles(c,one);let pointer;first=runV51HlsRehearsal(one,{signal,onPrepared:async value=>{pointer={version:1,gameId:c.gameId,generation:c.generation,expiresAt:c.expiresAt,configFile:c.firstWindowConfigFile,progressFile:value.progressFile};await atomicPrivate(c.pointerFile,pointer);await onStatus({version:1,gameId:c.gameId,generation:c.generation,stage:'first-decoder-prepared',at:Date.now(),gameActions:0});}}).then(value=>{report.windows[0]={finishedAt:Date.now(),...value};return value;},error=>{report.windows[0]={finishedAt:Date.now(),failed:true,safeCode:error.safeCode||'v51_hls_unconfirmed',attempt:error.attempt};return null;});
  let source3DAt,holdStartedAt;while(!source3DAt||!holdStartedAt){live();check(!report.windows[0]?.failed,'v51_hls_watch_first_decoder_failed');if(pointer){try{const p=await readPrivate(pointer.progressFile);if(p.stage==='measuring')holdStartedAt=Date.parse(p.holdStartedAt);}catch(error){if(error.code!=='ENOENT')throw error;}}
   try{const j=await readPrivate(c.portsJournalFile);check(j.binding?.gameId===c.gameId&&j.binding.generation===c.generation&&j.binding.expiresAt===c.expiresAt,'v51_hls_watch_ports_binding');const result=Object.values(j.results||{}).find(r=>Number.isSafeInteger(r.source3DAt));source3DAt=result?.source3DAt;}catch(error){if(error.code!=='ENOENT')throw error;}if(!source3DAt||!holdStartedAt){check(!report.windows[0],'v51_hls_watch_first_decoder_ended_before_take');await sleep();}}
  const secondAt=v51HlsSecondWindowAt({source3DAt,holdStartedAt});report.firstHoldStartedAt=holdStartedAt;report.actualSource3DAt=source3DAt;report.secondWindowScheduledAt=secondAt;while(Date.now()<secondAt){live();await sleep();}
  report.secondClockAt=await pairFiles(c,two);await onStatus({version:1,gameId:c.gameId,generation:c.generation,stage:'second-decoder-starting',at:Date.now(),actualSource3DAt:source3DAt,gameActions:0});try{report.windows[1]={...await runV51HlsRehearsal(two,{signal}),finishedAt:Date.now()};}catch(error){report.windows[1]={finishedAt:Date.now(),failed:true,safeCode:error.safeCode||'v51_hls_unconfirmed',attempt:error.attempt};}
  await first;report.finishedAt=Date.now();report.completeAvPassed=report.windows.length===2&&report.windows.every(w=>w?.completeAvPassed===true);return report;
 }catch(error){report.failedAt=Date.now();report.safeCode=error.safeCode||'v51_hls_watch_unconfirmed';throw error;}
 finally{await first?.catch(()=>{});await atomicPrivate(reportFile,report);if(lock){const st=await lock.stat();await lock.close();try{const current=await lstat(join(c.workDirectory,'hls-watch.lock'));if(current.ino===st.ino&&current.dev===st.dev)await unlink(join(c.workDirectory,'hls-watch.lock'));}catch(error){if(error.code!=='ENOENT')throw error;}}}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{check(process.argv.length===3,'v51_hls_watch_usage');const result=await runV51HlsWatch(await readPrivate(resolve(process.argv[2])),{signal:abort.signal});process.stdout.write(JSON.stringify(result)+'\n');if(!result.completeAvPassed)process.exitCode=1;}catch(error){process.stderr.write(JSON.stringify({version:1,confirmed:false,code:error.safeCode||'v51_hls_watch_unconfirmed',gameActions:0,credentialsPrinted:false})+'\n');process.exitCode=1;}}
