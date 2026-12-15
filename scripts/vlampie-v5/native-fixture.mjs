#!/usr/bin/env node
/** Isolated native protocol rehearsal. No HTTP, game mutations, speech or broadcast. */
import {randomUUID} from 'node:crypto';
import {readFile,writeFile,lstat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {DuindorpProjection,fileNativeReceiver} from './adapter.mjs';

export async function nativeFixture(directory,{timeoutMs=8000,includeFraming=false}={}){
 const path=resolve(directory),stat=await lstat(path);
 if(!stat.isDirectory()||stat.isSymbolicLink()||(stat.mode&0o077)||stat.uid!==process.getuid())throw Error('Use an owned, private fixture IPC directory. Stop its existing reader first.');
 let active;try{active=JSON.parse(await readFile(resolve(path,'platform-v5.json'),'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
 if(active?.expiresAt>Date.now()&&active.environment!=='https://vlampie-native-fixture.invalid')throw Error('An active nonfixture reader owns this IPC directory. Stop it and wait for its packet to expire.');
 const binding={gameId:'10000000-0000-4000-8000-000000000075',engineId:'10000000-0000-4000-8000-000000000076',generation:1,environment:'https://vlampie-native-fixture.invalid'};
 let revision=1;try{const prior=JSON.parse(await readFile(resolve(path,'response-v5.json'),'utf8'));revision=1+Math.max(1,Number(prior.appliedVersion?.game)||1,Number(prior.appliedVersion?.studio)||1);}catch{}
 const now=Date.now(),packet={version:1,...binding,serverTime:now,grant:{role:'engine',expiresAt:now+600000},snapshot:{schemaVersion:1,profile:'duindorp-v22',brandId:'vlampie',...binding,version:{game:revision,studio:revision},roundIndex:0,goalIndex:0,epoch:randomUUID(),drawn:[1,15,16,31],lastNumber:31,commitId:randomUUID(),phase:'running',hold:'pause',scene:'pause',programme:{source:'2d',camera:'wide'},preview:{camera:null},audio:{owner:'existing-output',speaking:false,mouth:0},replayEffects:false},commands:[]};
 const map=new DuindorpProjection(binding),apply=await fileNativeReceiver(path,{timeoutMs}),checks=[];
 const step=async(type,payload,{status='applied',reuse=null}={})=>{
  packet.serverTime=Date.now();packet.snapshot.version.studio++;
  packet.commands=type?[reuse||{id:randomUUID(),sequence:packet.snapshot.version.studio,type,payload,gameId:binding.gameId,generation:1,version:{...packet.snapshot.version},createdAt:Date.now(),expiresAt:Date.now()+10000}]:[];
  const projection=map.translate(packet),receipt=await apply(projection);
  assert.deepEqual(receipt.drawn,[1,15,16,31]);assert.equal(receipt.localAudio,false);assert.equal(receipt.programmeConfirmed,false);
  if(type){assert.equal(receipt.commands.find(c=>c.id===packet.commands[0].id)?.status,status);const c=packet.commands[0];map.journal.commands[c.id]={content:JSON.stringify(Object.fromEntries(['type','payload','gameId','generation','version','sequence'].map(k=>[k,c[k]]))),status};}
  checks.push({type:type||'snapshot',expectedStatus:status,recovery:projection.recovery,reveal:projection.reveal,hold:projection.snapshot.hold,commands:projection.commands,receipt});
  return {projection,receipt,command:packet.commands[0]};
 };
 await step();
 await step('actor.action',{actor:'vlampie',action:'wave'},{status:'failed'});
 await step('effect.play',{effect:'confetti'},{status:'failed'});
 await step('scene.cue',{cue:'opening'},{status:'failed'});
 await step('actor.expression',{actor:'vlampie',expression:'excited'});
 await step('light.intensity',{value:.6});
 packet.snapshot.hold=null;packet.snapshot.scene='drawing';
 await step('actor.action',{actor:'vlampie',action:'wave'});
 const effect=await step('effect.play',{effect:'sparks'});
 await step('effect.play',{effect:'sparks'},{status:'failed',reuse:effect.command});
 await new Promise(ok=>setTimeout(ok,2700));const recovery=await step();assert.equal(recovery.projection.recovery,true);assert.equal(recovery.projection.reveal,null);
 if(includeFraming){
  const framing={offset:{x:120,y:-60,z:30},fov:36};
  packet.snapshot.programme={source:'2d',camera:'ball'};const before=await step();const prepared=await step('camera.framing',{camera:'host',framing});
  assert.deepEqual(prepared.receipt.cameraState,before.receipt.cameraState,'Preparing must preserve the actual programme camera.');
  const taken=await step('camera.take',{camera:'host',framing,transition:'cut',durationMs:0});assert.equal(taken.receipt.cameraState.fov,36);
  assert.equal(taken.receipt.cameraState.camera,'host');assert.deepEqual(taken.receipt.cameraState.position,{x:-612,y:-136,z:253});packet.snapshot.programme={source:'2d',camera:'host',framing};
  const restored=await step();assert.equal(restored.receipt.cameraState.fov,36);
  const reset=await step('camera.reset',{});assert.equal(reset.receipt.cameraState.camera,'wide');assert.equal(reset.receipt.cameraState.fov,64);packet.snapshot.programme={source:'2d',camera:'wide'};
  packet.snapshot.hold='pause';packet.snapshot.scene='pause';await step('light.pulse',{}, {status:'failed'});
 }
 return {version:1,fixture:true,source:'local-private-file-ipc',environment:binding.environment,gameId:binding.gameId,realServer:false,realNativeReceipts:true,gpuFrames:false,renderMode:'NullRHI',officialAudioPlayed:false,broadcastStarted:false,programmeSource:'2d',includeFraming,checks};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(process.argv.length!==3)throw Error('config');const c=JSON.parse(await readFile(resolve(process.argv[2]),'utf8'));if(c.isolatedFixture!==true||!c.nativeDirectory||!c.proofFile)throw Error('fixture');
  const proof=await nativeFixture(c.nativeDirectory,{includeFraming:c.includeFraming===true});await writeFile(resolve(c.proofFile),JSON.stringify(proof,null,2)+'\n',{mode:0o600});process.stdout.write('Isolated native fixture passed. No server, official ball, audio or broadcast used.\n');
 }catch(error){process.stderr.write('Native fixture failed: '+String(error.message).slice(0,200)+'\n');process.exitCode=1;}
}
