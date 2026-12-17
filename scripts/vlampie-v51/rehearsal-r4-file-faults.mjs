import {createV51R4ContinuityOrder} from './rehearsal-r4-continuity-order.mjs';
/** Exact R4 variant, prepared offline. Original R2 implementation remains unchanged. */
import {PRIVATE_FIXTURE_ACCOUNTS} from '../vlampie-v5/private-fixture-targets.mjs';
import {rehearsalBinding,v51RehearsalHooks} from './rehearsal-r4-show.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
import {readV51PrivateJson} from './rehearsal-private-json.mjs';
import {v51R4RuntimeScope as v51FullRuntimeScope} from './rehearsal-r4-binding.mjs';
import {v51ExpectedInterruption,V51_EIGHTH_FAULT} from './rehearsal-r4-eighth-interruption.mjs';
import {createV51EighthFileHandover} from './rehearsal-r4-eighth-file-handover.mjs';
import {createV51SafeFaultHandover,V51_SAFE_FAULTS} from './rehearsal-r4-safe-fault-handover.mjs';
import {createV51TelemetryObserver} from './rehearsal-r4-telemetry.mjs';

/** Validate an explicit plan; never insert incidents into an existing journal.
 * Both process incidents run only after the seventh completed official result.
 * Read-only second-tab/reload or other ordinary hooks keep their existing place. */
export function v51FileFaultPlan(raw,{now=Date.now()}={}){
 const config={...raw,accounts:PRIVATE_FIXTURE_ACCOUNTS},binding=rehearsalBinding(config,{now});
 check(config.gameId==='6927c706-5b2c-4170-8499-9d9a90af449e'&&v51FullRuntimeScope(config)&&v51ExpectedInterruption(config),'v51_file_fault_scope');
 const hooks=v51RehearsalHooks(config);for(const name of V51_SAFE_FAULTS)check(hooks.afterGoal.some(h=>h.roundIndex===2&&h.goalIndex===0&&h.incidents.includes(name)),'v51_file_fault_checkpoint_missing');
 return {config,binding,hooks};
}

/** Inert, DEV-only composition. It creates private request files when the
 * ordinary show reaches the configured checkpoints. No process transport,
 * credentials in requests, automatic signals, login or grant issuance. */
export async function createV51FileFaults({config:raw,directory,extraFaults={},observeNative,observeOutput,beforeProcessFault,signal,now=Date.now,sleep,readState,fetchImpl}={}){
 const {config,binding}=v51FileFaultPlan(raw,{now:now()});
 check(extraFaults&&Object.getPrototypeOf(extraFaults)===Object.prototype&&Object.entries(extraFaults).every(([name,fn])=>!V51_SAFE_FAULTS.includes(name)&&name!==V51_EIGHTH_FAULT&&typeof fn==='function')&&(!beforeProcessFault||typeof beforeProcessFault==='function'),'v51_file_fault_override');
 let telemetry;try{
  if(!observeNative||!observeOutput){const value=await readV51PrivateJson(config.telemetryFile,{maximumBytes:16384});check(value.gameId===binding.gameId&&value.marker===binding.marker&&value.generation===binding.generation&&value.expiresAt===binding.expiresAt&&value.origin===config.origin,'v51_file_fault_telemetry_binding');telemetry=createV51TelemetryObserver(value,{signal,now,...(sleep?{sleep}:{}),...(fetchImpl?{fetchImpl}:{})});}
  const dependencies={config,directory,now,...(sleep?{sleep}:{})},safe=await createV51SafeFaultHandover({...dependencies,observeNative:observeNative||(()=>telemetry.readNative()),observeOutput:observeOutput||(()=>telemetry.readOutput()),...(readState?{readState}:{})}),eighth=await createV51EighthFileHandover(dependencies);
  const continuity=createV51R4ContinuityOrder({binding,config,directory,now,...(sleep?{sleep}:{}),signal}),prepared=new Set();async function safeWithPreparation(input){return continuity.runProcessFault(input,async()=>{if(!prepared.has(input.name)){await beforeProcessFault?.(input);prepared.add(input.name);}return safe(input);});}
  return {faults:{...extraFaults,...Object.fromEntries(V51_SAFE_FAULTS.map(name=>[name,safeWithPreparation])),[V51_EIGHTH_FAULT]:eighth},binding,continuity,dispose:async()=>{await telemetry?.dispose();}};
 }catch(error){await telemetry?.dispose();throw error;}
}

/** Explicit function invocation only. Importing the module never starts a show.
 * Default ordinary faults and the two existing call-failure routes stay in the
 * full runner. Critical file faults cannot be overridden through this wrapper. */
export async function runV51FullWithFileFaults(config,{directory,extraFaults={},beforeOfficialBallRecovery,signal,log,...dependencies}={}){
 check(beforeOfficialBallRecovery===undefined||typeof beforeOfficialBallRecovery==='function','v51_file_fault_recovery_callback');
 const files=await createV51FileFaults({config,directory,extraFaults,signal,...dependencies});
 try{const {runV51FullRehearsal}=await import('./rehearsal-r4-full.mjs');return await runV51FullRehearsal(config,{action:'run',signal,log,overrides:{faults:files.faults,beforeAdditionalCallFaults:files.continuity.beforeAdditionalCallFaults,observeSoak:files.continuity.observeSoak,...(beforeOfficialBallRecovery?{beforeOfficialBallRecovery}:{})}});}finally{await files.dispose();}
}
