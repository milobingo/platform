/** Root-only administration for two new, fixed staging fixtures. No Auth,
 * family, role, payment or existing-show writes. Credentials never leave host. */
import {hostname} from 'node:os';
import {constants} from 'node:fs';
import {mkdir,open,realpath,lstat} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {BingoStore} from '../../server/bingo-store.js';
import {activateBlock} from '../../server/bingo-model.js';
import {createPostgresDatabase,createStorageEnvironment} from '../../server/node-storage.js';
import {readSecret} from '../../server/secrets.js';
import {validateV5FixtureTarget} from '../vlampie-v5/staging-fixture.mjs';
import {privateFixtureTarget,privateFixtureAccountsMatch,PRIVATE_FIXTURE_ACCOUNTS,ORIGINAL_PRIVATE_FIXTURE_GAME,BROADCAST_READY_PLINGO_GAME,BROADCAST_READY_FULL_GAME,BROADCAST_READY_FULL_R2_GAME,BROADCAST_READY_FULL_R3_GAME} from '../vlampie-v5/private-fixture-targets.mjs';
import {makeV51RehearsalFixture} from './rehearsal-fixture.mjs';
import {verifyV51Preservation,verifyV51R2Preservation,verifyV51R3Preservation} from './preservation.mjs';

const digest=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
const fail=code=>{throw Object.assign(Error('De besloten V5.1-hoststap is geweigerd.'),{safeCode:code});};
export function fixedV51Target(id){if(![BROADCAST_READY_PLINGO_GAME,BROADCAST_READY_FULL_GAME,BROADCAST_READY_FULL_R2_GAME,BROADCAST_READY_FULL_R3_GAME].includes(id))fail('target');return privateFixtureTarget(id);}
/** Optional data initialization for the first visual milestone only. These
 * 24 balls are explicitly synthetic setup, not a paced draw measurement.
 * Claims, the real claim window and the winner still use the ordinary API.
 * The complete-show fixture cannot use this operation. */
