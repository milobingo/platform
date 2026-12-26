import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const signPath = 'Content/V14/Sign.dlb';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const windowsSignHashes = Object.freeze({
  originalSha256: '95e57097c43cbe2e2e018c641402e4bec693a344769dd95dbe2a488db900f3cd',
  correctedSha256: '865cbe62a386e105c51783f10bef1e3335269db32fdb080cdd7a760624983908',
  deltaSha256: '006175f957041233936a4a99cac95177ea74aee2bb89fc4e1997f767e56d9bbb',
});
// FV14Sign accepts 20 sections, at most 65,535 vertices and 500,000 indices per section.
const maxSignBytes = 8 + 20 * (44 + 18 * 65535 + 2 * 500000);

function reconstruct(original, delta) {
  const chunks = [];
  let total = 0;
  for (let cursor = 68; cursor < delta.length;) {
    if (delta.length - cursor < 8) throw Error('Truncated VLB1 operation.');
    const offset = delta.readUInt32LE(cursor);
    const length = delta.readUInt32LE(cursor + 4);
    cursor += 8;
    total += length;
    if (!length || total > maxSignBytes) throw Error('Invalid VLB1 output length.');
    if (offset === 0xffffffff) {
      if (cursor + length > delta.length) throw Error('Truncated VLB1 literal.');
      chunks.push(delta.subarray(cursor, cursor + length));
      cursor += length;
    } else {
      if (offset + length > original.length) throw Error('VLB1 copy outside the source sign.');
      chunks.push(original.subarray(offset, offset + length));
    }
  }
  return Buffer.concat(chunks, total);
}

// Operate exclusively on the freshly copied Win64 content. The delta is build input only.
export async function applyWindowsSign(target, overlay, expected = windowsSignHashes) {
  const file = resolve(target, signPath);
  const original = await readFile(file);
  const originalSha256 = sha256(original);
  if (originalSha256 !== expected.originalSha256) return;
  const delta = await readFile(resolve(overlay, 'Config/Windows/Oudejaarsbord.delta'));
  const deltaSha256 = sha256(delta);
  if (deltaSha256 !== expected.deltaSha256) throw Error('VLB1 delta hash mismatch.');
  if (delta.length < 76 || !delta.subarray(0, 4).equals(Buffer.from('VLB1')) ||
      delta.toString('hex', 4, 36) !== originalSha256) {
    throw Error('Invalid VLB1 header or original sign hash.');
  }
  const corrected = reconstruct(original, delta);
  const correctedSha256 = sha256(corrected);
  if (correctedSha256 !== expected.correctedSha256 || correctedSha256 !== delta.toString('hex', 36, 68) ||
      !corrected.subarray(0, 8).equals(original.subarray(0, 8))) {
    throw Error('Corrected V22 sign hash or mesh header mismatch.');
  }
  await writeFile(file, corrected);
  return { path: signPath, originalSha256, correctedSha256, deltaSha256 };
}
