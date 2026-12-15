// Bundle this entry with esbuild, then run as root on the confirmed host.
// The only imported helper is pure; no fixture/provider CLI is evaluated.
// Every database connection and transaction is read-only. No files are written.
import {open,realpath,lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash,X509Certificate} from 'node:crypto';
import {hostname,networkInterfaces} from 'node:os';
import {dirname} from 'node:path';
import {PRESERVATION_BROADCAST_MANIFESTS,validatePreservationManifests,preservationFixtureRowMatches,preservedFixtureSourcesMatch} from './original-games-contract.mjs';
import {CALL_AUDIO_PRIVATE_FIXTURE_GAME,PRIVATE_FIXTURE_OWNER} from './private-fixture-targets.mjs';

const root='/var/lib/milobingo-v5-rehearsal',snapshotRoot='/var/lib/milobingo-media/production-setup';
const targets={production:{site:'milobingo-production',project:'msupvdycmtbycaonqgan',origin:'https://milo.dgwebservices.nl',originalRows:1},staging:{site:'milobingo-staging',project:'lfsdgxcpdyghidzkzzvn',origin:'https://milo-staging.dgwebservices.nl',originalRows:11}};
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const requireValue=condition=>{if(!condition)throw Error('Read-only preservation check refused');};
const hash=value=>createHash('sha256').update(value).digest('hex');
async function trustedParents(path){
 for(let at=dirname(path);;at=dirname(at)){const info=await lstat(at);requireValue(info.isDirectory()&&info.uid===0&&!(info.mode&0o022));if(at==='/')break;}
}
async function privateRead(path,maxBytes=200000){
 await trustedParents(path);const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const info=await file.stat();requireValue(info.isFile()&&info.uid===0&&info.nlink===1&&!(info.mode&0o077)&&info.size<=maxBytes);return await file.readFile('utf8');}finally{await file.close();}
}
async function readRows(path){
 const value=JSON.parse(await privateRead(path));requireValue(value.format===1&&Array.isArray(value.rows));
 const rows=value.rows.map(row=>{requireValue(uuid(row.id)&&typeof row.sha256==='string'&&/^[a-f0-9]{64}$/.test(row.sha256));return {id:row.id,sha256:row.sha256};}).sort((a,b)=>a.id.localeCompare(b.id));
 requireValue(new Set(rows.map(row=>row.id)).size===rows.length);return rows;
}
async function inspect(environment,target,manifest){
 const baseline=await readRows(root+'/'+environment+'-before-v5.json'),snapshot=await readRows(snapshotRoot+'/'+environment+'-rows.json');requireValue(baseline.length===target.originalRows);
 const release='/srv/sites/'+target.site+'/current',envPath=await realpath(release+'/.runtime.env');requireValue(envPath.startsWith('/etc/dg-sites/'+target.site+'.runtime.d/')&&envPath.endsWith('.env'));
 const env={};for(const line of(await privateRead(envPath,150000)).trimEnd().split('\n')){const match=/^([A-Z][A-Z0-9_]*)="((?:[^"\\]|\\[\\"])*)"$/.exec(line);requireValue(match&&!Object.hasOwn(env,match[1]));env[match[1]]=match[2].replace(/\\([\\"])/g,'$1');}
 requireValue(env.APP_URL===target.origin&&env.NODE_ENV==='production'&&env.MAIL_ENVIRONMENT===environment&&env.SUPABASE_URL==='https://'+target.project+'.supabase.co');
 const url=new URL(env.DATABASE_URL),username=decodeURIComponent(url.username);
 requireValue(['postgres:','postgresql:'].includes(url.protocol)&&url.pathname==='/postgres'&&url.searchParams.getAll('sslmode').length===1&&url.searchParams.get('sslmode')==='verify-full'&&(url.hostname==='db.'+target.project+'.supabase.co'||url.hostname.endsWith('.pooler.supabase.com')&&username.endsWith('.'+target.project)));
 for(const key of [...url.searchParams.keys()])if(/^ssl/i.test(key)||key==='uselibpqcompat')url.searchParams.delete(key);
 const ca=Buffer.from(env.SUPABASE_DB_CA_BASE64,'base64').toString('utf8'),certificates=[...ca.matchAll(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)];requireValue(certificates.length>0);
 for(const [pem] of certificates){const certificate=new X509Certificate(pem);requireValue(certificate.ca&&Date.now()>=Date.parse(certificate.validFrom)&&Date.now()<Date.parse(certificate.validTo));}
 const require=createRequire(release+'/.next/standalone/server.js'),{Pool}=require('pg'),pool=new Pool({connectionString:url.toString(),ssl:{rejectUnauthorized:true,ca},max:1,connectionTimeoutMillis:10000,statement_timeout:10000,options:'-c default_transaction_read_only=on'});pool.on('error',()=>{});
 try{
  const db=await pool.connect();try{
   await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');requireValue((await db.query('SHOW transaction_read_only')).rows[0].transaction_read_only==='on');
   const rows=(await db.query('SELECT id,owner_id,revision,document,updated_at FROM bingo_games ORDER BY id')).rows,ssl=(await db.query('SELECT ssl,version FROM pg_stat_ssl WHERE pid=pg_backend_pid()')).rows[0];requireValue(ssl?.ssl===true);
   let callOnlyOrderCount;
   if(environment==='staging'&&manifest.some(value=>value.status==='ready'&&value.gameId===CALL_AUDIO_PRIVATE_FIXTURE_GAME)){
    // Orders live in the game document and are absent before the first order.
    // Keep this separate from the byte-preservation SELECT above: enriching its
    // rows would invalidate every original baseline hash. Both reads use the
    // same REPEATABLE READ / READ ONLY transaction.
    const orders=(await db.query("SELECT id,owner_id,CASE WHEN NOT (document::jsonb ? 'orders') THEN 0 WHEN jsonb_typeof(document::jsonb->'orders') = 'array' THEN jsonb_array_length(document::jsonb->'orders') ELSE NULL END AS order_count FROM bingo_games WHERE id = $1 AND owner_id = $2",[CALL_AUDIO_PRIVATE_FIXTURE_GAME,PRIVATE_FIXTURE_OWNER])).rows;
    requireValue(orders.length===1&&orders[0].id===CALL_AUDIO_PRIVATE_FIXTURE_GAME&&orders[0].owner_id===PRIVATE_FIXTURE_OWNER&&Number.isSafeInteger(orders[0].order_count)&&orders[0].order_count===0);callOnlyOrderCount=orders[0].order_count;
   }
   await db.query('COMMIT');
   const current=rows.map(row=>({id:row.id,sha256:hash(JSON.stringify(row))})).sort((a,b)=>a.id.localeCompare(b.id)),currentMap=new Map(current.map(row=>[row.id,row.sha256])),snapshotMap=new Map(snapshot.map(row=>[row.id,row.sha256])),baselineIds=new Set(baseline.map(row=>row.id));
   const unchanged=baseline.filter(row=>currentMap.get(row.id)===row.sha256),newRows=rows.filter(row=>!baselineIds.has(row.id)),originalSnapshotMatches=baseline.every(row=>snapshotMap.get(row.id)===row.sha256);
   let exactFixture=environment==='production'?newRows.length===0:false;
   if(environment==='staging'){
    const expected=manifest.filter(value=>value.status==='ready');
    exactFixture=newRows.length===expected.length&&newRows.every(row=>preservationFixtureRowMatches(row,expected,{orderCount:row.id===CALL_AUDIO_PRIVATE_FIXTURE_GAME?callOnlyOrderCount:undefined}))&&preservedFixtureSourcesMatch(newRows,expected);
   }
   const originalCurrent=baseline.map(row=>({id:row.id,sha256:currentMap.get(row.id)||null}));
   return {originalRows:baseline.length,unchangedOriginalRows:unchanged.length,missingOrChangedOriginalRows:baseline.length-unchanged.length,currentRows:rows.length,newRows:newRows.length,newRowsMatchExpectedFixture:exactFixture,originalBaselineMatchesSavedSnapshot:originalSnapshotMatches,baselineSha256:hash(JSON.stringify(baseline)),currentOriginalRowsSha256:hash(JSON.stringify(originalCurrent)),...(callOnlyOrderCount===undefined?{}:{callOnlyOrderCount}),tls:{ssl:true,version:ssl.version},passed:unchanged.length===baseline.length&&originalSnapshotMatches&&exactFixture};
  }finally{db.release();}
 }finally{await pool.end();}
}
try{
 requireValue(process.getuid?.()===0&&hostname()==='dg-nxttrack-01'&&Object.values(networkInterfaces()).flat().some(address=>address?.address==='128.140.93.95'));
 const manifest=JSON.parse(await privateRead(root+'/fixture.json'));requireValue(manifest.version===1&&manifest.origin===targets.staging.origin&&uuid(manifest.gameId)&&uuid(manifest.marker)&&Array.isArray(manifest.accounts)&&manifest.accounts.length===3&&manifest.accounts.every(account=>uuid(account.id))&&manifest.accounts[0].role==='regie'&&manifest.accounts.slice(1).every(account=>account.role==='player'));
 const broadcasts=[];for(const target of PRESERVATION_BROADCAST_MANIFESTS){try{broadcasts.push({gameId:target.gameId,manifest:JSON.parse(await privateRead(target.path))});}catch(error){if(error.code!=='ENOENT')throw error;}}
 const manifests=validatePreservationManifests(manifest,broadcasts);
 const environments={};for(const [environment,target] of Object.entries(targets))environments[environment]=await inspect(environment,target,manifests);
 const passed=Object.values(environments).every(result=>result.passed);console.log(JSON.stringify({version:1,host:hostname(),checkedAt:new Date().toISOString(),databaseSource:'fresh-read-only-repeatable-read',environments,passed,databaseWrites:0,filesystemWrites:0,rawDocumentsReturned:false,credentialsPrinted:false}));if(!passed)process.exitCode=2;
}catch{console.error(JSON.stringify({status:'preservation-check-unavailable',databaseWrites:0,filesystemWrites:0,rawDocumentsReturned:false,credentialsPrinted:false}));process.exitCode=1;}
