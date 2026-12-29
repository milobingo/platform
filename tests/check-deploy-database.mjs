import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, stat, writeFile, open } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable, Writable } from 'node:stream';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer as createTlsServer, connect as connectTls } from 'node:tls';
import { Socket } from 'node:net';
import { Pool } from 'pg';
import { validateTarget, validateApplyPrerequisites, loadManifest, encryptBackup, decryptBackup, auditDatabase, applyDatabase, backupAndRestore, assertBackupCapacity, verifyDatabaseClientTls, readExtensionMetadata, restoreExtensionOwners,manifestThrough,upgradeV70Database,validateV70UpgradeManifest,V70_BASELINE_FILENAME } from '../scripts/deploy/database.mjs';
import { validateRestoreProof } from '../scripts/deploy/provision-runtime.mjs';

const projectRef = 'lfsdgxcpdyghidzkzzvn';
const sha = value => createHash('sha256').update(value).digest('hex');
const directHost = `db.${projectRef}.supabase.co`, poolerHost = 'aws-0-eu-central-1.pooler.supabase.com';
async function tlsFixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'milo-tls-transport-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const keyPath = join(directory, 'test-only.key'), certPath = join(directory, 'test-only.crt');
  await promisify(execFile)('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', keyPath, '-out', certPath, '-days', '2', '-subj', '/CN=milo-local-test-only', '-addext', `subjectAltName=DNS:${directHost},DNS:${poolerHost}`, '-addext', 'basicConstraints=critical,CA:TRUE']);
  const [key, cert] = await Promise.all([readFile(keyPath), readFile(certPath)]);
  const sockets = [], server = createTlsServer({ key, cert }, socket => { sockets.push(socket); socket.on('error', () => {}); });
  server.on('tlsClientError', () => {});
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(async () => { for (const socket of sockets) socket.destroy(); await new Promise(done => server.close(done)); });
  async function connect(verify = true) {
    const socket = connectTls({ host: '127.0.0.1', port: server.address().port, servername: directHost, ...(verify ? { ca: cert } : {}), rejectUnauthorized: verify });
    sockets.push(socket); socket.on('error', () => {});
    await new Promise((done, reject) => { socket.once('secureConnect', done); socket.once('error', reject); });
    return socket;
  }
  return { socket: await connect(), connect };
}
function fixturePool(options, failures) {
  const pool = new Pool(options), disconnects = [];
  pool.on('connect', client => { disconnects.push(new Promise(done => client.once('end', done))); });
  // Capture only safe error codes. Unexpected idle errors still fail the test;
  // pg error objects include Client internals and must never reach testlogs.
  pool.on('error', error => failures.push(/^[A-Z0-9_]+$/.test(error.code || '') ? error.code : 'unknown_pool_error'));
  const finish = pool.end.bind(pool); let finishing;
  pool.end = () => finishing ??= (async () => {
    let timer;
    try {
      await Promise.race([
        (async () => { await finish(); await Promise.all(disconnects); })(),
        new Promise((done, reject) => { timer = setTimeout(() => reject(new Error('A fixture pool did not release every PostgreSQL connection.')), 5000); }),
      ]);
    } finally { clearTimeout(timer); }
  })();
  return pool;
}
async function dropFixtureDatabase(admin, name) {
  for (let attempt = 0; attempt < 40; attempt++) {
    try { await admin.query(`DROP DATABASE "${name}"`); return; }
    catch (error) {
      if (error.code !== '55006') throw error;
      if (attempt === 39) assert.fail('A fixture database still has live connections after bounded cleanup (55006).');
      await new Promise(done => setTimeout(done, 50));
    }
  }
}
const configuration = overrides => ({
  DATABASE_URL: `postgresql://migration:test-only-password@db.${projectRef}.supabase.co:5432/postgres?sslmode=verify-full`,
  SUPABASE_URL: `https://${projectRef}.supabase.co`, SUPABASE_SECRET_KEY: 'sb_secret_test_fixture_only', SUPABASE_STORAGE_BUCKET: 'milo-staging',
  RELEASE_SHA: 'a'.repeat(40), BACKUP_ENCRYPTION_KEY: 'ab'.repeat(32), RESTORE_TEST_DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/milo_restore_test_contract',
  DATABASE_BACKUP_DIRECTORY: '/tmp/milo-private-backups-contract', ...overrides,
});

test('database preflight binds API and TLS database to the explicitly confirmed project', () => {
  assert.equal(validateTarget(configuration(), projectRef).bucket, 'milo-staging');
  for (const env of [
    configuration({ SUPABASE_URL: 'https://unrelated-project.supabase.co' }),
    configuration({ DATABASE_URL: 'postgresql://test:secret@db.other.supabase.co/postgres' }),
    configuration({ DATABASE_URL: `postgresql://postgres.wrong:secret@aws-0-eu-central-1.pooler.supabase.com:5432/postgres` }),
    configuration({ DATABASE_URL: `postgresql://test:secret@db.${projectRef}.supabase.co:6543/postgres` }),
    configuration({ DATABASE_URL: `postgresql://test:secret@db.${projectRef}.supabase.co/postgres?sslmode=no-verify` }),
    configuration({ DATABASE_URL: `postgresql://test:secret@db.${projectRef}.supabase.co/postgres?host=another.example` }),
    configuration({ SUPABASE_STORAGE_BUCKET: '../another' }),
  ]) assert.throws(() => validateTarget(env, projectRef));
  assert.throws(() => validateTarget(configuration(), undefined), error => error.code === 'expected_project_required');
  assert.ok(validateTarget(configuration({ DATABASE_URL: `postgresql://postgres.${projectRef}:secret@aws-0-eu-central-1.pooler.supabase.com:5432/postgres` }), projectRef));
});

