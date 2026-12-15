import {hostname,networkInterfaces} from 'node:os';
import {constants} from 'node:fs';
import {open,mkdir,readFile,realpath,lstat,rename} from 'node:fs/promises';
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
async function privateWrite(path,data){const temporary=path+'.'+crypto.randomUUID()+'.tmp',file=await open(temporary,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|constants.O_NOFOLLOW,0o600);try{await file.writeFile(JSON.stringify(data,null,2)+'\n');await file.sync();}finally{await file.close();}await rename(temporary,path);}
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
export async function provisionV5Fixture(env,{DB,manifest,save,fetcher=fetch,createGame=true}){
 // The only external service here is the existing staging Auth service. Admin
 // creation confirms .invalid test accounts directly and sends no email.
 const auth=async body=>{const response=await fetcher(env.SUPABASE_URL+'/auth/v1/admin/users',{method:'POST',headers:{apikey:env.SUPABASE_SECRET_KEY,Authorization:'Bearer '+env.SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});if(!response.ok)fail();const user=await response.json();if(!/^[a-f0-9-]{36}$/.test(user.id))fail();return user;};
 for(let index=manifest.accounts.length;index<3;index++){
  const role=index===0?'regie':'player',email='vlampie-v5-'+['regie','gezin-a','gezin-b'][index]+'-'+manifest.gameId.slice(0,8)+'@example.invalid',password=crypto.randomUUID()+crypto.randomUUID();
  const user=await auth({email,password,email_confirm:true,user_metadata:{testOnly:true,rehearsal:VLAMPIE_V5_FIXTURE_TAG}});
  manifest.accounts.push({id:user.id,email,password,role});await save(manifest);
 }
 if(!createGame)return {...manifest,status:'prepared'};
 const store=new BingoStore(DB),existing=await store.game(manifest.gameId);
 if(existing){if(!isVlampieV5Fixture(existing.data)||existing.data.technicalFixture.marker!==manifest.marker||existing.owner_id!==manifest.accounts[0].id)fail();for(const book of existing.data.books){const code=await DB.prepare('SELECT game_id FROM bingo_codes WHERE code = ?').bind(book.code).first();if(code?.game_id!==manifest.gameId)fail();}return {...manifest,status:'ready'};}
 for(const account of manifest.accounts){const prior=await DB.prepare('SELECT role FROM app_user_roles WHERE user_id = ?').bind(account.id).first();if(prior&&prior.role!==account.role)fail();}
 const {game,families}=makeV5Fixture(manifest);
 for(const entry of families)if(await DB.prepare('SELECT account_id FROM bingo_families WHERE account_id = ?').bind(entry.accountId).first())fail();
 // One existing storage transaction creates roles, families, show and unique
 // codes together. A failed insert cannot leave a half-created fixture.
 game.revision=1;
 await DB.batch([
  ...manifest.accounts.map(account=>DB.prepare('INSERT INTO app_user_roles (user_id,role) VALUES (?,?) ON CONFLICT(user_id) DO NOTHING').bind(account.id,account.role)),
  ...families.map(entry=>DB.prepare('INSERT INTO bingo_families (account_id,revision,document) VALUES (?,1,?)').bind(entry.accountId,JSON.stringify(entry.family))),
  DB.prepare('INSERT INTO bingo_games (id,owner_id,revision,document,updated_at) VALUES (?,?,1,?,?)').bind(game.id,game.ownerId,store.serialize(game),Date.now()),
  ...game.books.map(book=>DB.prepare('INSERT INTO bingo_codes (code,game_id) VALUES (?,?)').bind(book.code,game.id)),
 ]);
 return {...manifest,status:'ready'};
}
async function authenticatedProbe(env,manifest){
 const jar=new Map(),account=manifest.accounts[0];
 const client=createServerClient(env.SUPABASE_URL,env.SUPABASE_PUBLISHABLE_KEY,{auth:{flowType:'pkce',autoRefreshToken:false,detectSessionInUrl:false,persistSession:true},cookieOptions:{httpOnly:true,secure:true,sameSite:'lax',path:'/'},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>{for(const value of values)jar.set(value.name,value.value);}}});
 const signed=await client.auth.signInWithPassword({email:account.email,password:account.password});if(signed.error||signed.data.user?.id!==account.id)fail();
 await privateWrite(root+'/browser-state.json',{cookies:[...jar].map(([name,value])=>({name,value,domain:'milo-staging.dgwebservices.nl',path:'/',httpOnly:true,secure:true,sameSite:'Lax',expires:Math.floor(Date.now()/1000)+1800})),origins:[]});
 const cookie=[...jar].map(([name,value])=>name+'='+encodeURIComponent(value)).join('; ');
 const regieId=crypto.randomUUID(),instanceId=crypto.randomUUID();
 const api=async(path,body,header='X-Vlampie-Bingo')=>{
  if(!path.startsWith('/api/'))fail();const response=await fetch(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json',[header]:'1'},...(body?{body:JSON.stringify({regieId,requestId:crypto.randomUUID(),...body})}:{}),signal:AbortSignal.timeout(20000)});
  const data=await response.json();if(!response.ok)throw Object.assign(Error('Stagingproef niet bevestigd.'),{safeStatus:response.status,safeCode:data.error?.code});return data;
 };
 const session=await api('/api/auth/session');if(!session.authenticated||session.role!=='regie')fail();
 const path='/api/bingo/games/'+manifest.gameId;
 const initial=(await api(path)).game;
 return {api,path,regieId,instanceId,initial,session};
}
export async function main(argv=process.argv.slice(2)){
 if(argv.length!==1||!['prepare','create','inspect','session','rehearse'].includes(argv[0]))fail();
 const env=await runtime();await mkdir(root,{mode:0o700,recursive:true});
 for(let at=root;;at=dirname(at)){const info=await lstat(at);if(!info.isDirectory()||info.uid!==0||(info.mode&0o022)||await realpath(at)!==at)fail();if(at==='/')break;}
 if((await lstat(root)).mode&0o077)fail();
 let manifest;try{manifest=JSON.parse(await privateRead(manifestPath));}catch(error){if(error.code!=='ENOENT'||!['prepare','create'].includes(argv[0]))throw error;manifest={version:1,origin,gameId:crypto.randomUUID(),marker:crypto.randomUUID(),accounts:[],status:'pending'};await privateWrite(manifestPath,manifest);}
 if(manifest.version!==1||manifest.origin!==origin||!Array.isArray(manifest.accounts)||manifest.accounts.length>3)fail();
 const DB=await createPostgresDatabase(env.DATABASE_URL,{caBase64:env.SUPABASE_DB_CA_BASE64});
 try{
  if(['prepare','create'].includes(argv[0])){manifest=await provisionV5Fixture(env,{DB,manifest,save:value=>privateWrite(manifestPath,value),createGame:argv[0]==='create'});await privateWrite(manifestPath,manifest);}
  if(manifest.status==='prepared'){console.log(JSON.stringify({version:1,status:'prepared',gameId:manifest.gameId,ownerId:manifest.accounts[0].id,fictitiousAccounts:manifest.accounts.length,privateManifest:manifestPath,databaseShowsCreated:0,credentialsPrinted:false}));return;}
  const row=await new BingoStore(DB).game(manifest.gameId);if(!isVlampieV5Fixture(row?.data)||row.data.technicalFixture.marker!==manifest.marker)fail();
  if(['session','rehearse'].includes(argv[0])){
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
   const state=(await api(path)).game;
   await api(path+'/heartbeat',{});
   const current=await api('/api/output');
   const producer=await api('/api/output',{action:'producer-claim',clientId:regieId,instanceId,gameId:manifest.gameId,expectedGeneration:current.state?.generation??current.state?.producer?.generation??0},'X-Vlampie-Output');
   const generation=producer.state?.producer?.generation??producer.producer?.generation;if(!generation)fail();
   const studioBody={clientId:regieId,instanceId,generation};
   await api('/api/studio-3d?game='+manifest.gameId,{...studioBody,action:'configure',enabled:true},'X-Milo-Studio-3D');
   const pair=await api('/api/studio-3d?game='+manifest.gameId,{...studioBody,action:'pair',role:'engine'},'X-Milo-Studio-3D');if(!pair.token)fail();
   await privateWrite(root+'/engine-session.json',{origin,gameId:manifest.gameId,engineId:crypto.randomUUID(),generation,grant:pair.token});
   console.log(JSON.stringify({version:1,action:argv[0],authenticatedRole:sessionRole(probe.session),gameId:manifest.gameId,officialBall,drawn:state.state.drawn,paused:state.state.paused,programme:'2d',engineGrantPrivateFile:root+'/engine-session.json',browserStatePrivateFile:root+'/browser-state.json',credentialsPrinted:false}));return;
  }
  console.log(JSON.stringify({version:1,status:manifest.status,gameId:manifest.gameId,ownerId:row.owner_id,brandId:'vlampie',profile:'duindorp-v22',fictitiousAccounts:manifest.accounts.length,privateManifest:manifestPath,url:origin+'/#/vlampie-v5/'+manifest.gameId,externalMessages:0,publicBroadcasts:0,credentialsPrinted:false}));
 }finally{await DB.close();}
}
const sessionRole=session=>session.role==='regie'?'regie':null;
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(()=>{console.error('De besloten V5-fixture is niet bevestigd. Geen privégegevens afgedrukt.');process.exitCode=1;});
