import {readFile,lstat,writeFile,rename} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readV51RuntimeJson} from './rehearsal-full.mjs';
import {rehearsalHash,rehearsalRequire as check} from './rehearsal-journal.mjs';
import {v51FullRuntimeScope} from './rehearsal-targets.mjs';
import {readV51PrivateJson} from './rehearsal-private-json.mjs';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const GAME='25adab81-caf4-4f25-b6c0-2cc3a30ba93a';
const CALL_ACTIONS=new Set(['prepare','ring','cue-invite']);
// Journal writers replace files atomically. An already opened, unlinked inode
// is discarded and reopened only when its replacement is a different, equally
// private regular file. Permission, link, path and size failures stay fatal.
export const readV51CheckpointJson=readV51PrivateJson;
export function v51CheckpointRequestBlocked({url,method,body},binding){
 let parsed;try{parsed=new URL(url);}catch{return false;}
 return parsed.origin==='https://milo-staging.dgwebservices.nl'&&parsed.pathname==='/api/live-calls'&&method==='POST'&&body?.gameId===GAME&&body.gameId===binding.gameId&&body.clientId===binding.clientId&&body.role==='host'&&CALL_ACTIONS.has(body.action);
}
export function v51FirstRoundCheckpoint(journal,ports,binding){
 if(!journal||!ports||rehearsalHash(journal.binding)!==rehearsalHash(binding)||rehearsalHash(ports.binding)!==rehearsalHash(binding)||Object.keys(journal.officialResults||{}).length!==3)return null;
 const goals=[0,1,2].map(index=>journal.steps?.['goal-3-'+index]);if(goals.some(goal=>goal?.status!=='geslaagd'))return null;
 const last=goals[2].evidence,picture=ports.results?.[last?.resultId]?.evidence;
 if(!last||!picture||picture.officialResultId!==last.resultId||picture.gameCode!=='stack'||picture.fullAnimation!==true||picture.returned2D!==true||picture.passed!==true||picture.simulated!==false||!picture.recordingSha256?.match(/^[a-f0-9]{64}$/))return null;
 return {version:1,gameId:binding.gameId,generation:binding.generation,resultId:last.resultId,measuredAt:picture.measuredAt,fullAnimation:true,received2D:true,officialResults:3};
}
export function v51CheckpointRunnerTarget(expected,current){
 check(expected?.pid===current?.pid&&Number.isSafeInteger(expected.pid)&&expected.pid>1&&current.uid===process.getuid()&&expected.startTimeTicks===current.startTimeTicks&&expected.cmdlineSha256===current.cmdlineSha256&&current.args.length===2&&current.args[1]===expected.script&&/\/full-runtime\/run-full-attempt[23]\.mjs$/.test(expected.script||''),'v51_checkpoint_runner_changed');return current.pid;
}
export async function keepV51CheckpointGuardUntilRunnerExit(expected,{readRunner=runnerRow,sleep=wait,onWaiting=async()=>{}}={}){
 while(true){
  try{const current=await readRunner(expected.pid);if(current.startTimeTicks!==expected.startTimeTicks)return {originalRunnerExited:true,pidReused:true};}
  catch(error){if(error.code==='ENOENT')return {originalRunnerExited:true,pidReused:false};await onWaiting(error);}
  await sleep(250);
 }
}
async function runnerRow(pid){const directory='/proc/'+pid,st=await lstat(directory),command=await readFile(directory+'/cmdline'),stat=await readFile(directory+'/stat','utf8');return {pid,uid:st.uid,startTimeTicks:stat.slice(stat.lastIndexOf(')')+2).trim().split(/\s+/)[19],cmdlineSha256:createHash('sha256').update(command).digest('hex'),args:command.toString().split('\0').filter(Boolean)};}

/** External stop guard for the original full run only. It never hot-patches a
 * running controller or fabricates a server reply. The request abort exists
 * solely to prevent an untested 50.5s prepared call entering its 45s live limit. */