export function initialiseFirstPlingo(game,now=Date.now()){
 const target=fixedV51Target(game?.id);
 if(target.gameId!==BROADCAST_READY_PLINGO_GAME||game.ownerId!==target.ownerId||game.technicalFixture?.marker!==target.marker||game.technicalFixture.broadcastReadyVersion!==51||game.technicalFixture.v51?.kind!=='plingo82'||game.status!=='draft'||game.state.drawn.length||game.results.length||game.orders?.length||game.books?.length!==4||game.state.pending||game.state.callId||game.state.drawHold)fail('initialization_scope');
 const rounds=game.plan.blocks.filter(b=>b.type==='round'),round=rounds[0],goal=round?.goals?.[0],pattern=game.plan.patterns.find(p=>p.id===goal?.patternId),card=game.books[0].cards[0];
 if(rounds.length!==1||round.goals.length!==1||pattern?.variant!=='fixed'||pattern.cells?.length!==25||pattern.freeCenter!==true||game.books.some(b=>b.cards?.length!==1||JSON.stringify(b.cards[0])!==JSON.stringify(card)))fail('initialization_cards');
 const drawn=card.filter(n=>Number.isInteger(n)&&n>=1&&n<=75);if(drawn.length!==24||new Set(drawn).size!==24)fail('initialization_cards');
 game.status='running';game.startedAt=now;activateBlock(game,game.plan.blocks.indexOf(round),0,now);
 game.state.drawn=drawn;game.state.deck=[...drawn,...Array.from({length:75},(_,i)=>i+1).filter(n=>!drawn.includes(n))];game.state.lastCommit={token:crypto.randomUUID(),number:drawn.at(-1),index:drawn.length,at:now};game.state.paused=true;
 game.technicalFixture.v51.initialization={kind:'synthetic-24-balls',at:now,officialResultCreated:false,pacedDrawMeasurement:false};
 return {initialized:true,syntheticBalls:24,officialResultCreated:false,pacedDrawMeasurement:false,fullShowChanged:false};
}
async function privateRead(path){
 const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const s=await f.stat();if(!s.isFile()||s.uid!==0||s.nlink!==1||(s.mode&0o077)||s.size>16*1024*1024)fail('private_file');return JSON.parse(await f.readFile('utf8'));}finally{await f.close();}
}
async function writeOnce(path,value){
 const f=await open(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
 try{await f.writeFile(JSON.stringify(value,null,2)+'\n');await f.sync();}finally{await f.close();}
 const directory=await open(dirname(path),constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);try{await directory.sync();}finally{await directory.close();}
}
async function privateRoot(target){
 await mkdir(target.root,{mode:0o700});
}
async function checkRoot(target){
 for(let p=target.root;;p=dirname(p)){const s=await lstat(p);if(!s.isDirectory()||s.uid!==0||(s.mode&0o022)||await realpath(p)!==p)fail('private_root');if(p==='/')break;}
 if((await lstat(target.root)).mode&0o077)fail('private_root');
}
export async function readV51Runtime(){
 if(process.getuid?.()!==0||hostname()!=='dg-nxttrack-01')fail('host');
 const path=await realpath('/srv/sites/milobingo-staging/current/.runtime.env');
 if(!path.startsWith('/etc/dg-sites/milobingo-staging.runtime.d/')||!path.endsWith('.env'))fail('runtime_path');
 const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);let text;
 try{const s=await f.stat();if(!s.isFile()||s.uid!==0||(s.mode&0o077)||s.nlink!==1||s.size>200000)fail('runtime_file');text=await f.readFile('utf8');}finally{await f.close();}
 const env={};for(const line of text.trimEnd().split('\n')){const m=/^([A-Z][A-Z0-9_]*)="((?:[^"\\]|\\[\\"])*)"$/.exec(line);if(!m||Object.hasOwn(env,m[1]))fail('runtime_encoding');env[m[1]]=m[2].replace(/\\([\\"])/g,'$1');}
 validateV5FixtureTarget(env);return env;
}
export async function collectV51Baseline(DB,target){
 const games=(await DB.prepare('SELECT id,owner_id,revision,document FROM bingo_games ORDER BY id').all()).results;
 if(!Array.isArray(games)||games.length<16||games.length>(target.gameId===BROADCAST_READY_FULL_R3_GAME?19:18)||games.some(g=>g.id===target.gameId))fail('existing_target');
 if(target.gameId===BROADCAST_READY_FULL_R3_GAME&&(games.length!==19||!games.some(g=>g.id===BROADCAST_READY_FULL_R2_GAME)))fail('r3_preservation_baseline');
 const families=[],roles=[];
 for(const a of PRIVATE_FIXTURE_ACCOUNTS){
  const role=await DB.prepare('SELECT user_id,role FROM app_user_roles WHERE user_id = ?').bind(a.id).first();if(role?.role!==a.role)fail('role');roles.push(role);
  if(a.role==='player'){const row=await DB.prepare('SELECT account_id,revision,document FROM bingo_families WHERE account_id = ?').bind(a.id).first();const family=row&&JSON.parse(row.document);if(!family||family.email!==a.email||family.profiles?.length!==1||family.profiles[0].id!==a.profileId||family.profiles[0].name!==a.name||family.blocked||family.onboardingComplete!==true)fail('family');families.push(row);}
 }
 const output=await DB.prepare('SELECT owner_id,revision,document FROM studio_outputs WHERE owner_id = ?').bind(target.ownerId).first();
 const calls=await DB.prepare('SELECT owner_id,revision,document FROM studio_calls WHERE owner_id = ?').bind(target.ownerId).first();
 const o=output&&JSON.parse(output.document),c=calls&&JSON.parse(calls.document),now=Date.now();
 if(!o||o.producer?.until>now||c&&(c.phase!=='completed'||c.resourcesClosed!==true))fail('active_owner');
 if(target.gameId===BROADCAST_READY_FULL_R3_GAME){const previous=JSON.parse(games.find(g=>g.id===BROADCAST_READY_FULL_R2_GAME).document),show=o?.studio3d?.shows?.[BROADCAST_READY_FULL_R2_GAME];if(previous.programBroadcast?.status!=='stopped'||previous.status==='running'&&previous.state.paused!==true||show?.grants?.engine||show?.grants?.compositor||show?.programme?.source!=='2d')fail('r2_not_normally_closed');}

 for(const game of games){const g=JSON.parse(game.document);if(g.ownerId===target.ownerId&&(g.state?.control?.until>now||g.state?.drawHold||g.state?.callId||g.state?.pending||g.state?.resultId||g.state?.window?.status==='open'))fail('active_game');}
 return {version:1,gameId:target.gameId,marker:target.marker,games,families,roles,output,calls,at:now};
}
export function v51BaselineSummary(baseline){return {gameId:baseline.gameId,marker:baseline.marker,existingGames:baseline.games.length,existingGamesSha256:digest(baseline.games),familiesSha256:digest(baseline.families),rolesSha256:digest(baseline.roles),outputSha256:digest(baseline.output),callsSha256:digest(baseline.calls)};}
export async function insertV51Fixture(DB,{target,baseline,game}){
 if(baseline?.version!==1||baseline.gameId!==target.gameId||baseline.marker!==target.marker||game?.id!==target.gameId||game.ownerId!==target.ownerId||game.technicalFixture?.marker!==target.marker||game.technicalFixture.broadcastReadyVersion!==51||game.status!=='draft'||game.state.drawn.length||game.results.length||game.orders?.length||game.books?.length!==4||new Set(game.books.map(b=>b.code)).size!==4)fail('planned_game');
 for(const b of game.books)if(!PRIVATE_FIXTURE_ACCOUNTS.some(a=>a.role==='player'&&a.id===b.accountId&&a.profileId===b.profileId&&a.name===b.name))fail('planned_book');
 const existing=await DB.prepare('SELECT document FROM bingo_games WHERE id = ?').bind(game.id).first();
 if(existing){if(existing.document!==new BingoStore(DB).serialize(game))fail('existing_changed');return {created:false,gameId:game.id};}
 const guard=['(SELECT COUNT(*) FROM bingo_games) = ?',...baseline.games.map(()=> 'EXISTS (SELECT 1 FROM bingo_games WHERE id = ? AND owner_id = ? AND revision = ? AND document = ?)'),...baseline.families.map(()=> 'EXISTS (SELECT 1 FROM bingo_families WHERE account_id = ? AND revision = ? AND document = ?)'),...baseline.roles.map(()=> 'EXISTS (SELECT 1 FROM app_user_roles WHERE user_id = ? AND role = ?)'),'EXISTS (SELECT 1 FROM studio_outputs WHERE owner_id = ? AND revision = ? AND document = ?)',baseline.calls?'EXISTS (SELECT 1 FROM studio_calls WHERE owner_id = ? AND revision = ? AND document = ?)':'NOT EXISTS (SELECT 1 FROM studio_calls WHERE owner_id = ?)'].join(' AND ');
 const args=[baseline.games.length,...baseline.games.flatMap(g=>[g.id,g.owner_id,g.revision,g.document]),...baseline.families.flatMap(f=>[f.account_id,f.revision,f.document]),...baseline.roles.flatMap(r=>[r.user_id,r.role]),baseline.output.owner_id,baseline.output.revision,baseline.output.document,...(baseline.calls?[baseline.calls.owner_id,baseline.calls.revision,baseline.calls.document]:[target.ownerId])];
 const serialized=new BingoStore(DB).serialize(game);
 const results=await DB.batch([DB.prepare('INSERT INTO bingo_games (id,owner_id,revision,document,updated_at) SELECT ?,?,1,?,? WHERE '+guard+' RETURNING id').bind(game.id,game.ownerId,serialized,Date.now(),...args),...game.books.map(b=>DB.prepare("INSERT INTO bingo_codes (code,game_id) SELECT ?,? WHERE EXISTS (SELECT 1 FROM bingo_games WHERE id = ? AND json_extract(document,'$.lastOp') = ?) RETURNING code").bind(b.code,game.id,game.id,game.lastOp))]);
 if(results.length!==5||results.some(r=>r.success===false||r.results?.length!==1))fail('atomic_insert');
 for(const old of baseline.games){const actual=await DB.prepare('SELECT document FROM bingo_games WHERE id = ?').bind(old.id).first();if(actual?.document!==old.document)fail('preservation_after');}
 for(const old of baseline.families){const actual=await DB.prepare('SELECT document FROM bingo_families WHERE account_id = ?').bind(old.account_id).first();if(actual?.document!==old.document)fail('family_after');}
 return {created:true,gameId:game.id,newGames:1,newBooks:4,newAuthAccounts:0,oldGameWrites:0,familyWrites:0,roleWrites:0,orderWrites:0,officialResultsCreated:0,ballsDrawn:0};
}
export async function fixtureHostMain(argv=process.argv.slice(2)){
 if(argv.length!==2)fail('arguments');const [action,id]=argv,target=fixedV51Target(id),env=await readV51Runtime();
 if(['auth-browsers','session-broadcast','session-broadcast-maintain','adopt-broadcast','close-broadcast','inspect-session'].includes(action)){
  globalThis[Symbol.for('vlampie.v5.private-broadcast-helper-entry')]=true;
  const {main}=await import('../vlampie-v5/staging-fixture.mjs');return main([action==='inspect-session'?'inspect':action],{privateBroadcast:true,targetGameId:id});
 }
 if(action==='provider-status'){
  const storage=await createStorageEnvironment(env);try{const record=await readSecret({...env,...storage,NATIVE_PROVIDER_SETTINGS:true,OPENAI_ENV_ONLY:true});console.log(JSON.stringify({version:1,configured:!!record.key,source:record.source,disabled:record.disabled,connectionTest:record.connectionTest||null,credentialsPrinted:false}));return;}finally{await storage.close();}
 }
 if(!['inspect','prepare','create','initialize-first-plingo','verify-preservation'].includes(action))fail('action');
 const DB=await createPostgresDatabase(env.DATABASE_URL,{caBase64:env.SUPABASE_DB_CA_BASE64});
 try{
  if(action==='verify-preservation'){
   if(![BROADCAST_READY_FULL_GAME,BROADCAST_READY_FULL_R2_GAME,BROADCAST_READY_FULL_R3_GAME].includes(id))fail('preservation_scope');
   const first=await privateRead(fixedV51Target(BROADCAST_READY_PLINGO_GAME).root+'/baseline.json'),full=await privateRead(fixedV51Target(BROADCAST_READY_FULL_GAME).root+'/baseline.json');
   const games=(await DB.prepare('SELECT id,owner_id,revision,document FROM bingo_games ORDER BY id').all()).results,families=[],roles=[];
   for(const a of PRIVATE_FIXTURE_ACCOUNTS){roles.push(await DB.prepare('SELECT user_id,role FROM app_user_roles WHERE user_id = ?').bind(a.id).first());if(a.role==='player')families.push(await DB.prepare('SELECT account_id,revision,document FROM bingo_families WHERE account_id = ?').bind(a.id).first());}
   if(id===BROADCAST_READY_FULL_R3_GAME){console.log(JSON.stringify(verifyV51R3Preservation({r3:await privateRead(target.root+'/baseline.json'),games,families,roles})));return;}
   console.log(JSON.stringify(id===BROADCAST_READY_FULL_R2_GAME?verifyV51R2Preservation({first,full,r2:await privateRead(target.root+'/baseline.json'),games,families,roles}):verifyV51Preservation({first,full,games,families,roles})));return;
  }
  if(action==='inspect'){const baseline=await collectV51Baseline(DB,target);console.log(JSON.stringify({version:1,action,...v51BaselineSummary(baseline),databaseWrites:0,credentialsPrinted:false}));return;}
  if(action==='initialize-first-plingo'){
   if(target.gameId!==BROADCAST_READY_PLINGO_GAME)fail('initialization_scope');await checkRoot(target);
   const planned=await privateRead(target.root+'/planned-game.json'),serialized=new BingoStore(DB).serialize(planned);
   const receipt=await new BingoStore(DB).mutate(id,{authorize:g=>{if(new BingoStore(DB).serialize(g)!==serialized)fail('initialization_changed');},outputGuard:async g=>{const row=await DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id=?').bind(g.ownerId).first(),o=row&&JSON.parse(row.document),s=o?.studio3d?.shows?.[id];if(!row||o.producer?.until>Date.now()||s?.programme?.source&&s.programme.source!=='2d'||s?.engine||s?.grants?.engine||s?.grants?.compositor)fail('initialization_owner');return {ownerId:g.ownerId,revision:row.revision};}},g=>initialiseFirstPlingo(g));
   await writeOnce(target.root+'/initialization-receipt.json',{version:1,action,gameId:id,at:Date.now(),...receipt.result});console.log(JSON.stringify({version:1,action,gameId:id,...receipt.result,credentialsPrinted:false}));return;
  }
  if(action==='prepare'){
   const baseline=await collectV51Baseline(DB,target);await privateRoot(target);await checkRoot(target);
   const source=await privateRead(privateFixtureTarget(ORIGINAL_PRIVATE_FIXTURE_GAME).root+'/fixture.json');if(source.status!=='ready'||source.mode!=='private-broadcast'||!privateFixtureAccountsMatch(source.accounts)||source.accounts.some(a=>typeof a.password!=='string'||a.password.length<32))fail('source_manifest');
   const manifest={version:1,origin:target.origin,mode:'private-broadcast',status:'prepared',gameId:target.gameId,marker:target.marker,accounts:source.accounts,authFixtureGameId:ORIGINAL_PRIVATE_FIXTURE_GAME,createdAt:Date.now()};
   const {game}=makeV51RehearsalFixture(manifest,manifest.createdAt);game.revision=1;game.lastOp=crypto.randomUUID();
   await writeOnce(target.root+'/baseline.json',baseline);await writeOnce(target.root+'/planned-game.json',game);await writeOnce(target.root+'/fixture-prepared.json',manifest);
   console.log(JSON.stringify({version:1,action,...v51BaselineSummary(baseline),plannedGameSha256:digest(game),databaseWrites:0,credentialsPrinted:false}));return;
  }
  await checkRoot(target);const baseline=await privateRead(target.root+'/baseline.json'),game=await privateRead(target.root+'/planned-game.json'),manifest=await privateRead(target.root+'/fixture-prepared.json');
  if(!privateFixtureAccountsMatch(manifest.accounts)||manifest.gameId!==id||manifest.marker!==target.marker)fail('manifest');
  const receipt=await insertV51Fixture(DB,{target,baseline,game});await writeOnce(target.root+'/fixture.json',{...manifest,status:'ready',preservedGames:baseline.games.map(g=>({gameId:g.id,gameSha256:digest(g.document)}))});
  await writeOnce(target.root+'/creation-receipt.json',{version:1,...receipt,...v51BaselineSummary(baseline),at:Date.now()});console.log(JSON.stringify({version:1,action,...receipt,credentialsPrinted:false}));
 }finally{await DB.close();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)fixtureHostMain().catch(e=>{console.error(JSON.stringify({message:'Besloten V5.1-hoststap niet bevestigd.',code:/^[a-z0-9_]{1,60}$/.test(e.safeCode||'')?e.safeCode:'host_step_failed',credentialsPrinted:false}));process.exitCode=1;});
