import {hostname,networkInterfaces} from 'node:os';
import {constants} from 'node:fs';
import {open,mkdir,readFile,realpath,lstat,rename,unlink} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServerClient} from '@supabase/ssr';
import {officialBallBinding} from '../../public/official-audio.js';
import {makeGame,generateBooks,familyDefault} from '../../server/bingo-model.js';
import {publishGameRules} from '../../server/game-rules.js';
import {BingoStore} from '../../server/bingo-store.js';
import {createPostgresDatabase} from '../../server/node-storage.js';
import {postgresTlsOptions} from '../../server/node-postgres-tls.js';
import {VLAMPIE_V5_FIXTURE_TAG,isVlampieV5Fixture} from '../../server/vlampie-v5-fixture.js';

const origin='https://milo-staging.dgwebservices.nl';
const root='/var/lib/milobingo-v5-rehearsal';
const manifestPath=root+'/fixture.json';
const fail=()=>{throw Error('Besloten V5-fixture geweigerd; controleer host, omgeving en privémanifest.');};
export function validateV5FixtureTarget(env){
 const project='lfsdgxcpdyghidzkzzvn';
 if(process.getuid?.()!==0||hostname()!=='dg-nxttrack-01'||!Object.values(networkInterfaces()).flat().some(x=>x?.address==='128.140.93.95')||env.NODE_ENV!=='production'||env.APP_URL!==origin||env.MAIL_ENVIRONMENT!=='staging'||env.MILO_LOCAL_AUTH!=='false'||env.SUPABASE_URL!==`https://${project}.supabase.co`||env.SUPABASE_STORAGE_BUCKET!=='milo-staging')fail();
 let database;try{database=new URL(env.DATABASE_URL);}catch{fail();}
 const direct=database.hostname===`db.${project}.supabase.co`,pooler=database.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(database.username).endsWith('.'+project);
 if(!['postgres:','postgresql:'].includes(database.protocol)||!database.username||!database.password||database.pathname!=='/postgres'||!direct&&!pooler||database.searchParams.get('sslmode')!=='verify-full')fail();
 postgresTlsOptions(env.DATABASE_URL,{caBase64:env.SUPABASE_DB_CA_BASE64});
}
async function privateRead(path){const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const info=await file.stat();if(!info.isFile()||info.uid!==0||info.nlink!==1||(info.mode&0o077)||info.size>200000)fail();return await file.readFile('utf8');}finally{await file.close();}}
async function privateWrite(path,data){const temporary=path+'.'+crypto.randomUUID()+'.tmp',file=await open(temporary,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|constants.O_NOFOLLOW,0o600);try{await file.writeFile(JSON.stringify(data,null,2)+'\n');await file.sync();}finally{await file.close();}await rename(temporary,path);const directory=await open(dirname(path),constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);try{await directory.sync();}finally{await directory.close();}}
async function runtime(){
 if(process.getuid?.()!==0||hostname()!=='dg-nxttrack-01')fail();
 const path=await realpath('/srv/sites/milobingo-staging/current/.runtime.env');
 if(!path.startsWith('/etc/dg-sites/milobingo-staging.runtime.d/')||!path.endsWith('.env'))fail();
 const env={};for(const line of (await privateRead(path)).trimEnd().split('\n')){const m=/^([A-Z][A-Z0-9_]*)="((?:[^"\\]|\\[\\"])*)"$/.exec(line);if(!m||Object.hasOwn(env,m[1]))fail();env[m[1]]=m[2].replace(/\\([\\"])/g,'$1');}
 validateV5FixtureTarget(env);return env;
}
export function makeV5Fixture({gameId,marker,accounts},now=Date.now()){
 if(accounts.length!==3||accounts[0].role!=='regie'||accounts.slice(1).some(a=>a.role!=='player'))fail();
 const ownerId=accounts[0].id,game=makeGame({brandId:'vlampie',title:'Besloten V5-regierepetitie',date:new Date(now+86400000).toISOString(),settings:{mode:'manual'}},ownerId,origin,now);
 game.id=gameId;game.testOnly=true;game.technicalFixture={tag:VLAMPIE_V5_FIXTURE_TAG,hidden:true,gameId,ownerId,marker,createdAt:now};
 game.vlampieV5={version:1,profile:'duindorp-v22',rehearsal:true,gameId,ownerId};
 game.settings.minigames=['plingo','wheel','race','stack','case','pusher','midnight'];
 game.rehearsalAccounts=accounts.slice(1).map(a=>a.id);game.ordering={enabled:false};
 publishGameRules(game,now);generateBooks(game,4,'v5-fixture-'+marker,now);
 const families=accounts.slice(1).map((a,i)=>{const family=familyDefault(a.email),profile={id:crypto.randomUUID(),name:'Proefkind '+(i===0?'A':'B'),age:9};family.profiles.push(profile);for(const book of game.books.slice(i*2,i*2+2)){book.accountId=a.id;book.profileId=profile.id;book.name=profile.name;book.age=profile.age;}return {accountId:a.id,family};});
 if(!isVlampieV5Fixture(game))fail();return {game,families};
}
// app_user_roles is SELECT-only for the runtime database account. Provision
// only the three root-journaled Auth fixtures through the existing service API;
// do not broaden database grants or add a privileged application endpoint.
export async function ensureV5FixtureRoles(env,{DB,manifest,fetcher=fetch}){
 if(manifest.accounts.length!==3||new Set(manifest.accounts.map(a=>a.id)).size!==3)fail();
 const missing=[];
 for(const [index,account] of manifest.accounts.entries()){
  const expectedEmail='vlampie-v5-'+['regie','gezin-a','gezin-b'][index]+'-'+manifest.gameId.slice(0,8)+'@example.invalid';
  if(account.email!==expectedEmail||account.role!==(index===0?'regie':'player')||!/^[a-f0-9-]{36}$/.test(account.id))fail();
  const prior=await DB.prepare('SELECT role FROM app_user_roles WHERE user_id = ?').bind(account.id).first();
  if(prior){if(prior.role!==account.role)fail();continue;}
  const response=await fetcher(env.SUPABASE_URL+'/auth/v1/admin/users/'+account.id,{headers:{apikey:env.SUPABASE_SECRET_KEY,Authorization:'Bearer '+env.SUPABASE_SECRET_KEY},signal:AbortSignal.timeout(20000)});
  if(!response.ok)fail();const user=await response.json();
  if(user.id!==account.id||user.email!==expectedEmail||user.user_metadata?.testOnly!==true||user.user_metadata?.rehearsal!==VLAMPIE_V5_FIXTURE_TAG||user.user_metadata?.fixtureId!==manifest.gameId)fail();
  missing.push({user_id:account.id,role:account.role});
 }
 if(missing.length){
  const response=await fetcher(env.SUPABASE_URL+'/rest/v1/app_user_roles?on_conflict=user_id',{method:'POST',headers:{apikey:env.SUPABASE_SECRET_KEY,Authorization:'Bearer '+env.SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(missing),signal:AbortSignal.timeout(20000)});if(!response.ok)fail();
 }
 for(const account of manifest.accounts){const row=await DB.prepare('SELECT role FROM app_user_roles WHERE user_id = ?').bind(account.id).first();if(row?.role!==account.role)fail();}
 return {verified:3,created:missing.length};
}
// The first reviewed preparer (231d849) journaled these three credentials but
// did not yet write fixtureId into Auth metadata. Recover that one schema gap
// explicitly; normal role bootstrap continues to require the strict binding.
// Validate all three accounts and their journaled passwords before any admin
// update. This operation never writes a role, family, show or password.
export async function bindLegacyV5FixtureAuth(env,{manifest,fetcher=fetch}){
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
 if(manifest.version!==1||manifest.origin!==origin||manifest.status!=='prepared'||manifest.pendingAccount||!uuid.test(manifest.gameId)||!uuid.test(manifest.marker)||!Array.isArray(manifest.accounts)||manifest.accounts.length!==3||new Set(manifest.accounts.map(a=>a.id)).size!==3)fail();
 const headers={apikey:env.SUPABASE_SECRET_KEY,Authorization:'Bearer '+env.SUPABASE_SECRET_KEY};
 const verify=(user,account,{bound=false}={})=>{
  const metadata=user?.user_metadata;
  if(user?.id!==account.id||user.email!==account.email||!metadata||typeof metadata!=='object'||Array.isArray(metadata)||metadata.testOnly!==true||metadata.rehearsal!==VLAMPIE_V5_FIXTURE_TAG||Object.hasOwn(metadata,'fixtureId')&&metadata.fixtureId!==manifest.gameId||bound&&metadata.fixtureId!==manifest.gameId)fail();
  return metadata;
 };
 const read=async account=>{const response=await fetcher(env.SUPABASE_URL+'/auth/v1/admin/users/'+account.id,{headers,signal:AbortSignal.timeout(20000)});if(!response.ok)fail();const user=await response.json();verify(user,account);return user;};
 for(const [index,account] of manifest.accounts.entries()){
  const expectedEmail='vlampie-v5-'+['regie','gezin-a','gezin-b'][index]+'-'+manifest.gameId.slice(0,8)+'@example.invalid';
  if(!uuid.test(account.id)||account.email!==expectedEmail||account.role!==(index===0?'regie':'player')||typeof account.password!=='string'||account.password.length<32||account.password.length>256)fail();
 }
 for(const account of manifest.accounts)await read(account);
 for(const account of manifest.accounts){
  const response=await fetcher(env.SUPABASE_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:account.email,password:account.password}),signal:AbortSignal.timeout(20000)});
  if(!response.ok)fail();const data=await response.json();verify(data.user,account);
 }
 let bound=0;
 for(const account of manifest.accounts){
  // Re-read after credential verification so unrelated metadata is preserved
  // and a conflicting binding introduced in the meantime fails closed.
  const user=await read(account),metadata=verify(user,account);
  if(metadata.fixtureId===manifest.gameId)continue;
  const response=await fetcher(env.SUPABASE_URL+'/auth/v1/admin/users/'+account.id,{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({user_metadata:{...metadata,fixtureId:manifest.gameId}}),signal:AbortSignal.timeout(20000)});
  if(!response.ok)fail();verify(await response.json(),account,{bound:true});bound++;
 }
 for(const account of manifest.accounts)verify(await read(account),account,{bound:true});
 return {verified:3,bound,roleWrites:0,databaseWrites:0};
}
export async function provisionV5Fixture(env,{DB,manifest,save,fetcher=fetch,createGame=true}){
 // The only external service here is the existing staging Auth service. Admin
 // creation confirms .invalid test accounts directly and sends no email.
 const auth=async body=>{const response=await fetcher(env.SUPABASE_URL+'/auth/v1/admin/users',{method:'POST',headers:{apikey:env.SUPABASE_SECRET_KEY,Authorization:'Bearer '+env.SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});if(!response.ok)fail();const user=await response.json();if(!/^[a-f0-9-]{36}$/.test(user.id))fail();return user;};
 for(let index=manifest.accounts.length;index<3;index++){
  const role=index===0?'regie':'player',email='vlampie-v5-'+['regie','gezin-a','gezin-b'][index]+'-'+manifest.gameId.slice(0,8)+'@example.invalid';
  let pending=manifest.pendingAccount,user=null;
  if(pending){
   if(pending.index!==index||pending.email!==email||pending.role!==role||typeof pending.password!=='string'||pending.password.length<32)fail();
   // A previous admin response/save may have been lost. Recover only with the
   // already-journaled password and exact fixture metadata, never by email alone.
   const response=await fetcher(env.SUPABASE_URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password:pending.password}),signal:AbortSignal.timeout(20000)});
   if(response.ok){const data=await response.json(),candidate=data.user;if(candidate?.email!==email||candidate.user_metadata?.testOnly!==true||candidate.user_metadata?.rehearsal!==VLAMPIE_V5_FIXTURE_TAG||candidate.user_metadata?.fixtureId!==manifest.gameId||!/^[a-f0-9-]{36}$/.test(candidate.id))fail();user=candidate;}
   else if(![400,401].includes(response.status))fail();
  }else{pending={index,email,role,password:crypto.randomUUID()+crypto.randomUUID()};manifest.pendingAccount=pending;await save(manifest);}
  user??=await auth({email,password:pending.password,email_confirm:true,user_metadata:{testOnly:true,rehearsal:VLAMPIE_V5_FIXTURE_TAG,fixtureId:manifest.gameId}});
  manifest.accounts.push({id:user.id,email,password:pending.password,role});delete manifest.pendingAccount;await save(manifest);
 }
 if(!createGame)return {...manifest,status:'prepared'};
 const store=new BingoStore(DB),existing=await store.game(manifest.gameId);
 const verify=async row=>{
  if(!isVlampieV5Fixture(row?.data)||row.data.technicalFixture.marker!==manifest.marker||row.owner_id!==manifest.accounts[0].id)fail();
  for(const account of manifest.accounts){const role=await DB.prepare('SELECT role FROM app_user_roles WHERE user_id = ?').bind(account.id).first();if(role?.role!==account.role)fail();}
  for(const account of manifest.accounts.slice(1)){const family=await DB.prepare('SELECT document FROM bingo_families WHERE account_id = ?').bind(account.id).first();if(!family)fail();const profiles=JSON.parse(family.document).profiles;if(!row.data.books.some(book=>book.accountId===account.id&&profiles.some(profile=>profile.id===book.profileId)))fail();}
  for(const book of row.data.books){const code=await DB.prepare('SELECT game_id FROM bingo_codes WHERE code = ?').bind(book.code).first();if(code?.game_id!==manifest.gameId)fail();}
 };
 if(existing){await verify(existing);return {...manifest,status:'ready'};}
 const missingRoles=[];for(const account of manifest.accounts){const prior=await DB.prepare('SELECT role FROM app_user_roles WHERE user_id = ?').bind(account.id).first();if(prior&&prior.role!==account.role)fail();if(!prior)missingRoles.push(account);}
 const {game,families}=makeV5Fixture(manifest);
 for(const entry of families)if(await DB.prepare('SELECT account_id FROM bingo_families WHERE account_id = ?').bind(entry.accountId).first())fail();
 // One existing storage transaction creates families, show and unique codes.
 // Runtime roles were separately verified through the private service bootstrap;
 // isolated privileged test databases may include missing roles in this batch.
 game.revision=1;
 const batch=await DB.batch([
  ...missingRoles.map(account=>DB.prepare('INSERT INTO app_user_roles (user_id,role) VALUES (?,?) ON CONFLICT(user_id) DO NOTHING').bind(account.id,account.role)),
  ...families.map(entry=>DB.prepare('INSERT INTO bingo_families (account_id,revision,document) VALUES (?,1,?)').bind(entry.accountId,JSON.stringify(entry.family))),
  DB.prepare('INSERT INTO bingo_games (id,owner_id,revision,document,updated_at) VALUES (?,?,1,?,?)').bind(game.id,game.ownerId,store.serialize(game),Date.now()),
  ...game.books.map(book=>DB.prepare('INSERT INTO bingo_codes (code,game_id) VALUES (?,?)').bind(book.code,game.id)),
 ]);
 if(batch.length!==7+missingRoles.length||batch.some(result=>result.success===false))fail();
 await verify(await store.game(manifest.gameId));
 return {...manifest,status:'ready'};
}
async function authenticatedProbe(env,manifest,control={}){
 const jar=new Map(),account=manifest.accounts[0];
 const client=createServerClient(env.SUPABASE_URL,env.SUPABASE_PUBLISHABLE_KEY,{auth:{flowType:'pkce',autoRefreshToken:false,detectSessionInUrl:false,persistSession:true},cookieOptions:{httpOnly:true,secure:true,sameSite:'lax',path:'/'},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>{for(const value of values)jar.set(value.name,value.value);}}});
 const signed=await client.auth.signInWithPassword({email:account.email,password:account.password});if(signed.error||signed.data.user?.id!==account.id)fail();
 await privateWrite(root+'/browser-state.json',{cookies:[...jar].map(([name,value])=>({name,value,domain:'milo-staging.dgwebservices.nl',path:'/',httpOnly:true,secure:true,sameSite:'Lax',expires:Math.floor(Date.now()/1000)+1800})),origins:[]});
 const cookie=[...jar].map(([name,value])=>name+'='+encodeURIComponent(value)).join('; ');
 const regieId=control.regieId||crypto.randomUUID(),instanceId=control.instanceId||crypto.randomUUID();
 const api=async(path,body,header='X-Vlampie-Bingo')=>{
  if(!path.startsWith('/api/'))fail();const response=await fetch(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json',[header]:'1'},...(body?{body:JSON.stringify({regieId,requestId:crypto.randomUUID(),...body})}:{}),signal:AbortSignal.timeout(20000)});
  const data=await response.json();if(!response.ok)throw Object.assign(Error('Stagingproef niet bevestigd.'),{safeStatus:response.status,safeCode:data.error?.code});return data;
 };
 const session=await api('/api/auth/session');if(!session.authenticated||session.role!=='regie')fail();
 const path='/api/bingo/games/'+manifest.gameId;
 const initial=(await api(path)).game;
 return {api,path,regieId,instanceId,initial,session};
}
function assertV5FixtureControl(control){
 if(!control||![control.gameId,control.regieId,control.instanceId].every(value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value))||!Number.isSafeInteger(control.generation)||control.generation<1)fail();
}
function assertV5FixtureProducer(producer,control,now){
 if(producer?.id!==control.regieId||producer.instanceId!==control.instanceId||producer.generation!==control.generation||producer.gameId!==control.gameId||!Number.isFinite(producer.until)||producer.until<=now)fail();
}
function assertV5FixtureLeases(game,producer,control,now){
 assertV5FixtureControl(control);
 if(game?.id!==control.gameId||game.status!=='running'||game.state?.paused!==true||game.state.control?.id!==control.regieId||!Number.isFinite(game.state.control.until)||game.state.control.until<=now)fail();
 assertV5FixtureProducer(producer,control,now);
}
// Reuse the already-authenticated probe, including its exact API closure, for
// pairing and the immediate keeper. No second login or producer acquisition is
// inserted between publishing the private receipt and renewing the leases.
export async function establishV5FixtureSession(probe,{gameId,keepAlive=false,now=Date.now,saveControl,saveEngine,onReady=()=>{},maintenance={}}){
 const {api,path,regieId,instanceId}=probe,state=(await api(path)).game;
 if(state.id!==gameId||keepAlive&&(state.status!=='running'||state.state?.paused!==true))fail();
 await api(path+'/heartbeat',{});
 const current=await api('/api/output'),claimed=await api('/api/output',{action:'producer-claim',clientId:regieId,instanceId,gameId,expectedGeneration:current.state?.generation??current.state?.producer?.generation??0},'X-Vlampie-Output');
 const producer=claimed.state?.producer,generation=producer?.generation;
 if(!Number.isSafeInteger(generation)||generation<1||producer.id!==regieId||producer.instanceId!==instanceId||producer.gameId!==gameId||!(producer.until>now()))fail();
 const studioBody={clientId:regieId,instanceId,generation};
 await api('/api/studio-3d?game='+gameId,{...studioBody,action:'configure',enabled:true},'X-Milo-Studio-3D');
 const pair=await api('/api/studio-3d?game='+gameId,{...studioBody,action:'pair',role:'engine'},'X-Milo-Studio-3D'),grant=pair.state?.grants?.engine;
 if(typeof pair.token!=='string'||!pair.token||pair.role!=='engine'||pair.state?.gameId!==gameId||pair.state.programme?.source!=='2d'||typeof grant?.id!=='string'||!/^[a-f0-9-]{36}$/.test(grant.id)||grant.generation!==generation)fail();
 const control={gameId,regieId,instanceId,generation,engineGrantId:grant.id,createdAt:now()};
 await saveControl(control);await saveEngine({origin,gameId,engineId:crypto.randomUUID(),generation,grantId:grant.id,grant:pair.token});
 onReady({control,state});
 const maintained=keepAlive?await maintainV5FixtureSession(api,control,{...maintenance,now}):null;
 return {control,state,maintained};
}
// This bounded keeper renews an existing paused rehearsal lease only. It never
// claims expired control, takes over another producer, publishes or draws.
export async function maintainV5FixtureSession(api,control,{durationMs=600000,now=Date.now,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 assertV5FixtureControl(control);if(!Number.isSafeInteger(durationMs)||durationMs<1||durationMs>600000)fail();
 const {gameId,regieId,instanceId,generation}=control;
 const started=now();let renewals=0;
 while(now()-started<durationMs){
  const game=(await api('/api/bingo/games/'+gameId)).game,current=await api('/api/output'),producer=current.state?.producer;
  assertV5FixtureLeases(game,producer,control,now());
  await api('/api/bingo/games/'+gameId+'/heartbeat',{renewOnly:true});
  if(!(producer.until>now()))fail();
  const result=await api('/api/output',{action:'producer-claim',clientId:regieId,instanceId,gameId,expectedGeneration:generation,renewOnly:true},'X-Vlampie-Output');
  assertV5FixtureProducer(result.state?.producer,control,now());
  renewals++;const remaining=durationMs-(now()-started);if(remaining>0)await sleep(Math.min(4000,remaining));
 }
 return {renewals};
}
export async function closeV5FixtureSession(api,control,{now=Date.now,onConfirmed=async()=>{}}={}){
 assertV5FixtureControl(control);
 if(typeof control.engineGrantId!=='string'||!/^[a-f0-9-]{36}$/.test(control.engineGrantId))fail();
 const read=async()=>{
  const game=(await api('/api/bingo/games/'+control.gameId)).game,current=await api('/api/output'),studio=await api('/api/studio-3d?game='+control.gameId);
  assertV5FixtureLeases(game,current.state?.producer,control,now());
  if(studio.gameId!==control.gameId||studio.programme?.source!=='2d'||studio.producer?.id!==control.regieId||studio.producer.instanceId!==control.instanceId||studio.producer.generation!==control.generation||!(studio.producer.until>now()))fail();
  return studio;
 };
 const before=await read();
 if(before.grants?.engine?.id!==control.engineGrantId||before.grants.engine.generation!==control.generation)fail();
 await api('/api/studio-3d?game='+control.gameId,{action:'revoke',role:'engine',clientId:control.regieId,instanceId:control.instanceId,generation:control.generation,expectedGrantId:control.engineGrantId},'X-Milo-Studio-3D');
 const after=await read();if(after.engine!==null||after.grants?.engine)fail();
 await onConfirmed();return {closed:true,programme:'2d',engineCleared:true};
}
export async function main(argv=process.argv.slice(2)){
 if(argv.length!==1||!['prepare','create','inspect','session','session-maintain','close-session','rehearse','maintain','bind-legacy-auth'].includes(argv[0]))fail();
 const env=await runtime();await mkdir(root,{mode:0o700,recursive:true});
 for(let at=root;;at=dirname(at)){const info=await lstat(at);if(!info.isDirectory()||info.uid!==0||(info.mode&0o022)||await realpath(at)!==at)fail();if(at==='/')break;}
 if((await lstat(root)).mode&0o077)fail();
 let manifest;try{manifest=JSON.parse(await privateRead(manifestPath));}catch(error){if(error.code!=='ENOENT'||!['prepare','create'].includes(argv[0]))throw error;manifest={version:1,origin,gameId:crypto.randomUUID(),marker:crypto.randomUUID(),accounts:[],status:'pending'};await privateWrite(manifestPath,manifest);}
 if(manifest.version!==1||manifest.origin!==origin||!Array.isArray(manifest.accounts)||manifest.accounts.length>3)fail();
 if(argv[0]==='bind-legacy-auth'){
  const result=await bindLegacyV5FixtureAuth(env,{manifest});
  console.log(JSON.stringify({version:1,action:'bind-legacy-auth',...result,credentialsPrinted:false}));return;
 }
 const DB=await createPostgresDatabase(env.DATABASE_URL,{caBase64:env.SUPABASE_DB_CA_BASE64});
 try{
  if(argv[0]==='create')await ensureV5FixtureRoles(env,{DB,manifest});
  if(['prepare','create'].includes(argv[0])){manifest=await provisionV5Fixture(env,{DB,manifest,save:value=>privateWrite(manifestPath,value),createGame:argv[0]==='create'});await privateWrite(manifestPath,manifest);}
  if(manifest.status==='prepared'){console.log(JSON.stringify({version:1,status:'prepared',gameId:manifest.gameId,ownerId:manifest.accounts[0].id,fictitiousAccounts:manifest.accounts.length,privateManifest:manifestPath,databaseShowsCreated:0,credentialsPrinted:false}));return;}
  const row=await new BingoStore(DB).game(manifest.gameId);if(!isVlampieV5Fixture(row?.data)||row.data.technicalFixture.marker!==manifest.marker)fail();
  if(['maintain','close-session'].includes(argv[0])){
   const control=JSON.parse(await privateRead(root+'/control-session.json'));
   if(control.gameId!==manifest.gameId||!Number.isSafeInteger(control.createdAt)||control.createdAt>Date.now()||Date.now()-control.createdAt>1800000)fail();
   const probe=await authenticatedProbe(env,manifest,control);
   if(argv[0]==='close-session'){
    const removeGrant=async()=>{const path=root+'/engine-session.json',saved=JSON.parse(await privateRead(path));if(saved.origin!==origin||saved.gameId!==control.gameId||saved.generation!==control.generation||saved.grantId!==control.engineGrantId)fail();await unlink(path);const directory=await open(root,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);try{await directory.sync();}finally{await directory.close();}};
    const result=await closeV5FixtureSession(probe.api,control,{onConfirmed:removeGrant});console.log(JSON.stringify({version:1,action:'close-session',...result,credentialsPrinted:false}));return;
   }
   console.log(JSON.stringify({version:1,action:'maintain',gameId:manifest.gameId,durationSeconds:600,automaticTakeover:false,credentialsPrinted:false}));
   const result=await maintainV5FixtureSession(probe.api,control);console.log(JSON.stringify({version:1,action:'maintain-complete',...result,credentialsPrinted:false}));return;
  }
  if(['session','session-maintain','rehearse'].includes(argv[0])){
   const probe=await authenticatedProbe(env,manifest),{api,path,regieId,instanceId}=probe;
   const v5=await api('/api/vlampie-v5?game='+manifest.gameId+'&regieId='+regieId);if(v5.studio?.programme?.source!=='2d')fail();
   let officialBall=null;
   if(argv[0]==='rehearse'){
    if(probe.initial.state.drawn.length||probe.initial.state.pending||probe.initial.status!=='draft')fail();
    await api(path+'/start',{});
    const round=probe.initial.plan.blocks.findIndex(block=>block.type==='round');
    await api(path+'/activate',{blockIndex:round});
    try{
     const reserved=await api(path+'/reserve',{}),view=await api('/api/vlampie-v5?game='+manifest.gameId+'&regieId='+regieId);if(!reserved.pending?.token||view.state.drawn.length||view.state.lastNumber!==null||view.state.pending!==true)fail();
     const committed=await api(path+'/commit',{token:reserved.pending.token});officialBall=officialBallBinding(committed.game);
     if(!officialBall||committed.game.state.drawn.length!==1)fail();
     await api(path+'/pause',{paused:true});
    }catch(error){await api(path+'/pause',{paused:true}).catch(()=>{});throw error;}
   }
   const result=await establishV5FixtureSession(probe,{gameId:manifest.gameId,keepAlive:argv[0]==='session-maintain',saveControl:value=>privateWrite(root+'/control-session.json',value),saveEngine:value=>privateWrite(root+'/engine-session.json',value),onReady:({state})=>console.log(JSON.stringify({version:1,action:argv[0],authenticatedRole:sessionRole(probe.session),gameId:manifest.gameId,officialBall,drawn:state.state.drawn,paused:state.state.paused,programme:'2d',engineGrantPrivateFile:root+'/engine-session.json',browserStatePrivateFile:root+'/browser-state.json',...(argv[0]==='session-maintain'?{durationSeconds:600,automaticTakeover:false}:{}),credentialsPrinted:false}))});
   if(result.maintained)console.log(JSON.stringify({version:1,action:'session-maintain-complete',...result.maintained,credentialsPrinted:false}));return;
  }
  console.log(JSON.stringify({version:1,status:manifest.status,gameId:manifest.gameId,ownerId:row.owner_id,brandId:'vlampie',profile:'duindorp-v22',fictitiousAccounts:manifest.accounts.length,privateManifest:manifestPath,url:origin+'/#/vlampie-v5/'+manifest.gameId,externalMessages:0,publicBroadcasts:0,credentialsPrinted:false}));
 }finally{await DB.close();}
}
const sessionRole=session=>session.role==='regie'?'regie':null;
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(error=>{console.error(JSON.stringify({message:'De besloten V5-fixture is niet bevestigd.',...(Number.isInteger(error.safeStatus)?{status:error.safeStatus}:{}),...(typeof error.safeCode==='string'&&/^[a-z0-9_]{1,60}$/.test(error.safeCode)?{code:error.safeCode}:{}),credentialsPrinted:false}));process.exitCode=1;});
