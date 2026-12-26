const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {setTimeout: delay} = require('node:timers/promises');
const {STAGING, validOrigin, projectWindow, readGrant, nativeLaunchArguments, LocalProcess} = require('./control.cjs');

const grant = {
  gameId: '11111111-1111-4111-8111-111111111111',
  engineId: '22222222-2222-4222-8222-222222222222',
  generation: 3,
  environment: STAGING,
  token: 'fixture-grant-not-a-credential',
};

test('desktop authorization stays on the staging origin', () => {
  assert.equal(validOrigin(`${STAGING}/regie`), true);
  for (const value of [`${STAGING}.example.com`, `http://${new URL(STAGING).hostname}`, 'file:///regie']) {
    assert.equal(validOrigin(value), false);
    assert.throws(() => readGrant({...grant, environment: value}), /stagingshow/);
  }
  assert.throws(() => readGrant({...grant, generation: 0}), /stagingshow/);
  assert.deepEqual(readGrant({...grant, allowPrivateBroadcast: true}), grant);
});

test('only paired native launches enable private projection checks, with both capture paths and no grant on the command line', () => {
  const root = path.join(os.tmpdir(), 'Vlampie Studio', 'session');
  const pairing = {nativeDirectory: path.join(root, 'native'), capture: path.join(root, 'capture'),
    preview: path.join(root, 'preview-capture'), token: grant.token};
  const standalone = nativeLaunchArguments(root);
  assert.equal(standalone.some(arg => arg.startsWith('-Vlampie')), false);
  const args = nativeLaunchArguments(root, pairing);
  for (const flag of ['-nosound', '-ForceRes', '-ResX=1280', '-ResY=720', '-d3d12', '-sm6',
    '-VlampiePlatformV5', '-VlampiePrivateBroadcastV5', '-VlampiePlatformDirectory=' + pairing.nativeDirectory,
    '-VlampiePlatformCaptureDirectory=' + pairing.capture, '-VlampiePlatformPreviewCaptureDirectory=' + pairing.preview]) {
    assert.ok(args.includes(flag), flag);
  }
  assert.equal(args.join(' ').includes(grant.token), false);
  assert.throws(() => nativeLaunchArguments(root, {...pairing, preview: pairing.capture}), /mappen/);
  assert.throws(() => nativeLaunchArguments(root, {...pairing, capture: path.join(root, '..', 'capture')}), /mappen/);
});

test('saved windows return to the default display after a monitor is unplugged', () => {
  const primary = {workArea: {x: 0, y: 0, width: 1920, height: 1040}};
  const secondary = {workArea: {x: -1200, y: 0, width: 1200, height: 1000}};
  const bounds = {x: -1190, y: 20, width: 800, height: 620};
  assert.deepEqual(projectWindow(bounds, [primary, secondary]), bounds);
  assert.deepEqual(projectWindow(bounds, [primary]), {});
});

test('Windows process watchdog stops after its restart budget or an explicit stop', {skip: process.platform !== 'win32'}, async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'vlampie-watchdog-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  const executable = path.join(directory, 'DuindorpLive.exe');
  await fs.copyFile(process.env.ComSpec, executable);
  const logs = [];
  const runtime = new LocalProcess('unreal', {restartDelays: [20], audit: (message) => logs.push(message)});
  const wait = async (target) => {
    for (let attempt = 0; attempt < 160 && runtime.state !== target; attempt++) await delay(25);
    assert.equal(runtime.state, target);
  };
  try {
    await runtime.start(executable, ['/d', '/c', 'exit', '3'], {restart: true});
    await wait('Automatisch herstel uitgeput');
    assert.equal(logs.filter(line => line.includes('automatisch herstart')).length, 1);

    runtime.restartDelays = [500];
    await runtime.start(executable, ['/d', '/c', 'exit', '3'], {restart: true});
    await wait('Wacht op herstel…');
    await runtime.stop();
    await delay(550);
    assert.equal(runtime.state, 'Gestopt');
    assert.equal(logs.filter(line => line.includes('automatisch herstart')).length, 1);
  } finally { await runtime.stop(); }
});