test('audit verifies the actual TLS peer for direct and pooled connections independently of the backend hop', async t => {
  const { socket, connect } = await tlsFixture(t), manifest = await loadManifest();
  assert.deepEqual(verifyDatabaseClientTls({ connection: { stream: socket } }, directHost), { tls: true, tlsAuthorized: true });
  assert.throws(() => verifyDatabaseClientTls({ connection: { stream: socket } }, 'different.example'), error => error.code === 'database_tls_unconfirmed');
  const unauthorized = await connect(false);
  assert.equal(unauthorized.encrypted, true); assert.equal(unauthorized.authorized, false);
  for (const stream of [unauthorized, new Socket(), { encrypted: true, authorized: true }]) {
    assert.throws(() => verifyDatabaseClientTls({ connection: { stream } }, directHost), error => error.code === 'database_tls_unconfirmed');
  }
  for (const [hostname, user, backendTls] of [[directHost, 'migration', true], [poolerHost, `migration.${projectRef}`, false]]) {
    const queries = [], env = configuration({ DATABASE_URL: `postgresql://${user}:test-only@${hostname}:5432/postgres?sslmode=verify-full` });
    let closed = false;
    const poolFactory = () => ({ async end() { closed = true; }, async connect() { return { connection: { stream: socket }, release() {}, async query(sql) {
      queries.push(sql);
      if (sql.includes('FROM pg_roles r WHERE r.rolname=current_user')) return { rows: [{ user: 'migration', database: 'postgres', version: 170011, superuser: false, createrole: true, bypassrls: true, schema_create: true, backendTls, databaseSizeBytes: '123456' }] };
      if (sql.includes('FROM pg_extension')) return { rows: [{ extname: 'plpgsql', extversion: '1.0' }] };
      return { rows: [] };
    } }; } });
    const fetcher = async () => Response.json({ id: 'milo-staging', name: 'milo-staging', public: false });
    const audit = await auditDatabase({ env, expectedProjectRef: projectRef, manifest, poolFactory, fetcher });
    assert.equal(audit.connection.tls, true); assert.equal(audit.connection.tlsAuthorized, true); assert.equal(audit.connection.backendTls, backendTls);
    assert.deepEqual(audit.connection.extensions, [{ extname: 'plpgsql', extversion: '1.0' }]); assert.equal(audit.connection.databaseSizeBytes, '123456');
    assert.equal(closed, true); assert.equal(queries[0], 'BEGIN READ ONLY'); assert.equal(queries.at(-1), 'COMMIT');
    assert.ok(audit.blockers.every(reason => reason.startsWith('migration_pending:')));
  }
  let queried = false, closed = false;
  const poolFactory = () => ({ async end() { closed = true; }, async connect() { return { connection: { stream: unauthorized }, release() {}, async query() { queried = true; } }; } });
  await assert.rejects(auditDatabase({ env: configuration(), expectedProjectRef: projectRef, manifest, poolFactory }), error => error.code === 'database_tls_unconfirmed');
  assert.equal(queried, false); assert.equal(closed, true);
});

test('Storage audit recognizes only the bounded legacy HTTP400 bucket-not-found envelope', async t => {
  const { socket } = await tlsFixture(t), manifest = await loadManifest();
  const missing = { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' };
  let closed = 0;
  const queries = [], poolFactory = () => ({ async end() { closed++; }, async connect() {
    return { connection: { stream: socket }, release() {}, async query(sql) {
      queries.push(sql);
      if (sql.includes('FROM pg_roles r WHERE r.rolname=current_user')) return { rows: [{ user: 'migration', database: 'postgres', version: 170011, superuser: false, createrole: true, bypassrls: true, schema_create: true, backendTls: true, databaseSizeBytes: '123456' }] };
      return { rows: [] };
    } };
  } });
  const audit = response => auditDatabase({ env: configuration(), expectedProjectRef: projectRef, manifest, poolFactory, fetcher: async () => response });
  for (const response of [new Response('{}', { status: 404 }), Response.json(missing, { status: 400 })]) {
    const result = await audit(response);
    assert.deepEqual(result.storage, { exists: false, ready: false, reasons: ['bucket_missing'] });
    assert.ok(result.blockers.includes('bucket_missing'));
    assert.ok(result.blockers.every(reason => reason === 'bucket_missing' || reason.startsWith('migration_pending:')));
  }
  const sentinel = 'private-provider-diagnostic-must-not-leak';
  for (const response of [
    Response.json({ statusCode: '400', error: 'Invalid Input', message: sentinel }, { status: 400 }),
    Response.json({ ...missing, statusCode: '403' }, { status: 400 }),
    Response.json({ ...missing, error: 'Unauthorized' }, { status: 400 }),
    Response.json({ ...missing, message: sentinel }, { status: 400 }),
    Response.json({ ...missing, statusCode: 404 }, { status: 400 }),
    Response.json(missing, { status: 401 }),
    Response.json(missing, { status: 403 }),
    Response.json(missing, { status: 500 }),
    new Response('invalid-json-' + sentinel, { status: 400 }),
  ]) await assert.rejects(audit(response), error => {
    assert.equal(error.code, 'storage_audit_failed'); assert.ok(!error.message.includes(sentinel)); return true;
  });
  let cancelled = false, reads = 0;
  const oversized = new ReadableStream({
    pull(controller) { reads++; controller.enqueue(new TextEncoder().encode(reads === 1 ? JSON.stringify(missing) : ' '.repeat(8192))); },
    cancel() { cancelled = true; },
  });
  await assert.rejects(audit(new Response(oversized, { status: 400 })), error => error.code === 'storage_audit_failed');
  assert.equal(cancelled, true, 'oversized provider response is cancelled rather than buffered to completion');
  assert.ok(reads <= 3, 'provider diagnostics are bounded to the first 8 KiB plus stream read-ahead');
  assert.equal(closed, 12, 'every successful or rejected audit closes its database pool');
  assert.ok(queries.every(sql => sql.startsWith('SELECT') || ['BEGIN READ ONLY', 'COMMIT'].includes(sql)), 'bucket preflight remains read-only');
});

test('apply fails before any connection when backup, scratch restore or reviewed manifest is missing', async () => {
  const never = () => assert.fail('an incomplete apply must not open a database connection');
  for (const overrides of [
    { BACKUP_ENCRYPTION_KEY: '' }, { RESTORE_TEST_DATABASE_URL: '' },
    { RESTORE_TEST_DATABASE_URL: 'postgresql://x:y@production.example/milo_restore_test_x' },
    { RESTORE_TEST_DATABASE_URL: 'postgresql://x:y@127.0.0.1/production' },
    { RESTORE_TEST_DATABASE_URL: 'postgresql://x:y@127.0.0.1/milo_restore_test_x?host=remote.example' },
    { DATABASE_BACKUP_DIRECTORY: process.cwd() }, { DATABASE_BACKUP_DIRECTORY: 'relative' }, { RELEASE_SHA: 'short' },
  ]) await assert.rejects(applyDatabase({ env: configuration(overrides), expectedProjectRef: projectRef, poolFactory: never }));
  const manifest = await loadManifest();
  assert.equal(manifest.tables.size, 23);
  assert.equal(manifest.migrations.length, 2);
  assert.equal(manifest.migrations[0].checksum, sha(await readFile(new URL('../supabase/migrations/20261104115830_milo_friends_server_schema.sql', import.meta.url))));
  await assert.rejects(applyDatabase({ env: configuration(), expectedProjectRef: projectRef, manifest, poolFactory: never, reviewedManifestSha256: '0'.repeat(64) }), error => error.code === 'manifest_review_required');
  assert.ok(validateApplyPrerequisites(configuration()));
});

test('encrypted backups roundtrip binary data, hide plaintext, reject tampering and use private file permissions', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'milo-backup-crypto-')); t.after(() => rm(directory, { recursive: true, force: true }));
  const destination = join(directory, 'proof.dump.aesgcm');
  const content = Buffer.concat([Buffer.from('PRIVATE-FAMILY-DATA-DO-NOT-LOG'), randomBytes(1024 * 1024)]);
  const key = randomBytes(32).toString('hex');
  await encryptBackup(Readable.from(content), destination, key);
  const encrypted = await readFile(destination);
  assert.equal(encrypted.includes(Buffer.from('PRIVATE-FAMILY-DATA-DO-NOT-LOG')), false);
  assert.equal((await stat(destination)).mode & 0o777, 0o600);
  const chunks = [];
  await decryptBackup(destination, new Writable({ write(chunk, encoding, callback) { chunks.push(chunk); callback(); } }), key);
  assert.deepEqual(Buffer.concat(chunks), content);
  const tampered = Buffer.from(encrypted); tampered[tampered.length - 1] ^= 1;
  await writeFile(destination, tampered);
  await assert.rejects(decryptBackup(destination, new Writable({ write(chunk, encoding, callback) { callback(); } }), key));
  await writeFile(destination, encrypted);
  await assert.rejects(decryptBackup(destination, new Writable({ write(chunk, encoding, callback) { callback(); } }), randomBytes(32).toString('hex')));
  await assert.rejects(encryptBackup(Readable.from('replacement'), destination, key), error => error.code === 'EEXIST');
});

