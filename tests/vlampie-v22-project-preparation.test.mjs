import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { applyWindowsSign, windowsSignHashes } from '../scripts/vlampie-v5/windows-sign.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const scriptPath = 'scripts/vlampie-v5/prepare-unreal-project.mjs';
const overlayPath = 'unreal/DuindorpV22';
const existingWindowsConfig = '[/Script/Engine.Engine]\nbUseFixedFrameRate=False\n';
const baselineSource = 'original native code';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'vlampie-v22-preparation-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  const data = {
    'engine/Engine/Build/Build.version': JSON.stringify({
      MajorVersion: 5, MinorVersion: 9, PatchVersion: 0, Changelist: 60738873, BranchName: '++UE5+Release-5.9',
    }),
    'source/DuindorpLive.uproject': JSON.stringify({ Modules: [{ Name: 'DuindorpLive' }] }),
    'source/Config/DefaultEngine.ini': '[/Script/Engine.RendererSettings]\nr.Shadow.Virtual.Enable=1\n',
    'source/Config/Windows/WindowsEngine.ini': existingWindowsConfig,
    'source/Config/DefaultGame.ini': 'original cook settings\n',
    'source/Content/V22/strand.dlv': 'beach',
    'source/Content/V14/Sign.dlb': 'sign',
    'source/Content/V14/Studio.txt': 'studio',
    'source/Content/DuindorpLive/L_StudioV4.umap': 'map',
    'source/Content/DuindorpLive/V22Presenter/M_V22_Audience.uasset': 'audience',
    'source/Source/DuindorpLive/V22Speler.inl': baselineSource,
    'source/Plugins/V22Fixture/V22Fixture.uplugin': 'original plugin descriptor',
    'source/Build/Windows/Application.ico': 'original build resource',
    'source/Shaders/Original.ush': 'original shader',
    'source/Saved/V22/private-test.json': 'transient data',
    [`${overlayPath}/Source/DuindorpLive/V22Speler.inl`]: 'platform overlay',
    [`${overlayPath}/Original-Source-SHA256.json`]: JSON.stringify({
      files: [{ path: 'DuindorpLive/V22Speler.inl', sha256: createHash('sha256').update(baselineSource).digest('hex') }],
    }),
  };
  await Promise.all(Object.entries(data).map(async ([name, contents]) => {
    const path = resolve(root, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, contents);
  }));
  const script = resolve(root, scriptPath);
  await mkdir(dirname(script), { recursive: true });
  await cp(resolve(repo, scriptPath), script);
  await cp(resolve(repo, dirname(scriptPath), 'windows-sign.mjs'), resolve(dirname(script), 'windows-sign.mjs'));
  await cp(resolve(repo, overlayPath, 'Config'), resolve(root, overlayPath, 'Config'), { recursive: true });
  const { prepareUnrealProject } = await import(pathToFileURL(script).href);
  const source = resolve(root, 'source');
  const engine = resolve(root, 'engine');
  return { root, source, engine, prepareUnrealProject };
}

