#!/usr/bin/env node
/** Prepare a fresh full V22 project without patching the original in place. */
import { createHash } from 'node:crypto';
import { cp, lstat, mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { applyWindowsSign } from './windows-sign.mjs';

const overlay = resolve(dirname(fileURLToPath(import.meta.url)), '../../unreal/DuindorpV22');
const projectFiles = ['DuindorpLive.uproject', 'Config', 'Content', 'Source'];
const optionalProjectFiles = ['Build', 'Plugins', 'Shaders'];
const requiredFiles = [
  'Source/DuindorpLive/V22Speler.inl',
  'Content/V22/strand.dlv',
  'Content/V14/Sign.dlb',
  'Config/DefaultEngine.ini',
];
const windowsRequiredFiles = [
  'Content/V14/Studio.txt',
  'Content/DuindorpLive/L_StudioV4.umap',
  'Content/DuindorpLive/V22Presenter/M_V22_Audience.uasset',
];

function isWithin(directory, path) {
  const child = relative(directory, path);
  return child === '' || (child !== '..' && !child.startsWith('..' + sep) && !isAbsolute(child));
}

async function fileInfo(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

async function files(dir) {
  const result = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) result.push(...await files(path));
    else if (entry.isFile()) result.push(path);
    else throw Error('Use an unmodified complete V22 project without symlinks or special files.');
  }
  return result;
}

async function sha256(path) {
  return createHash('sha256').update(await readFile(path)).digest('hex');
}

async function sourceReceipt(root) {
  return Promise.all((await files(resolve(root, 'Source'))).sort().map(async (path) => ({
    path: relative(root, path).replaceAll('\\', '/'),
    sha256: await sha256(path),
  })));
}

async function mergeWindowsConfig(target) {
  for (const name of ['WindowsEngine.ini', 'WindowsGame.ini']) {
    const path = resolve(target, 'Config/Windows', name);
    const addition = await readFile(resolve(overlay, 'Config/Windows', name), 'utf8');
    const original = (await fileInfo(path)) ? await readFile(path, 'utf8') : '';
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, original ? original.trimEnd() + '\n\n' + addition : addition);
  }
}

export async function prepareUnrealProject({ source, target, engine, platform }) {
  if (platform !== undefined && platform !== 'Win64') throw Error('Unsupported project preparation platform.');
  source = await realpath(source);
  target = resolve(target);
  engine = resolve(engine);
  if (await fileInfo(target)) throw Error('The target already exists; choose a fresh directory.');
  const targetParent = await realpath(dirname(target));
  target = resolve(targetParent, relative(dirname(target), target));
  if (isWithin(source, target) || isWithin(target, source)) {
    throw Error('Choose a new target outside the original project.');
  }

  const build = JSON.parse(await readFile(resolve(engine, 'Engine/Build/Build.version'), 'utf8'));
  if (build.MajorVersion !== 5 || build.MinorVersion !== 9 || build.PatchVersion !== 0 ||
      build.Changelist !== 60738873 || build.BranchName !== '++UE5+Release-5.9') {
    throw Error('This V22 source requires the verified Unreal 5.9 Preview 2 build CL60738873, not the Milo UE5.8 installation.');
  }
  const project = JSON.parse(await readFile(resolve(source, 'DuindorpLive.uproject'), 'utf8'));
  if (!project.Modules?.some((module) => module.Name === 'DuindorpLive')) {
    throw Error('The complete DuindorpLive project is required.');
  }
  const requestedFiles = platform === 'Win64' ? [...requiredFiles, ...windowsRequiredFiles] : requiredFiles;
  for (const name of requestedFiles) {
    const entry = await fileInfo(resolve(source, name));
    if (!entry?.isFile() || entry.size < 1) throw Error('Full V22 source/content is incomplete: ' + name);
  }

  const copiedRoots = [...projectFiles];
  for (const name of optionalProjectFiles) {
    if (await fileInfo(resolve(source, name))) copiedRoots.push(name);
  }
  for (const name of copiedRoots) {
    const path = resolve(source, name);
    const entry = await lstat(path);
    if (entry.isDirectory()) await files(path);
    else if (!entry.isFile()) throw Error('Use an unmodified complete V22 project without symlinks or special files.');
  }

  const expected = JSON.parse(await readFile(resolve(overlay, 'Original-Source-SHA256.json'), 'utf8'));
  for (const entry of expected.files) {
    const path = resolve(source, 'Source', entry.path);
    if (!(await fileInfo(path))?.isFile() || await sha256(path) !== entry.sha256) {
      throw Error('The full V22 source differs from the supplied reference: ' + entry.path +
        '. Rebase the overlay explicitly before building.');
    }
  }

  const originalSource = await sourceReceipt(source);
  await mkdir(target);
  for (const name of copiedRoots) {
    await cp(resolve(source, name), resolve(target, name), {
      recursive: true,
      dereference: false,
      errorOnExist: true,
      force: false,
    });
  }
  await cp(resolve(overlay, 'Source'), resolve(target, 'Source'), { recursive: true, force: true });
  let windowsSign;
  if (platform === 'Win64') {
    await mergeWindowsConfig(target);
    windowsSign = await applyWindowsSign(target, overlay);
  }
  const receipt = {
    version: 1, profile: 'duindorp-v22', engineBuild: build, source, target,
    createdAt: new Date().toISOString(), originalSource,
    ...(windowsSign && { windowsSign }),
    integratedSource: await sourceReceipt(target), compiled: false, runtimeTested: false,
  };
  await writeFile(resolve(target, 'Platform-V5-Source-Receipt.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [source, target, engine, platform, ...extra] = process.argv.slice(2);
    if (!engine || extra.length) {
      throw Error('Usage: node scripts/vlampie-v5/prepare-unreal-project.mjs FULL_V22_PROJECT NEW_TARGET UE_5.9_PREVIEW_2 [Win64]');
    }
    const receipt = await prepareUnrealProject({ source, target, engine, platform });
    process.stdout.write(JSON.stringify({
      profile: receipt.profile, files: receipt.integratedSource.length, compiled: false, runtimeTested: false,
    }) + '\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
