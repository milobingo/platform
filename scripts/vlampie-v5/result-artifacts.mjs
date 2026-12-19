/** Private V22 geometry contract. This module never draws a winner, runs TTS or executes a generator. */
import {createHash} from 'node:crypto';
import {readFile,lstat,realpath} from 'node:fs/promises';
import {basename,dirname,resolve,sep} from 'node:path';
import {assertPrivateWindowsAcl} from '../studio-3d/private-file.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const fail=message=>{throw Object.assign(Error(message),{safeForLog:true});};
export const V22_RESULT_GAMES=Object.freeze([
 ['plingo',2,6,45,90,60],['race',2,12,45,60,55],['stack',2,6,60,90,75],['wheel',2,6,30,60,40],['case',2,8,45,90,60],['pusher',2,4,60,90,75],['midnight',2,128,30,60,30]
].map(([id,min,max,minSeconds,maxSeconds,seconds])=>Object.freeze({id,min,max,minSeconds,maxSeconds,seconds})));
const pick=(v,keys)=>Object.fromEntries(keys.map(k=>[k,v[k]]));
export function canonicalPrivateResult(p,b,last){
 const game=V22_RESULT_GAMES.find(g=>g.id===p?.gameCode);
 if(!p||p.version!==1||p.profile!=='duindorp-v22'||!UUID.test(p.gameId||'')||p.gameId!==b.gameId||!UUID.test(p.id||'')||!UUID.test(p.resultId||'')||p.mode!=='native'||!last||!Number.isInteger(p.roundIndex)||p.roundIndex<0||p.roundIndex>127||!Number.isInteger(p.goalIndex)||p.goalIndex<0||p.goalIndex>127||typeof p.epoch!=='string'||!p.epoch.length||p.epoch.length>100||/[\p{Cc}]/u.test(p.epoch)||!Number.isSafeInteger(p.preparedAt)||p.preparedAt<0||p.roundIndex!==last.roundIndex||p.goalIndex!==last.goalIndex||p.epoch!==last.epoch||!game||p.durationSeconds!==undefined&&(!Number.isInteger(p.durationSeconds)||p.durationSeconds<game.minSeconds||p.durationSeconds>game.maxSeconds)||!Array.isArray(p.entrants)||p.entrants.length<game.min||p.entrants.length>game.max||new Set(p.entrants.map(e=>e.id)).size!==p.entrants.length||p.entrants.some(e=>!UUID.test(e?.id||'')||typeof e.label!=='string'||e.label.length<1||e.label.length>100||typeof e.ticket!=='string'||e.ticket.length>100||/[\p{Cc}]/u.test(e.label+e.ticket))||!p.entrants.some(e=>e.id===p.winnerId)||!Number.isSafeInteger(p.seed)||p.seed<0||p.seed>4294967295)fail('The private result does not fit the canonical round or V22 game capacity.');
 return {mode:'native',...pick(p,['version','id','profile','gameId','resultId','roundIndex','goalIndex','epoch','gameCode','winnerId','seed','preparedAt']),durationSeconds:p.durationSeconds??game.seconds,entrants:p.entrants.map(e=>pick(e,['id','label','ticket']))};
}
export function resultFingerprint(p){return createHash('sha256').update(JSON.stringify(p)).digest('hex');}
/** UUID-only compact JSON preserves the official entrant order across Node and Unreal. */
export function resultEntrantOrderHash(p){return createHash('sha256').update(JSON.stringify(p.entrants.map(e=>e.id))).digest('hex');}
export function crc32(bytes){let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
/** Validate every frame before native actor allocation. Same 13009/30fps format as V13 ReadObjects/Advance. */
export function inspectV22Geometry(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<40||bytes.length>256*1024*1024)fail('V22 geometry exceeds its private size limit.');
 let at=0;const i32=()=>{if(at+4>bytes.length)fail('Incomplete V22 geometry.');const n=bytes.readInt32LE(at);at+=4;return n;},floats=count=>{if(at+count*4>bytes.length)fail('Incomplete V22 transforms.');for(let i=0;i<count;i++){const f=bytes.readFloatLE(at);at+=4;if(!Number.isFinite(f)||Math.abs(f)>10000000)fail('Nonfinite or excessive V22 geometry.');}};
 if(i32()!==13009||i32()!==30)fail('Use the native V22 geometry format at 30 fps.');
 const frameCount=i32(),objectCount=i32();if(frameCount<1||frameCount>3400||objectCount<1||objectCount>4096)fail('V22 frame/object bounds exceeded.');
 let vertices=0,indices=0;
 for(let o=0;o<objectCount;o++){const v=i32(),n=i32();if(v<1||v>2000000||n<3||n%3||n>12000000||(vertices+=v)>4000000||(indices+=n)>16000000)fail('V22 mesh budget exceeded.');floats(8+6*v);for(let k=0;k<n;k++){const x=i32();if(x<0||x>=v)fail('V22 mesh index is outside the vertex array.');}}
 for(let frame=0;frame<frameCount;frame++){floats(6);const seen=new Set();for(let j=0;j<=objectCount;j++){const k=i32();if(k===-1)break;if(k<0||k>=objectCount||seen.has(k)||j===objectCount)fail('Invalid duplicate V22 frame object.');seen.add(k);const shown=i32();if(shown!==0&&shown!==1)fail('Invalid V22 visibility.');if(shown)floats(10);}}
 if(at!==bytes.length)fail('V22 geometry has trailing or missing frames.');return {frameCount,objectCount,fps:30,bytes:bytes.length,crc32:crc32(bytes),sha256:createHash('sha256').update(bytes).digest('hex')};
}
async function regularResultPath(base,file){
 const path=resolve(base,file);
 if(!path.startsWith(base+sep))fail('Private V22 artifact path escaped its directory.');
 const st=await lstat(path);
 if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||process.platform!=='win32'&&((st.mode&0o077)||process.getuid&&st.uid!==process.getuid())||await realpath(path)!==path)fail('V22 artifacts must be owned private regular files.');
 return path;
}
export async function privateResultPath(base,file){
 const path=await regularResultPath(base,file);
 await assertPrivateWindowsAcl(dirname(path),[basename(path)]);
 return path;
}
const privatePath=privateResultPath;
/** A source manifest is explicit: absent full V22 source means no advertised native games. */
export async function verifiedResultSource(directory){
 if(!directory)return [];
 const base=resolve(directory),path=await privatePath(base,'source-v22.json'),m=JSON.parse(await readFile(path,'utf8'));
 if(m.version!==1||m.profile!=='duindorp-v22'||m.sourceVersion!==22||m.geometryOnly!==true||m.localWinnerSelection!==false||m.localAudio!==false||!Array.isArray(m.files)||m.files.length<6||m.files.length>64||!['regie.py','media22.py','control22.py','podium.js','machines.js','duels.js'].every(name=>m.files.some(x=>x.path==='show/'+name)))fail('A complete explicit V22 geometry-only source manifest is required.');
 for(const f of m.files)if(typeof f.path!=='string'||!/^[-a-zA-Z0-9_./]+$/.test(f.path)||!/^\w[\w/.-]*$/.test(f.path)||! /^[a-f0-9]{64}$/.test(f.sha256||''))fail('Invalid V22 source manifest.');
 if(m.exporter&&(m.exporter.version!=='v5-end-exclusive-1'||m.exporter.path!=='show/export-v5.cjs'||! /^[a-f0-9]{64}$/.test(m.exporter.sha256||'')))fail('The V5 exporter differs from its pinned source.');
 await assertPrivateWindowsAcl(base,[...m.files.map(f=>f.path),...(m.exporter?[m.exporter.path]:[])]);
 for(const f of m.files){
  const raw=await readFile(await regularResultPath(base,f.path));
  if(createHash('sha256').update(raw).digest('hex')!==f.sha256)fail('V22 generator source hash differs from its manifest.');
 }
 if(m.exporter&&createHash('sha256').update(await readFile(await regularResultPath(base,m.exporter.path))).digest('hex')!==m.exporter.sha256)fail('The V5 exporter differs from its pinned source.');
 if(!Array.isArray(m.games)||m.games.some(id=>!V22_RESULT_GAMES.some(g=>g.id===id))||new Set(m.games).size!==m.games.length)fail('Invalid V22 source game catalog.');return {...m,sourceFingerprint:createHash('sha256').update(JSON.stringify(m.files)).digest('hex')};
}
/** Source integrity is not a native rehearsal. Only explicit, source/build-bound approvals advertise games. */
export async function resultSourceCapabilities(directory){
 if(!directory)return [];
 const source=await verifiedResultSource(directory),base=resolve(directory);let approval;
 try{approval=JSON.parse(await readFile(await privatePath(base,'integrated-v5.json'),'utf8'));}catch(e){if(e.code==='ENOENT')return [];throw e;}
 if(!source.exporter||approval.version!==1||approval.profile!=='duindorp-v22'||approval.sourceFingerprint!==source.sourceFingerprint||approval.exporterSha256!==source.exporter?.sha256||!Array.isArray(approval.games)||approval.games.length>7||new Set(approval.games.map(x=>x.id)).size!==approval.games.length)fail('Invalid explicit V22 integrated rehearsal approval.');
 const passed=[];
 for(const game of approval.games){
  if(!source.games.includes(game.id)||!game.approved||game.approved!==true||!Number.isSafeInteger(game.approvedAt)||game.approvedAt<0||! /^[a-f0-9]{64}$/.test(game.nativeBuildSha256||'')||! /^[a-f0-9]{64}$/.test(game.proofSha256||'')||game.proofPath!=='proofs/'+game.id+'.json')fail('A native game needs an explicit per-game approval.');
  const raw=await readFile(await privatePath(base,game.proofPath));if(createHash('sha256').update(raw).digest('hex')!==game.proofSha256)fail('Native game rehearsal proof changed after approval.');
  const proof=JSON.parse(raw);
  if(proof.version!==1||proof.profile!=='duindorp-v22'||proof.gameCode!==game.id||proof.status!=='passed'||proof.simulated!==false||proof.nativeBuildSha256!==game.nativeBuildSha256||proof.sourceFingerprint!==source.sourceFingerprint||proof.exporterSha256!==source.exporter?.sha256||proof.localAudio!==false||!['privateHidden','officialServerResult','officialWinner','lastFrame','paused','duplicateNoReplay','restartNoReplay','gpuFrames'].every(k=>proof.checks?.[k]===true))fail('The complete integrated native game rehearsal has not passed.');
  passed.push({id:game.id,label:game.id,nativeBuildSha256:game.nativeBuildSha256});
 }
 return passed;
}
export async function loadResultArtifact(directory,p){
 if(!directory)fail('No complete V22 result artifact directory is configured.');
 const base=resolve(directory),manifest=p.id+'/manifest.json',binary=p.id+'/geometry.bin',path=await regularResultPath(base,manifest);
 await assertPrivateWindowsAcl(base,[manifest,binary]);
 if((await lstat(path)).size>262144)fail('The native result manifest exceeds its private bound.');
 const m=JSON.parse(await readFile(path,'utf8')),fingerprint=resultFingerprint(p),spec=V22_RESULT_GAMES.find(g=>g.id===p.gameCode);
 if(!spec||m.version!==1||m.profile!=='duindorp-v22'||m.sourceVersion!==22||m.preparationHash!==fingerprint||m.gameCode!==p.gameCode||m.resultId!==p.resultId||m.winnerId!==p.winnerId||m.seed!==p.seed||m.winnerIndex!==p.entrants.findIndex(e=>e.id===p.winnerId)||m.entrantOrderHash!==resultEntrantOrderHash(p)||m.localAudio!==false||m.localWinnerSelection!==false||m.durationSeconds!==p.durationSeconds||!Number.isInteger(m.durationSeconds)||m.durationSeconds<spec.minSeconds||m.durationSeconds>spec.maxSeconds||m.totalSeconds!==m.durationSeconds+22||typeof m.title!=='string'||m.title.length>100||typeof m.rule!=='string'||m.rule.length>300||/[\p{Cc}]/u.test(m.title+m.rule))fail('The native artifact is not bound to this exact official result.');
 const file=await regularResultPath(base,binary);if((await lstat(file)).size>256*1024*1024)fail('V22 geometry exceeds its private size limit.');const bytes=await readFile(file),geometry=inspectV22Geometry(bytes);
 if(geometry.sha256!==m.sha256||geometry.frameCount!==m.totalSeconds*30||geometry.objectCount!==m.objectCount)fail('Native V22 artifact hash or frame count differs.');
 return {version:1,profile:'duindorp-v22',preparationHash:fingerprint,path:file,...geometry,winnerId:p.winnerId,seed:p.seed,winnerIndex:m.winnerIndex,entrantOrderHash:m.entrantOrderHash,durationSeconds:m.durationSeconds,totalSeconds:m.totalSeconds,title:m.title,rule:m.rule,...(m.sourceFingerprint?{sourceFingerprint:m.sourceFingerprint,exporterVersion:m.exporterVersion,exporterSha256:m.exporterSha256}:{})};
}
export function validateResultReceipt(r,packet){
 if(!r||r.version!==1||r.profile!=='duindorp-v22'||r.gameId!==packet.gameId||r.engineId!==packet.engineId||r.generation!==packet.generation||r.sessionId!==packet.sessionId||r.sequence!==packet.sequence||r.presentationId!==packet.privateResult.id||r.resultId!==packet.privateResult.resultId||r.status!=='loaded'||r.preparationHash!==packet.artifact.preparationHash||r.geometrySha256!==packet.artifact.sha256||r.frame!==0||r.visible!==false||r.localAudio!==false||r.programmeConfirmed!==false)fail('Native V22 result geometry was not loaded privately.');return r;
}
