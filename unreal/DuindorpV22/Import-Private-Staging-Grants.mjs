#!/usr/bin/env node
// One private rehearsal transport. Decrypts only five scoped grants; starts no session.
import {readFile,lstat,realpath,mkdir,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {createPrivateKey,createPublicKey,createHash,privateDecrypt,createDecipheriv,constants} from 'node:crypto';
import {privateNativeRuntime} from '../../scripts/vlampie-v5/private-native-targets.mjs';

const ORIGIN='https://milo-staging.dgwebservices.nl';
const BUILD='a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0';
const KEY='1cca41d1765683f44a4d78a042e4a0703bd3bb8d2bc4f740e407de35c0f3c738';
const PURPOSE='vlampie-v5-staging-private-broadcast',UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const fail=()=>{throw Error('Private scoped staging-grant import refused. No credentials were printed.');};
function exact(value,keys){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||Object.keys(value).some(k=>!keys.includes(k)))fail();}
function bytes(value,length,max=262144){if(typeof value!=='string'||value.length>max||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))fail();const b=Buffer.from(value,'base64');if(b.toString('base64')!==value||length&&b.length!==length)fail();return b;}
async function privateDir(path){const s=await lstat(path);if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==1000||(s.mode&0o777)!==0o700||await realpath(path)!==path)fail();}
async function privateRead(path,max){await privateDir(dirname(path));const s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.uid!==1000||(s.mode&0o777)!==0o600||s.size>max)fail();return readFile(path);}
function rejectOwnerOrProviderFields(value){if(value&&typeof value==='object')for(const [k,v]of Object.entries(value)){if(/^(?:cookie|cookies|ownerCookie|controlSession|serviceRoleKey|openaiApiKey|resendApiKey|livekitApiSecret)$/i.test(k))fail();rejectOwnerOrProviderFields(v);}}
try{
 const validateOnly=process.argv[4]==='--validate-only';
 if(process.getuid()!==1000||process.argv.length!==4&&!(process.argv.length===5&&validateOnly))fail();
 const envelopePath=resolve(process.argv[2]),keyPath=resolve(process.argv[3]),target=privateNativeRuntime(dirname(dirname(envelopePath)));if(!target||dirname(envelopePath)!==join(target.runtime,'private'))fail();const RUNTIME=target.runtime,GAME=target.gameId,AAD=PURPOSE+':v1:'+GAME;await privateDir(RUNTIME);
 const e=JSON.parse((await privateRead(envelopePath,524288)).toString());
 exact(e,['version','alg','keyId','aad','wrappedKey','iv','tag','ciphertext']);
 if(e.version!==1||e.alg!=='RSA-OAEP-256+A256GCM'||e.keyId!==KEY||e.aad!==AAD)fail();
 const key=createPrivateKey(await privateRead(keyPath,8192));
 if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength!==3072||createHash('sha256').update(createPublicKey(key).export({format:'der',type:'spki'})).digest('hex')!==KEY)fail();
 const aes=privateDecrypt({key,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},bytes(e.wrappedKey,384));if(aes.length!==32)fail();
 const decipher=createDecipheriv('aes-256-gcm',aes,bytes(e.iv,12));decipher.setAAD(Buffer.from(AAD));decipher.setAuthTag(bytes(e.tag,16));
 const plaintext=Buffer.concat([decipher.update(bytes(e.ciphertext,0)),decipher.final()]);aes.fill(0);
 if(plaintext.length>262144)fail();const p=JSON.parse(plaintext.toString());plaintext.fill(0);
 exact(p,['version','purpose','createdAt','expiresAt','origin','gameId','engineId','generation','nativeBuildSha256','sessions']);
 const now=Date.now();if(p.version!==1||p.purpose!==PURPOSE||p.origin!==ORIGIN||p.gameId!==GAME||p.nativeBuildSha256!==BUILD||!UUID.test(p.engineId||'')||!Number.isSafeInteger(p.generation)||p.generation<1||!Number.isSafeInteger(p.createdAt)||p.createdAt>now+1000||now-p.createdAt>300000||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=now+10000||p.expiresAt>now+7200000)fail();
 exact(p.sessions,['engine','publisher','output','viewer','compositor']);exact(p.sessions.engine,['token']);
 if(typeof p.sessions.engine.token!=='string'||!/^[\x21-\x7e]{24,4096}$/.test(p.sessions.engine.token))fail();rejectOwnerOrProviderFields(p.sessions);
 const privateRoot=join(RUNTIME,'private');
 const files={'engine-grant.txt':p.sessions.engine.token+'\n'};
 for(const role of ['publisher','output','viewer','compositor']){const session=p.sessions[role];if(!session||typeof session!=='object'||Array.isArray(session)||JSON.stringify(session).length>65536)fail();files[role+'-session.json']=JSON.stringify(session)+'\n';}
 const meta={version:1,origin:ORIGIN,gameId:GAME,engineId:p.engineId,generation:p.generation,expiresAt:p.expiresAt,nativeBuildSha256:BUILD};
 files['session-metadata.json']=JSON.stringify(meta)+'\n';
 files['sidecar.json']=JSON.stringify({origin:ORIGIN,environment:ORIGIN,gameId:GAME,engineId:p.engineId,generation:p.generation,port:17858,grantTokenFile:join(privateRoot,'engine-grant.txt'),localTokenFile:join(privateRoot,'native-local-token.txt'),sequenceFile:join(privateRoot,'engine-sequence.json')})+'\n';
 files['adapter.json']=JSON.stringify({environment:ORIGIN,gameId:GAME,engineId:p.engineId,generation:p.generation,sidecarUrl:'http://127.0.0.1:17858/bridge',localTokenFile:join(privateRoot,'native-local-token.txt'),journalFile:join(privateRoot,'adapter-journal.json'),nativeDirectory:join(RUNTIME,'ipc'),pollMs:250,nativeTimeoutMs:8000,allowPrivatePreparation:true,allowPrivateBroadcast:true,allowDuplicateResultProbe:true,duplicateResultRequestFile:join(RUNTIME,'ipc/duplicate-result-request-v5.json'),resultArtifactDirectory:join(RUNTIME,'ipc/results'),resultSourceDirectory:'/tmp/vlampie-v5-vervolg-20261215/source'})+'\n';
 files['geometry.json']=JSON.stringify({version:1,profile:'duindorp-v22',nativeDirectory:join(RUNTIME,'ipc'),sourceDirectory:'/tmp/vlampie-v5-vervolg-20261215/source'})+'\n';
 if(validateOnly)process.stdout.write(JSON.stringify({...meta,validatedOnly:true,credentialsPrinted:false,sessionStarted:false})+'\n');
 else{
  await mkdir(privateRoot,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});await privateDir(privateRoot);
  for(const name of Object.keys(files)){try{await lstat(join(privateRoot,name));fail();}catch(e){if(e.code!=='ENOENT')throw e;}}
  for(const [name,body]of Object.entries(files))await writeFile(join(privateRoot,name),body,{mode:0o600,flag:'wx'});
  process.stdout.write(JSON.stringify({...meta,filesWritten:Object.keys(files),credentialsPrinted:false,sessionStarted:false})+'\n');
 }
}catch{process.stderr.write('Private scoped staging-grant import refused. No credentials were printed.\n');process.exitCode=1;}
