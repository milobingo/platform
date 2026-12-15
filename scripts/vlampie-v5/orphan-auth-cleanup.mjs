#!/usr/bin/env node
/** One reviewed staging orphan only. Importing this module never opens a connection. */
import {open,lstat,realpath,mkdir,readFile,rename,unlink} from 'node:fs/promises';
import {constants} from 'node:fs';
import {hostname,networkInterfaces} from 'node:os';
import {dirname,resolve,join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createClient} from '@supabase/supabase-js';
import {postgresTlsOptions} from '../../server/node-postgres-tls.js';

export const ORPHAN_TARGET=Object.freeze({fixtureId:'130b1617-f5fd-4723-80ef-6ad13199df8b',ownerId:'35b2afe1-2583-46cf-ac0d-fa88277a0b60',createdDate:'2026-12-15',origin:'https://milo-staging.dgwebservices.nl',project:'lfsdgxcpdyghidzkzzvn'});
const READY='e3a59cb6-f6f5-4a92-aad8-24561316915c',JOURNAL_ROOT='/var/lib/milobingo-v5-orphan-cleanup',UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const EMAILS=['regie','gezin-a','gezin-b'].map(role=>'vlampie-v5-'+role+'-130b1617@example.invalid');
const TABLES=['show_workspaces','bingo_families','bingo_games','bingo_codes','bingo_chat_events','bingo_chat_members','bingo_chat_messages','bingo_chat_operations','bingo_chat_rooms','presentation_workspaces','studio_outputs','studio_calls','player_accounts','player_auth_limits','player_challenges','player_sessions','show_character_settings','app_user_roles','bingo_payment_receipts','studio_mail_records','studio_mail_subscriptions','studio_mail_suppressions','studio_mail_unsubscribe'];
export const ORPHAN_APPLICATION_TABLES=Object.freeze([...TABLES]);
const fail=code=>{throw Object.assign(Error('De besloten orphancontrole is niet bevestigd.'),{safeCode:code});};
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
export const cleanupDigest=value=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const quote=value=>{if(typeof value!=='string'||value.includes('\0'))fail('inventory_identifier');return '"'+value.replaceAll('"','""')+'"';};

