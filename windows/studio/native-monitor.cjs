const fs = require('node:fs/promises');
const path = require('node:path');

const sizes = {preview: [640, 360], programme: [1280, 720]};
const scopes = ['gameId', 'engineId', 'environment', 'generation'];

async function boundedRead(file, maxBytes) {
  const entry = await fs.lstat(file);
  if (!entry.isFile() || entry.nlink !== 1 || entry.size > maxBytes) throw Error('Onleesbaar lokaal studiobestand.');
  const bytes = await fs.readFile(file);
  if (bytes.length > maxBytes) throw Error('Ongeldige grootte van het studiobestand.');
  return bytes;
}

const asJson = (file) => boundedRead(file, 64 * 1024).then(JSON.parse);

async function readNativeFrame(pairing, binding, role, now = Date.now()) {
  if (!Object.hasOwn(sizes, role)) return null;
  try {
    const [width, height] = sizes[role];
    const native = path.join(pairing, 'native');
    const directory = path.join(pairing, role === 'preview' ? 'preview-capture' : 'capture');
    const metadata = path.join(directory, 'frame.json');
    const [rawMeta, receipt, packet] = await Promise.all([
      boundedRead(metadata, 64 * 1024), asJson(path.join(native, 'response-v5.json')),
      asJson(path.join(native, 'platform-v5.json')),
    ]);
    const frame = JSON.parse(rawMeta);
    const preview = role === 'preview';
    if (frame.version !== 1 || frame.role !== role || frame.independentCamera !== preview || frame.audio !== false ||
        frame.width !== width || frame.height !== height || frame.fps !== 30 ||
        !scopes.every(key => frame[key] === binding[key] && receipt[key] === binding[key] && packet[key] === binding[key]) ||
        receipt.status !== 'applied' || receipt.sequence !== packet.sequence || receipt.sessionId !== packet.sessionId ||
        (preview ? receipt.previewState?.available !== true || frame.captureId !== receipt.previewState.captureId : frame.captureId !== receipt.captureId) ||
        !/^[0-9a-f]{64}$/.test(frame.nativeBuildSha256 || '') || receipt.nativeBuildSha256 !== frame.nativeBuildSha256 ||
        typeof frame.epoch !== 'string' || frame.epoch !== packet.snapshot?.epoch || !['game', 'studio'].every(key =>
          Number.isSafeInteger(frame.appliedVersion?.[key]) && frame.appliedVersion[key] === receipt.appliedVersion?.[key]) ||
        !Number.isSafeInteger(frame.sequence) || frame.sequence < 1 || frame.slot !== frame.sequence % 3 ||
        !['BGRA8', 'RGBA8'].includes(frame.pixelFormat) ||
        frame.file !== `frame-${frame.slot}.${frame.pixelFormat === 'BGRA8' ? 'bgra' : 'rgba'}` ||
        !Number.isSafeInteger(frame.capturedAt) || now < frame.capturedAt || now - frame.capturedAt > 1000 ||
        !Number.isSafeInteger(frame.expiresAt) || frame.expiresAt <= now ||
        !Number.isSafeInteger(packet.expiresAt) || packet.expiresAt <= now) return null;

    const length = width * height * 4;
    const pixels = await boundedRead(path.join(directory, frame.file), length);
    if (pixels.length !== length || !rawMeta.equals(await boundedRead(metadata, 64 * 1024))) return null;
    for (let index = 0; index < pixels.length; index += 4) {
      if (frame.pixelFormat === 'RGBA8') {
        const red = pixels[index];
        pixels[index] = pixels[index + 2];
        pixels[index + 2] = red;
      }
      pixels[index + 3] = 255;
    }
    return {pixels, width, height, id: `${frame.captureId}:${frame.sequence}`};
  } catch {
    return null;
  }
}

module.exports = {readNativeFrame};
