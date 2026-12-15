#!/usr/bin/env node
/** Fixed offline Case60 export. No renderer, API, grant, audio or publisher. */
import {readFile,lstat,realpath,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const TOOLS='/tmp/vlampie-v5-vsm-ab-tools-20261215';
const MODULES='/tmp/vlampie-v5-staging-broadcast-20261215-r2/tools/scripts/vlampie-v5';
const SOURCE='/tmp/vlampie-v5-vervolg-20261215/source';
const INDEX='31c6b626749b2b2cfba114eac442af7df12157ab998bfb044280a485794063ed';
const ORIGINAL_INDEX='dcfc4c5ce30810f920fea8c46e5bcfc72250ab1a2c691b40ed71bf741e028db9';
const PRESENTATION='9a7616cd-0983-4f85-9105-639d1b986747';
const RESULT='5cef9562-9257-4f42-8e04-ef089f9f92b9';
const GAME='872ae65a-5e20-42f2-9ece-3dbe63e1101a';
const GEOMETRY='ab98957d8983cc0d866dd58d9b8cdf7af0632b1f1eba7f33865cb06a34387875';
const MANIFEST='ffcd9a2647f81fcb15a8e80aeca52eed7c43834966d518f9784866328e2b6ad8';
const PINNED={
 'geometry-worker.mjs':'314d35d9b26580f17f8a31b4bfbf350fcd83eeb5bb36c5136ef8dbd0957ed774',
 'result-artifacts.mjs':'85ce39b230cfb409b658f44d9aac84131a3acb1a8827e1748f576191ef3d7c4a',
 'geometry-sandbox.py':'f45cae40712317d531dcda942a770277b5c282f50f06c0f570430b97d294bb9a',
};
const sha=b=>createHash('sha256').update(b).digest('hex');
const check=(ok,message)=>{if(!ok)throw Error(message);};
async function owned(path,directory=false){const s=await lstat(path);check(!s.isSymbolicLink()&&(directory?s.isDirectory():s.isFile()&&s.nlink===1)&&s.uid===1000&&(s.mode&0o777)===(directory?0o700:0o600)&&await realpath(path)===path,'Private offline path differs');}
async function save(path,data){await writeFile(path,JSON.stringify(data,null,2)+'\n',{mode:0o600,flag:'wx'});}

async function main(){
 check(process.getuid()===1000&&process.platform==='linux'&&process.versions.node.split('.')[0]==='24'&&process.argv.length===2,'Use existing unprivileged Linux Node24 without alternative targets');
 await owned(TOOLS,true);await owned(TOOLS+'/fixture-index.json');
 const bytes=await readFile(TOOLS+'/fixture-index.json');check(sha(bytes)===INDEX,'Derived offline fixture changed');const fixture=JSON.parse(bytes),c=fixture.cases?.[0],p=c?.request?.canonical;
 check(fixture.isolatedFixture===true&&fixture.officialServerResult===false&&fixture.localAudio===false&&fixture.cases.length===1&&fixture.derivation?.originalIndexSha256===ORIGINAL_INDEX,'Only the preserved original-derived fixture is supported');
 check(p?.gameId===GAME&&p.id===PRESENTATION&&p.resultId===RESULT&&p.gameCode==='case'&&p.durationSeconds===60&&p.seed===4567&&p.entrants.length===8&&c.geometry.frameCount===2460&&c.geometry.sha256===GEOMETRY,'Only the fixed82-second fictitious Case is supported');
 for(const [file,digest]of Object.entries(PINNED)){await owned(MODULES+'/'+file);check(sha(await readFile(MODULES+'/'+file))===digest,'Reviewed bounded worker changed');}
 const {verifyGeometrySource,prepareGeometryRequest}=await import(pathToFileURL(MODULES+'/geometry-worker.mjs'));
 const {loadResultArtifact,resultFingerprint}=await import(pathToFileURL(MODULES+'/result-artifacts.mjs'));
 const source=await verifyGeometrySource(SOURCE);check(source.sourceFingerprint===fixture.sourceFingerprint&&source.exporter.sha256===fixture.exporterSha256&&resultFingerprint(p)===c.request.preparationHash,'Canonical/source fingerprint differs');
 const destination=TOOLS+'/offline-case60';await mkdir(destination,{mode:0o700});
 const made=await prepareGeometryRequest(c.request,{sourceDirectory:SOURCE,nativeDirectory:destination});
 check(made.status==='ready','Bounded offline export failed');const artifact=await loadResultArtifact(destination+'/results',p);
 const geometryPath=destination+'/results/'+PRESENTATION+'/geometry.bin',manifestPath=destination+'/results/'+PRESENTATION+'/manifest.json';
 await owned(geometryPath);await owned(manifestPath);
 check(artifact.frameCount===2460&&artifact.totalSeconds===82&&artifact.sha256===GEOMETRY&&sha(await readFile(geometryPath))===GEOMETRY&&sha(await readFile(manifestPath))===MANIFEST,'Deterministic82-second artifact differs');
 const after=await verifyGeometrySource(SOURCE);check(after.sourceFingerprint===source.sourceFingerprint&&after.exporter.sha256===source.exporter.sha256&&sha(await readFile(TOOLS+'/fixture-index.json'))===INDEX,'Source/index changed during separate export');
 await save(destination+'/preparation-proof.json',{version:1,fixtureIndexSha256:INDEX,originalIndexSha256:ORIGINAL_INDEX,presentationId:PRESENTATION,resultId:RESULT,geometrySha256:GEOMETRY,manifestSha256:MANIFEST,sourceFingerprint:source.sourceFingerprint,exporterSha256:source.exporter.sha256,frameCount:2460,totalSeconds:82,api:false,rendererStarted:false,whip:false,localAudio:false,officialServerResult:false,programmeReceived:false});
 console.log(JSON.stringify({prepared:true,path:destination,geometrySha256:GEOMETRY,manifestSha256:MANIFEST,seconds:82,rendererStarted:false,officialServerResult:false}));
}
try{await main();}catch{console.error('Fixed offline Case export refused; preserve private files for diagnosis.');process.exitCode=1;}
