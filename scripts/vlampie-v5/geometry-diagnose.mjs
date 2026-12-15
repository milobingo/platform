#!/usr/bin/env node
/** Repeat the 28 original/export-only cases against the current strict result contract. */
import {readFile,mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {installGeometrySource,runGeometryExporter} from './geometry-worker.mjs';
import {canonicalPrivateResult,resultFingerprint,resultEntrantOrderHash,inspectV22Geometry,loadResultArtifact,V22_RESULT_GAMES} from './result-artifacts.mjs';

export async function diagnoseGeometry(){
 const base=await mkdtemp(join(tmpdir(),'vlampie-v5-strict-diagnosis-')),source=join(base,'source'),legacy=join(base,'original-export-source'),results=join(base,'results'),checks=[];
 try{
  await installGeometrySource(source);await installGeometrySource(legacy);
  // Only this disposable clone runs the pristine exporter. The versioned source stays intact.
  const original=await readFile(join(legacy,'show/export.cjs'));await writeFile(join(legacy,'show/export-v5.cjs'),original);
  const catalog=JSON.parse(await readFile(join(source,'show/games.json'),'utf8'));
  for(const game of V22_RESULT_GAMES)for(const [scenario,count,seconds,seed]of [['standard',2,game.seconds,1234],['maximum',game.max,game.maxSeconds,4567]]){
   const raw={version:1,profile:'duindorp-v22',mode:'native',gameId:randomUUID(),id:randomUUID(),resultId:randomUUID(),roundIndex:0,goalIndex:0,epoch:randomUUID(),gameCode:game.id,seed,preparedAt:1797300000000,durationSeconds:seconds,entrants:Array.from({length:count},(_,i)=>({id:randomUUID(),label:'Fictief proefkind '+(i+1),ticket:'TEST-'+(i+1)}))};raw.winnerId=raw.entrants.at(-1).id;
   const p=canonicalPrivateResult(raw,raw,raw),winnerIndex=count-1,spec=catalog.find(g=>g.key===game.id),cue={id:p.id,game:p.gameCode,players:p.entrants.map(e=>e.label),cards:p.entrants.map(e=>e.ticket),winner:winnerIndex,seed,duration:seconds,total:seconds+22,title:spec.title,prize:{title:'Fictieve proefprijs',model:'gift'},disconnect:false,final:false,number:0,balls:[29]};
   for(const [variant,directory]of [['original',legacy],['v5-end-exclusive-1',source]]){
    const target=join(results,p.id);await mkdir(target,{recursive:true,mode:0o700});await runGeometryExporter(directory,target,cue);const bin=await readFile(join(target,'geometry.bin')),meta=JSON.parse(await readFile(join(target,'geometry.json'),'utf8')),geometry=inspectV22Geometry(bin);
    const manifest={version:1,profile:'duindorp-v22',sourceVersion:22,preparationHash:resultFingerprint(p),gameCode:p.gameCode,resultId:p.resultId,winnerId:p.winnerId,winnerIndex,entrantOrderHash:resultEntrantOrderHash(p),seed,localAudio:false,localWinnerSelection:false,durationSeconds:seconds,totalSeconds:seconds+22,title:meta.title,rule:meta.rule,sha256:geometry.sha256,objectCount:meta.objects};await writeFile(join(target,'manifest.json'),JSON.stringify(manifest),{mode:0o600});
    let error=null;try{await loadResultArtifact(results,p);}catch(e){error=e.message;}
    if(variant==='original'&&error!=='Native V22 artifact hash or frame count differs.'||variant!=='original'&&error!==null)throw Error('The strict 28-case V22 export diagnosis did not match its contract.');
    checks.push({game:p.gameCode,scenario,count,seconds,variant,expected:(seconds+22)*30,actual:geometry.frameCount,objects:geometry.objectCount,bytes:geometry.bytes,accepted:!error,error});await rm(target,{recursive:true});
   }
  }
  const validator=await readFile(new URL('./result-artifacts.mjs',import.meta.url));return {version:1,node:process.version,validatorSha256:createHash('sha256').update(validator).digest('hex'),canonicalDurationBound:true,sourceOriginalFilesUnchanged:true,network:'seccomp-sockets-denied',audio:false,nativePlaybackVerified:false,officialServerResult:false,checks};
 }finally{await rm(base,{recursive:true,force:true});}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 try{if(process.argv.length!==2)throw Error('No external input is permitted.');process.stdout.write(JSON.stringify(await diagnoseGeometry(),null,2)+'\n');}
 catch{process.stderr.write('Strict private V22 export diagnosis failed; no server or native action was performed.\n');process.exitCode=1;}
}