test('prepares Win64 separately, preserving original project files, plugin sources and rendering settings', async (t) => {
  const { root, source, engine, prepareUnrealProject } = await fixture(t);
  const target = resolve(root, 'win64');
  const receipt = await prepareUnrealProject({ source, target, engine, platform: 'Win64' });

  assert.equal(receipt.compiled, false);
  assert.equal(receipt.runtimeTested, false);
  assert.equal(receipt.windowsSign, undefined);
  assert.equal(await readFile(resolve(target, 'Content/V14/Sign.dlb'), 'utf8'), 'sign');
  await assert.rejects(readFile(resolve(target, 'Config/Windows/Oudejaarsbord.delta')), { code: 'ENOENT' });
  assert.notEqual(receipt.originalSource[0].sha256, receipt.integratedSource[0].sha256);
  assert.equal(await readFile(resolve(target, 'Source/DuindorpLive/V22Speler.inl'), 'utf8'), 'platform overlay');
  assert.equal(await readFile(resolve(source, 'Source/DuindorpLive/V22Speler.inl'), 'utf8'), baselineSource);
  for (const name of [
    'DuindorpLive.uproject', 'Config/DefaultEngine.ini', 'Config/DefaultGame.ini',
    'Content/DuindorpLive/L_StudioV4.umap', 'Plugins/V22Fixture/V22Fixture.uplugin',
    'Build/Windows/Application.ico', 'Shaders/Original.ush',
  ]) {
    assert.deepEqual(await readFile(resolve(target, name)), await readFile(resolve(source, name)));
  }
  assert.equal(await readFile(resolve(source, 'Config/Windows/WindowsEngine.ini'), 'utf8'), existingWindowsConfig);
  const windowsConfig = await readFile(resolve(target, 'Config/Windows/WindowsEngine.ini'), 'utf8');
  assert.ok(windowsConfig.startsWith(existingWindowsConfig));
  assert.match(windowsConfig, /DefaultGraphicsRHI=DefaultGraphicsRHI_DX12/);
  assert.match(windowsConfig, /\+D3D12TargetedShaderFormats=PCD3D_SM6/);
  assert.match(windowsConfig, /\[SystemSettings\]\s+r\.DefaultBackBufferPixelFormat=0\s+t\.MaxFPS=30/);
  const cook = await readFile(resolve(target, 'Config/Windows/WindowsGame.ini'), 'utf8');
  assert.match(cook, /DirectoriesToAlwaysCook=\(Path="\/Engine\/BasicShapes"\)/);
  await assert.rejects(readFile(resolve(target, 'Saved/V22/private-test.json')), { code: 'ENOENT' });
  await assert.rejects(prepareUnrealProject({ source, target, engine, platform: 'Win64' }), /already exists/);
});

const digest = value => createHash('sha256').update(value).digest();
test('the Windows sign delta has both pinned endpoints and the native titles agree', async () => {
  const delta = await readFile(resolve(repo, overlayPath, 'Config/Windows/Oudejaarsbord.delta'));
  assert.equal(digest(delta).toString('hex'), windowsSignHashes.deltaSha256);
  assert.equal(delta.toString('hex', 4, 36), windowsSignHashes.originalSha256);
  assert.equal(delta.toString('hex', 36, 68), windowsSignHashes.correctedSha256);
  const custom = await readFile(resolve(repo, overlayPath, 'Source/DuindorpLive/VlampieCustomization.h'), 'utf8');
  assert.match(custom, /VLAMPIE’S OUDEJAARSBINGO/);
  for (const [file, count] of [['V13Regie.cpp', 2], ['VlampiePlatformV5.inl', 1]]) {
    const text = await readFile(resolve(repo, overlayPath, 'Source/DuindorpLive', file), 'utf8');
    assert.equal(text.match(/VlampieCustom::Title\(\)/g)?.length, count);
    assert.doesNotMatch(text, /OUDEJAANSBINGO/i);
  }
});

function operation(offset, length, literal = '') {
  const op = Buffer.alloc(8);
  op.writeUInt32LE(offset);
  op.writeUInt32LE(length, 4);
  return Buffer.concat([op, Buffer.from(literal)]);
}

