/** Prepare fresh logins for the same three fixed fictitious accounts only.
 * This exports encrypted storageState, never installs cookies, claims a lease,
 * creates accounts/roles, extends a show grant or prints a credential. */
import {spawn} from 'node:child_process';
import {open,lstat,realpath} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,resolve} from 'node:path';
import {hostname} from 'node:os';
import {pathToFileURL} from 'node:url';
import {generateKeyPairSync,createPublicKey,diffieHellman,createHash,createDecipheriv} from 'node:crypto';
import {v51FullRuntimeScope} from './rehearsal-targets.mjs';
import {PRIVATE_FIXTURE_ACCOUNTS} from '../vlampie-v5/private-fixture-targets.mjs';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
export const V51_AUTH_EXPORT_NOT_BEFORE=Date.parse('2026-12-16T16:15:00Z');
export const V51_AUTH_EXPORT_SLOTS=Object.freeze({[V51_AUTH_EXPORT_NOT_BEFORE]:'auth-refresh-1620',[Date.parse('2026-12-16T17:10:00Z')]:'auth-refresh-1710'});
const ROOT='/var/lib/milobingo-v51-full-show-r2-20261216',TOOL='/opt/milobingo-v51-full-r2-tools-2f017311/fixture-host.mjs',TOOL_HASH='2f017311acd3c43510d280f2f212443f3ecea331f2b8f08c10ea948a0410e274',SSH='/home/codex/.ssh/dg-nxttrack-admin.conf',GAME='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6';
const uuid=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v||'');
const canonical=p=>typeof p==='string'&&p.startsWith('/')&&resolve(p)===p&&!p.includes('\0');
export function v51AuthExportConfig(c,{now=Date.now(),apply=false}={}){check(c?.version===1&&c.gameId===GAME&&v51FullRuntimeScope(c)&&c.origin==='https://milo-staging.dgwebservices.nl'&&c.realParticipants===0&&c.syntheticFamilies===true&&uuid(c.clientId)&&uuid(c.instanceId)&&Number.isSafeInteger(c.notBefore)&&Object.hasOwn(V51_AUTH_EXPORT_SLOTS,c.notBefore)&&canonical(c.workDirectory)&&c.workDirectory.endsWith('/full-runtime-r2/'+V51_AUTH_EXPORT_SLOTS[c.notBefore])&&c.expiresAt>now+120000&&c.cookiesInstalled===false&&c.accountsCreated===false&&c.rolesChanged===false,'v51_auth_export_scope');if(apply)check(now>=c.notBefore&&now<c.notBefore+300000,'v51_auth_export_time');return c;}
async function privateJson(p){check(canonical(p),'v51_auth_export_path');const f=await open(p,constants.O_RDONLY|constants.O_NOFOLLOW);try{const s=await f.stat();check(s.isFile()&&s.nlink===1&&s.uid===process.getuid()&&(s.mode&0o777)===0o600&&s.size<=200000&&await realpath(p)===p,'v51_auth_export_private');return JSON.parse(await f.readFile('utf8'));}finally{await f.close();}}
async function writeNew(p,value){const f=await open(p,constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW|constants.O_WRONLY,0o600);try{await f.writeFile(typeof value==='string'?value:JSON.stringify(value,null,2)+'\n');await f.sync();}finally{await f.close();}}
export function v51AuthExportRemote(c,publicKey){
 v51AuthExportConfig(c,{now:c.notBefore,apply:true});
 check(typeof publicKey==='string'&&/^[a-zA-Z0-9+/=]{40,128}$/.test(publicKey),'v51_auth_export_key');
 const encrypt="import {readFileSync} from 'node:fs';import {generateKeyPairSync,createPublicKey,diffieHellman,createHash,createCipheriv,randomBytes} from 'node:crypto';const root=process.argv[1],pub=process.argv[2],files=['owner.json','family-0.json','family-1.json'].map(name=>{const b=readFileSync(root+'/'+name);return{name,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex'),base64:b.toString('base64')}}),plain=Buffer.from(JSON.stringify({version:1,files})),e=generateKeyPairSync('x25519'),key=createHash('sha256').update(diffieHellman({privateKey:e.privateKey,publicKey:createPublicKey({key:Buffer.from(pub,'base64'),format:'der',type:'spki'})})).digest(),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv),bytes=Buffer.concat([cipher.update(plain),cipher.final()]);console.log(JSON.stringify({version:1,ephemeralPublicKey:e.publicKey.export({format:'der',type:'spki'}).toString('base64'),iv:iv.toString('base64'),ciphertext:bytes.toString('base64'),tag:cipher.getAuthTag().toString('base64'),plaintextSha256:createHash('sha256').update(plain).digest('hex')}));";
 return `import os,socket,json,time,hashlib,subprocess,re,sys
assert os.getuid()==0 and socket.gethostname()=='dg-nxttrack-01'
c=json.loads(${JSON.stringify(JSON.stringify({gameId:c.gameId,generation:c.generation,expiresAt:c.expiresAt,clientId:c.clientId,instanceId:c.instanceId,notBefore:c.notBefore,slot:V51_AUTH_EXPORT_SLOTS[c.notBefore]}))})
now=int(time.time()*1000);assert c['notBefore']<=now<c['notBefore']+300000 and now<c['expiresAt']-120000
root=${JSON.stringify(ROOT)};tool=${JSON.stringify(TOOL)}
assert hashlib.sha256(open(tool,'rb').read()).hexdigest()==${JSON.stringify(TOOL_HASH)}
def read(name):
 p=root+'/'+name;fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW)
 with os.fdopen(fd,'rb')as f:
  s=os.fstat(f.fileno());assert s.st_uid==0 and s.st_nlink==1 and s.st_mode&0o777==0o600 and 0<s.st_size<20000000
  return f.read()
def write(path,b):
 fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
 with os.fdopen(fd,'wb')as f:f.write(b);f.flush();os.fsync(f.fileno())
manifest=json.loads(read('fixture.json'));assert manifest['gameId']==c['gameId'] and manifest['status']=='ready' and [a['id']for a in manifest['accounts']]==${JSON.stringify(PRIVATE_FIXTURE_ACCOUNTS.map(a=>a.id))}
control=json.loads(read('control-session.json'));assert control['gameId']==c['gameId'] and control['generation']==c['generation'] and control['regieId']==c['clientId'] and control['instanceId']==c['instanceId'] and 0<=now-control['createdAt']<=7200000
assert c['slot']in['auth-refresh-1620','auth-refresh-1710']
snap=root+'/'+c['slot']+'-before';os.mkdir(snap,0o700)
names=sorted(n for n in os.listdir(root)if n.startswith('browser-state') and n.endswith('.json'));assert {'browser-state.json','browser-state-gezin-1.json','browser-state-gezin-2.json'}.issubset(names) and len(names)<=16
previous=[]
for name in names:
 b=read(name);write(snap+'/'+name,b);previous.append({'name':name,'sha256':hashlib.sha256(b).hexdigest(),'bytes':len(b)})
write(snap+'/intent.json',json.dumps({'version':1,'gameId':c['gameId'],'generation':c['generation'],'at':now,'slot':c['slot'],'previous':previous,'accountsCreated':0,'rolesChanged':False,'cookiesInstalled':False}).encode())
r=subprocess.run(['/usr/local/bin/node',tool,'auth-browsers',c['gameId']],capture_output=True,timeout=80)
write(snap+'/auth.stdout',r.stdout);write(snap+'/auth.stderr',r.stderr)
if r.returncode!=0:print(json.dumps({'version':1,'verified':False,'reason':'ordinary_auth_refused','credentialsPrinted':False}));raise SystemExit(2)
result=json.loads(r.stdout);assert result['action']=='auth-browsers' and result['gameId']==c['gameId'] and result['fictitiousAccounts']==3 and result['leasesChanged']==False and result['credentialsPrinted']==False
exports=root+'/'+c['slot']+'-exports';os.mkdir(exports,0o700);files=[]
for src,dst in [('browser-state.json','owner.json'),('browser-state-gezin-1.json','family-0.json'),('browser-state-gezin-2.json','family-1.json')]:
 b=read(src);v=json.loads(b);assert v['cookies'] and not v.get('origins') and min(x['expires'] for x in v['cookies'])*1000>now+1800000
 assert hashlib.sha256(b).hexdigest()!=next(p['sha256']for p in previous if p['name']==src)
 write(exports+'/'+dst,b);files.append({'name':dst,'sha256':hashlib.sha256(b).hexdigest(),'bytes':len(b),'cookieExportMinimumExpires':min(x['expires']for x in v['cookies'])})
e=subprocess.run(['/usr/local/bin/node','--input-type=module','-e',${JSON.stringify(encrypt)},exports,${JSON.stringify(publicKey)}],capture_output=True,text=True,timeout=10,check=True)
proof={'version':1,'gameId':c['gameId'],'generation':c['generation'],'expiresAt':c['expiresAt'],'at':int(time.time()*1000),'slot':c['slot'],'ordinaryLogins':3,'previousSnapshots':previous,'files':files,'accountsCreated':0,'rolesChanged':False,'leasesChanged':False,'cookiesInstalled':False,'scopeExtended':False,'credentialsPrinted':False}
write(exports+'/proof.json',json.dumps(proof).encode());print(json.dumps({'version':1,'verified':True,'proof':proof,'encrypted':json.loads(e.stdout)}))
`;
}
async function ssh(script){return new Promise((resolve,reject)=>{const child=spawn('ssh',['-F',SSH,'dg-nxttrack-01-admin','sudo','-n','/usr/bin/python3','-'],{stdio:['pipe','pipe','pipe']});const out=[],err=[];let bytes=0;const timer=setTimeout(()=>{child.kill('SIGTERM');reject(Error('v51_auth_export_ssh_timeout'));},100000);for(const [stream,list]of [[child.stdout,out],[child.stderr,err]])stream.on('data',data=>{bytes+=data.length;if(bytes>1048576){child.kill('SIGTERM');reject(Error('v51_auth_export_ssh_size'));}else list.push(data);});child.once('error',error=>{clearTimeout(timer);reject(error);});child.once('exit',code=>{clearTimeout(timer);if(code!==0)return reject(Error('v51_auth_export_ssh_refused'));try{resolve(JSON.parse(Buffer.concat(out).toString()));}catch{reject(Error('v51_auth_export_ssh_unconfirmed'));}});child.stdin.end(script);});}
export async function exportV51FreshAuth(raw){const c=v51AuthExportConfig(raw,{apply:true});check(hostname()==='codex-worker-01','v51_auth_export_host');const s=await lstat(c.workDirectory);check(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o777)===0o700,'v51_auth_export_directory');const e=generateKeyPairSync('x25519');await writeNew(join(c.workDirectory,'export-intent.json'),{version:1,gameId:c.gameId,generation:c.generation,at:Date.now(),slot:V51_AUTH_EXPORT_SLOTS[c.notBefore],accountsCreated:0,rolesChanged:false,cookiesInstalled:false,scopeExtended:false});const reply=await ssh(v51AuthExportRemote(c,e.publicKey.export({format:'der',type:'spki'}).toString('base64')));check(reply?.verified===true&&reply.proof?.gameId===c.gameId&&reply.proof.generation===c.generation&&reply.proof.expiresAt===c.expiresAt&&reply.proof.slot===V51_AUTH_EXPORT_SLOTS[c.notBefore]&&reply.proof.ordinaryLogins===3&&reply.proof.cookiesInstalled===false&&reply.proof.leasesChanged===false,'v51_auth_export_reply');const v=reply.encrypted,key=createHash('sha256').update(diffieHellman({privateKey:e.privateKey,publicKey:createPublicKey({key:Buffer.from(v.ephemeralPublicKey,'base64'),format:'der',type:'spki'})})).digest(),d=createDecipheriv('aes-256-gcm',key,Buffer.from(v.iv,'base64'));d.setAuthTag(Buffer.from(v.tag,'base64'));const plain=Buffer.concat([d.update(Buffer.from(v.ciphertext,'base64')),d.final()]);check(createHash('sha256').update(plain).digest('hex')===v.plaintextSha256,'v51_auth_export_cipher_hash');const payload=JSON.parse(plain),names=['owner.json','family-0.json','family-1.json'];check(payload.version===1&&payload.files?.length===3&&payload.files.every((f,i)=>f.name===names[i]),'v51_auth_export_files');for(const f of payload.files){const bytes=Buffer.from(f.base64,'base64');check(bytes.length===f.bytes&&bytes.length<200000&&createHash('sha256').update(bytes).digest('hex')===f.sha256&&reply.proof.files.some(p=>p.name===f.name&&p.sha256===f.sha256),'v51_auth_export_file_hash');await writeNew(join(c.workDirectory,f.name),bytes.toString('utf8'));}await writeNew(join(c.workDirectory,'export-proof.json'),reply.proof);return reply.proof;}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{check(process.argv.length===4&&process.argv[3]==='--apply','v51_auth_export_usage');process.stdout.write(JSON.stringify(await exportV51FreshAuth(await privateJson(resolve(process.argv[2]))))+'\n');}catch{process.stderr.write(JSON.stringify({version:1,exported:false,code:'v51_auth_export_unconfirmed',credentialsPrinted:false,automaticRetry:false})+'\n');process.exitCode=1;}}