/** Metadata alone never selects a target: email, fixture, owner and date are also fixed. */
export function exactOrphanUsers(users){
 if(!Array.isArray(users))fail('auth_inventory');
 const suspects=users.filter(user=>EMAILS.includes(user.email)||user.id===ORPHAN_TARGET.ownerId||user.user_metadata?.fixtureId===ORPHAN_TARGET.fixtureId);
 if(suspects.length!==3||new Set(suspects.map(u=>u.id)).size!==3||new Set(suspects.map(u=>u.email)).size!==3)fail('orphan_count');
 const result=EMAILS.map((email,index)=>{
  const u=suspects.find(user=>user.email===email),m=u?.user_metadata;
  if(!u||!UUID.test(u.id||'')||index===0&&u.id!==ORPHAN_TARGET.ownerId||index!==0&&u.id===ORPHAN_TARGET.ownerId||m?.testOnly!==true||m.rehearsal!=='vlampie-v5-rehearsal-v1'||m.fixtureId!==ORPHAN_TARGET.fixtureId||typeof u.created_at!=='string'||!u.created_at.startsWith(ORPHAN_TARGET.createdDate+'T')||!Number.isFinite(Date.parse(u.created_at))||u.last_sign_in_at)fail('orphan_identity');
  return {id:u.id,email,createdAt:u.created_at,lastSignInAt:null,userMetadataHash:cleanupDigest(m),appMetadataHash:cleanupDigest(u.app_metadata||{}),identitiesHash:cleanupDigest(u.identities||[])};
 });
 return result;
}
export async function listAllAuthUsers(auth){
 const users=[],seen=new Set();for(let page=1;page<=200;page++){
  const {data,error}=await auth.listUsers({page,perPage:50});if(error||!Array.isArray(data?.users)||data.users.length>50)fail('auth_list_failed');
  for(const user of data.users){if(!UUID.test(user?.id||'')||seen.has(user.id))fail('auth_pagination_changed');seen.add(user.id);users.push(user);}
  if(data.users.length<50||data.nextPage===null||Number.isInteger(data.lastPage)&&page>=data.lastPage)return users;
 }fail('auth_inventory_bound');
}
export function assertClearInventory(inventory){
 if(inventory?.version!==1||inventory.transactionReadOnly!==true||inventory.tlsVerified!==true||inventory.complete!==true||!Array.isArray(inventory.relations)||!Array.isArray(inventory.references)||!Array.isArray(inventory.unknown)||inventory.references.length||inventory.unknown.length||!Array.isArray(inventory.preserved)||inventory.preserved.length!==2||!inventory.preserved.every(row=>UUID.test(row.id)&&/^[a-f0-9]{64}$/.test(row.sha256))||!inventory.preserved.some(row=>row.id===READY)||!inventory.preserved.some(row=>row.id.startsWith('a859')))fail('orphan_referenced_or_unknown');
 return inventory;
}
/** SELECTs only. Every non-system relation is inventoried; unreadable/unknown data blocks apply. */
export async function inventoryOrphanReferences(client,users,{preserveIds}={}){
 if(!Array.isArray(preserveIds)||preserveIds.length!==2||!preserveIds.includes(READY)||!preserveIds.some(id=>UUID.test(id)&&id.startsWith('a859')))fail('preserved_fixtures');
 await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 try{
  const ro=(await client.query('SHOW transaction_read_only')).rows[0]?.transaction_read_only==='on',ssl=(await client.query('SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()')).rows[0]?.ssl===true;if(!ro||!ssl)fail('inventory_read_only_tls');
  const relations=(await client.query("SELECT n.nspname AS schema,c.relname AS name,c.relkind AS kind,has_table_privilege(c.oid,'SELECT') AS readable,c.relrowsecurity AS rls,c.relforcerowsecurity AS forced,coalesce((SELECT r.rolbypassrls FROM pg_roles r WHERE r.rolname=current_user),false) AS bypass,(c.relowner=(SELECT oid FROM pg_roles WHERE rolname=current_user)) AS owned,(EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polcmd IN ('r','*') AND p.polpermissive AND pg_get_expr(p.polqual,p.polrelid)='true' AND EXISTS (SELECT 1 FROM unnest(p.polroles) role WHERE CASE WHEN role=0 THEN true ELSE pg_has_role(role,'MEMBER') END)) AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid AND p.polcmd IN ('r','*') AND NOT p.polpermissive AND EXISTS (SELECT 1 FROM unnest(p.polroles) role WHERE CASE WHEN role=0 THEN true ELSE pg_has_role(role,'MEMBER') END))) AS unrestricted FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE left(n.nspname,3)<>'pg_' AND n.nspname<>'information_schema' AND c.relkind IN ('r','p','v','m','f') ORDER BY n.nspname,c.relname")).rows;
  const columns=(await client.query("SELECT n.nspname AS schema,c.relname AS table,a.attname AS name,format_type(a.atttypid,a.atttypmod) AS type FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE a.attnum>0 AND NOT a.attisdropped AND left(n.nspname,3)<>'pg_' AND n.nspname<>'information_schema' AND c.relkind IN ('r','p','v','m','f') ORDER BY n.nspname,c.relname,a.attnum")).rows;
  const foreignKeys=(await client.query("SELECT n.nspname AS schema,c.relname AS table,x.conname AS name,tn.nspname AS target_schema,tc.relname AS target_table,pg_get_constraintdef(x.oid) AS definition FROM pg_constraint x JOIN pg_class c ON c.oid=x.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_class tc ON tc.oid=x.confrelid JOIN pg_namespace tn ON tn.oid=tc.relnamespace WHERE x.contype='f' AND left(n.nspname,3)<>'pg_' ORDER BY n.nspname,c.relname,x.conname")).rows;
  const deleteTriggers=(await client.query("SELECT t.tgname AS name,pg_get_triggerdef(t.oid) AS definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='auth' AND c.relname='users' AND NOT t.tgisinternal AND (t.tgtype&8)<>0 AND t.tgenabled<>'D' ORDER BY t.tgname")).rows;
  if(relations.length>500||columns.length>20000||foreignKeys.length>2000)fail('inventory_bound');
  const needles=[ORPHAN_TARGET.fixtureId,ORPHAN_TARGET.ownerId,...users.flatMap(u=>[u.id,u.email])],references=[],unknown=[];
  for(const trigger of deleteTriggers)unknown.push({schema:'auth',table:'users',reason:'unreviewed_auth_delete_trigger',trigger:trigger.name});
  for(const table of relations){
   if(table.schema==='public'&&!TABLES.includes(table.name))unknown.push({schema:table.schema,table:table.name,reason:'unreviewed_public_relation'});
   if(!['r','p','m'].includes(table.kind)){unknown.push({schema:table.schema,table:table.name,reason:'non_base_relation_requires_review'});continue;}
   if(!table.readable||table.rls&&!table.bypass&&!(table.owned&&!table.forced)&&!table.unrestricted){unknown.push({schema:table.schema,table:table.name,reason:'complete_rows_not_provable'});continue;}
   // Never return matching rows or real user data, only aggregate counts.
   const ownAuth=table.schema==='auth'&&table.name==='users'?' AND NOT (t.id::text=ANY($2::text[]))':table.schema==='auth'&&table.name==='identities'?" AND NOT (t.user_id::text=ANY($2::text[]) AND t.provider='email')":'';
   const sql='SELECT count(*)::text AS count FROM '+quote(table.schema)+'.'+quote(table.name)+' t WHERE EXISTS (SELECT 1 FROM unnest($1::text[]) needle WHERE strpos(lower(to_jsonb(t)::text),needle)>0)'+ownAuth;
   const count=Number((await client.query(sql,[needles.map(x=>x.toLowerCase()),...(ownAuth?[users.map(u=>u.id)]:[])])).rows[0]?.count);if(!Number.isSafeInteger(count)||count<0)fail('inventory_count');if(count)references.push({schema:table.schema,table:table.name,count});
  }
  for(const table of TABLES)if(!relations.some(r=>r.schema==='public'&&r.name===table))unknown.push({schema:'public',table,reason:'expected_application_table_missing'});
  const preserved=[];for(const id of preserveIds){const row=(await client.query('SELECT id,owner_id,revision,document,updated_at FROM public.bingo_games WHERE id=$1',[id])).rows;if(row.length!==1||row[0].owner_id===ORPHAN_TARGET.ownerId)fail('preserved_fixture_missing');preserved.push({id,sha256:cleanupDigest(row[0])});}
  await client.query('COMMIT');return {version:1,transactionReadOnly:true,tlsVerified:true,complete:unknown.length===0,relations:relations.map(({schema,name,kind,readable,rls,forced,bypass,owned,unrestricted})=>({schema,name,kind,readable,rls,forced,bypass,owned,unrestricted})),schemaSha256:cleanupDigest({relations,columns,foreignKeys,deleteTriggers}),columns,foreignKeys,deleteTriggers,references,unknown,preserved};
 }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
}
export function createOrphanCleanup({auth,inventory,savePreview,saveProgress,scriptSha256,now=Date.now}){
 const target=ORPHAN_TARGET;
 const inspect=async()=>{const users=exactOrphanUsers(await listAllAuthUsers(auth)),references=await inventory(users);return {users,inventory:references};};
 return {
  async preview(){const checked=await inspect();let eligible=true;try{assertClearInventory(checked.inventory);}catch{eligible=false;}const body={version:1,kind:'vlampie-v5-orphan-auth-preview',target,createdAt:now(),expiresAt:now()+1800000,scriptSha256,...checked,eligible,authDeletes:0,databaseWrites:0};const preview={...body,sha256:cleanupDigest(body)};await savePreview(preview);return preview;},
  async apply(preview,{expectedHash,exactTarget,confirm}={}){
   const {sha256,...body}=preview||{};if(exactTarget!==target.fixtureId||confirm!=='DELETE-EXACT-3-ORPHAN-AUTH-USERS'||expectedHash!==sha256||cleanupDigest(body)!==sha256||preview.kind!=='vlampie-v5-orphan-auth-preview'||cleanupDigest(preview.target)!==cleanupDigest(target)||preview.scriptSha256!==scriptSha256||preview.eligible!==true||preview.createdAt>now()||preview.expiresAt<=now()||preview.expiresAt-preview.createdAt!==1800000)fail('cleanup_confirmation');
   assertClearInventory(preview.inventory);const fresh=await inspect();assertClearInventory(fresh.inventory);if(cleanupDigest(fresh)!==cleanupDigest({users:preview.users,inventory:preview.inventory}))fail('cleanup_preview_changed');
   const progress={version:1,target:target.fixtureId,previewSha256:sha256,startedAt:now(),status:'applying',deleted:[],pending:null,databaseWrites:0};await saveProgress(progress,{create:true});
   for(const user of preview.users){
    const remaining=preview.users.filter(u=>!progress.deleted.includes(u.id)),current=[];for(const candidate of remaining){const {data,error}=await auth.getUserById(candidate.id);if(error||!data?.user)fail('cleanup_user_changed');current.push(data.user);}
    const all=[...current,...preview.users.filter(u=>progress.deleted.includes(u.id)).map(u=>({id:u.id,email:u.email,created_at:u.createdAt,user_metadata:{testOnly:true,rehearsal:'vlampie-v5-rehearsal-v1',fixtureId:target.fixtureId},app_metadata:{},identities:[]}))];
    const matched=exactOrphanUsers(all);for(const candidate of remaining)if(cleanupDigest(matched.find(u=>u.id===candidate.id))!==cleanupDigest(candidate))fail('cleanup_user_changed');
    assertClearInventory(await inventory(preview.users));progress.pending=user.id;await saveProgress(progress);const {error}=await auth.deleteUser(user.id,false);if(error)fail('cleanup_delete_uncertain');progress.deleted.push(user.id);progress.pending=null;await saveProgress(progress);
   }
   const leftovers=(await listAllAuthUsers(auth)).filter(u=>preview.users.some(p=>p.id===u.id)||EMAILS.includes(u.email));if(leftovers.length)fail('cleanup_delete_not_confirmed');assertClearInventory(await inventory(preview.users));progress.status='complete';progress.completedAt=now();await saveProgress(progress);return progress;
  }
 };
}
async function trustedParents(path){for(let at=dirname(path);;at=dirname(at)){const s=await lstat(at);if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==0||(s.mode&0o022)||await realpath(at)!==at)fail('cleanup_private_parent');if(at==='/')break;}}
async function privateRead(path,max=3000000){await trustedParents(path);const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);try{const s=await fd.stat();if(!s.isFile()||s.uid!==0||s.nlink!==1||(s.mode&0o777)!==0o600||s.size>max)fail('cleanup_private_file');return await fd.readFile('utf8');}finally{await fd.close();}}
async function privateWrite(path,value,{create=false}={}){await trustedParents(path);const temporary=path+'.'+randomUUID()+'.tmp',fd=await open(temporary,'wx',0o600);try{await fd.writeFile(JSON.stringify(value,null,2)+'\n');await fd.sync();}finally{await fd.close();}try{if(create){const dest=await open(path,'wx',0o600);try{await dest.writeFile(await readFile(temporary));await dest.sync();}finally{await dest.close();}}else await rename(temporary,path);}finally{await unlink(temporary).catch(()=>{});}}
export async function openOrphanCleanupRuntime(){
 if(process.getuid?.()!==0||hostname()!=='dg-nxttrack-01'||!Object.values(networkInterfaces()).flat().some(x=>x?.address==='128.140.93.95'))fail('cleanup_host');
 const release='/srv/sites/milobingo-staging/current',path=await realpath(release+'/.runtime.env');if(!path.startsWith('/etc/dg-sites/milobingo-staging.runtime.d/')||!path.endsWith('.env'))fail('cleanup_runtime_path');
 const env={};for(const line of(await privateRead(path,150000)).trimEnd().split('\n')){const m=/^([A-Z][A-Z0-9_]*)="((?:[^"\\]|\\[\\"])*)"$/.exec(line);if(!m||Object.hasOwn(env,m[1]))fail('cleanup_runtime_format');env[m[1]]=m[2].replace(/\\([\\"])/g,'$1');}
 if(env.APP_URL!==ORPHAN_TARGET.origin||env.NODE_ENV!=='production'||env.MAIL_ENVIRONMENT!=='staging'||env.MILO_LOCAL_AUTH!=='false'||env.SUPABASE_URL!=='https://'+ORPHAN_TARGET.project+'.supabase.co'||env.SUPABASE_STORAGE_BUCKET!=='milo-staging'||!env.SUPABASE_SECRET_KEY||!env.SUPABASE_DB_CA_BASE64)fail('cleanup_environment');
 const url=new URL(env.DATABASE_URL);if(!['postgres:','postgresql:'].includes(url.protocol)||!url.username||!url.password||url.pathname!=='/postgres'||url.searchParams.getAll('sslmode').length!==1||url.searchParams.get('sslmode')!=='verify-full'||!(url.hostname==='db.'+ORPHAN_TARGET.project+'.supabase.co'||url.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(url.username).endsWith('.'+ORPHAN_TARGET.project)))fail('cleanup_database_target');
 const tls=postgresTlsOptions(env.DATABASE_URL,{caBase64:env.SUPABASE_DB_CA_BASE64});if(tls.ssl===false||!tls.ssl.ca||tls.ssl.rejectUnauthorized!==true)fail('cleanup_tls');
 const require=createRequire(release+'/.next/standalone/server.js'),{Pool}=require('pg'),pool=new Pool({...tls,max:1,connectionTimeoutMillis:10000,statement_timeout:15000,idle_in_transaction_session_timeout:300000,options:'-c default_transaction_read_only=on'});pool.on('error',()=>{});
 const manifests=[];for(const file of ['/var/lib/milobingo-v5-private-broadcast/fixture.json','/var/lib/milobingo-v5-rehearsal/fixture.json']){const m=JSON.parse(await privateRead(file));if(m.version!==1||m.origin!==ORPHAN_TARGET.origin||m.status!=='ready'||!UUID.test(m.gameId||'')||m.gameId===ORPHAN_TARGET.fixtureId||m.accounts?.length!==3||m.accounts.some(a=>a.id===ORPHAN_TARGET.ownerId))fail('cleanup_preserved_manifest');manifests.push(m);}
 if(manifests[0].gameId!==READY||!manifests[1].gameId.startsWith('a859'))fail('cleanup_preserved_manifest');
 const client=createClient(env.SUPABASE_URL,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 return {auth:client.auth.admin,inventory:async users=>{const c=await pool.connect();try{return await inventoryOrphanReferences(c,users,{preserveIds:manifests.map(m=>m.gameId)});}finally{c.release();}},close:()=>pool.end()};
}
export async function orphanCleanupMain(argv=process.argv.slice(2)){
 if(!['preview','apply'].includes(argv[0])||argv[1]!==ORPHAN_TARGET.fixtureId||!argv[2]||resolve(argv[2])!==argv[2]||!argv[2].startsWith(JOURNAL_ROOT+'/')||!/^orphan-[a-zA-Z0-9-]+\.preview\.json$/.test(argv[2].slice(JOURNAL_ROOT.length+1))||argv[0]==='preview'&&argv.length!==3||argv[0]==='apply'&&(argv.length!==5||!/^[a-f0-9]{64}$/.test(argv[3])||argv[4]!=='DELETE-EXACT-3-ORPHAN-AUTH-USERS'))fail('cleanup_usage');
 if(process.getuid?.()!==0||hostname()!=='dg-nxttrack-01')fail('cleanup_host');await mkdir(JOURNAL_ROOT,{mode:0o700,recursive:true});if((await lstat(JOURNAL_ROOT)).mode&0o077)fail('cleanup_private_directory');
 const lock=await open(join(JOURNAL_ROOT,'cleanup.lock'),'wx',0o600);let runtime;
 try{runtime=await openOrphanCleanupRuntime();const scriptSha256=createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).digest('hex'),tool=createOrphanCleanup({...runtime,scriptSha256,savePreview:value=>privateWrite(argv[2],value,{create:true}),saveProgress:(value,options)=>privateWrite(argv[2]+'.apply.json',value,options)});
  if(argv[0]==='preview'){const preview=await tool.preview();return {action:'preview',fixtureId:ORPHAN_TARGET.fixtureId,eligible:preview.eligible,count:preview.users.length,previewPath:argv[2],sha256:preview.sha256,referenceCount:preview.inventory.references.length,unknownCount:preview.inventory.unknown.length,authDeletes:0,databaseWrites:0,credentialsPrinted:false,realUserDataReturned:false};}
  const result=await tool.apply(JSON.parse(await privateRead(argv[2])),{expectedHash:argv[3],exactTarget:argv[1],confirm:argv[4]});return {action:'apply',fixtureId:ORPHAN_TARGET.fixtureId,status:result.status,deleted:result.deleted.length,databaseWrites:0,credentialsPrinted:false,realUserDataReturned:false};
 }finally{await runtime?.close();await lock.close();await unlink(join(JOURNAL_ROOT,'cleanup.lock')).catch(()=>{});}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)orphanCleanupMain().then(result=>console.log(JSON.stringify(result))).catch(error=>{console.error(JSON.stringify({ok:false,code:/^[a-z0-9_]+$/.test(error.safeCode||'')?error.safeCode:'orphan_cleanup_refused',authDeletesNotAutomaticallyRetried:true,credentialsPrinted:false,realUserDataReturned:false}));process.exitCode=1;});
