const {randomBytes} = require('node:crypto');
const net = require('node:net');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {atomicJson} = require('./control.cjs');

const launchArgs = ['--portable', '--multi', '--studio-mode', '--disable-updater', '--only-bundled-plugins'];

async function availablePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const {port} = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

async function initializeManagedObs(executable) {
  const {ensureProtectedDirectory, readPrivateFile} = await import(pathToFileURL(path.join(__dirname, 'dist-bridge', 'platform.mjs')).href);
  const config = path.resolve(path.dirname(executable), '..', '..', 'config');
  const data = path.join(config, 'obs-studio');
  const plugins = path.join(data, 'plugin_config');
  const websocket = path.join(plugins, 'obs-websocket');
  for (const directory of [config, data, plugins, websocket]) await ensureProtectedDirectory(directory);

  await fs.writeFile(path.join(data, 'user.ini'), '[General]\r\nFirstRun=true\r\n[Basic]\r\nConfigOnNewProfile=false\r\n', {flag: 'wx', mode: 0o600})
    .catch(error => { if (error.code !== 'EEXIST') throw error; });
  const settings = path.join(websocket, 'config.json');
  let value;
  try {
    value = JSON.parse(await readPrivateFile(settings));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    value = {alerts_enabled: false, auth_required: true, first_load: false, server_enabled: true,
      server_password: randomBytes(32).toString('base64url'), server_port: await availablePort()};
    await atomicJson(settings, value);
  }
  if (value.auth_required !== true || value.server_enabled !== true ||
      !/^[a-zA-Z0-9_-]{43}$/.test(value.server_password || '') ||
      !Number.isInteger(value.server_port) || value.server_port < 1024 || value.server_port > 65535) {
    throw Error('De ingebouwde OBS-verbinding vereist de beveiligde Vlampie-configuratie.');
  }
  return {port: value.server_port, password: value.server_password, launchArgs};
}

module.exports = {initializeManagedObs};