export async function watchV51FirstRoundCheckpoint(raw,{signal,now=Date.now,sleep=wait}={}){
 const config=await readV51RuntimeJson(raw.configFile),binding=Object.fromEntries(['gameId','marker','ownerId','generation','clientId','instanceId','expiresAt'].map(key=>[key,config[key]]));
 check(v51FullRuntimeScope(binding)&&binding.gameId===GAME&&raw.runner?.pid>1&&/^\d+$/.test(raw.runner.startTimeTicks||'')&&dirname(raw.workDirectory)===config.workDirectory&&/^checkpoint-stop(?:-attempt[4-9])?$/.test(raw.workDirectory.slice(config.workDirectory.length+1))&&raw.runner.script===resolve(raw.runner.script)&&dirname(raw.runner.script)===dirname(raw.configFile)&&(!raw.startGateFile||raw.startGateFile===join(dirname(raw.configFile),'run-full-attempt3-go.json'))&&now()<binding.expiresAt,'v51_checkpoint_scope');
 v51CheckpointRunnerTarget(raw.runner,await runnerRow(raw.runner.pid));const {mkdir}=await import('node:fs/promises');await mkdir(raw.workDirectory,{mode:0o700});
 const state={version:1,gameId:GAME,generation:binding.generation,startedAt:now(),runner:raw.runner,reason:'Prepared speech50.5s exceeds current45s live budget; the call is deliberately not executed.',blockedRequests:[],callExecuted:false,networkFailureClaimed:false,receiverStopped:false};
 async function save(){const temp=join(raw.workDirectory,'status.json.'+randomUUID()+'.tmp');await writeFile(temp,JSON.stringify(state,null,2)+'\n',{mode:0o600,flag:'wx'});await rename(temp,join(raw.workDirectory,'status.json'));}
 const {chromium}=await import('@playwright/test'),meta=await readV51RuntimeJson(config.ownerBrowserFile),browser=await chromium.connectOverCDP(meta.cdpEndpoint),page=browser.contexts().flatMap(c=>c.pages()).find(page=>page.url()===config.origin+'/#/vlampie-v5/'+GAME);check(page,'v51_checkpoint_page');
 const pattern=config.origin+'/api/live-calls';let signalSent=false;
 async function route(request){let body;try{body=request.request().postDataJSON();}catch{}if(!v51CheckpointRequestBlocked({url:request.request().url(),method:request.request().method(),body},binding))return request.continue();state.blockedRequests.push({at:now(),action:body.action,gameId:GAME,clientId:binding.clientId,requestId:body.requestId,method:'local-browser-request-abort',serverReplyFabricated:false,privateBodySaved:false});await save();await request.abort('blockedbyclient');}
 await page.route(pattern,route);state.guardInstalledAt=now();await save();if(raw.startGateFile)await writeFile(raw.startGateFile,JSON.stringify({version:1,gameId:GAME,generation:binding.generation,runnerPid:raw.runner.pid,runnerStartTimeTicks:raw.runner.startTimeTicks,guardInstalledAt:state.guardInstalledAt}),{mode:0o600,flag:'wx'});process.stdout.write(JSON.stringify({version:1,stage:'checkpoint-guard-armed',gameId:GAME,generation:binding.generation,runnerPid:raw.runner.pid,callExecutionBlocked:true,networkFailureClaimed:false})+'\n');
 try{
  while(!signal?.aborted&&now()<binding.expiresAt){
   const [journal,ports]=await Promise.all([readV51CheckpointJson(join(config.workDirectory,'rehearsal.json')),readV51CheckpointJson(join(config.workDirectory,'full-show-ports.json'))]),checkpoint=v51FirstRoundCheckpoint(journal,ports,binding);
   if(checkpoint){state.checkpoint=checkpoint;await save();const pid=v51CheckpointRunnerTarget(raw.runner,await runnerRow(raw.runner.pid));process.kill(pid,'SIGTERM');signalSent=true;state.runnerSignalledAt=now();await save();
    const until=now()+20000;while(now()<until){try{await runnerRow(pid);}catch(error){if(error.code==='ENOENT')break;throw error;}await sleep(100);}try{await runnerRow(pid);check(false,'v51_checkpoint_runner_not_stopped');}catch(error){if(error.code!=='ENOENT')throw error;}
    state.runnerStoppedAt=now();const requestId=randomUUID();state.pauseIntent={requestId,at:now()};await save();const paused=await page.evaluate(input=>window.vlampieV51ShowRehearsal.action(input),{name:'pause',paused:true,requestId});check(paused.paused===true&&paused.pending===false&&paused.resultId===null&&!paused.holdId&&paused.roundIndex===0&&paused.goalIndex===2,'v51_checkpoint_pause_failed');state.pausedAt=now();
    const view=await page.evaluate(async gameId=>{const r=await fetch('/api/studio-3d?game='+gameId,{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('Studio status unavailable');return r.json();},GAME);
    if(view.programme?.source!=='2d'){state.return2DIntent={requestId:randomUUID(),at:now()};await save();const result=await page.evaluate(async({gameId,binding,requestId})=>{const r=await fetch('/api/studio-3d?game='+gameId,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Milo-Studio-3D':'1'},body:JSON.stringify({action:'source-take',source:'2d',transition:'cut',durationMs:0,clientId:binding.clientId,instanceId:binding.instanceId,generation:binding.generation,requestId})});return {ok:r.ok,status:r.status};},{gameId:GAME,binding,requestId:state.return2DIntent.requestId});check(result.ok,'v51_checkpoint_return_2d_failed');}
    const finalUntil=now()+15000;let proof;while(now()<finalUntil){const p=await readV51CheckpointJson(join(config.receiverWorkDirectory,'progress.json'));if(p.gameId===GAME&&p.generation===binding.generation&&p.at>now()-1500&&p.lastSample?.source==='2d'&&p.lastSample.lastFrameAt>now()-1500){proof={at:p.at,source:p.lastSample.source,frames:p.lastSample.frames,receiverContinues:!!p.activeRecording};break;}await sleep(100);}check(proof?.receiverContinues,'v51_checkpoint_received_2d_missing');state.finalReceivedPicture=proof;state.status='gestopt-voor-belvoorbereiding';state.finishedAt=now();await save();return state;
   }
   try{v51CheckpointRunnerTarget(raw.runner,await runnerRow(raw.runner.pid));}catch(error){state.status='geblokkeerd-runner-gestopt-voor-checkpoint';state.code=error.code==='ENOENT'?'runner-ended':error.safeCode;await save();throw error;}
   await sleep(40);
  }
  check(false,'v51_checkpoint_interrupted');
 }catch(error){state.status='geblokkeerd';state.signalSent=signalSent;state.code=error.safeCode||error.code||'checkpoint-failed';state.callGuardRetained=true;await save();
  // A measurement failure must not silently release the call guard while the
  // exact runner can still invite. No pre-checkpoint signal or ACK is invented.
  const stopped=await keepV51CheckpointGuardUntilRunnerExit(raw.runner,{sleep});state.guardRetainedUntilRunnerExit=stopped;state.runnerExitObservedAt=now();await save();throw error;}
 finally{await page.unroute(pattern,route);await browser.close();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const abort=new AbortController();for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>abort.abort());try{const result=await watchV51FirstRoundCheckpoint(await readV51RuntimeJson(resolve(process.argv[2])),{signal:abort.signal});process.stdout.write(JSON.stringify({version:1,gameId:GAME,status:result.status,callExecuted:false,receiverStopped:false})+'\n');}catch(error){process.stderr.write(JSON.stringify({version:1,gameId:GAME,stopped:true,code:error.safeCode||error.code||'checkpoint-failed',falseSuccess:false})+'\n');process.exitCode=1;}}
