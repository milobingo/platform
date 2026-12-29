import {cp, readdir, access, rm, realpath, mkdir, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {resolve, relative, isAbsolute, sep} from 'node:path';
import {build, stop} from 'esbuild';
import {cleanupStagingBuild} from './deploy/cleanup-staging-build.mjs';
import {loadManifest} from './deploy/database.mjs';

// Next's standalone server omits public/static assets by design. Include them
// in each native release so Caddy only needs to proxy the loopback Node port.
const root = await realpath(resolve('.next/standalone'));
await access(`${root}/server.js`);
await rm(`${root}/.data`, {recursive: true, force: true});
for (const entry of await readdir(root)) {
  if (/^\.env(?:\.|$)/.test(entry)) throw new Error('Een omgevingsbestand is in de build beland. Verwijder het vóór de releasebuild.');
}
for (const [source, target] of [
  ['public', `${root}/public`],
  ['.next/static', `${root}/.next/static`],
  // SQLite is supported for local production checks; staging uses PostgreSQL.
  ['drizzle', `${root}/drizzle`],
]) {
  await rm(target, {recursive: true, force: true});
  await cp(source, target, {recursive: true, errorOnExist: true, force: false});
}
const requireFromRelease = createRequire(`${root}/server.js`);
for (const dependency of ['pg', 'ws']) {
  const canonicalPath = await realpath(requireFromRelease.resolve(dependency));
  const location = relative(root, canonicalPath);
  if (location === '..' || location.startsWith(`..${sep}`) || isAbsolute(location)) throw new Error(`Standalone-dependency ${dependency} ontbreekt in het releaseartefact.`);
}
// Run the release's own read-only backend checks as the unprivileged app user,
// before activation. Runtime credentials never enter this build environment.
await mkdir(`${root}/.milo`, {recursive:true});
await build({entryPoints:['scripts/deploy/runtime-audit.mjs'],outfile:`${root}/.milo/runtime-audit.mjs`,bundle:true,platform:'node',format:'esm',target:'node24',packages:'external',logLevel:'warning'});
// The reminder worker runs outside Next's bundled chunks. Include its SDK
// dependencies while retaining the two separately packaged native transports.
await build({entryPoints:['scripts/run-family-book-reminders.mjs'],outfile:`${root}/.milo/family-book-reminders.mjs`,bundle:true,platform:'node',format:'esm',target:'node24',external:['pg','ws'],logLevel:'warning'});
// Load the worker with no runtime credentials or arguments. Its known CLI
// refusal proves imports are self-contained without opening storage or mail.
const workerSmoke=spawnSync(process.execPath,[`${root}/.milo/family-book-reminders.mjs`],{cwd:root,env:{NODE_ENV:'production'},encoding:'utf8',timeout:10000,maxBuffer:64000});
if(workerSmoke.error||workerSmoke.signal||workerSmoke.status!==1||workerSmoke.stdout||!/^Error: Use the protected production runtime and explicit --production\.$/m.test(workerSmoke.stderr||''))throw new Error('De verpakte herinneringsworker kan niet zelfstandig worden geladen.');
await writeFile(`${root}/.milo/schema-tables.json`,JSON.stringify([...(await loadManifest()).tables.keys()].sort())+'\n');
// The protected VPS build is ephemeral: its compiler cache is never reused.
// Release it after packaging so the sealer can keep its 4 GiB free-space floor.
// The independent standalone runtime cache and local developer cache stay intact.
if (process.env.CI === 'true') {
  const compilerCache = resolve('.next/cache/webpack');
  try {
    for (const path of [resolve('.next'), resolve('.next/cache'), compilerCache]) {
      if (await realpath(path) !== path) throw new Error('De tijdelijke compilercache staat buiten de bouwmap.');
    }
    await rm(compilerCache, {recursive:true, force:true});
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
// Stop the completed bundler before disposing this isolated staging install.
await stop();
const cleanup = await cleanupStagingBuild();
if (cleanup.status !== 'skipped') console.log(JSON.stringify({stagingBuildCleanup:cleanup}));
console.log('Native standalone-release compleet: server, pg/ws, public, static, SQLite-migraties en read-only runtimecontrole.');
