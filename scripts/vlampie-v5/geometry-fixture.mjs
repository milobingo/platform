#!/usr/bin/env node
/** Synthetic, private native-test inputs. No API, participants, lottery, sound or broadcast. */
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile,lstat,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {canonicalPrivateResult,resultFingerprint,V22_RESULT_GAMES} from './result-artifacts.mjs';
import {installGeometrySource,prepareGeometryRequest} from './geometry-worker.mjs';

export async function makeGeometryFixtures(directory){
 const base=resolve(directory);await mkdir(base,{mode:0o700});
 const st=await lstat(base);if(!st.isDirectory()||st.isSymbolicLink()||(st.mode&0o077)||st.uid!==process.getuid()||await realpath(base)!==base)throw Error('Use a new private fixture directory.');
 const sourceDirectory=join(base,'source'),nativeDirectory=join(base,'native');await mkdir(nativeDirectory,{mode:0o700});const source=await installGeometrySource(sourceDirectory),cases=[];
 const gameId=randomUUID(),epoch=randomUUID();
 for(const spec of V22_RESULT_GAMES){
  for(const scenario of spec.id==='plingo'?['minimum','maximum']:['maximum']){
   const count=scenario==='minimum'?2:spec.max,seconds=scenario==='minimum'?spec.minSeconds:spec.maxSeconds;
   const raw={version:1,profile:'duindorp-v22',mode:'native',gameId,id:randomUUID(),resultId:randomUUID(),roundIndex:0,goalIndex:0,epoch,gameCode:spec.id,entrants:Array.from({length:count},(_,i)=>({id:randomUUID(),label:'Fictief proefkind '+(i+1),ticket:'TEST-'+(i+1)})),seed:scenario==='minimum'?1234:4567,durationSeconds:seconds,preparedAt:1797300000000};raw.winnerId=raw.entrants.at(-1).id;
   const canonical=canonicalPrivateResult(raw,raw,raw),request={version:1,profile:'duindorp-v22',canonical,preparationHash:resultFingerprint(canonical),geometryOnly:true,localAudio:false,localWinnerSelection:false,durationSeconds:seconds};
   const value=await prepareGeometryRequest(request,{sourceDirectory,nativeDirectory});
   cases.push({gameCode:spec.id,scenario,request,geometry:{frameCount:value.artifact.frameCount,bytes:value.artifact.bytes,objectCount:value.artifact.objectCount,sha256:value.artifact.sha256},artifactDirectory:'native/results/'+canonical.id});
   process.stderr.write('Synthetic geometry ready: '+spec.id+' '+scenario+' ('+value.artifact.frameCount+' frames).\n');
  }
 }
 const index={version:1,profile:'duindorp-v22',isolatedFixture:true,officialServerResult:false,nativePlaybackVerified:false,programmeConfirmed:false,localAudio:false,...source,cases};
 await writeFile(join(base,'fixture-index.json'),JSON.stringify(index,null,2)+'\n',{mode:0o600});return index;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(process.argv.length!==3)throw Error('Use a new private directory.');const value=await makeGeometryFixtures(process.argv[2]);process.stdout.write(JSON.stringify({status:'ready',synthetic:true,cases:value.cases.map(c=>({gameCode:c.gameCode,scenario:c.scenario,...c.geometry}))},null,2)+'\n');}
 catch{process.stderr.write('Synthetic geometry fixture failed. No native or server action was performed.\n');process.exitCode=1;}
}
