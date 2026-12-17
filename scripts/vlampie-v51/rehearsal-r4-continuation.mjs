/** Exact R4 variant, prepared offline. Original R2 implementation remains unchanged. */
import {mkdir,open,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {readV51PrivateJson} from './rehearsal-private-json.mjs';
import {v51FullTarget} from './rehearsal-targets.mjs';
import {v51AuthorityCanonical} from './rehearsal-r4-authority.mjs';
import {rehearsalHash,rehearsalRequire as check} from './rehearsal-journal.mjs';

const R2='6927c706-5b2c-4170-8499-9d9a90af449e',games=['plingo','race','stack','wheel','case','pusher','midnight'],names=['rehearsal','full-show-ports','presenter'];
const uuid=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value||'');
const identity=b=>Object.fromEntries(['gameId','marker','ownerId','origin','generation','clientId','instanceId','expiresAt'].map(key=>[key,b?.[key]])),hash=value=>/^[a-f0-9]{64}$/.test(value||'');
/** Prepare local lineage, never runtime authority. Inherited media evidence and
 * nonce IDs retain their ORIGINAL generations; no old success is relabelled. */
export function v51ContinuationSeed({previousBinding,nextBinding,before,after,journals,predecessorHashes,films},{now=Date.now()}={}){
 const a=identity(previousBinding),b=identity(nextBinding),g=after?.game;
 check(a.gameId===R2&&v51FullTarget(a)&&v51FullTarget(b)&&a.gameId===b.gameId&&a.marker===b.marker&&a.ownerId===b.ownerId&&Number.isSafeInteger(a.generation)&&[a.generation+1,a.generation+2].includes(b.generation)&&[a.clientId,a.instanceId,b.clientId,b.instanceId].every(uuid)&&a.clientId!==b.clientId&&a.instanceId!==b.instanceId&&a.expiresAt===b.expiresAt&&Number.isSafeInteger(a.expiresAt)&&a.expiresAt>now,'v51_continuation_scope');
 check(before?.game?.id===R2&&g?.id===R2&&g.ownerId===a.ownerId&&g.technicalFixture?.marker===a.marker&&g.status==='running'&&g.state.paused===true&&g.state.roundIndex===2&&g.state.goalIndex===0&&g.state.goalWon===true&&!g.state.pending&&!g.state.resultId&&!g.state.callId&&!g.state.drawHold&&g.state.window?.status!=='open'&&g.results?.length===7&&g.results.every((r,i)=>r.acknowledged===true&&r.delivered===true&&r.minigame===games[i])&&before.studio?.programme?.source==='2d'&&before.studio.programme.outputStatus==='verified'&&after.studio?.programme?.source==='2d'&&rehearsalHash(v51AuthorityCanonical(before.game))===rehearsalHash(v51AuthorityCanonical(g)),'v51_continuation_checkpoint');
 check(before.game.state.control?.id===a.clientId&&before.studio.producer?.id===a.clientId&&before.studio.producer.instanceId===a.instanceId&&before.studio.producer.generation===a.generation&&after.studio.producer?.id===b.clientId&&after.studio.producer.instanceId===b.instanceId&&after.studio.producer.generation===b.generation&&g.state.control?.id===b.clientId&&g.state.control.until>now&&after.studio.producer.until>now,'v51_continuation_authority');
 for(const name of names)check(hash(predecessorHashes?.[name])&&rehearsalHash(identity(journals?.[name]?.binding))===rehearsalHash(a),'v51_continuation_predecessor');
 const prior=journals.rehearsal;check(Object.keys(prior.officialResults||{}).length===7&&g.results.every(r=>prior.officialResults[r.id]===rehearsalHash(r))&&Object.values(prior.steps||{}).length>0&&Object.values(prior.steps).every(step=>step.status==='geslaagd')&&films?.length===7&&new Set(films.map(f=>f.resultId)).size===7,'v51_continuation_completed_only');
 for(const [index,result]of g.results.entries()){const proof=journals['full-show-ports'].results?.[result.id]?.evidence,film=films.find(f=>f.resultId===result.id);check(proof?.officialResultId===result.id&&proof.gameCode===games[index]&&proof.fullAnimation===true&&proof.returned2D===true&&proof.passed===true&&proof.simulated===false&&hash(proof.recordingSha256)&&film?.gameCode===games[index]&&film.complete===true&&film.received===true&&film.bytes>1000&&hash(film.sha256),'v51_continuation_films');}
 const lineage={version:1,gameId:R2,previousBinding:a,currentBinding:b,expiresAt:a.expiresAt,at:now,predecessorHashes:structuredClone(predecessorHashes),canonicalSha256:rehearsalHash(v51AuthorityCanonical(g)),inheritedOfficialResults:g.results.map(r=>r.id),inheritedFilms:structuredClone(films),inheritedEvidenceRebound:false,oldNoncesRewritten:false,runtimeScopePinChanged:false,rootPairingRequired:true,activation:'blocked-until-explicit-root-pairing-and-runtime-scope'};
 const seeded=Object.fromEntries(names.map(name=>[name,{...structuredClone(journals[name]),binding:structuredClone(b),lineage:structuredClone(lineage)}]));return {lineage,journals:seeded};
}
/** Filesystem-only preparation after an explicit authority test. The complete
 * predecessor bytes are copied privately, hashed, reread and never modified. */
