import {hostname,networkInterfaces} from 'node:os';
import {createHash} from 'node:crypto';
import {privateFixtureTarget,privateFixtureBinding,privateFixtureAccountsMatch,ORIGINAL_PRIVATE_FIXTURE_GAME,SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME,PRIVATE_FIXTURE_ACCOUNTS} from './private-fixture-targets.mjs';
import {constants} from 'node:fs';
import {open,mkdir,readFile,realpath,lstat,rename,unlink,rmdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServerClient} from '@supabase/ssr';
import {officialBallBinding} from '../../public/official-audio.js';
import {makeGame,generateBooks,familyDefault,activateBlock} from '../../server/bingo-model.js';
import {publishGameRules} from '../../server/game-rules.js';
import {BingoStore} from '../../server/bingo-store.js';
import {programMediaHoldsDraw} from '../../server/vlampie-v5-program-media.js';
import {createPostgresDatabase} from '../../server/node-storage.js';
import {postgresTlsOptions} from '../../server/node-postgres-tls.js';
import {seedV5CallFixture,adoptV5CallBroadcastSession,closeV5CallBroadcastSession} from './private-call-fixture-lifecycle.mjs';
import {VLAMPIE_V5_FIXTURE_TAG,VLAMPIE_V5_BROADCAST_FIXTURE_TAG,isVlampieV5Fixture} from '../../server/vlampie-v5-fixture.js';

const origin='https://milo-staging.dgwebservices.nl';
let root='/var/lib/milobingo-v5-rehearsal';
let manifestPath=root+'/fixture.json';
const fail=()=>{throw Error('Besloten V5-fixture geweigerd; controleer host, omgeving en privémanifest.');};
/** Local fixture export/cleanup lifetime only. This does not change Auth JWT
 * expiry, producer leases, grants, or the server's refresh validation. */
export function v5FixtureExportSeconds(manifest){
 const privateFixture=manifest?.version===1&&manifest.origin===origin&&manifest.mode==='private-broadcast'&&!!privateFixtureTarget(manifest.gameId)&&privateFixtureAccountsMatch(manifest.accounts);
 return privateFixture?7200:1800;
}
export function assertV5FixtureControlAge(manifest,control,now=Date.now()){
 if(control?.gameId!==manifest.gameId||!Number.isSafeInteger(control.createdAt)||control.createdAt>now||now-control.createdAt>v5FixtureExportSeconds(manifest)*1000)fail();
}
/** Prepare only the two pre-existing synthetic family documents. The normal
 * onboarding route dispatches welcome mail, so the no-mail rehearsal factory
 * records this local fixture metadata without invoking that route. Consent,
 * microphone readiness and every call action still require the real UI. */