test('CLI failures do not echo malformed secret values', async () => {
  const sentinel = 'must-never-appear-in-output-123456';
  const run = promisify(execFile);
  await assert.rejects(run(process.execPath, ['scripts/deploy/database.mjs', `--expected-project-ref=${projectRef}`], { cwd: new URL('../', import.meta.url), env: { ...process.env, SUPABASE_URL: sentinel, DATABASE_URL: sentinel } }), error => {
    assert.equal((error.stdout + error.stderr).includes(sentinel), false);
    assert.match(error.stderr, /target_configuration/); return true;
  });
});

test('backup capacity uses measured available filesystem bytes and database size', async () => {
  await assert.rejects(assertBackupCapacity('/unused', '1048576', async () => ({ bavail: 10n, bsize: 4096n })), error => error.code === 'backup_capacity');
  const capacity = await assertBackupCapacity('/unused', '1048576', async () => ({ bavail: 1024n * 1024n, bsize: 4096n }));
  assert.equal(capacity.backupRequiredBytes, String(2n * 1048576n + 512n * 1024n * 1024n));
  assert.equal(capacity.backupAvailableBytes, '4294967296');
});

const testDatabase = process.env.MILO_TEST_DATABASE_URL;
test('v70 upgrade pins both reviewed manifests and keeps the historical source migration byte-identical',async()=>{
 const manifest=await loadManifest(),baseline=manifestThrough(manifest,V70_BASELINE_FILENAME);
 assert.equal(baseline.tables.size,18);assert.equal(manifest.tables.size,23);assert.equal(baseline.migrations[0].checksum,'8451a8aaf928dd7d58114d71741d4a76acb917c26c9d5e205d0436d5e306cc16');
 assert.equal(validateV70UpgradeManifest(manifest,baseline.digest,manifest.digest).digest,baseline.digest);
 for(const [oldHash,newHash] of [[undefined,manifest.digest],[baseline.digest,'0'.repeat(64)],['0'.repeat(64),manifest.digest]])assert.throws(()=>validateV70UpgradeManifest(manifest,oldHash,newHash),e=>e.code==='v70_manifest_review_required');
 assert.throws(()=>validateV70UpgradeManifest({...manifest,migrations:manifest.migrations.slice(1)},baseline.digest,manifest.digest),e=>e.code==='v70_manifest_contract');
});