test('VLB1 applies only to the exact original, verifies the output and records both hashes', async t => {
  const { root } = await fixture(t);
  const target = resolve(root, 'sign-copy');
  const overlay = resolve(root, overlayPath);
  const file = resolve(target, 'Content/V14/Sign.dlb');
  const deltaPath = resolve(overlay, 'Config/Windows/Oudejaarsbord.delta');
  await mkdir(dirname(file), { recursive: true });
  const original = Buffer.from('DLB2\x14\0\0\0before-N-after');
  const corrected = Buffer.from('DLB2\x14\0\0\0before-RR-after');
  const prefix = Buffer.concat([Buffer.from('VLB1'), digest(original), digest(corrected)]);
  const ops = Buffer.concat([operation(0, 15), operation(0xffffffff, 2, 'RR'), operation(16, 6)]);
  const delta = Buffer.concat([prefix, ops]);
  const expected = {
    originalSha256: digest(original).toString('hex'),
    correctedSha256: digest(corrected).toString('hex'),
    deltaSha256: digest(delta).toString('hex'),
  };
  const apply = (changes = {}) => applyWindowsSign(target, overlay, { ...expected, ...changes });

  await writeFile(file, original);
  await writeFile(deltaPath, delta);
  assert.equal(await applyWindowsSign(target, overlay), undefined);
  await assert.rejects(apply({ deltaSha256: digest('different').toString('hex') }), /delta hash mismatch/);
  await assert.rejects(apply({ correctedSha256: digest('different').toString('hex') }), /Corrected V22 sign hash/);
  assert.deepEqual(await readFile(file), original);

  const badInput = Buffer.from(delta);
  badInput[4] ^= 1;
  const badOutput = Buffer.from(delta);
  badOutput[36] ^= 1;
  const badMesh = Buffer.from('incorrect mesh header');
  for (const [invalid, error] of [
    [badInput, /original sign hash/],
    [badOutput, /Corrected V22 sign hash/],
    [Buffer.alloc(76), /Invalid VLB1 header/],
    [delta.subarray(0, 68), /Invalid VLB1 header/],
    [delta.subarray(0, -1), /Truncated VLB1 operation/],
    [Buffer.concat([prefix, operation(0, 0)]), /output length/],
    [Buffer.concat([prefix, operation(0, 0xffffffff)]), /output length/],
    [Buffer.concat([prefix, operation(0xffffffff, 2, 'R')]), /Truncated VLB1 literal/],
    [Buffer.concat([prefix, operation(original.length, 1)]), /outside the source/],
    [Buffer.concat([prefix.subarray(0, 36), digest(badMesh), operation(0xffffffff, badMesh.length, badMesh)]),
      /mesh header mismatch/],
  ]) {
    await writeFile(deltaPath, invalid);
    await assert.rejects(apply({ deltaSha256: digest(invalid).toString('hex') }), error);
    assert.deepEqual(await readFile(file), original);
  }
  await writeFile(deltaPath, delta);
  assert.deepEqual(await apply(), { path: 'Content/V14/Sign.dlb', ...expected });
  assert.deepEqual(await readFile(file), corrected);
  assert.equal(await apply(), undefined);
});

test('preserves ordinary preparation and refuses an incomplete Windows cook', async (t) => {
  const { root, source, engine, prepareUnrealProject } = await fixture(t);
  await rm(resolve(source, 'Content/DuindorpLive/L_StudioV4.umap'));
  const target = resolve(root, 'win64');
  await assert.rejects(prepareUnrealProject({ source, target, engine, platform: 'Win64' }), /L_StudioV4\.umap/);
  await assert.rejects(realpath(target), { code: 'ENOENT' });

  const linux = resolve(root, 'original-flow');
  await prepareUnrealProject({ source, target: linux, engine });
  assert.equal(await readFile(resolve(linux, 'Config/Windows/WindowsEngine.ini'), 'utf8'), existingWindowsConfig);
  await assert.rejects(readFile(resolve(linux, 'Config/Windows/WindowsGame.ini')), { code: 'ENOENT' });
});

test('detects an output alias into the original and refuses to copy linked plugin files', async (t) => {
  const { root, source, engine, prepareUnrealProject } = await fixture(t);
  const alias = resolve(root, 'alias');
  await symlink(source, alias, 'junction');
  await assert.rejects(prepareUnrealProject({ source, target: resolve(alias, 'nested'), engine }), /outside the original/);
  assert.equal(await realpath(alias), await realpath(source));

  const linkedPlugin = resolve(source, 'Plugins/Linked');
  await symlink(resolve(source, 'Plugins/V22Fixture'), linkedPlugin, 'junction');
  await assert.rejects(prepareUnrealProject({ source, target: resolve(root, 'win64'), engine, platform: 'Win64' }),
    /without symlinks or special files/);
});
