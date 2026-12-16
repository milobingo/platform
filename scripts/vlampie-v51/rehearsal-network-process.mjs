import {v51FullRuntimeScope,v51FullRehearsalTarget} from './rehearsal-targets.mjs';
import {PRIVATE_FIXTURE_ACCOUNTS,PRIVATE_FIXTURE_ORIGIN} from '../vlampie-v5/private-fixture-targets.mjs';
/** Owned synthetic Chromium NetworkService only. No host firewall, global
 * process search, browser kill, SDK disconnect or application API exists here. */
import {readFile,lstat,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
const HASH=/^[a-f0-9]{64}$/;
export function v51NetworkServiceTarget(meta,rows,{uid=process.getuid(),binding}={}){
 // The already-running first full show predates the marker metadata field.
 // Its original exact generation/expiry pin remains the sole legacy case.
 const scoped=meta?.marker===undefined&&meta?.gameId==='25adab81-caf4-4f25-b6c0-2cc3a30ba93a'&&meta.generation===6&&meta.expiresAt===1797433053321?{...meta,marker:v51FullRehearsalTarget(meta.gameId)?.marker}:meta;
 const owned=meta?.ownedBrowser;check(v51FullRuntimeScope(scoped)&&meta.origin===PRIVATE_FIXTURE_ORIGIN&&(!binding||['gameId','marker','generation','expiresAt'].every(key=>scoped[key]===binding[key]))&&owned?.role==='family'&&[0,1].includes(owned.familyIndex)&&meta.accountId===PRIVATE_FIXTURE_ACCOUNTS[owned.familyIndex+1].id&&owned.uid===uid&&Number.isSafeInteger(owned.pid)&&owned.pid>1&&/^\d+$/.test(owned.startTimeTicks||'')&&HASH.test(owned.cmdlineSha256||'')&&typeof owned.syntheticAudioFile==='string'&&owned.syntheticAudioFile.startsWith('/')&&Array.isArray(rows)&&rows.length<=200,'v51_network_process_scope');
 const root=rows.find(p=>p.pid===owned.pid);check(root?.uid===uid&&root.startTimeTicks===owned.startTimeTicks&&root.cmdlineSha256===owned.cmdlineSha256&&root.args.includes('--use-file-for-fake-audio-capture='+owned.syntheticAudioFile)&&!root.args.some(a=>a.startsWith('--type=')),'v51_network_process_browser_changed');
 const allowed=new Set([root.pid]);for(let i=0;i<rows.length;i++)for(const p of rows)if(p.uid===uid&&allowed.has(p.ppid)&&BigInt(p.startTimeTicks)>=BigInt(root.startTimeTicks))allowed.add(p.pid);
 const candidates=rows.filter(p=>p.pid!==root.pid&&allowed.has(p.pid)&&p.uid===uid&&p.args.includes('--type=utility')&&p.args.includes('--utility-sub-type=network.mojom.NetworkService'));
 check(candidates.length===1,'v51_network_process_single_child');return {browserPid:root.pid,pid:candidates[0].pid,uid,startTimeTicks:candidates[0].startTimeTicks,cmdlineSha256:candidates[0].cmdlineSha256,method:'own-family-chromium-network-service-crash',nicDisconnect:false,hostFirewallChanged:false};
}
async function processRow(pid){check(Number.isSafeInteger(pid)&&pid>1,'v51_network_process_pid');const directory='/proc/'+pid,st=await lstat(directory),command=await readFile(directory+'/cmdline'),stat=await readFile(directory+'/stat','utf8'),fields=stat.slice(stat.lastIndexOf(')')+2).trim().split(/\s+/);return {pid,ppid:Number(fields[1]),uid:st.uid,startTimeTicks:fields[19],cmdlineSha256:createHash('sha256').update(command).digest('hex'),args:command.toString().split(/\0|\s+/).filter(Boolean)};}
export async function readV51OwnedBrowserProcesses(meta){const rows=[],queue=[meta?.ownedBrowser?.pid],seen=new Set();while(queue.length){const pid=queue.shift();if(seen.has(pid))continue;check(seen.size<200,'v51_network_process_tree_size');seen.add(pid);let row;try{row=await processRow(pid);}catch(error){if(error.code==='ENOENT')continue;throw error;}check(row.uid===process.getuid(),'v51_network_process_uid');rows.push(row);let tasks=[];try{tasks=await readdir('/proc/'+pid+'/task');}catch(error){if(error.code!=='ENOENT')throw error;}check(tasks.length<=500,'v51_network_process_thread_size');for(const task of tasks){check(/^\d+$/.test(task),'v51_network_process_thread');let children='';try{children=await readFile('/proc/'+pid+'/task/'+task+'/children','utf8');}catch(error){if(error.code!=='ENOENT'&&error.code!=='ESRCH')throw error;}for(const child of children.trim().split(/\s+/).filter(Boolean)){const id=Number(child);check(Number.isSafeInteger(id)&&id>1,'v51_network_process_child');queue.push(id);}}}return rows;}
export async function crashV51OwnedFamilyNetwork(meta,{now=Date.now,signal,binding}={}){
 check(!signal?.aborted&&meta?.expiresAt>now(),'v51_network_process_expired');const target=v51NetworkServiceTarget(meta,await readV51OwnedBrowserProcesses(meta),{binding}),current=await processRow(target.pid);check(current.uid===target.uid&&current.startTimeTicks===target.startTimeTicks&&current.cmdlineSha256===target.cmdlineSha256,'v51_network_process_reused');
 process.kill(target.pid,'SIGKILL');return {version:1,...target,signal:'SIGKILL',requestedAt:now(),setupOnly:true,mediaLossProven:false};
}
