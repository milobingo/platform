import {createHash} from 'node:crypto';
import {lstat,readFile,realpath,stat} from 'node:fs/promises';

const R='/tmp/vlampie-v51-staging-full-show-r4-20261216';
const I='/dev/shm/vlampie-v51-staging-full-show-r4-20261216/ipc';
const GAME='6927c706-5b2c-4170-8499-9d9a90af449e';
const OWNER='23258f80-b4b4-490b-84a3-81cf5ae0416e';
const MARKER='c8d8db91-117d-4ff4-89f0-7531a088f4e2';
const ORIGIN='https://milo-staging.dgwebservices.nl';
const ENGINE='6638053d-12b0-425a-8db6-c26b0baa5163';
const UNTIL=1797477672196;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const digest=raw=>createHash('sha256').update(raw).digest('hex');
function insist(ok){if(!ok)throw Object.assign(Error('Exact R4 native artifact alias was not verified.'),{safeCode:'native_r4_artifact_alias_rejected'});}

export function validateR4AliasBinding(metadata,scope,now){
 insist(metadata?.version===1&&scope?.version===1&&metadata.gameId===GAME&&scope.gameId===GAME&&
  metadata.ownerId===OWNER&&scope.ownerId===OWNER&&metadata.fixtureMarker===MARKER&&scope.marker===MARKER&&
  metadata.origin===ORIGIN&&scope.origin===ORIGIN&&metadata.engineId===ENGINE&&
  metadata.generation===15&&scope.generation===15&&metadata.expiresAt===UNTIL&&scope.expiresAt===UNTIL&&
  scope.scopeExtended===false&&Number.isSafeInteger(now)&&now<UNTIL);
 return true;
}
async function privateDir(path,fs){const s=await fs.lstat(path);insist(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===1000&&(s.mode&0o777)===0o700&&await fs.realpath(path)===path);}

export async function mapR4NativeArtifactAlias(packet,{directory,metadata,scope,now,fs}){
 validateR4AliasBinding(metadata,scope,now);
 const p=packet?.privateResult,a=packet?.artifact;
 insist(directory===I&&packet.gameId===GAME&&packet.engineId===ENGINE&&packet.generation===15&&
  packet.environment===ORIGIN&&packet.profile==='duindorp-v22'&&packet.brandId==='vlampie'&&
  UUID.test(packet.sessionId||'')&&Number.isSafeInteger(packet.sequence)&&packet.sequence>0&&
  Number.isSafeInteger(packet.issuedAt)&&packet.issuedAt<=now+1000&&packet.issuedAt>=now-10000&&
  Number.isSafeInteger(packet.expiresAt)&&packet.expiresAt>now&&packet.expiresAt<=now+10000&&packet.expiresAt<=UNTIL&&
  p?.gameId===GAME&&UUID.test(p.id||'')&&UUID.test(p.resultId||'')&&p.mode==='native'&&
  a?.path===`${I}/results/${p.id}/geometry.bin`&&/^[0-9a-f]{64}$/.test(a.sha256||'')&&
  Number.isSafeInteger(a.bytes)&&a.bytes>=40&&a.bytes<=268435456);
 await privateDir(R,fs);await privateDir(I,fs);await privateDir(`${I}/results`,fs);await privateDir(`${I}/results/${p.id}`,fs);
 const link=await fs.lstat(`${R}/ipc`);
 insist(link.isSymbolicLink()&&link.uid===1000&&await fs.realpath(`${R}/ipc`)===I);
 const source=await fs.lstat(a.path),lexical=`${R}/ipc/results/${p.id}/geometry.bin`;
 insist(source.isFile()&&!source.isSymbolicLink()&&source.nlink===1&&source.uid===1000&&(source.mode&0o777)===0o600&&
  source.size===a.bytes&&await fs.realpath(a.path)===a.path&&await fs.realpath(lexical)===a.path);
 const target=await fs.stat(lexical);
 insist(target.dev===source.dev&&target.ino===source.ino&&target.size===source.size);
 // Loading/hash/canonical/winner validation remains in the unchanged adapter
 // and B5. Only this serialized path spelling changes; both identify one inode.
 return {...packet,artifact:{...a,path:lexical}};
}

export async function rewriteV51R4NativeArtifactPacket(packet,{directory,now=Date.now}={}){
 const fs={lstat,readFile,realpath,stat};
 const read=async(name,sha)=>{
  const path=`${R}/private/${name}`,s=await lstat(path);
  insist(s.isFile()&&!s.isSymbolicLink()&&s.uid===1000&&(s.mode&0o777)===0o600&&s.size<=16384);
  const raw=await readFile(path);insist(digest(raw)===sha);return JSON.parse(raw);
 };
 const metadata=await read('session-metadata.json','25b48f5e48d935aa9ca17d503d2ba1212a497f741bd41ce421c4518eb43da746');
 const scope=await read('issued-scope.json','5b877f72adf2e53428629593dac487016f16076850bf94a4d19132e77c76d25c');
 const result=await mapR4NativeArtifactAlias(packet,{directory,metadata,scope,now:now(),fs});
 insist(now()<UNTIL&&now()<packet.expiresAt);
 return result;
}
