#!/usr/bin/env node
/** Separate, offline V22 IPC. The platform is the only source of entrants, order and winner.
 * Operator export files are private inputs, not authority to change or publish a platform result. */
import {createHash,randomUUID} from 'node:crypto';
import {lstat,mkdir,open,readdir,readFile,realpath,unlink} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {assertPrivateDirectory,PROFILE} from './adapter.mjs';
import {canonicalPrivateResult,resultFingerprint,loadResultArtifact,privateResultPath,V22_RESULT_GAMES} from './result-artifacts.mjs';
import {canonicalGeometryRequest,installGeometrySource,prepareGeometryRequest} from './geometry-worker.mjs';
import {previewLocalResult,PREVIEW_ORIGIN} from './oudejaars-preview.mjs';

const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const uuid=value=>typeof value==='string'&&UUID.test(value);
const requireValue=(ok,message)=>{if(!ok)throw Error(message);};
const fields=['version','gameId','resultId','epoch','roundIndex','goalIndex','gameCode','preparedAt','entrantIds','winnerId','acknowledged'];
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest();

/** Re-exporting the announced result changes no geometry, seed or presentation ID. */
export function oudejaarsRequest(input){
 requireValue(input?.version===1&&Object.keys(input).length===fields.length&&fields.every(k=>Object.hasOwn(input,k))&&
   typeof input.acknowledged==='boolean'&&[input.gameId,input.resultId,input.epoch,input.winnerId].every(uuid)&&
   [input.roundIndex,input.goalIndex].every(v=>Number.isSafeInteger(v)&&v>=0&&v<128)&&
   Number.isSafeInteger(input.preparedAt)&&input.preparedAt>0,'Gebruik de volledige, afgeschermde Vlampie-export.');
 const spec=V22_RESULT_GAMES.find(g=>g.id===input.gameCode),ids=input.entrantIds;
 requireValue(spec&&Array.isArray(ids)&&ids.length>=spec.min&&ids.length<=spec.max&&ids.every(uuid)&&
   new Set(ids).size===ids.length&&ids.includes(input.winnerId),'Controleer het spel, alle finalisten en de officiële winnaar.');
 // Bind one result ID to one directory. A changed winner/order must fail on reuse,
 // rather than quietly generating a second presentation.
 const {gameId,resultId,roundIndex,goalIndex,epoch,gameCode,preparedAt,winnerId}=input;
 const seed=hash(['vlampie-v22',gameId,resultId]).readUInt32BE();
 const entrants=ids.map((id,i)=>({id,label:'Finalist '+(i+1),ticket:'F'+(i+1)}));
 const p={version:1,profile:PROFILE,mode:'native',gameId,id:resultId,resultId,roundIndex,goalIndex,epoch,gameCode,preparedAt,
   seed,winnerId,entrants,durationSeconds:spec.seconds};
 const canonical=canonicalPrivateResult(p,p,p);
 return {version:1,profile:PROFILE,canonical,preparationHash:resultFingerprint(canonical),geometryOnly:true,
   localAudio:false,localWinnerSelection:false,durationSeconds:spec.seconds};
}

async function exclusiveFile(path,value){
 const fd=await open(path,'wx',0o600);
 try{await fd.writeFile(JSON.stringify(value));await fd.sync();}finally{await fd.close();}
}

async function privateBase(directory){
 const target=resolve(directory);
 await mkdir(target,{recursive:true,mode:0o700});
 requireValue(!(await lstat(target)).isSymbolicLink(),'Gebruik een eigen lokale map.');
 const base=await realpath(target);
 await assertPrivateDirectory(base);
 return base;
}

const startup='oudejaars-init.json';
const startupMarker={version:1,profile:PROFILE,environment:PREVIEW_ORIGIN};
/** Unreal needs its capture folder before launching. No result or live adapter is required to warm up. */
export async function initializeOudejaarsUE(directory){
 const base=await privateBase(directory);
 requireValue(!(await readdir(base)).length,'Begin met een lege privémap voor de aparte V22-studio.');
 await exclusiveFile(join(base,startup),startupMarker);
 for(const name of ['native','capture'])await assertPrivateDirectory(join(base,name));
 return {status:'initialized',nativeLoaded:false,programmeConfirmed:false};
}

async function workspace(base,gameId){
 const owner='oudejaars-local.json',names=await readdir(base);
 // Never reconfigure an existing studio, adapter or arbitrary nonempty directory.
 if(!names.includes(owner)){
  if(names.length){
   requireValue(names.includes(startup)&&names.every(n=>[startup,'native','capture'].includes(n))&&
    await readFile(await privateResultPath(base,startup),'utf8')===JSON.stringify(startupMarker),
    'Deze map is al in gebruik. Kies een eigen privémap voor de aparte V22-studio.');
   for(const name of ['native','capture']){
    const path=join(base,name);
    await assertPrivateDirectory(path);
    requireValue(!(await readdir(path)).length,'Deze map hoort al bij een andere studio.');
   }
  }
  await exclusiveFile(join(base,owner),{version:1,profile:PROFILE,environment:PREVIEW_ORIGIN,engineId:randomUUID(),generation:1,gameId});
 }
 const binding=JSON.parse(await readFile(await privateResultPath(base,owner),'utf8'));
 requireValue(binding.version===1&&binding.profile===PROFILE&&binding.environment===PREVIEW_ORIGIN&&
  binding.gameId===gameId&&binding.generation===1&&uuid(binding.engineId),'Gebruik een eigen privémap per show.');
 return binding;
}

