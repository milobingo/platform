#!/usr/bin/env node
/** Offline fictitious source for the real native file-IPC receiver; no game API, TTS or broadcast. */
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {DuindorpProjection,fileNativeReceiver} from './adapter.mjs';
if(process.argv.length<3||process.argv.length>4){process.stderr.write('Usage: node scripts/vlampie-v5/native-proof-fixture.mjs PRIVATE_IPC_DIR [1 or 1,15,16,31]\n');process.exitCode=2;}
else{
 try{
  const directory=resolve(process.argv[2]),numbers=(process.argv[3]||'1').split(',').map(Number);
  if(!numbers.length||numbers.length>4||new Set(numbers).size!==numbers.length||numbers.some(n=>!Number.isInteger(n)||n<1||n>75))throw Error('Use one explicit isolated native test sequence.');
  const b={gameId:randomUUID(),engineId:randomUUID(),generation:1,environment:'https://milo-staging.dgwebservices.nl'},now=Date.now();
  const p={version:1,gameId:b.gameId,environment:b.environment,generation:1,serverTime:now,grant:{role:'engine',expiresAt:now+3600000},snapshot:{schemaVersion:1,profile:'duindorp-v22',brandId:'vlampie',gameId:b.gameId,environment:b.environment,generation:1,version:{game:1,studio:1},roundIndex:0,goalIndex:0,epoch:randomUUID(),drawn:[],lastNumber:null,commitId:null,phase:'playing',hold:null,scene:'drawing',programme:{source:'2d',camera:'wide'},preview:{camera:null},audio:{owner:'existing-output',speaking:false,mouth:0},replayEffects:false},commands:[]};
  const projection=new DuindorpProjection(b),native=await fileNativeReceiver(directory,{timeoutMs:10000}),results=[];
  const apply=async label=>{p.serverTime=Date.now();const packet=projection.translate(p),receipt=await native(packet);results.push({label,sequence:packet.sequence,revision:packet.snapshot.version,recovery:packet.recovery,reveal:packet.reveal,receipt});};
  await apply('empty recovery');
  for(const number of numbers){p.snapshot.scene='spin';p.snapshot.version.game++;await apply('neutral reserve (no number)');p.snapshot.scene='drawing';p.snapshot.drawn.push(number);p.snapshot.lastNumber=number;p.snapshot.commitId=randomUUID();p.snapshot.version.game++;await apply('confirmed fixture number '+number);await apply('repeated commit, no replay');await new Promise(ok=>setTimeout(ok,1800));p.snapshot.version.game++;await apply('render observation, no new commit');}
  const report={version:1,source:'isolated-fictitious-source',realServer:false,realNativeReceipts:true,officialAudioPlayed:false,broadcastStarted:false,programmeSource:'2d',numbers,uniqueCommits:results.filter(x=>x.reveal).length,results};
  await writeFile(resolve(directory,'native-proof-result.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});process.stdout.write(JSON.stringify({source:report.source,realServer:false,realNativeReceipts:true,officialAudioPlayed:false,broadcastStarted:false,numbers,uniqueCommits:report.uniqueCommits})+'\n');
 }catch{process.stderr.write('The native fixture was not confirmed. Inspect the private receiver/runtime; no server or broadcast was changed.\n');process.exitCode=1;}
}
