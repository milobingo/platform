const {randomBytes} = require('node:crypto');
const net = require('node:net');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {atomicJson} = require('./control.cjs');

const profileName = 'Vlampie Studio';
// On a fresh collection OBS 32 can leave Program empty if started with
// --studio-mode. Enable it over the authenticated socket after Program exists.
const launchArgs = ['--portable', '--multi', '--disable-updater', '--only-bundled-plugins', '--profile', profileName];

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

async function initializeManagedObs(executable, recordingDirectory) {
  const {ensureProtectedDirectory, readPrivateFile} = await import(pathToFileURL(path.join(__dirname, 'dist-bridge', 'platform.mjs')).href);
  const config = path.resolve(path.dirname(executable), '..', '..', 'config');
  const data = path.join(config, 'obs-studio');
  const plugins = path.join(data, 'plugin_config');
  const websocket = path.join(plugins, 'obs-websocket');
  for (const directory of [config, data, plugins, websocket, recordingDirectory]) await ensureProtectedDirectory(directory);

  const profile = path.join(data, 'basic', 'profiles', 'Vlampie');
  await fs.mkdir(profile, {recursive: true, mode: 0o700});
  const userSettings = ['[General]', 'FirstRun=true', '[Basic]', 'ConfigOnNewProfile=false',
    `Profile=${profileName}`, 'ProfileDir=Vlampie', ''].join('\r\n');
  const recordingSettings = ['[General]', `Name=${profileName}`, '[Output]', 'Mode=Simple', '[SimpleOutput]',
    `FilePath=${recordingDirectory.replaceAll('\\', '/')}`, 'RecFormat2=hybrid_mp4', '[Video]', 'BaseCX=1280', 'BaseCY=720',
    'OutputCX=1280', 'OutputCY=720', 'FPSType=0', 'FPSCommon=30', '[Audio]', 'ChannelSetup=Stereo', ''].join('\r\n');
  for (const [file, contents] of [[path.join(data, 'user.ini'), userSettings], [path.join(profile, 'basic.ini'), recordingSettings]]) {
    await fs.writeFile(file, contents, {flag: 'wx', mode: 0o600})
      .catch(error => { if (error.code !== 'EEXIST') throw error; });
  }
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