export async function prepareV51Continuation(input,{now=Date.now()}={}){
 const {previousDirectory,newDirectory}=input;
 for(const path of [previousDirectory,newDirectory])check(typeof path==='string'&&path.startsWith('/')&&resolve(path)===path,'v51_continuation_path');check(newDirectory!==previousDirectory&&!newDirectory.startsWith(previousDirectory+'/'),'v51_continuation_path');
 const parent=await lstat(dirname(newDirectory));check(parent.isDirectory()&&!parent.isSymbolicLink()&&parent.uid===process.getuid()&&!(parent.mode&0o077),'v51_continuation_directory');const bytes={},journals={},predecessorHashes={};try{await lstat(join(previousDirectory,'rehearsal.lock'));check(false,'v51_continuation_writer_active');}catch(error){if(error.code!=='ENOENT')throw error;}
 for(const name of names){const file=join(previousDirectory,name+'.json'),record=await readV51PrivateJson(file),actual=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);try{const st=await actual.stat();check(st.uid===process.getuid()&&st.nlink===1&&!(st.mode&0o077)&&st.isFile()&&st.size<=8*1024*1024&&await realpath(file)===file,'v51_continuation_file');bytes[name]=await actual.readFile();check(rehearsalHash(JSON.parse(bytes[name]))===rehearsalHash(record),'v51_continuation_changed');}finally{await actual.close();}journals[name]=record;predecessorHashes[name]=createHash('sha256').update(bytes[name]).digest('hex');}
 for(const film of input.films||[]){check(typeof film.file==='string'&&film.file.startsWith('/')&&resolve(film.file)===film.file&&film.file.endsWith('.mp4'),'v51_continuation_film_file');const f=await open(film.file,constants.O_RDONLY|constants.O_NOFOLLOW);try{const st=await f.stat();check(st.isFile()&&st.uid===process.getuid()&&st.nlink===1&&!(st.mode&0o077)&&st.size===film.bytes&&await realpath(film.file)===film.file,'v51_continuation_film_file');const sha=createHash('sha256');for await(const chunk of f.createReadStream({autoClose:false}))sha.update(chunk);const last=await f.stat();check(last.size===st.size&&last.mtimeMs===st.mtimeMs&&sha.digest('hex')===film.sha256,'v51_continuation_film_changed');}finally{await f.close();}}
 const prepared=v51ContinuationSeed({...input,journals,predecessorHashes},{now});await mkdir(newDirectory,{mode:0o700});await mkdir(join(newDirectory,'predecessor'),{mode:0o700});
 async function save(file,content){const f=await open(file,'wx',0o600);try{await f.writeFile(content);await f.sync();}finally{await f.close();}}
 for(const name of names){await save(join(newDirectory,'predecessor',name+'.json'),bytes[name]);await save(join(newDirectory,name+'.json'),JSON.stringify(prepared.journals[name],null,2)+'\n');}
 await save(join(newDirectory,'authority-lineage.json'),JSON.stringify(prepared.lineage,null,2)+'\n');const d=await open(newDirectory,'r');try{await d.sync();}finally{await d.close();}return prepared.lineage;
}