export async function prepareV5BroadcastFamilies(DB,manifest){
 if(v5FixtureExportSeconds(manifest)!==7200||manifest.status!=='ready'||manifest.gameId!==ORIGINAL_PRIVATE_FIXTURE_GAME)fail();
 const store=new BingoStore(DB),row=await store.game(manifest.gameId),game=row?.data;
 if(!isVlampieV5Fixture(game)||game.ownerId!==manifest.accounts[0].id||game.technicalFixture?.marker!==manifest.marker||game.technicalFixture.broadcastTag!==VLAMPIE_V5_BROADCAST_FIXTURE_TAG||game.books?.length!==4||game.orders?.length||game.state.callId||game.state.drawHold)fail();
 const entries=[];
 for(const [index,account]of manifest.accounts.slice(1).entries()){
  if(!game.rehearsalAccounts.includes(account.id))fail();const saved=await DB.prepare('SELECT document FROM bingo_families WHERE account_id = ?').bind(account.id).first();if(!saved)fail();const family=JSON.parse(saved.document),books=game.books.filter(book=>book.accountId===account.id),name='Proefkind '+(index?'B':'A'),ownerName='Technische proefouder '+(index?'B':'A');
  const verify=value=>{const profile=value.profiles?.[0];if(value.email!==account.email||value.profiles?.length!==1||profile?.name!==name||books.length!==2||books.some(book=>book.profileId!==profile.id||book.name!==name)||Object.keys(value.welcomeMailEvents||{}).length||value.ownerName&&value.ownerName!==ownerName||value.onboardingComplete!==undefined&&value.onboardingComplete!==false&&value.onboardingComplete!==true)fail();};verify(family);entries.push({account,ownerName,verify,complete:family.onboardingComplete===true&&family.ownerName===ownerName});
 }
 let changed=0;for(const entry of entries){if(entry.complete)continue;await store.editFamily(entry.account.id,entry.account.email,family=>{entry.verify(family);family.onboardingComplete=true;family.ownerName=entry.ownerName;});changed++;}
 return {prepared:2,changed,gameChanged:false,booksChanged:false,consentChanged:false,mailEventsCreated:0,externalRequests:0};
}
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
export function makeV5Fixture({gameId,marker,accounts,roundCount=4},now=Date.now()){
 if(accounts.length!==3||accounts[0].role!=='regie'||accounts.slice(1).some(a=>a.role!=='player'))fail();
 const ownerId=accounts[0].id,game=makeGame({brandId:'vlampie',title:'Besloten V5-regierepetitie',roundCount,date:new Date(now+86400000).toISOString(),settings:{mode:'manual'}},ownerId,origin,now);
 game.id=gameId;game.testOnly=true;game.technicalFixture={tag:VLAMPIE_V5_FIXTURE_TAG,hidden:true,gameId,ownerId,marker,createdAt:now};
 game.vlampieV5={version:1,profile:'duindorp-v22',rehearsal:true,gameId,ownerId};
 game.settings.minigames=['plingo','wheel','race','stack','case','pusher','midnight'];
 game.rehearsalAccounts=accounts.slice(1).map(a=>a.id);game.ordering={enabled:false};
 publishGameRules(game,now);generateBooks(game,4,'v5-fixture-'+marker,now);
 const families=accounts.slice(1).map((a,i)=>{const family=familyDefault(a.email),profile={id:crypto.randomUUID(),name:'Proefkind '+(i===0?'A':'B'),age:9};family.profiles.push(profile);for(const book of game.books.slice(i*2,i*2+2)){book.accountId=a.id;book.profileId=profile.id;book.name=profile.name;book.age=profile.age;}return {accountId:a.id,family};});
 if(!isVlampieV5Fixture(game))fail();return {game,families};
}
export const V5_RESULT_REHEARSAL_SEQUENCE=Object.freeze(['plingo','race','stack','wheel','case','pusher','midnight']);
export function makeV5BroadcastFixture(manifest,now=Date.now()){
 if(manifest.mode!=='private-broadcast')fail();
 const single=manifest.gameId===PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,callOnly=manifest.gameId===CALL_AUDIO_PRIVATE_FIXTURE_GAME;
 if((single||callOnly)&&(!privateFixtureBinding(manifest.gameId,manifest.marker,manifest.accounts?.[0]?.id)||!privateFixtureAccountsMatch(manifest.accounts)))fail();
 const sequence=single?['plingo']:callOnly?['call-only']:V5_RESULT_REHEARSAL_SEQUENCE,fixture=makeV5Fixture({...manifest,roundCount:sequence.length},now),game=fixture.game;
 game.title='Besloten V5-uitzend- en Plingo-repetitie';game.technicalFixture.broadcastTag=VLAMPIE_V5_BROADCAST_FIXTURE_TAG;
 game.production={...(game.production||{}),calls:{...(game.production?.calls||{}),enabled:true}};game.settings.minigames=['plingo'];
 for(const [index,round] of game.plan.blocks.filter(block=>block.type==='round').entries()){
  const goal=round.goals.find(goal=>{const p=game.plan.patterns.find(p=>p.id===goal.patternId);return p?.variant==='fixed'&&p.cells?.length===25&&p.freeCenter===true;});if(!goal)fail();
  round.title='Technische ronde '+(index+1)+' · '+sequence[index];round.goals=[goal];round.interval=15;
 }
 // This publication has not left the factory or reached a database. Publish
 // the newly created technical seven-round plan once, before provisioning.
 delete game.rulesPublication;publishGameRules(game,now);
 game.technicalFixture.resultRehearsalSequence=callOnly?[]:[...sequence];if(single)game.technicalFixture.singlePlingoRepeat=true;if(callOnly){game.technicalFixture.callOnly2d=true;game.title='Besloten 2D-geluidscontrole';game.settings.minigames=[];}
 return fixture;
}
// Test data only. This creates a reproducible final full-card tie, not a result:
// ordinary authenticated begin/claim and the official 30s window must still
// choose the finalists and winner. No HTTP route can seed cards or a result.
export function seedV5PlingoFixture(game,now=Date.now()){
 if(game.id===CALL_AUDIO_PRIVATE_FIXTURE_GAME)fail();
 if(!isVlampieV5Fixture(game)||game.technicalFixture.tag!==VLAMPIE_V5_FIXTURE_TAG||game.technicalFixture.broadcastTag!==VLAMPIE_V5_BROADCAST_FIXTURE_TAG||game.status!=='draft'||game.state.drawn.length||game.results.length||game.orders?.length||game.books.length!==4||game.rehearsalAccounts.length!==2||game.books.some(book=>!game.rehearsalAccounts.includes(book.accountId)))fail();
 game.status='running';game.startedAt=now;seedResultRound(game,0,now);
 game.technicalFixture.plingoSeededAt=now;return game;
}
function seedResultRound(game,index,now){
 const rounds=game.plan.blocks.filter(block=>block.type==='round'),round=rounds[index],card=structuredClone(game.books[0].cards[index]);
 const single=game.id===PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,sequence=single?['plingo']:V5_RESULT_REHEARSAL_SEQUENCE;
 if(single&&(!privateFixtureBinding(game.id,game.technicalFixture.marker,game.ownerId)||!game.technicalFixture.singlePlingoRepeat||index!==0))fail();
 if(!round||rounds.length!==sequence.length||JSON.stringify(game.technicalFixture.resultRehearsalSequence)!==JSON.stringify(sequence)||!Array.isArray(card)||card.length!==25||game.books.some(book=>book.cards.length!==sequence.length))fail();
 const goalIndex=round.goals.findIndex(goal=>{const p=game.plan.patterns.find(p=>p.id===goal.patternId);return p?.variant==='fixed'&&p.cells?.length===25&&p.freeCenter===true;});if(goalIndex<0)fail();
 for(const book of game.books)book.cards[index]=structuredClone(card);
 activateBlock(game,game.plan.blocks.indexOf(round),goalIndex,now);game.settings.minigames=[sequence[index]];
 const drawn=card.filter(value=>Number.isInteger(value)&&value>=1&&value<=75);if(drawn.length!==24||new Set(drawn).size!==24)fail();
 game.state.drawn=drawn;game.state.deck=[...drawn,...Array.from({length:75},(_,i)=>i+1).filter(n=>!drawn.includes(n))];game.state.lastCommit={token:crypto.randomUUID(),number:drawn.at(-1),index:drawn.length,at:now};game.state.paused=true;
 game.technicalFixture.resultRehearsalIndex=index;game.technicalFixture.resultRehearsalSeededAt=now;return game;
}
export function seedNextV5ResultFixture(game,now=Date.now()){
 if([PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME].includes(game.id))fail();
 const index=game.technicalFixture?.resultRehearsalIndex;
 if(!isVlampieV5Fixture(game)||game.technicalFixture.tag!==VLAMPIE_V5_FIXTURE_TAG||game.technicalFixture.broadcastTag!==VLAMPIE_V5_BROADCAST_FIXTURE_TAG||game.status!=='running'||game.state.paused!==true||!Number.isInteger(index)||index<0||index>=6||game.results.length!==index+1||game.results.some((result,i)=>result.acknowledged!==true||result.roundIndex!==i||result.minigame!==V5_RESULT_REHEARSAL_SEQUENCE[i])||game.state.roundIndex!==index||game.state.resultId||game.state.pending||game.state.window?.status==='open'||game.state.callId||game.state.drawHold||game.orders?.length||game.books.length!==4||game.books.some(book=>!game.rehearsalAccounts.includes(book.accountId)))fail();
 return seedResultRound(game,index+1,now);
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
const fixtureDigest=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
/** Creates only one new allowlisted technical game and its four codes. Never
 * calls Auth or edits a family, role, prior show, result, card or permission. */
export async function provisionReusedV5BroadcastFixture({DB,sourceManifest,targetGameId=SECOND_PRIVATE_FIXTURE_GAME,save,inspectOnly=false,expectedPreservedGames,now=Date.now()}){
 const refuse=code=>{throw Object.assign(Error('De tweede besloten fixture is niet bevestigd.'),{safeCode:'reuse_'+code});};
 const target=privateFixtureTarget(targetGameId),source=privateFixtureTarget(ORIGINAL_PRIVATE_FIXTURE_GAME);
 if(![SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME].includes(targetGameId)||!target||sourceManifest?.version!==1||sourceManifest.origin!==origin||sourceManifest.mode!=='private-broadcast'||sourceManifest.status!=='ready'||sourceManifest.gameId!==source.gameId||!privateFixtureBinding(sourceManifest.gameId,sourceManifest.marker,sourceManifest.accounts?.[0]?.id)||!privateFixtureAccountsMatch(sourceManifest.accounts)||sourceManifest.accounts.some(account=>typeof account.password!=='string'||account.password.length<32||account.password.length>256)||typeof save!=='function'||typeof inspectOnly!=='boolean')refuse('source_manifest');
 const prior=await DB.prepare('SELECT owner_id,revision,document FROM bingo_games WHERE id = ?').bind(source.gameId).first();if(!prior||prior.owner_id!==target.ownerId)refuse('source_game');
 const previous=JSON.parse(prior.document),state=previous.state;
 if(!isVlampieV5Fixture(previous)||!privateFixtureBinding(previous.id,previous.technicalFixture?.marker,previous.ownerId)||previous.technicalFixture.broadcastTag!==VLAMPIE_V5_BROADCAST_FIXTURE_TAG||previous.brandId!=='vlampie'||previous.status!=='running'||state?.paused!==true||state.pending||state.drawHold||state.callId||state.resultId||state.window?.status==='open'||programMediaHoldsDraw(previous)||previous.orders?.length||previous.books?.length!==4||previous.results?.length!==1||previous.results[0].acknowledged!==true||previous.results[0].roundIndex!==0||previous.results[0].minigame!=='plingo'||previous.rehearsalAccounts?.length!==2||previous.rehearsalAccounts.some((id,index)=>id!==PRIVATE_FIXTURE_ACCOUNTS[index+1].id))refuse('source_game');
 const output=await DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(target.ownerId).first(),show=output&&JSON.parse(output.document).studio3d?.shows?.[source.gameId];
 if(!show||show.programme?.source!=='2d'||show.programme?.transition&&!['confirmed','failed'].includes(show.programme.transition.status)||(show.commands||[]).some(command=>!['applied','failed','expired'].includes(command.status)))refuse('output_not_safe');
 const callRow=await DB.prepare('SELECT revision,document FROM studio_calls WHERE owner_id = ?').bind(target.ownerId).first(),call=callRow&&JSON.parse(callRow.document);
 if(call&&(call.phase!=='completed'||call.resourcesClosed!==true))refuse('call_not_closed');
 const families=[];for(const expected of PRIVATE_FIXTURE_ACCOUNTS){const role=await DB.prepare('SELECT role FROM app_user_roles WHERE user_id = ?').bind(expected.id).first();if(role?.role!==expected.role)refuse('source_roles');if(expected.role!=='player')continue;
  const row=await DB.prepare('SELECT revision,document FROM bingo_families WHERE account_id = ?').bind(expected.id).first();if(!row)refuse('source_family');const family=JSON.parse(row.document),profile=family.profiles?.[0],books=previous.books.filter(book=>book.accountId===expected.id);
  if(family.email!==expected.email||family.profiles?.length!==1||profile.id!==expected.profileId||profile.name!==expected.name||profile.age!==9||family.onboardingComplete!==true||family.blocked||books.length!==2||books.some(book=>book.profileId!==expected.profileId||book.name!==expected.name))refuse('source_family');families.push({expected,row});
 }
 const oldCodes=[],preservedCodes=[];for(const book of previous.books){const row=await DB.prepare('SELECT game_id FROM bingo_codes WHERE code = ?').bind(book.code).first();if(row?.game_id!==source.gameId)refuse('source_codes');oldCodes.push(book.code);preservedCodes.push({code:book.code,gameId:source.gameId});}
 const preserve={version:1,gameId:source.gameId,gameSha256:fixtureDigest(prior.document),resultId:previous.results[0].id,resultSha256:fixtureDigest(previous.results[0]),booksSha256:fixtureDigest(previous.books),families:Object.fromEntries(families.map(({expected,row})=>[expected.id,{profileId:expected.profileId,sha256:fixtureDigest(row.document)}]))};
 const preservedRows=[{id:source.gameId,...prior}],preservedGames=[];
 if([PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME].includes(targetGameId)){
  const second=privateFixtureTarget(SECOND_PRIVATE_FIXTURE_GAME),row=await DB.prepare('SELECT owner_id,revision,document FROM bingo_games WHERE id = ?').bind(second.gameId).first(),g=row&&JSON.parse(row.document),s=g?.state,view=output&&JSON.parse(output.document).studio3d?.shows?.[second.gameId];
  if(!g||row.owner_id!==target.ownerId||!isVlampieV5Fixture(g)||!privateFixtureBinding(g.id,g.technicalFixture?.marker,g.ownerId)||g.technicalFixture.broadcastTag!==VLAMPIE_V5_BROADCAST_FIXTURE_TAG||g.status!=='running'||g.orders?.length||g.books?.length!==4||g.books.some(book=>book.cards?.length!==7||!PRIVATE_FIXTURE_ACCOUNTS.slice(1).some(a=>a.id===book.accountId&&a.profileId===book.profileId&&a.name===book.name))||g.results?.length!==7||g.results.some((r,i)=>r.acknowledged!==true||r.type!=='bingo'||r.roundIndex!==i||r.goalIndex!==0||r.minigame!==V5_RESULT_REHEARSAL_SEQUENCE[i])||g.technicalFixture.resultRehearsalIndex!==6||s.roundIndex!==6||s.paused!==true||!s.goalWon||s.pending||s.drawHold||s.callId||s.resultId||s.window?.status==='open'||programMediaHoldsDraw(g)||s.control?.until>now||view?.programme?.source!=='2d'||view.programme?.transition&&!['confirmed','failed'].includes(view.programme.transition.status)||(view.commands||[]).some(c=>!['applied','failed','expired'].includes(c.status)))refuse('second_source_game');
  preservedRows.push({id:second.gameId,...row});
  if(targetGameId===CALL_AUDIO_PRIVATE_FIXTURE_GAME){
   const third=privateFixtureTarget(PLINGO_REPEAT_PRIVATE_FIXTURE_GAME),r3=await DB.prepare('SELECT owner_id,revision,document FROM bingo_games WHERE id = ?').bind(third.gameId).first(),g3=r3&&JSON.parse(r3.document),s3=g3?.state,v3=output&&JSON.parse(output.document).studio3d?.shows?.[third.gameId];
   if(state.control?.until>now||!g3||r3.owner_id!==target.ownerId||!isVlampieV5Fixture(g3)||!privateFixtureBinding(g3.id,g3.technicalFixture?.marker,g3.ownerId)||g3.technicalFixture.broadcastTag!==VLAMPIE_V5_BROADCAST_FIXTURE_TAG||g3.technicalFixture.singlePlingoRepeat!==true||g3.status!=='running'||g3.orders?.length||g3.books?.length!==4||g3.books.some(book=>book.cards?.length!==1||!PRIVATE_FIXTURE_ACCOUNTS.slice(1).some(a=>a.id===book.accountId&&a.profileId===book.profileId&&a.name===book.name))||g3.results?.length!==1||g3.results[0].acknowledged!==true||g3.results[0].type!=='bingo'||g3.results[0].roundIndex!==0||g3.results[0].goalIndex!==0||g3.results[0].minigame!=='plingo'||g3.technicalFixture.resultRehearsalIndex!==0||s3.roundIndex!==0||s3.paused!==true||!s3.goalWon||s3.pending||s3.drawHold||s3.callId||s3.resultId||s3.window?.status==='open'||programMediaHoldsDraw(g3)||s3.control?.until>now||v3?.programme?.source!=='2d'||v3.programme?.transition&&!['confirmed','failed'].includes(v3.programme.transition.status)||(v3.commands||[]).some(c=>!['applied','failed','expired'].includes(c.status)))refuse('third_source_game');
   preservedRows.push({id:third.gameId,...r3});
  }
  for(const entry of preservedRows){const g=JSON.parse(entry.document);preservedGames.push({gameId:entry.id,marker:privateFixtureTarget(entry.id).marker,gameSha256:fixtureDigest(entry.document),resultsSha256:fixtureDigest(g.results),booksSha256:fixtureDigest(g.books)});}
  if(!inspectOnly&&(!Array.isArray(expectedPreservedGames)||fixtureDigest(expectedPreservedGames)!==fixtureDigest(preservedGames)))refuse('preservation_review_changed');
 }
 for(const entry of preservedRows.slice(1))for(const book of JSON.parse(entry.document).books){const row=await DB.prepare('SELECT game_id FROM bingo_codes WHERE code = ?').bind(book.code).first();if(row?.game_id!==entry.id)refuse('source_codes');oldCodes.push(book.code);preservedCodes.push({code:book.code,gameId:entry.id});}
 const existing=await DB.prepare('SELECT owner_id,document FROM bingo_games WHERE id = ?').bind(target.gameId).first();let game,created=false;
 if(existing){game=JSON.parse(existing.document);if(existing.owner_id!==target.ownerId||!isVlampieV5Fixture(game)||!privateFixtureBinding(game.id,game.technicalFixture.marker,game.ownerId)||fixtureDigest(game.technicalFixture.reusedSource)!==fixtureDigest(preserve)||preservedGames.length&&fixtureDigest(game.technicalFixture.preservedGames)!==fixtureDigest(preservedGames)||game.results.length||game.orders?.length||game.state.drawn.length||game.status!=='draft'||targetGameId===CALL_AUDIO_PRIVATE_FIXTURE_GAME&&(game.technicalFixture.callOnly2d!==true||game.technicalFixture.singlePlingoRepeat===true||JSON.stringify(game.technicalFixture.resultRehearsalSequence)!=='[]'||JSON.stringify(game.settings.minigames)!=='[]'||game.state.goalWon||game.plan.blocks.filter(b=>b.type==='round').length!==1||game.books.length!==4||game.books.some(book=>book.cards?.length!==1)))refuse('existing_target');}
 else if(!inspectOnly){
  const manifest={version:1,origin,mode:'private-broadcast',gameId:target.gameId,marker:target.marker,accounts:structuredClone(sourceManifest.accounts)},made=makeV5BroadcastFixture(manifest,now);game=made.game;
  for(const [index,expected]of PRIVATE_FIXTURE_ACCOUNTS.slice(1).entries())for(const book of game.books.slice(index*2,index*2+2)){book.profileId=expected.profileId;book.name=expected.name;book.age=9;}
  game.technicalFixture.reusedSource=structuredClone(preserve);if(preservedGames.length)game.technicalFixture.preservedGames=structuredClone(preservedGames);game.revision=1;game.lastOp=crypto.randomUUID();
  await save({...manifest,status:'prepared',authFixtureGameId:source.gameId,reusedSource:preserve,...(preservedGames.length?{preservedGames}:{} )});
  const guard=preservedRows.map(()=> 'EXISTS (SELECT 1 FROM bingo_games WHERE id = ? AND revision = ? AND document = ?)').join(' AND ')+families.map(()=> ' AND EXISTS (SELECT 1 FROM bingo_families WHERE account_id = ? AND revision = ? AND document = ?)').join('')+' AND EXISTS (SELECT 1 FROM studio_outputs WHERE owner_id = ? AND revision = ?)'+(callRow?' AND EXISTS (SELECT 1 FROM studio_calls WHERE owner_id = ? AND revision = ?)':' AND NOT EXISTS (SELECT 1 FROM studio_calls WHERE owner_id = ?)')+PRIVATE_FIXTURE_ACCOUNTS.map(()=> ' AND EXISTS (SELECT 1 FROM app_user_roles WHERE user_id = ? AND role = ?)').join('')+preservedCodes.map(()=> ' AND EXISTS (SELECT 1 FROM bingo_codes WHERE code = ? AND game_id = ?)').join('');
  const values=[...preservedRows.flatMap(entry=>[entry.id,entry.revision,entry.document]),...families.flatMap(({expected,row})=>[expected.id,row.revision,row.document]),target.ownerId,output.revision,...(callRow?[target.ownerId,callRow.revision]:[target.ownerId]),...PRIVATE_FIXTURE_ACCOUNTS.flatMap(account=>[account.id,account.role]),...preservedCodes.flatMap(entry=>[entry.code,entry.gameId])],serialized=new BingoStore(DB).serialize(game);
  const result=await DB.batch([DB.prepare('INSERT INTO bingo_games (id,owner_id,revision,document,updated_at) SELECT ?,?,1,?,? WHERE '+guard+' RETURNING id').bind(game.id,game.ownerId,serialized,now,...values),...game.books.map(book=>DB.prepare("INSERT INTO bingo_codes (code,game_id) SELECT ?,? WHERE EXISTS (SELECT 1 FROM bingo_games WHERE id = ? AND json_extract(document,'$.lastOp') = ?) RETURNING code").bind(book.code,game.id,game.id,game.lastOp))]);
  if(result.length!==5||result.some(item=>item.success===false||item.results?.length!==1))refuse('atomic_insert');created=true;
 }
 if(inspectOnly)return {eligible:true,gameId:target.gameId,previousGameId:source.gameId,targetExists:!!existing,existingAuthAccounts:3,existingProfiles:2,newBooks:4,preservedGameSha256:preserve.gameSha256,preservedResultSha256:preserve.resultSha256,...(preservedGames.length?{preservedGames}:{}),databaseWrites:0,manifestWrites:0};
 if(game.books.length!==4||new Set(game.books.map(book=>book.code)).size!==4||game.books.some(book=>oldCodes.includes(book.code)||!PRIVATE_FIXTURE_ACCOUNTS.some(account=>account.role==='player'&&book.accountId===account.id&&book.profileId===account.profileId&&book.name===account.name)))refuse('new_books');
 const after=await DB.prepare('SELECT document FROM bingo_games WHERE id = ?').bind(source.gameId).first();if(fixtureDigest(after?.document)!==preserve.gameSha256)refuse('source_changed');
 for(const entry of preservedRows){const after=await DB.prepare('SELECT document FROM bingo_games WHERE id = ?').bind(entry.id).first();if(after?.document!==entry.document)refuse('source_changed');}
 for(const {expected,row}of families){const after=await DB.prepare('SELECT revision,document FROM bingo_families WHERE account_id = ?').bind(expected.id).first();if(after?.revision!==row.revision||after.document!==row.document)refuse('family_changed');}
 for(const book of game.books){const code=await DB.prepare('SELECT game_id FROM bingo_codes WHERE code = ?').bind(book.code).first();if(code?.game_id!==game.id)refuse('new_codes');}
 const manifest={version:1,origin,mode:'private-broadcast',status:'ready',gameId:target.gameId,marker:target.marker,accounts:structuredClone(sourceManifest.accounts),authFixtureGameId:source.gameId,reusedSource:preserve,...(preservedGames.length?{preservedGames}:{} )};await save(manifest);
 return {created,gameId:game.id,previousGameId:source.gameId,newBooks:4,newAuthAccounts:0,existingProfiles:2,preservedGameSha256:preserve.gameSha256,preservedResultSha256:preserve.resultSha256,officialResultCreated:false,winnerChosen:false};
}

export async function provisionV5Fixture(env,{DB,manifest,save,fetcher=fetch,createGame=true}){
 if([SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME].includes(manifest.gameId))fail();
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
 const {game,families}=manifest.mode==='private-broadcast'?makeV5BroadcastFixture(manifest):makeV5Fixture(manifest);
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
async function authenticatedProbe(env,manifest,control={},{accountIndex=0}={}){
 if(![0,1,2].includes(accountIndex))fail();const jar=new Map(),account=manifest.accounts[accountIndex];
 const client=createServerClient(env.SUPABASE_URL,env.SUPABASE_PUBLISHABLE_KEY,{auth:{flowType:'pkce',autoRefreshToken:false,detectSessionInUrl:false,persistSession:true},cookieOptions:{httpOnly:true,secure:true,sameSite:'lax',path:'/'},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>{for(const value of values)jar.set(value.name,value.value);}}});
 const signed=await client.auth.signInWithPassword({email:account.email,password:account.password});if(signed.error||signed.data.user?.id!==account.id)fail();
 await privateWrite(root+(accountIndex?'/browser-state-gezin-'+accountIndex+'.json':'/browser-state.json'),{cookies:[...jar].map(([name,value])=>({name,value,domain:'milo-staging.dgwebservices.nl',path:'/',httpOnly:true,secure:true,sameSite:'Lax',expires:Math.floor(Date.now()/1000)+v5FixtureExportSeconds(manifest)})),origins:[]});
 const cookie=[...jar].map(([name,value])=>name+'='+encodeURIComponent(value)).join('; ');
 const regieId=control.regieId||crypto.randomUUID(),instanceId=control.instanceId||crypto.randomUUID();
 const api=async(path,body,header='X-Vlampie-Bingo')=>{
  if(!path.startsWith('/api/'))fail();const response=await fetch(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json',[header]:'1'},...(body?{body:JSON.stringify({regieId,requestId:crypto.randomUUID(),...body})}:{}),signal:AbortSignal.timeout(20000)});
  const data=await response.json();if(!response.ok)throw Object.assign(Error('Stagingproef niet bevestigd.'),{safeStatus:response.status,safeCode:data.error?.code});return data;
 };
 const session=await api('/api/auth/session');if(!session.authenticated||session.role!==(accountIndex?'player':'regie'))fail();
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
function assertV5FixtureLeases(game,producer,control,now,{allowActive=false}={}){
 assertV5FixtureControl(control);
 if(game?.id!==control.gameId||game.status!=='running'||game.state?.paused!==true&&!allowActive||game.state.control?.id!==control.regieId||!Number.isFinite(game.state.control.until)||game.state.control.until<=now)fail();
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
export async function maintainV5FixtureSession(api,control,{durationMs=600000,now=Date.now,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),allowActive=false,afterRenew=async()=>{}}={}){
 assertV5FixtureControl(control);if(!Number.isSafeInteger(durationMs)||durationMs<1||durationMs>600000)fail();
 const {gameId,regieId,instanceId,generation}=control;
 const started=now();let renewals=0;
 while(now()-started<durationMs){
  const game=(await api('/api/bingo/games/'+gameId)).game,current=await api('/api/output'),producer=current.state?.producer;
  assertV5FixtureLeases(game,producer,control,now(),{allowActive});
  await api('/api/bingo/games/'+gameId+'/heartbeat',{renewOnly:true});
  if(!(producer.until>now()))fail();
  const result=await api('/api/output',{action:'producer-claim',clientId:regieId,instanceId,gameId,expectedGeneration:generation,renewOnly:true},'X-Vlampie-Output');
  assertV5FixtureProducer(result.state?.producer,control,now());await afterRenew();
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
// Every returned credential is show-scoped and written only through the
// caller's root-only atomic journal. No owner session or provider key leaves it.
export async function establishV5BroadcastTransports(api,viewerApi,control,{saveCompositor,saveOutput,savePublisher,saveViewer,renewBeforeSetup=true,allowHls=true}={}){
 assertV5FixtureControl(control);const {gameId,regieId,instanceId,generation}=control,view=await api('/api/vlampie-v5?game='+gameId+'&regieId='+regieId);
 if(view.broadcastRehearsal?.gameId!==gameId||view.capabilities?.privateBroadcast!==true||view.studio?.programme?.source!=='2d')fail();
 const body={clientId:regieId,instanceId,generation},pair=await api('/api/studio-3d?game='+gameId,{...body,action:'pair',role:'compositor'},'X-Milo-Studio-3D'),grant=pair.state?.grants?.compositor;
 if(!pair.token||pair.role!=='compositor'||grant?.generation!==generation||!grant.id)fail();
 await saveCompositor({origin,gameId,engineId:crypto.randomUUID(),generation,grantId:grant.id,grant:pair.token,expiresAt:grant.expiresAt});
 const status=await api('/api/obs/access?gameId='+gameId),output=await api('/api/obs/access',{action:'create',gameId,expectedAccessId:status.currentAccessId??null},'X-Milo-OBS-Manage');
 if(output.gameId!==gameId||!output.token||!(output.expiresAt>Date.now()))fail();
 await saveOutput({origin,gameId,accessId:output.currentAccessId,token:output.token,expiresAt:output.expiresAt,url:origin+'/uitzending?show='+encodeURIComponent(gameId)+'#obs='+output.token});
 // Renew the exact current authority before the potentially slower provider
 // setup. renewOnly cannot claim expired control or replace another producer.
 if(renewBeforeSetup){await api('/api/bingo/games/'+gameId+'/heartbeat',{renewOnly:true});await api('/api/output',{action:'producer-claim',...body,gameId,expectedGeneration:generation,renewOnly:true},'X-Vlampie-Output');}
 const publisher=await api('/api/broadcast/'+gameId+'/control',{action:'prepare',requestId:crypto.randomUUID(),...body},'X-Milo-Broadcast');
 if(!publisher.whip?.url||publisher.encoder?.width!==1280||publisher.encoder?.height!==720||publisher.encoder?.fps!==30||publisher.status?.distributionEnabled!==true)fail();
 await savePublisher({origin,gameId,generation,scope:'private-broadcast-rehearsal',expiresAt:view.broadcastRehearsal.expiresAt,whip:publisher.whip,encoder:publisher.encoder});
 let refreshedAt=0,receiverId=null;
 const refreshViewer=async()=>{
  if(Date.now()-refreshedAt<60000)return;const token=await viewerApi('/api/broadcast/'+gameId+'/token',{},'X-Milo-Broadcast');
  if(!token.token||token.room!=='programme-'+gameId||!(token.expiresAt>Date.now()))fail();
  const status=await viewerApi('/api/broadcast/'+gameId+'/status');let hls=null;
  if(status.hls?.available){if(!allowHls)fail();hls=await viewerApi('/api/broadcast/'+gameId+'/cast',receiverId?{receiverId}:{},'X-Milo-Broadcast');receiverId=hls.receiverId;if(!receiverId)fail();}
  await saveViewer({origin,gameId,...token,...(hls?{hls}:{})});refreshedAt=Date.now();
 };
 await refreshViewer();return {refreshViewer,compositorGrantId:grant.id,outputAccessId:output.currentAccessId};
}
// Adopt a real browser's still-live producer. This does not claim, renew,
// publish or take over either lease. The browser remains the snapshot/audio
// owner and must keep its normal heartbeats running throughout the probe.
export async function adoptV5BroadcastSession(probe,{gameId,now=Date.now,saveControl,saveEngine}={}){
 const {api}=probe,game=(await api('/api/bingo/games/'+gameId)).game,current=await api('/api/output'),producer=current.state?.producer;
 if(!isVlampieV5Fixture(game)||game.technicalFixture?.broadcastTag!==VLAMPIE_V5_BROADCAST_FIXTURE_TAG)fail();
 const control={gameId,regieId:producer?.id,instanceId:producer?.instanceId,generation:producer?.generation,createdAt:now()};
 assertV5FixtureLeases(game,producer,control,now(),{allowActive:true});
 const body={clientId:control.regieId,instanceId:control.instanceId,generation:control.generation};
 const before=await api('/api/studio-3d?game='+gameId);if(before.programme?.source!=='2d')fail();
 await api('/api/studio-3d?game='+gameId,{...body,action:'configure',enabled:true},'X-Milo-Studio-3D');
 const pair=await api('/api/studio-3d?game='+gameId,{...body,action:'pair',role:'engine'},'X-Milo-Studio-3D'),grant=pair.state?.grants?.engine;
 if(!pair.token||pair.role!=='engine'||grant?.generation!==control.generation||!grant.id)fail();
 control.engineGrantId=grant.id;
 await saveEngine({origin,gameId,engineId:crypto.randomUUID(),generation:control.generation,grantId:grant.id,grant:pair.token});await saveControl(control);
 return control;
}
// Reusable only by root tools on the verified staging host. It intentionally
// returns credentials in process memory, never through a public HTTP route.
export async function openV5BroadcastFixtureTools({withControl=true,targetGameId=ORIGINAL_PRIVATE_FIXTURE_GAME}={}){
 const target=privateFixtureTarget(targetGameId);if(!target)fail();root=target.root;manifestPath=root+'/fixture.json';const env=await runtime();
 for(let at=root;;at=dirname(at)){const info=await lstat(at);if(!info.isDirectory()||info.uid!==0||(info.mode&0o022)||await realpath(at)!==at)fail();if(at==='/')break;}
 if((await lstat(root)).mode&0o077)fail();
 const manifest=JSON.parse(await privateRead(manifestPath));if(manifest.version!==1||manifest.origin!==origin||manifest.mode!=='private-broadcast'||manifest.status!=='ready'||manifest.accounts?.length!==3||manifest.gameId!==target.gameId||!privateFixtureBinding(manifest.gameId,manifest.marker,manifest.accounts[0].id)||!privateFixtureAccountsMatch(manifest.accounts))fail();
 const control=withControl?JSON.parse(await privateRead(root+'/control-session.json')):{};if(withControl&&control.gameId!==manifest.gameId)fail();
 const probes=[];for(let accountIndex=0;accountIndex<3;accountIndex++)probes.push(await authenticatedProbe(env,manifest,control,{accountIndex}));
 const game=probes[0].initial;if(!isVlampieV5Fixture(game)||game.ownerId!==manifest.accounts[0].id||game.technicalFixture?.marker!==manifest.marker||game.technicalFixture.broadcastTag!==VLAMPIE_V5_BROADCAST_FIXTURE_TAG)fail();
 return {manifest,control,probes,read:async name=>JSON.parse(await privateRead(root+'/'+privateToolName(name)+'.json')),write:async(name,value)=>privateWrite(root+'/'+privateToolName(name)+'.json',value),root};
}
function privateToolName(name){if(!/^[a-z][a-z0-9-]{0,60}$/.test(name))fail();return name;}
export async function main(argv=process.argv.slice(2),{privateBroadcast=false,provisionLockHeld=false,targetGameId=ORIGINAL_PRIVATE_FIXTURE_GAME}={}){
 if(privateBroadcast){const target=privateFixtureTarget(targetGameId);if(!target)fail();root=target.root;manifestPath=root+'/fixture.json';}
 const callOnly=privateBroadcast&&targetGameId===CALL_AUDIO_PRIVATE_FIXTURE_GAME;
 if(callOnly&&!['inspect','inspect-reuse','create-reuse','seed-call-fixture','auth-browsers','adopt-broadcast','close-broadcast'].includes(argv[0]))fail();
 if(privateBroadcast&&[SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME].includes(targetGameId)&&['prepare','create','bind-legacy-auth','prepare-families',...(targetGameId===PLINGO_REPEAT_PRIVATE_FIXTURE_GAME?['seed-next']:[])].includes(argv[0]))fail();
 if(['create-reuse','inspect-reuse'].includes(argv[0])&&(!privateBroadcast||![SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME].includes(targetGameId)))fail();
 if(argv.length!==1||!['prepare','create','inspect','session','session-maintain','close-session','rehearse','maintain','bind-legacy-auth',...(privateBroadcast?['seed-plingo','seed-next','session-broadcast','session-broadcast-maintain','close-broadcast','auth-browsers','adopt-broadcast','prepare-families','create-reuse','inspect-reuse',...(callOnly?['seed-call-fixture']:[])]:[])].includes(argv[0]))fail();
 const env=await runtime();await mkdir(root,{mode:0o700,recursive:true});
 for(let at=root;;at=dirname(at)){const info=await lstat(at);if(!info.isDirectory()||info.uid!==0||(info.mode&0o022)||await realpath(at)!==at)fail();if(at==='/')break;}
 if((await lstat(root)).mode&0o077)fail();
 // A second administrative provisioner cannot race the durable password
 // journal. A crashed process leaves a visible lock for explicit root review;
 // it is never treated as permission to create another set of Auth users.
 if(privateBroadcast&&!provisionLockHeld&&['prepare','create','seed-plingo','seed-next','seed-call-fixture','create-reuse'].includes(argv[0])){
  const lock=root+'/provision.lock';await mkdir(lock,{mode:0o700});
  try{return await main(argv,{privateBroadcast:true,provisionLockHeld:true,targetGameId});}finally{await rmdir(lock);}
 }
 if(['create-reuse','inspect-reuse'].includes(argv[0])){
  const sourceManifest=JSON.parse(await privateRead(privateFixtureTarget(ORIGINAL_PRIVATE_FIXTURE_GAME).root+'/fixture.json')),DB=await createPostgresDatabase(env.DATABASE_URL,{caBase64:env.SUPABASE_DB_CA_BASE64});
  try{let expectedPreservedGames;if([PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME].includes(targetGameId)&&argv[0]==='create-reuse'){const review=JSON.parse(await privateRead(root+'/preservation-review.json'));if(review.version!==1||review.gameId!==targetGameId||review.marker!==privateFixtureTarget(targetGameId).marker||Object.keys(review).sort().join(',')!=='gameId,marker,preservedGames,version')fail();expectedPreservedGames=review.preservedGames;}const receipt=await provisionReusedV5BroadcastFixture({DB,sourceManifest,targetGameId,inspectOnly:argv[0]==='inspect-reuse',expectedPreservedGames,save:value=>privateWrite(manifestPath,value)});console.log(JSON.stringify({version:1,action:argv[0],...receipt,credentialsPrinted:false,authWrites:0,familyWrites:0,roleWrites:0,priorGameWrites:0}));return;}finally{await DB.close();}
 }
 let manifest;try{manifest=JSON.parse(await privateRead(manifestPath));}catch(error){if(error.code!=='ENOENT'||!['prepare','create'].includes(argv[0]))throw error;manifest={version:1,origin,gameId:crypto.randomUUID(),marker:crypto.randomUUID(),accounts:[],status:'pending',...(privateBroadcast?{mode:'private-broadcast'}:{})};await privateWrite(manifestPath,manifest);}
 if(manifest.version!==1||manifest.origin!==origin||!Array.isArray(manifest.accounts)||manifest.accounts.length>3)fail();
 if(privateBroadcast&&(manifest.mode!=='private-broadcast'||manifest.gameId!==targetGameId||[SECOND_PRIVATE_FIXTURE_GAME,PLINGO_REPEAT_PRIVATE_FIXTURE_GAME,CALL_AUDIO_PRIVATE_FIXTURE_GAME].includes(targetGameId)&&(!privateFixtureBinding(manifest.gameId,manifest.marker,manifest.accounts?.[0]?.id)||!privateFixtureAccountsMatch(manifest.accounts)))||!privateBroadcast&&manifest.mode)fail();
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
  if(argv[0]==='prepare-families'){const result=await prepareV5BroadcastFamilies(DB,manifest);console.log(JSON.stringify({version:1,action:'prepare-families',gameId:manifest.gameId,...result,credentialsPrinted:false}));return;}
  if(argv[0]==='auth-browsers'||argv[0]==='adopt-broadcast'){
   const probes=[];for(let accountIndex=0;accountIndex<3;accountIndex++)probes.push(await authenticatedProbe(env,manifest,{}, {accountIndex}));
   if(argv[0]==='auth-browsers'){console.log(JSON.stringify({version:1,action:'auth-browsers',gameId:manifest.gameId,fictitiousAccounts:3,privateRoot:root,leasesChanged:false,credentialsPrinted:false}));return;}
   if(callOnly){try{await lstat(root+'/engine-session.json');fail();}catch(error){if(error.code!=='ENOENT')throw error;}}
   const control=callOnly?await adoptV5CallBroadcastSession(probes[0],{gameId:manifest.gameId,saveControl:value=>privateWrite(root+'/control-session.json',value)}):await adoptV5BroadcastSession(probes[0],{gameId:manifest.gameId,saveControl:value=>privateWrite(root+'/control-session.json',value),saveEngine:value=>privateWrite(root+'/engine-session.json',value)});
   const transports=await establishV5BroadcastTransports(probes[0].api,probes[1].api,control,{renewBeforeSetup:false,allowHls:!callOnly,saveCompositor:value=>privateWrite(root+'/compositor-session.json',value),saveOutput:value=>privateWrite(root+'/output-session.json',value),savePublisher:value=>privateWrite(root+'/publisher-session.json',value),saveViewer:value=>privateWrite(root+'/viewer-session.json',value)});
   await privateWrite(root+'/control-session.json',{...control,compositorGrantId:transports.compositorGrantId,outputAccessId:transports.outputAccessId});
   console.log(JSON.stringify({version:1,action:'adopt-broadcast',gameId:manifest.gameId,generation:control.generation,privateRoot:root,producerClaimed:false,gameControlChanged:false,ownerSessionExported:false,providerKeysExported:false,credentialsPrinted:false}));return;
  }
  if(argv[0]==='seed-call-fixture'){
   if(!callOnly)fail();const outputGuard=async game=>{const output=await DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(game.ownerId).first(),document=output&&JSON.parse(output.document),show=document?.studio3d?.shows?.[game.id];if(document?.producer?.until>Date.now()||show?.programme?.source&&show.programme.source!=='2d'||show?.engine||show?.grants?.engine||show?.grants?.compositor)fail();return output?{ownerId:game.ownerId,revision:output.revision}:null;};
   const result=await new BingoStore(DB).mutate(manifest.gameId,{outputGuard,authorize:game=>{if(game.id!==CALL_AUDIO_PRIVATE_FIXTURE_GAME||!privateFixtureBinding(game.id,game.technicalFixture?.marker,game.ownerId))fail();}},game=>seedV5CallFixture(game));console.log(JSON.stringify({version:1,action:'seed-call-fixture',gameId:manifest.gameId,...result.result,officialResultCreated:false,ballDrawn:false,nativeEngineRequired:false,credentialsPrinted:false}));return;
  }
  if(argv[0]==='seed-plingo'||argv[0]==='seed-next'){
   if(row.data.technicalFixture.tag!==VLAMPIE_V5_FIXTURE_TAG||row.data.technicalFixture.broadcastTag!==VLAMPIE_V5_BROADCAST_FIXTURE_TAG)fail();
   const outputGuard=async game=>{const output=await DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(game.ownerId).first(),show=output&&JSON.parse(output.document).studio3d?.shows?.[game.id];if(show?.programme?.source&&show.programme.source!=='2d'||show?.programme?.transition&&!['confirmed','failed'].includes(show.programme.transition.status))fail();if(argv[0]==='seed-next'&&!show)fail();return output?{ownerId:game.ownerId,revision:output.revision}:null;};
   const result=await new BingoStore(DB).mutate(manifest.gameId,{outputGuard,authorize:game=>{if(game.ownerId!==manifest.accounts[0].id||game.technicalFixture?.marker!==manifest.marker||game.technicalFixture?.tag!==VLAMPIE_V5_FIXTURE_TAG||game.technicalFixture.broadcastTag!==VLAMPIE_V5_BROADCAST_FIXTURE_TAG)fail();}},game=>{if(argv[0]==='seed-next'){seedNextV5ResultFixture(game);return {seeded:true,index:game.technicalFixture.resultRehearsalIndex,gameCode:game.settings.minigames[0]};}if(game.technicalFixture.plingoSeededAt){if(game.status!=='running'||game.results.length||game.state.drawn.length!==24)fail();return {seeded:false};}seedV5PlingoFixture(game);return {seeded:true,index:0,gameCode:'plingo'};});
   console.log(JSON.stringify({version:1,action:argv[0],gameId:manifest.gameId,...result.result,officialResultCreated:false,winnerChosen:false,fictitiousOnly:true,credentialsPrinted:false}));return;
  }
  if(['maintain','close-session','close-broadcast'].includes(argv[0])){
   const control=JSON.parse(await privateRead(root+'/control-session.json'));
   assertV5FixtureControlAge(manifest,control);
   const probe=await authenticatedProbe(env,manifest,control);
   if(argv[0]==='close-session'||argv[0]==='close-broadcast'){
    if(callOnly){const result=await closeV5CallBroadcastSession(probe.api,control,{onConfirmed:async()=>{for(const name of ['compositor-session','output-session','publisher-session','viewer-session']){const saved=JSON.parse(await privateRead(root+'/'+name+'.json'));if(saved.gameId!==manifest.gameId)fail();await unlink(root+'/'+name+'.json');}}});console.log(JSON.stringify({version:1,action:'close-broadcast',...result,credentialsPrinted:false}));return;}
    if(argv[0]==='close-broadcast'){
     const body={clientId:control.regieId,instanceId:control.instanceId,generation:control.generation},studio=await probe.api('/api/studio-3d?game='+manifest.gameId),output=await probe.api('/api/obs/access?gameId='+manifest.gameId);
     if(studio.programme?.source!=='2d'||studio.grants?.compositor?.id!==control.compositorGrantId||output.currentAccessId!==control.outputAccessId)fail();
     await probe.api('/api/broadcast/'+manifest.gameId+'/control',{action:'stop',requestId:crypto.randomUUID(),...body},'X-Milo-Broadcast');
     await probe.api('/api/studio-3d?game='+manifest.gameId,{action:'revoke',role:'compositor',expectedGrantId:control.compositorGrantId,...body},'X-Milo-Studio-3D');
     await probe.api('/api/obs/access',{action:'revoke',gameId:manifest.gameId,expectedAccessId:control.outputAccessId},'X-Milo-OBS-Manage');
     const after=await probe.api('/api/studio-3d?game='+manifest.gameId),revoked=await probe.api('/api/obs/access?gameId='+manifest.gameId);if(after.grants?.compositor||revoked.currentAccessId!==null)fail();
     for(const name of ['compositor-session','output-session','publisher-session','viewer-session']){const saved=JSON.parse(await privateRead(root+'/'+name+'.json'));if(saved.gameId!==manifest.gameId)fail();await unlink(root+'/'+name+'.json');}
    }
    const removeGrant=async()=>{const path=root+'/engine-session.json',saved=JSON.parse(await privateRead(path));if(saved.origin!==origin||saved.gameId!==control.gameId||saved.generation!==control.generation||saved.grantId!==control.engineGrantId)fail();await unlink(path);const directory=await open(root,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);try{await directory.sync();}finally{await directory.close();}};
    const result=await closeV5FixtureSession(probe.api,control,{onConfirmed:removeGrant});console.log(JSON.stringify({version:1,action:'close-session',...result,credentialsPrinted:false}));return;
   }
   console.log(JSON.stringify({version:1,action:'maintain',gameId:manifest.gameId,durationSeconds:600,automaticTakeover:false,credentialsPrinted:false}));
   const result=await maintainV5FixtureSession(probe.api,control);console.log(JSON.stringify({version:1,action:'maintain-complete',...result,credentialsPrinted:false}));return;
  }
  if(['session','session-maintain','rehearse','session-broadcast','session-broadcast-maintain'].includes(argv[0])){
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
   if(['session-broadcast','session-broadcast-maintain'].includes(argv[0])){
    const viewer=await authenticatedProbe(env,manifest,{}, {accountIndex:1}),transports=await establishV5BroadcastTransports(api,viewer.api,result.control,{saveCompositor:value=>privateWrite(root+'/compositor-session.json',value),saveOutput:value=>privateWrite(root+'/output-session.json',value),savePublisher:value=>privateWrite(root+'/publisher-session.json',value),saveViewer:value=>privateWrite(root+'/viewer-session.json',value)});
    await privateWrite(root+'/control-session.json',{...result.control,compositorGrantId:transports.compositorGrantId,outputAccessId:transports.outputAccessId});
    console.log(JSON.stringify({version:1,action:'broadcast-transports-ready',gameId:manifest.gameId,programme:'2d',privateRoot:root,ownerSessionExported:false,providerKeysExported:false,credentialsPrinted:false}));
    if(argv[0]==='session-broadcast-maintain'){const maintained=await maintainV5FixtureSession(api,result.control,{allowActive:true,afterRenew:transports.refreshViewer});console.log(JSON.stringify({version:1,action:'broadcast-maintain-complete',...maintained,credentialsPrinted:false}));}
   }
   if(result.maintained)console.log(JSON.stringify({version:1,action:'session-maintain-complete',...result.maintained,credentialsPrinted:false}));return;
  }
  console.log(JSON.stringify({version:1,status:manifest.status,gameId:manifest.gameId,ownerId:row.owner_id,brandId:'vlampie',profile:'duindorp-v22',fictitiousAccounts:manifest.accounts.length,privateManifest:manifestPath,url:origin+'/#/vlampie-v5/'+manifest.gameId,externalMessages:0,publicBroadcasts:0,credentialsPrinted:false}));
 }finally{await DB.close();}
}
const sessionRole=session=>session.role==='regie'?'regie':null;
if(!globalThis[Symbol.for('vlampie.v5.private-broadcast-helper-entry')]&&process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(error=>{console.error(JSON.stringify({message:'De besloten V5-fixture is niet bevestigd.',...(Number.isInteger(error.safeStatus)?{status:error.safeStatus}:{}),...(typeof error.safeCode==='string'&&/^[a-z0-9_]{1,60}$/.test(error.safeCode)?{code:error.safeCode}:{}),credentialsPrinted:false}));process.exitCode=1;});
