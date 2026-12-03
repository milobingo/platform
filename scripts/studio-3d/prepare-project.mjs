#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { cp, lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const overlayRoot = fileURLToPath(new URL('../../unreal/GrandStudioV2/', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export async function assertRegularPath(root, path) {
  const rel = relative(root, path);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw Error('Package path escapes the project.');
  let cursor = root;
  if (!(await lstat(root)).isDirectory() || (await lstat(root)).isSymbolicLink()) throw Error('Use a regular project directory.');
  for (const part of rel.split(sep)) { cursor = join(cursor, part); if ((await lstat(cursor)).isSymbolicLink()) throw Error('Symlinks and junctions are not allowed in the source package.'); }
  if (!(await lstat(path)).isFile()) throw Error('Package entry is not a regular file.');
}
export async function verifyManifest(root, manifest) {
  if (!manifest || manifest.schema !== 'milo-grand-studio-full-v20-sha256-v1' || manifest.version !== '2.0' || manifest.part_count !== 4 || !Array.isArray(manifest.files) || manifest.files.length !== manifest.file_count) throw Error('The original four-part V2.0 package manifest is invalid.');
  const seen = new Set(); let bytes = 0;
  for (const entry of manifest.files) {
    if (typeof entry.path !== 'string' || !entry.path || entry.path.includes('\\') || entry.path.includes(':') || entry.path.startsWith('/') || entry.path.split('/').some(part => !part || part === '.' || part === '..') || !/^[a-f0-9]{64}$/.test(entry.sha256) || !Number.isSafeInteger(entry.size_bytes) || entry.size_bytes < 0 || ![1, 2, 3, 4].includes(entry.part) || seen.has(entry.path.toLowerCase())) throw Error('Unsafe or duplicate package entry.');
    seen.add(entry.path.toLowerCase()); const path = resolve(root, entry.path); await assertRegularPath(root, path);
    const data = await readFile(path); if (data.length !== entry.size_bytes || sha(data) !== entry.sha256) throw Error('Original package checksum mismatch: ' + entry.path);
    bytes += data.length;
  }
  if (bytes !== manifest.combined_size_bytes) throw Error('The original package byte count is invalid.');
  return { files: manifest.files.length, bytes };
}
export async function verifyOriginal(root) {
  const expected = await readFile(join(overlayRoot, 'Original-Package-SHA256.json'));
  const actual = await readFile(join(root, 'Full-Package-SHA256.json'));
  if (!actual.equals(expected)) throw Error('Use the exact original V2.0 manifest; it must not be rewritten for the overlay.');
  const checked = await verifyManifest(root, JSON.parse(expected));
  const project = JSON.parse(await readFile(join(root, 'MiloCinematicStudio.uproject'), 'utf8'));
  if (project.EngineAssociation !== '5.8') throw Error('The original project must target Unreal Engine 5.8.');
  const files = await readdir(join(root, 'Source/MiloCinematicStudio'));
  if (files.some(name => /MiloWebRegieSubsystem/i.test(name))) throw Error('Use a clean V2.0 installation. The standalone V1 control bridge must not run beside the platform bridge.');
  return checked;
}
export async function verifyOverlay(target = overlayRoot) {
  const manifest = JSON.parse(await readFile(join(overlayRoot, 'Platform-Overlay-SHA256.json'), 'utf8'));
  for (const entry of manifest.files) {
    const path = join(target, entry.path); await assertRegularPath(target, path);
    if (sha(await readFile(path)) !== entry.sha256) throw Error('Platform source overlay checksum mismatch: ' + entry.path);
  }
  return manifest;
}
export async function prepareProject(source, target) {
  source = resolve(source); target = resolve(target);
  if (target === source || target.startsWith(source + sep) || source.startsWith(target + sep)) throw Error('The integrated project must be a separate fresh directory.');
  const original = await verifyOriginal(source); const overlay = await verifyOverlay();
  try { await lstat(target); throw Error('The target already exists; choose a fresh integrated project directory.'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  await cp(source, target, { recursive: true, dereference: false, errorOnExist: true, force: false, filter: path => !/^(?:Binaries|Intermediate|DerivedDataCache|\.git)(?:\/|$)/.test(relative(source, path).split(sep).join('/')) });
  // Preserve the original manifest byte-for-byte; the separate receipt identifies changed source files.
  for (const entry of overlay.files) { const destination = join(target, entry.path); await mkdir(dirname(destination), { recursive: true }); await cp(join(overlayRoot, entry.path), destination, { force: true }); }
  const receipt = { schema: 'milo-platform-source-overlay-v1', originalManifestSha256: sha(await readFile(join(target, 'Full-Package-SHA256.json'))), overlayManifestSha256: sha(await readFile(join(overlayRoot, 'Platform-Overlay-SHA256.json'))), original, engineRequired: '5.8', compiled: false, runtimeTested: false };
  await writeFile(join(target, 'Platform-Source-Receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
  await cp(join(overlayRoot, 'Platform-Overlay-SHA256.json'), join(target, 'Platform-Overlay-SHA256.json'));
  await verifyOverlay(target);
  return receipt;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2), values = Object.fromEntries(args.reduce((pairs, arg, index) => arg.startsWith('--') && args[index + 1] && !args[index + 1].startsWith('--') ? [...pairs, [arg, args[index + 1]]] : pairs, []));
    let result;
    if (values['--verify-source']) result = await verifyOriginal(resolve(values['--verify-source']));
    else if (values['--verify-target']) result = { files: (await verifyOverlay(resolve(values['--verify-target']))).files.length, compiled: false };
    else if (values['--source'] && values['--target']) result = await prepareProject(values['--source'], values['--target']);
    else throw Error('Usage: prepare-project.mjs --source ORIGINAL --target NEW | --verify-source ORIGINAL | --verify-target INTEGRATED');
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1; }
}
