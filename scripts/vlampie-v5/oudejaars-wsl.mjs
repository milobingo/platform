/** Windows owns the IPC directory and writes Windows paths for Unreal. Only the
 * isolated Linux worker runs under WSL2. Its stdout is a private binary pipe. */
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,mkdir,mkdtemp,readFile,readdir,rename,rm,statfs,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {canonicalGeometryRequest,installGeometrySource,prepareGeometryRequest} from './geometry-worker.mjs';
import {loadResultArtifact,privateResultPath} from './result-artifacts.mjs';

const MAX_FILE=256*1024*1024,MAX_META=16384;
const check=(ok,message)=>{if(!ok)throw Error(message);};

async function linuxExport(){
 check(process.platform==='linux'&&!process.stdin.isTTY&&!process.stdout.isTTY,'Gebruik alleen de privéverbinding vanuit Node.');
 const chunks=[];let size=0;
 for await(const chunk of process.stdin){
  size+=chunk.length;
  check(size<=65536,'Te grote aanvraag.');
  chunks.push(chunk);
 }
 const request=JSON.parse(Buffer.concat(chunks).toString('utf8')),{p}=canonicalGeometryRequest(request);
 const base=await mkdtemp(join(tmpdir(),'vlampie-v22-'));
 try{
  const sourceDirectory=join(base,'source'),nativeDirectory=join(base,'native');
  await mkdir(nativeDirectory,{mode:0o700});
  await installGeometrySource(sourceDirectory);
  const {artifact}=await prepareGeometryRequest(request,{sourceDirectory,nativeDirectory});
  const manifest=await readFile(join(nativeDirectory,'results',p.id,'manifest.json'));
  check(manifest.length<=MAX_META&&artifact.bytes<=MAX_FILE,'Geometrie te groot.');
  process.stdout.write(manifest);
  process.stdout.write('\n');
  await pipeline(createReadStream(artifact.path),process.stdout,{end:false});
 }finally{await rm(base,{recursive:true,force:true});}
}

function wsl(args,data='',maxBuffer=4096){
 return new Promise((ok,fail)=>{
  const command=join(process.env.SystemRoot,'System32','wsl.exe');
  const child=execFile(command,['--exec',...args],{windowsHide:true,encoding:'buffer',maxBuffer,timeout:150000},
   (error,stdout)=>error?fail(Error('WSL2 vereist Linux Node 24, /usr/bin/python3 en ongewijzigde V22-bronbestanden.')):ok(stdout));
  child.stdin.on('error',()=>{});
  child.stdin.end(data);
 });
}

async function verifySource(artifact){
 const pin=JSON.parse(await readFile(new URL('./vendor/duindorp-v22-20261215/source-v22.json',import.meta.url),'utf8'));
 check(artifact.sourceFingerprint===createHash('sha256').update(JSON.stringify(pin.files)).digest('hex')&&
  artifact.exporterSha256===pin.exporter.sha256&&artifact.exporterVersion===pin.exporter.version,
  'De bron van de V22-geometrie wijkt af.');
}

export async function publishWorkerOutput(request,results,bytes){
 const {p}=canonicalGeometryRequest(request),offset=bytes.indexOf(10);
 check(offset>0&&offset<=MAX_META&&bytes.length-offset-1<=MAX_FILE,'Ongeldige geometrie-overdracht.');
 const temp=await mkdtemp(join(results,'.import-'));
 try{
  const dir=join(temp,p.id);
  await mkdir(dir,{mode:0o700});
  await writeFile(join(dir,'manifest.json'),bytes.subarray(0,offset),{flag:'wx',mode:0o600});
  await writeFile(join(dir,'geometry.bin'),bytes.subarray(offset+1),{flag:'wx',mode:0o600});
  await verifySource(await loadResultArtifact(temp,p));
  await rename(dir,join(results,p.id));
 }finally{await rm(temp,{recursive:true,force:true});}
}

export async function prepareViaWSL(request,results){
 const {p}=canonicalGeometryRequest(request);
 try{
  await lstat(join(results,p.id));
  await verifySource(await loadResultArtifact(results,p));
  return;
 }catch(error){if(error.code!=='ENOENT')throw error;}
 const stored=(await readdir(results)).filter(x=>/^[a-f0-9-]{36}$/.test(x));
 let bytes=0;
 for(const id of stored)bytes+=(await lstat(await privateResultPath(results,id+'/geometry.bin'))).size;
 const disk=await statfs(results);
 check(stored.length<32&&bytes+MAX_FILE<=2*1024**3&&disk.bavail*disk.bsize>=2*MAX_FILE,
  'Onvoldoende vrije ruimte voor de V22-uitvoer.');
 const script=(await wsl(['wslpath','-a','-u',fileURLToPath(import.meta.url)])).toString('utf8').trim();
 check(script.startsWith('/')&&!/[\r\n\0]/.test(script),'Onbekend Linux-pad voor de V22-generator.');
 const raw=await wsl(['node',script,'--pipe'],JSON.stringify(request),MAX_FILE+MAX_META+1);
 await publishWorkerOutput(request,results,raw);
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  check(process.argv.length===3&&process.argv[2]==='--pipe','Interne opdracht.');
  await linuxExport();
 }catch{
  console.error('De privéverbinding naar de V22-generator is mislukt.');
  process.exitCode=1;
 }
}