async function geometry(request,base,nativeDirectory){
 const {p}=canonicalGeometryRequest(request),results=join(nativeDirectory,'results');
 if(process.platform==='win32'){
  const {prepareViaWSL}=await import('./oudejaars-wsl.mjs');
  await prepareViaWSL(request,results);
 }else{
  const sourceDirectory=join(base,'source');
  try{await lstat(sourceDirectory);}catch(error){
   if(error.code!=='ENOENT')throw error;
   await installGeometrySource(sourceDirectory);
  }
  const output=await prepareGeometryRequest(request,{sourceDirectory,nativeDirectory});
  requireValue(output.status==='ready','De geometrie wordt al voorbereid.');
 }
 // Re-open by canonical ID, not by a path from the incoming JSON or the worker.
 const artifact=await loadResultArtifact(results,p);
 const directory=join(results,p.id),record='preparation.json';
 try{await exclusiveFile(join(directory,record),request);}catch(error){
  if(error.code!=='EEXIST')throw error;
  requireValue(await readFile(await privateResultPath(directory,record),'utf8')===JSON.stringify(request),
   'Deze voorbereiding hoort bij een andere uitslag.');
 }
 return artifact;
}

export async function prepareOudejaarsUE(directory,input,{action='prepare'}={}){
 const started=performance.now(),request=oudejaarsRequest(input),p=request.canonical;
 requireValue(['prepare','load','preview-once'].includes(action),'Onbekende studiostap.');
 requireValue(action!=='preview-once'||input.acknowledged,'Exporteer de uitslag opnieuw na de officiële aankondiging.');
 const base=await privateBase(directory);
 const binding=await workspace(base,p.gameId);
 const lock=join(base,'active.lock');
 await exclusiveFile(lock,{pid:process.pid});
 try{
  const nativeDirectory=join(base,'native'),captureDirectory=join(base,'capture');
  for(const path of [nativeDirectory,captureDirectory,join(nativeDirectory,'results')])await assertPrivateDirectory(path);
  const artifact=await geometry(request,base,nativeDirectory);
  const summary={gameCode:p.gameCode,entrants:p.entrants.length,frames:artifact.frameCount,seconds:artifact.totalSeconds,
   programmeConfirmed:false,localAudio:false,geometryChecked:true,acknowledged:input.acknowledged};
  if(action==='prepare')return {...summary,status:'prepared',nativeLoaded:false,previewCompleted:false};
  return {...summary,geometryReadyMs:Math.round(performance.now()-started),
   ...await previewLocalResult({nativeDirectory,binding,request,artifact,action,acknowledged:input.acknowledged,started})};
 }finally{await unlink(lock);}
}

async function readExport(file){
 if(file){
  const st=await lstat(file);
  requireValue(st.isFile()&&st.size<=16384,'Kies het kleine JSON-uitslagbestand.');
 }
 const chunks=[];let size=0;
 for await(const chunk of file?createReadStream(file):process.stdin){
  size+=chunk.length;
  requireValue(size<=16384,'Het uitslagbestand is te groot.');
  chunks.push(chunk);
 }
 return JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
}

const usage=[
 'node scripts/vlampie-v5/oudejaars-ue.mjs PRIVÉMAP --init',
 'node scripts/vlampie-v5/oudejaars-ue.mjs PRIVÉMAP [UITSLAG.json] [--load | --preview-once]',
 '--init maakt eenmalig de mappen voor het starten van UE vóór de eerste uitslag.',
 'Zonder bestand wordt één export uit stdin gelezen. Gebruik per show een aparte lege lokale privémap.',
 'Voorbereiden maakt geometrie zonder Unreal te starten. Gebruik Node 24, op Windows ook WSL2 met Node 24 en Python 3.',
 'Start de losse V22-studio met de absolute paden van de submappen native en capture van PRIVÉMAP:',
 'UnrealEditor "<project>/DuindorpLive.uproject" -game -VlampiePlatformV5 "-VlampiePlatformDirectory=<pad>/native" "-VlampiePlatformCaptureDirectory=<pad>/capture" -nosound -ForceRes -windowed -ResX=1280 -ResY=720 "-ini:Engine:[SystemSettings]:r.DefaultBackBufferPixelFormat=0" "-ini:Engine:[/Script/Engine.RendererSettings]:r.DefaultBackBufferPixelFormat=0" "-ExecCmds=t.MaxFPS 30"',
 'Wacht op V13 ONLINE in het lokale runtime-log van de gebouwde V22-studio.',
 '--load controleert verborgen laden en het lokale 720p-beeld. nativeReadyMs meet de tijd vanaf de opdracht.',
 'Exporteer na de aankondiging opnieuw. --preview-once speelt de uitslag eenmaal privé af in dezelfde map.',
 'Houd deze teststudio buiten OBS. Er is geen uitzending, tweede trekking of terugmelding aan het platform.',
].join('\n');

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const args=process.argv.slice(2);
 if(args[0]==='--help')console.log(usage);
 else try{
  if(args.length===2&&!args[0].startsWith('--')&&args[1]==='--init'){
   console.log(JSON.stringify(await initializeOudejaarsUE(args[0])));
  }else{
   const action=['--load','--preview-once'].includes(args.at(-1))?args.pop().slice(2):'prepare';
   if(!args[0]||args.length>2||args.some(a=>a.startsWith('--'))||!args[1]&&process.stdin.isTTY)throw Error(usage);
   console.log(JSON.stringify(await prepareOudejaarsUE(args[0],await readExport(args[1]),{action})));
  }
 }catch(error){
  const generic='Controleer de export, de eigen privémap, de geïnstalleerde generator en de Unreal-verbinding.';
  const message=error.code==='EEXIST'?'Lopende of eerder gestarte proef. Een tweede start is geblokkeerd.':
   error.code==='native_waiting'?'Geen bevestiging van Unreal. Controleer de module en de private studioverbinding.':
   error instanceof SyntaxError||error.code?generic:error.message;
  console.error(message);process.exitCode=1;
 }
}