test('v70 isolated PostgreSQL upgrade proves actual encrypted restore before DDL, rejects unmanaged additions, preserves data and is idempotent',{skip:!testDatabase,timeout:60000},async t=>{
 const {socket}=await tlsFixture(t),adminUrl=new URL(testDatabase);assert(['localhost','127.0.0.1','[::1]'].includes(adminUrl.hostname));assert.match(adminUrl.pathname,/test/);
 const admin=new Pool({connectionString:testDatabase}),suffix=randomUUID().replaceAll('-',''),sourceName='milo_v70_source_test_'+suffix,restoreName='milo_restore_test_v70_'+suffix;
 const directory=await mkdtemp(join(tmpdir(),'milo-v70-upgrade-proof-')),pools=[];
 let source;
 t.after(async()=>{for(const pool of pools)if(!pool.ending)await pool.end();if(source)await source.end();for(const name of [sourceName,restoreName])await dropFixtureDatabase(admin,name);await admin.end();await rm(directory,{recursive:true,force:true});});
 await admin.query(`CREATE DATABASE "${sourceName}"`);await admin.query(`CREATE DATABASE "${restoreName}"`);
 const sourceUrl=new URL(adminUrl);sourceUrl.pathname='/'+sourceName;const restoreUrl=new URL(adminUrl);restoreUrl.pathname='/'+restoreName;
 source=new Pool({connectionString:sourceUrl.toString()});const manifest=await loadManifest(),baseline=manifestThrough(manifest,V70_BASELINE_FILENAME),env=configuration({DATABASE_BACKUP_DIRECTORY:directory,RESTORE_TEST_DATABASE_URL:restoreUrl.toString()});
 let newDdl=false,poisonPostcondition=false;
 const poolFactory=(connectionString)=>{
  const real=new Pool({connectionString:connectionString===env.DATABASE_URL?sourceUrl.toString():connectionString});pools.push(real);
  return {end:()=>real.end(),async connect(){const client=await real.connect();return {connection:{stream:socket},release:()=>client.release(),query(sql,values){if(sql===manifest.migrations[1].sql){newDdl=true;if(poisonPostcondition)sql+='\nALTER TABLE public.studio_mail_records DISABLE ROW LEVEL SECURITY;';}return client.query(sql,values);}};}};
 };
 const fetcher=async()=>Response.json({id:'milo-staging',name:'milo-staging',public:false});
 await applyDatabase({env,expectedProjectRef:projectRef,manifest:baseline,reviewedManifestSha256:baseline.digest,poolFactory,fetcher,backupProvider:async()=>({restoreVerified:true,projectRef,releaseSha:env.RELEASE_SHA,backupId:'fixture-baseline-setup',encryptedSha256:'a'.repeat(64)})});
 await source.query("INSERT INTO public.bingo_games(id,owner_id,revision,document,updated_at) VALUES ('preserve-v70','fixture-parent',1,'{\"books\":[\"keep-original\"],\"orders\":[\"keep-original\"]}',1)");
 const args={env,expectedProjectRef:projectRef,manifest,reviewedBaselineManifestSha256:baseline.digest,reviewedManifestSha256:manifest.digest,poolFactory,fetcher};
 await assert.rejects(applyDatabase({...args,backupProvider:()=>assert.fail('bootstrap must not adopt the existing18')}),e=>e.code==='apply_preflight_blocked'||e.code==='existing_database_upgrade_review');
 await source.query('CREATE TABLE public.studio_mail_records(id text PRIMARY KEY)');
 await assert.rejects(upgradeV70Database({...args,backupProvider:()=>assert.fail('an existing new table stops before backup')}),e=>e.code==='v70_existing_new_objects');await source.query('DROP TABLE public.studio_mail_records');
 await assert.rejects(upgradeV70Database({...args,backupProvider:async()=>({restoreVerified:false})}),e=>e.code==='backup_proof_invalid');assert.equal(newDdl,false);
 poisonPostcondition=true;
 await assert.rejects(upgradeV70Database({...args,backupProvider:async()=>({restoreVerified:true,projectRef,releaseSha:env.RELEASE_SHA,backupId:'fixture-postcondition-fault-injection',encryptedSha256:'a'.repeat(64)})}),e=>e.code==='v70_postcondition');
 assert.equal((await source.query("SELECT to_regclass('public.studio_mail_records') AS relation")).rows[0].relation,null,'the failed postcondition rolls all five additions back');
 assert.equal((await source.query('SELECT count(*)::int AS n FROM milo_deploy.migrations')).rows[0].n,1,'failed upgrade writes no new migration history');
 poisonPostcondition=false;newDdl=false;
 let restoreProof;
 const container=process.env.MILO_TEST_POSTGRES_CONTAINER;
 // The TLS/project-bound URL above is synthetic. Both test transports must
 // bind CLI tools to the same actual local database as the fixture pools.
 const spawnTool=(executable,toolArgs,options)=>{const pg=Object.fromEntries(Object.entries(options.env).filter(([name,value])=>name.startsWith('PG')&&value!==undefined));pg.PGHOST=container?'127.0.0.1':adminUrl.hostname.replace(/^\[|\]$/g,'');pg.PGPORT=container?'5432':adminUrl.port||'5432';pg.PGSSLMODE='disable';delete pg.PGSSLROOTCERT;pg.PGUSER=decodeURIComponent(adminUrl.username);pg.PGPASSWORD=decodeURIComponent(adminUrl.password);if(executable==='pg_dump')pg.PGDATABASE=sourceName;const localEnv={...options.env,...pg};delete localEnv.PGSSLROOTCERT;return container?spawn('docker',['exec','-i',...Object.entries(pg).flatMap(([name,value])=>['-e',name+'='+value]),container,executable,...toolArgs],{...options,env:{PATH:process.env.PATH}}):spawn(executable,toolArgs,{...options,env:localEnv});};
 const result=await upgradeV70Database({...args,backupProvider:async options=>{assert.equal(newDdl,false);restoreProof=await backupAndRestore({...options,spawnTool});assert.equal(restoreProof.restoreVerified,true);assert.equal(newDdl,false);return restoreProof;}});
 assert.equal(result.ok,true);assert.equal(result.applicationTables.length,23);assert.equal(result.backup.restoreVerified,true);assert.equal(newDdl,true);
 const kept=(await source.query("SELECT document FROM public.bingo_games WHERE id='preserve-v70'")).rows[0].document;assert(kept.includes('keep-original'));
 const restored=new Pool({connectionString:restoreUrl.toString()});try{assert.equal((await restored.query("SELECT document FROM public.bingo_games WHERE id='preserve-v70'")).rows[0].document,kept);assert.equal((await restored.query("SELECT to_regclass('public.studio_mail_records') AS relation")).rows[0].relation,null,'the proof restored the18-table pre-upgrade snapshot');}finally{await restored.end();}
 assert.equal((await source.query('SELECT count(*)::int AS n FROM milo_deploy.migrations')).rows[0].n,2);
 assert.equal((await upgradeV70Database({...args,backupProvider:()=>assert.fail('a verified complete upgrade does not repeat backup or DDL')})).changed,false);
});
test('real PostgreSQL preflight refuses unmanaged data, atomically bootstraps, tracks checksums and detects rights/schema drift', { skip: !testDatabase, timeout: 30_000 }, async t => {
  const { socket: verifiedSocket } = await tlsFixture(t);
  const adminUrl = new URL(testDatabase);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(adminUrl.hostname)); assert.match(adminUrl.pathname, /test/i);
  const failures = [], admin = fixturePool({ connectionString: testDatabase }, failures);
  const databases = [], fixturePools = [], factoryPools = [];
  t.after(async () => {
    const unclosedFactories = factoryPools.filter(pool => !pool.ending).length;
    try {
      await Promise.all([...fixturePools, ...factoryPools].map(pool => pool.end()));
      for (const name of databases) await dropFixtureDatabase(admin, name);
      assert.equal(unclosedFactories, 0, 'every deployment-created pool must be closed by its operation');
    } finally { await admin.end(); }
    assert.deepEqual(failures, [], 'no unexpected idle PostgreSQL errors');
  });
  async function fixture() {
    const name = `milo_deploy_source_test_${randomUUID().replaceAll('-', '')}`;
    await admin.query(`CREATE DATABASE "${name}"`); databases.push(name);
    const url = new URL(adminUrl); url.pathname = `/${name}`;
    const pool = fixturePool({ connectionString: url.toString() }, failures);
    fixturePools.push(pool);
    // Production inspects pg's actual TLS stream. This injected pool uses an
    // independently verified local TLS stream for the plaintext PG fixture.
    const seenTls = [];
    const poolFactory = (connectionString, options) => {
      seenTls.push(options);
      const real = fixturePool({ connectionString: url.toString() }, failures); factoryPools.push(real);
      return { end: () => real.end(), async connect() {
        const client = await real.connect();
        return { connection: { stream: verifiedSocket }, release: () => client.release(), query: (sql, values) => client.query(sql, values) };
      } };
    };
    const buckets = new Map(), requests = [];
    const fetcher = async (url, options = {}) => {
      requests.push({ url, method: options.method || 'GET' });
      assert.equal(options.headers.apikey, 'sb_secret_test_fixture_only');
      if (options.method === 'POST') { const data = JSON.parse(options.body); buckets.set(data.id, data); return Response.json(data); }
      const name = url.split('/').at(-1);
      return buckets.has(name) ? Response.json(buckets.get(name)) : new Response('{}', { status: 404 });
    };
    return { pool, poolFactory, buckets, requests, fetcher, seenTls };
  }
  const manifest = await loadManifest(), env = configuration({ SUPABASE_DB_CA_BASE64: 'fixture-public-ca-plumbing-only' });
  const unmanaged = await fixture();
  await unmanaged.pool.query('CREATE TABLE public.bingo_games (id text PRIMARY KEY)');
  const unmanagedAudit = await auditDatabase({ env, expectedProjectRef: projectRef, manifest, ...unmanaged });
  assert.ok(unmanagedAudit.blockers.includes('unmanaged_application_tables'));
  await assert.rejects(applyDatabase({ env, expectedProjectRef: projectRef, manifest, reviewedManifestSha256: manifest.digest, ...unmanaged, backupProvider: () => assert.fail('unmanaged application data must never migrate') }), error => error.code === 'apply_preflight_blocked');
  assert.equal((await unmanaged.pool.query('SELECT count(*)::int AS count FROM public.bingo_games')).rows[0].count, 0);
  assert.ok(unmanaged.requests.every(request => request.method === 'GET'));

  const fresh = await fixture();
  await fresh.pool.query("CREATE TABLE public.preexisting_context (id text PRIMARY KEY, value text NOT NULL); INSERT INTO public.preexisting_context VALUES ('preserve','original-context'); CREATE SCHEMA storage; CREATE TABLE storage.buckets (id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[])");
  const initial = await auditDatabase({ env, expectedProjectRef: projectRef, manifest, ...fresh });
  assert.equal(initial.ok, false); assert.equal(initial.applicationTables.length, 0); assert.equal(initial.pending.length, 2);
  assert.ok(fresh.requests.every(request => request.method === 'GET'));
  assert.ok(fresh.seenTls.every(options => options.verifiedTls === true && options.caBase64 === env.SUPABASE_DB_CA_BASE64), 'verified source pools receive the configured public CA');
  let backups = 0;
  const backupProvider = async ({ sourceClient }) => {
    backups++; assert.equal((await sourceClient.query('SELECT value FROM public.preexisting_context')).rows[0].value, 'original-context');
    return { restoreVerified: true, projectRef, releaseSha: env.RELEASE_SHA, backupId: `test-proof-${backups}`, encryptedSha256: 'b'.repeat(64) };
  };
  await assert.rejects(applyDatabase({ env, expectedProjectRef: projectRef, manifest, reviewedManifestSha256: manifest.digest, ...fresh, backupProvider: async () => ({ restoreVerified: false }) }), error => error.code === 'backup_proof_invalid');
  assert.equal((await fresh.pool.query("SELECT to_regclass('public.bingo_games') AS table")).rows[0].table, null);

  const poisoned = { ...manifest, migrations: manifest.migrations.map(row => ({ ...row, sql: row.sql + '\nALTER TABLE public.bingo_games DISABLE ROW LEVEL SECURITY;' })) };
  poisoned.migrations[0].checksum = sha(poisoned.migrations[0].sql);
  poisoned.digest = sha(JSON.stringify(poisoned.migrations.map(({ filename, checksum }) => ({ filename, checksum }))));
  await assert.rejects(applyDatabase({ env, expectedProjectRef: projectRef, manifest: poisoned, reviewedManifestSha256: poisoned.digest, ...fresh, backupProvider }), error => error.code === 'migration_postcondition');
  assert.equal((await fresh.pool.query("SELECT to_regclass('public.bingo_games') AS table,to_regclass('milo_deploy.migrations') AS history")).rows[0].table, null);
  assert.equal((await fresh.pool.query('SELECT value FROM public.preexisting_context')).rows[0].value, 'original-context');

  const applied = await applyDatabase({ env, expectedProjectRef: projectRef, manifest, reviewedManifestSha256: manifest.digest, ...fresh, backupProvider });
  assert.equal(applied.ok, true); assert.equal(applied.changed, true); assert.equal(applied.applicationTables.length, 23);
  assert.equal(applied.pending.length, 0); assert.equal(applied.backup.restoreVerified, true);
  assert.equal(fresh.buckets.get('milo-staging').public, false, 'the authoritative bucket is created separately from the immutable migration');
  assert.equal((await fresh.pool.query("SELECT count(*)::int AS count FROM storage.buckets WHERE id='milo-private'")).rows[0].count, 1, 'the original migration is unchanged');
  assert.equal((await fresh.pool.query('SELECT checksum FROM milo_deploy.migrations')).rows[0].checksum, manifest.migrations[0].checksum);
  const again = await applyDatabase({ env, expectedProjectRef: projectRef, manifest, reviewedManifestSha256: manifest.digest, ...fresh, backupProvider });
  assert.equal(again.changed, false); assert.equal(backups, 2, 'an already verified deployment does not mutate or back up again');

  await fresh.pool.query('GRANT SELECT ON public.bingo_families TO PUBLIC');
  const leakedGrant = await auditDatabase({ env, expectedProjectRef: projectRef, manifest, ...fresh });
  assert.ok(leakedGrant.blockers.includes('browser_grant:bingo_families')); assert.ok(leakedGrant.blockers.includes('recorded_schema_drift'));
  await fresh.pool.query('REVOKE SELECT ON public.bingo_families FROM PUBLIC');
  await fresh.pool.query('ALTER TABLE public.bingo_games ADD COLUMN accidental text');
  const altered = await auditDatabase({ env, expectedProjectRef: projectRef, manifest, ...fresh });
  assert.ok(altered.blockers.includes('column_contract:bingo_games')); assert.ok(altered.blockers.includes('recorded_schema_drift'));
  await fresh.pool.query('ALTER TABLE public.bingo_games DROP COLUMN accidental');
  await fresh.pool.query("UPDATE milo_deploy.migrations SET checksum=repeat('0',64)");
  const changedHistory = await auditDatabase({ env, expectedProjectRef: projectRef, manifest, ...fresh });
  assert.ok(changedHistory.blockers.some(problem => problem.startsWith('migration_checksum:')));
});

