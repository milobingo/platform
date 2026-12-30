const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');

module.exports = async ({appOutDir}) => {
  const resources = path.join(appOutDir, 'resources');
  const archive = path.join(resources, 'app.asar');
  const app = await fs.stat(archive);
  if (!app.isFile() || app.size === 0) throw Error('Electron application archive is missing.');
  const asar = await import('@electron/asar');
  for (const filename of asar.listPackage(archive).map(file => file.slice(1))) {
    const entry = asar.statFile(archive, filename);
    if (!entry.integrity) continue;
    const bytes = asar.extractFile(archive, filename);
    if (bytes.length !== entry.size || createHash('sha256').update(bytes).digest('hex') !== entry.integrity.hash) {
      throw Error(`Packaged desktop file does not match the ASAR header: ${filename}`);
    }
  }
  if (JSON.parse(asar.extractFile(archive, 'package.json')).main !== 'main.cjs') {
    throw Error('Packaged desktop entry point is incorrect.');
  }
  // Custom Electron distributions can supply Electron's development launcher.
  await fs.rm(path.join(resources, 'default_app.asar'), {force: true});
};
