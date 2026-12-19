const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {readNativeFrame} = require('./native-monitor.cjs');

const binding = {gameId: 'game', engineId: 'engine', generation: 1, environment: 'https://staging.invalid'};
const now = 4000;
const appliedVersion = {game: 2, studio: 3};
const nativeBuildSha256 = 'a'.repeat(64);

test('native monitor requires current captures and matching native authority evidence', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'vlampie-monitor-'));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  for (const dir of ['native', 'capture', 'preview-capture']) await fs.mkdir(path.join(root, dir));
  const write = (file, value) => fs.writeFile(path.join(root, file), JSON.stringify(value));
  const baseReceipt = {...binding, status: 'applied', sequence: 10, sessionId: 'render-session', appliedVersion,
    nativeBuildSha256, previewState: {captureId: 'preview-id', available: true}, captureId: 'program-id'};
  await write('native/response-v5.json', baseReceipt);
  await write('native/platform-v5.json', {...binding, sequence: 10, sessionId: 'render-session', expiresAt: now + 2000,
    snapshot: {epoch: 'epoch', version: appliedVersion}});
  const meta = {...binding, version: 1, role: 'preview', width: 640, height: 360, fps: 30, audio: false,
    sequence: 7, slot: 1, file: 'frame-1.rgba', independentCamera: true, captureId: 'preview-id', pixelFormat: 'RGBA8',
    nativeBuildSha256, epoch: 'epoch', capturedAt: now - 50, expiresAt: now + 1500, appliedVersion};
  const image = Buffer.alloc(640 * 360 * 4);
  image.writeUInt32BE(0x10203040);
  await fs.writeFile(path.join(root, 'preview-capture', meta.file), image);
  await write('preview-capture/frame.json', meta);
  const result = await readNativeFrame(root, binding, 'preview', now);
  assert.equal(result.id, 'preview-id:7');
  assert.deepEqual([...result.pixels.subarray(0, 4)], [0x30, 0x20, 0x10, 0xff]);

  assert.equal(await readNativeFrame(root, binding, 'programme', now), null);
  assert.equal(await readNativeFrame(root, binding, '../preview-capture', now), null);
  assert.equal(await readNativeFrame(root, {...binding, generation: 2}, 'preview', now), null);
  assert.equal(await readNativeFrame(root, binding, 'preview', now + 1001), null);

  await write('preview-capture/frame.json', {...meta, file: '../native/response-v5.json'});
  assert.equal(await readNativeFrame(root, binding, 'preview', now), null);
  await write('preview-capture/frame.json', meta);
  await write('native/response-v5.json', {...baseReceipt, sequence: 11});
  assert.equal(await readNativeFrame(root, binding, 'preview', now), null);
});