test('real pg_dump backup is encrypted and restored with matching data checksums before receiving a proof', { skip: !testDatabase, timeout: 30_000 }, async t => {
  const adminUrl = new URL(testDatabase);
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(adminUrl.hostname)); assert.match(adminUrl.pathname, /test/i);
  const container = process.env.MILO_TEST_POSTGRES_CONTAINER;
  let scratchContainer;
  const spawnTool = container ? (executable, args, options) => {
    const pg = Object.fromEntries(Object.entries(options.env).filter(([name, value]) => name.startsWith('PG') && value !== undefined));
    if (pg.PGHOST) { pg.PGHOST = '127.0.0.1'; pg.PGPORT = '5432'; }
    const dockerArgs = ['exec', '-i', ...Object.entries(pg).flatMap(([name, value]) => ['-e', `${name}=${value}`]), executable === 'pg_restore' && scratchContainer ? scratchContainer : container, executable, ...args];
    return spawn('docker', dockerArgs, { ...options, env: { PATH: process.env.PATH } });
  } : spawn;
  const failures = [], admin = fixturePool({ connectionString: testDatabase }, failures);
  const version = (await admin.query("SELECT current_setting('server_version_num')::int AS version")).rows[0].version;
  if (!container) {
    try {
      for (const command of ['pg_dump', 'pg_restore']) {
        const { stdout } = await promisify(execFile)(command, ['--version']);
        if (Number(/PostgreSQL\)\s+(\d+)/.exec(stdout)?.[1]) !== Math.floor(version / 10000)) { await admin.end(); t.skip('matching PostgreSQL dump/restore tools are not installed'); return; }
      }
    } catch { await admin.end(); t.skip('PostgreSQL dump/restore tools are not installed'); return; }
  }
  const sourceName = `milo_backup_source_test_${randomUUID().replaceAll('-', '')}`, restoreName = `milo_restore_test_${randomUUID().replaceAll('-', '')}`;
  const corruptRestoreName = `milo_restore_test_acl_${randomUUID().replaceAll('-', '')}`;
  const failedRestoreName = `milo_restore_test_fail_${randomUUID().replaceAll('-', '')}`;
  const ownerRole = `milo_backup_owner_${randomUUID().replaceAll('-', '')}`, readerRole = `pgbouncer_milo_${randomUUID().replaceAll('-', '')}`, restoreRole = `milo_restore_owner_${randomUUID().replaceAll('-', '')}`;
  const directory = await mkdtemp(join(tmpdir(), 'milo-actual-backup-'));
  let scratchAdmin = admin, scratchAdminUrl = adminUrl;
  if (container) {
    const run = promisify(execFile), image = (await run('docker', ['inspect', '--format', '{{.Image}}', container])).stdout.trim();
    scratchContainer = (await run('docker', ['run', '--detach', '--rm', '--publish', '127.0.0.1::5432', '-e', 'POSTGRES_PASSWORD=milo-restore-test-only', '-e', 'POSTGRES_DB=milo_restore_admin_test', image])).stdout.trim();
    try {
      const ports = JSON.parse((await run('docker', ['inspect', '--format', '{{json .NetworkSettings.Ports}}', scratchContainer])).stdout);
      scratchAdminUrl = new URL(`postgresql://postgres:milo-restore-test-only@127.0.0.1:${ports['5432/tcp'][0].HostPort}/milo_restore_admin_test`);
      scratchAdmin = fixturePool({ connectionString: scratchAdminUrl.toString() }, failures);
      for (let attempt = 0;; attempt++) {
        try { await scratchAdmin.query('SELECT 1'); break; }
        catch { if (attempt === 99) throw new Error('The isolated PostgreSQL restore fixture did not become ready.'); await new Promise(done => setTimeout(done, 100)); }
      }
    } catch (error) { await scratchAdmin.end(); await run('docker', ['rm', '--force', scratchContainer]); await admin.end(); throw error; }
  }
  await admin.query(`CREATE DATABASE "${sourceName}"`); await scratchAdmin.query(`CREATE DATABASE "${restoreName}"`); await scratchAdmin.query(`CREATE DATABASE "${corruptRestoreName}"`); await scratchAdmin.query(`CREATE DATABASE "${failedRestoreName}"`);
  await admin.query(`CREATE ROLE "${restoreRole}" LOGIN SUPERUSER PASSWORD 'milo-local-test-only'`);
  if (scratchAdmin !== admin) await scratchAdmin.query(`CREATE ROLE "${restoreRole}" LOGIN SUPERUSER PASSWORD 'milo-local-test-only'`);
  const sourceUrl = new URL(adminUrl), restoreUrl = new URL(scratchAdminUrl); sourceUrl.pathname = `/${sourceName}`; restoreUrl.pathname = `/${restoreName}`; restoreUrl.username = restoreRole; restoreUrl.password = 'milo-local-test-only';
  const sourcePool = fixturePool({ connectionString: sourceUrl.toString() }, failures), restoredPool = fixturePool({ connectionString: restoreUrl.toString() }, failures), restorePools = [], restoredCommands = [];
  const poolFactory = connectionString => {
    const pool = fixturePool({ connectionString }, failures); restorePools.push(pool);
    return { end: () => pool.end(), async connect() { const client = await pool.connect(); return { release: () => client.release(), async query(sql, values) { restoredCommands.push(sql); return client.query(sql, values); } }; } };
  };
  const sourceClient = await sourcePool.connect();
  t.after(async () => {
    const unclosedRestorePools = restorePools.filter(pool => !pool.ending).length;
    sourceClient.release(); await Promise.all([sourcePool, restoredPool, ...restorePools].map(pool => pool.end()));
    try { await dropFixtureDatabase(admin, sourceName); await dropFixtureDatabase(scratchAdmin, restoreName); await dropFixtureDatabase(scratchAdmin, corruptRestoreName); await dropFixtureDatabase(scratchAdmin, failedRestoreName); }
    finally {
      await admin.end(); if (scratchAdmin !== admin) await scratchAdmin.end();
      if (scratchContainer) await promisify(execFile)('docker', ['rm', '--force', scratchContainer]);
    }
    await rm(directory, { recursive: true, force: true });
    assert.equal(unclosedRestorePools, 0, 'backup operations must close their own scratch connections');
    assert.deepEqual(failures, [], 'no unexpected idle PostgreSQL errors');
  });
  await admin.query(`CREATE ROLE "${ownerRole}" NOLOGIN; CREATE ROLE "${readerRole}" LOGIN CREATEROLE CREATEDB`);
  if (scratchAdmin !== admin) assert.equal((await scratchAdmin.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [readerRole])).rowCount, 0, 'the pg-prefixed ACL role must not exist in the independent restore cluster');
  t.after(async () => {
    const cleanup = fixturePool({ connectionString: testDatabase }, failures);
    try { await cleanup.query(`DROP ROLE IF EXISTS "${ownerRole}"; DROP ROLE IF EXISTS "${readerRole}"; DROP ROLE IF EXISTS "${restoreRole}"`); } finally { await cleanup.end(); }
  });
  await sourceClient.query('CREATE TABLE public.backup_identity (id text PRIMARY KEY,revision bigint NOT NULL,document jsonb NOT NULL)');
  const payload = { family: 'private-fixture', cards: [7, 19, 42], code: randomUUID() };
  await sourceClient.query('INSERT INTO public.backup_identity VALUES ($1,$2,$3)', ['unchanged-book-id', 17, payload]);
  await sourceClient.query(`ALTER TABLE public.backup_identity OWNER TO "${ownerRole}"; GRANT SELECT ON public.backup_identity TO "${readerRole}"; ALTER TABLE public.backup_identity ENABLE ROW LEVEL SECURITY; CREATE POLICY backup_reader ON public.backup_identity FOR SELECT TO "${readerRole}" USING (true)`);
  await sourceClient.query(`CREATE SCHEMA pgcustom_restore AUTHORIZATION "${ownerRole}";
    CREATE TABLE pgcustom_restore.preserved_data (id text PRIMARY KEY,document jsonb NOT NULL);
    INSERT INTO pgcustom_restore.preserved_data VALUES ('nonreserved-pg-prefix','{"preserve":"namespace-data"}');
    ALTER TABLE pgcustom_restore.preserved_data OWNER TO "${ownerRole}";
    GRANT USAGE ON SCHEMA pgcustom_restore TO "${readerRole}";
    GRANT USAGE ON SCHEMA pgcustom_restore TO "${restoreRole}" WITH GRANT OPTION;
    GRANT SELECT ON pgcustom_restore.preserved_data TO "${readerRole}"`);
  // Reproduce initial privileges recorded by extension scripts for an existing
  // schema: pg_dump omits them, but CREATE SCHEMA cannot recreate those grants.
  await sourceClient.query("INSERT INTO pg_init_privs(objoid,classoid,objsubid,privtype,initprivs) SELECT oid,'pg_namespace'::regclass,0,'e',nspacl FROM pg_namespace WHERE nspname='pgcustom_restore'");
  await sourceClient.query(`CREATE EXTENSION pg_stat_statements; ALTER VIEW public.pg_stat_statements_info OWNER TO "${ownerRole}"`);
  await sourceClient.query(`ALTER ROLE "${ownerRole}" SUPERUSER;
    CREATE FUNCTION public.fixture_event_handler() RETURNS event_trigger LANGUAGE plpgsql AS $$ BEGIN NULL; END $$;
    CREATE EVENT TRIGGER fixture_ensure_rls ON ddl_command_end WHEN TAG IN ('CREATE TABLE') EXECUTE FUNCTION public.fixture_event_handler();
    ALTER EVENT TRIGGER fixture_ensure_rls OWNER TO "${ownerRole}";
    ALTER ROLE "${ownerRole}" NOSUPERUSER`);
  const env = configuration({ DATABASE_URL: sourceUrl.toString(), RESTORE_TEST_DATABASE_URL: restoreUrl.toString(), DATABASE_BACKUP_DIRECTORY: directory });
  const prerequisites = validateApplyPrerequisites(env);
  const proof = await backupAndRestore({ env, target: { projectRef }, sourceClient, sourceVersion: version, prerequisites, spawnTool, poolFactory });
  const proofDirectory = await open(directory, 'r');
  try { assert.equal((await validateRestoreProof(proofDirectory, proof.backupId, env.RELEASE_SHA)).backupId, proof.backupId, 'the runtime consumer accepts the real backup producer identity, encrypted dump and extension sidecar'); }
  finally { await proofDirectory.close(); }
  assert.equal(proof.restoreVerified, true); assert.equal(proof.sourceProof.tables, 2, 'a nonreserved pg-prefixed namespace participates in the complete data proof');
  assert.deepEqual(proof.sourceProof, proof.restoredProof);
  assert.deepEqual(proof.sourceSecurity, proof.restoredSecurity);
  const restored = (await restoredPool.query('SELECT id,revision,document FROM public.backup_identity')).rows[0];
  assert.equal(restored.id, 'unchanged-book-id'); assert.equal(Number(restored.revision), 17); assert.deepEqual(restored.document, payload);
  assert.equal((await restoredPool.query("SELECT pg_get_userbyid(relowner) AS owner FROM pg_class WHERE oid='public.backup_identity'::regclass")).rows[0].owner, ownerRole);
  const grants = (await restoredPool.query("SELECT has_table_privilege($1,'public.backup_identity','SELECT') AS read,has_table_privilege($1,'public.backup_identity','UPDATE') AS write", [readerRole])).rows[0];
  assert.deepEqual(grants, { read: true, write: false });
  assert.deepEqual((await restoredPool.query('SELECT id,document FROM pgcustom_restore.preserved_data')).rows, [{ id: 'nonreserved-pg-prefix', document: { preserve: 'namespace-data' } }]);
  assert.deepEqual((await restoredPool.query("SELECT pg_get_userbyid(nspowner) AS owner FROM pg_namespace WHERE nspname='pgcustom_restore'")).rows[0], { owner: ownerRole });
  assert.deepEqual((await restoredPool.query("SELECT has_schema_privilege($1,'pgcustom_restore','USAGE') AS usage,has_table_privilege($1,'pgcustom_restore.preserved_data','SELECT') AS read,has_table_privilege($1,'pgcustom_restore.preserved_data','UPDATE') AS write", [readerRole])).rows[0], { usage: true, read: true, write: false });
  assert.ok(restoredCommands.some(sql => sql === `SET LOCAL ROLE "${ownerRole}"`));
  assert.ok(restoredCommands.some(sql => sql === `GRANT USAGE ON SCHEMA "pgcustom_restore" TO "${restoreRole}" WITH GRANT OPTION`), 'initial schema privileges omitted by the archive are restored with their original grantor and grant option');
  assert.equal((await restoredPool.query("SELECT a.is_grantable FROM pg_namespace n CROSS JOIN LATERAL aclexplode(n.nspacl) a WHERE n.nspname='pgcustom_restore' AND a.grantee=$1::regrole AND a.grantor=$2::regrole AND a.privilege_type='USAGE'", [restoreRole, ownerRole])).rows[0].is_grantable, true);
  if (scratchAdmin !== admin) assert.deepEqual((await restoredPool.query('SELECT rolcanlogin AS login,rolsuper AS superuser,rolcreaterole AS createrole,rolcreatedb AS createdb FROM pg_roles WHERE rolname=$1', [readerRole])).rows[0], { login: false, superuser: false, createrole: false, createdb: false }, 'pgbouncer-style ACL grantees are restored as unprivileged NOLOGIN scaffolding');
  const extensionOwners = (await restoredPool.query("SELECT c.relname AS name,pg_get_userbyid(c.relowner) AS owner FROM pg_class c WHERE c.oid IN ('public.pg_stat_statements'::regclass,'public.pg_stat_statements_info'::regclass) ORDER BY name")).rows;
  assert.deepEqual(extensionOwners, [{ name: 'pg_stat_statements', owner: decodeURIComponent(adminUrl.username) }, { name: 'pg_stat_statements_info', owner: ownerRole }], 'individual source extension owners survive a full restore by a different superuser');
  const files = await readdir(directory); assert.equal(files.length, 3);
  const encrypted = await readFile(join(directory, files.find(file => file.endsWith('.dump.aesgcm'))));
  assert.equal(sha(encrypted), proof.encryptedSha256); assert.equal(encrypted.includes(Buffer.from('private-fixture')), false);
  assert.equal(proof.extensionMetadata.relations, 2);
  const sidecarPath = join(directory, proof.extensionMetadata.filename), encryptedMetadata = await readFile(sidecarPath);
  assert.equal(sha(encryptedMetadata), proof.extensionMetadata.encryptedSha256); assert.equal(encryptedMetadata.includes(Buffer.from(ownerRole)), false);
  assert.equal((await stat(sidecarPath)).mode & 0o777, 0o600);
  const expectedMetadata = { ...proof.extensionMetadata, projectRef, releaseSha: env.RELEASE_SHA, backupId: proof.backupId };
  const metadata = await readExtensionMetadata(sidecarPath, env.BACKUP_ENCRYPTION_KEY, expectedMetadata);
  assert.equal(proof.extensionMetadata.eventTriggers, 1);
  assert.deepEqual((await restoredPool.query("SELECT pg_get_userbyid(evtowner) AS owner FROM pg_event_trigger WHERE evtname='fixture_ensure_rls'")).rows[0], { owner: ownerRole });
  assert.deepEqual((await restoredPool.query('SELECT rolcanlogin AS login,rolsuper AS superuser FROM pg_roles WHERE rolname=$1', [ownerRole])).rows[0], { login: false, superuser: false }, 'event-trigger ownership is restored without retaining scratch SUPERUSER');
  assert.ok(metadata.extensions.some(row => row.name === 'pg_stat_statements' && row.owner === decodeURIComponent(adminUrl.username)));
  const extensionClient = await restoredPool.connect();
  try { await assert.rejects(restoreExtensionOwners(extensionClient, { ...metadata, extensions: metadata.extensions.map(row => row.name === 'pg_stat_statements' ? { ...row, version: 'wrong-version' } : row) }), error => error.code === 'extension_restore_versions'); }
  finally { extensionClient.release(); }
  await assert.rejects(restoreExtensionOwners(sourceClient, metadata), error => error.code === 'extension_restore_target');
  const tampered = Buffer.from(encryptedMetadata); tampered[tampered.length - 1] ^= 1; await writeFile(sidecarPath, tampered);
  await assert.rejects(readExtensionMetadata(sidecarPath, env.BACKUP_ENCRYPTION_KEY, expectedMetadata), error => error.code === 'extension_metadata_hash');
  await assert.rejects(readExtensionMetadata(sidecarPath, env.BACKUP_ENCRYPTION_KEY, { ...expectedMetadata, encryptedSha256: sha(tampered) }), error => error.code === 'extension_metadata_invalid');
  await writeFile(sidecarPath, encryptedMetadata);
  await assert.rejects(backupAndRestore({ env, target: { projectRef }, sourceClient, sourceVersion: version, prerequisites, spawnTool, poolFactory }), error => error.code === 'restore_database_not_empty');
  assert.equal((await readdir(directory)).length, 3, 'a nonempty restore database blocks before writing a new backup');
  const corruptUrl = new URL(restoreUrl); corruptUrl.pathname = `/${corruptRestoreName}`;
  const corruptEnv = { ...env, RESTORE_TEST_DATABASE_URL: corruptUrl.toString() };
  const corruptPoolFactory = connectionString => {
    const pool = fixturePool({ connectionString }, failures); restorePools.push(pool);
    return { end: () => pool.end(), async connect() {
      const client = await pool.connect();
      return { release: () => client.release(), async query(sql, values) {
        if (sql === 'BEGIN READ ONLY') await client.query(`GRANT UPDATE ON pgcustom_restore.preserved_data TO "${readerRole}"`);
        return client.query(sql, values);
      } };
    } };
  };
  await assert.rejects(backupAndRestore({ env: corruptEnv, target: { projectRef }, sourceClient, sourceVersion: version, prerequisites: validateApplyPrerequisites(corruptEnv), spawnTool, poolFactory: corruptPoolFactory }), error => error.code === 'restore_security_mismatch');
  assert.equal((await readdir(directory)).filter(name => name.endsWith('.proof.json')).length, 1, 'an unrelated ACL mismatch never receives a restore proof');
  if (scratchAdmin !== admin) {
    const failedUrl = new URL(restoreUrl); failedUrl.pathname = `/${failedRestoreName}`;
    const failedEnv = { ...env, RESTORE_TEST_DATABASE_URL: failedUrl.toString() }; let attemptedRestore = false;
    const forceFailure = (executable, args, options) => {
      if (executable === 'pg_restore' && args.some(argument => argument.startsWith('--dbname='))) {
        attemptedRestore = true;
        return spawnTool(executable, [...args, '--role=deliberately_missing_fixture_role'], options);
      }
      return spawnTool(executable, args, options);
    };
    await assert.rejects(backupAndRestore({ env: failedEnv, target: { projectRef }, sourceClient, sourceVersion: version, prerequisites: validateApplyPrerequisites(failedEnv), spawnTool: forceFailure, poolFactory }));
    assert.equal(attemptedRestore, true, 'the failure happens after the event-owner scaffold is elevated');
    assert.deepEqual((await scratchAdmin.query('SELECT rolcanlogin AS login,rolsuper AS superuser FROM pg_roles WHERE rolname=$1', [ownerRole])).rows[0], { login: false, superuser: false }, 'failed pg_restore still removes temporary SUPERUSER');
    assert.equal((await readdir(directory)).filter(name => name.endsWith('.proof.json')).length, 1);
  }
});
