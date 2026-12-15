#!/usr/bin/env node
/** Explicit local operator approval after an actual, source/build-bound integrated native rehearsal. */
import {readFile,mkdir,open,rename,lstat,realpath} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifiedResultSource,resultSourceCapabilities,privateResultPath,V22_RESULT_GAMES} from './result-artifacts.mjs';

const fail=message=>{throw Object.assign(Error(message),{safeForLog:true});};
async function atomicJson(path,value){const temp=path+'.tmp-'+randomUUID(),fd=await open(temp,'wx',0o600);try{await fd.writeFile(JSON.stringify(value));await fd.sync();}finally{await fd.close();}await rename(temp,path);}
export async function approveNativeGame({sourceDirectory,proofFile,approve}={}){
 if(approve!==true||typeof sourceDirectory!=='string'||typeof proofFile!=='string')fail('An explicit native-game approval is required.');
 const base=resolve(sourceDirectory),source=await verifiedResultSource(base),file=resolve(proofFile),st=await lstat(file);
 if(!st.isFile()||st.isSymbolicLink()||(st.mode&0o077)||st.uid!==process.getuid()||st.size>262144||await realpath(file)!==file)fail('Use an owned, private integrated rehearsal proof.');
 const raw=await readFile(file),proof=JSON.parse(raw),id=proof.gameCode;
 if(!V22_RESULT_GAMES.some(g=>g.id===id)||proof.version!==1||proof.profile!=='duindorp-v22'||proof.status!=='passed'||proof.simulated!==false||proof.sourceFingerprint!==source.sourceFingerprint||proof.exporterSha256!==source.exporter?.sha256||! /^[a-f0-9]{64}$/.test(proof.nativeBuildSha256||'')||proof.localAudio!==false||!['privateHidden','officialServerResult','officialWinner','lastFrame','paused','duplicateNoReplay','restartNoReplay','gpuFrames'].every(k=>proof.checks?.[k]===true))fail('A native game cannot be approved before every integrated rehearsal check passes.');
 let approval;try{approval=JSON.parse(await readFile(await privateResultPath(base,'integrated-v5.json'),'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
 if(approval)await resultSourceCapabilities(base);else approval={version:1,profile:'duindorp-v22',sourceFingerprint:source.sourceFingerprint,exporterSha256:source.exporter.sha256,games:[]};
 await mkdir(join(base,'proofs'),{recursive:true,mode:0o700});
 const proofs=await lstat(join(base,'proofs'));if(!proofs.isDirectory()||proofs.isSymbolicLink()||(proofs.mode&0o077)||proofs.uid!==process.getuid()||await realpath(join(base,'proofs'))!==join(base,'proofs'))fail('Native rehearsal proofs need a canonical private directory.');
 await atomicJson(join(base,'proofs',id+'.json'),proof);
 const approved={id,approved:true,approvedAt:Date.now(),nativeBuildSha256:proof.nativeBuildSha256,proofPath:'proofs/'+id+'.json',proofSha256:createHash('sha256').update(JSON.stringify(proof)).digest('hex')};
 approval.games=[...approval.games.filter(g=>g.id!==id),approved];await atomicJson(join(base,'integrated-v5.json'),approval);
 return {status:'approved',gameCode:id,nativeBuildSha256:proof.nativeBuildSha256,approvedGames:(await resultSourceCapabilities(base)).map(g=>g.id)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(process.argv.length!==3)fail('Usage: node approve-native-game.mjs /private/approval-config.json');const config=resolve(process.argv[2]),raw=JSON.parse(await readFile(await privateResultPath(dirname(config),config.slice(dirname(config).length+1)),'utf8'));if(Object.keys(raw).some(k=>!['sourceDirectory','proofFile','approve'].includes(k)))fail('Unknown approval configuration.');process.stdout.write(JSON.stringify(await approveNativeGame(raw))+'\n');}
 catch(error){process.stderr.write((error.safeForLog?error.message:'Native game approval failed; retain the unavailable state.')+'\n');process.exitCode=1;}
}
