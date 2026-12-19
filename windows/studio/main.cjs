const {app, BrowserWindow, dialog, ipcMain, nativeImage, safeStorage, screen, session} = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {STAGING, BUILDS, atomicJson, validOrigin, projectWindow, LocalProcess} = require('./control.cjs');
const {ObsControl} = require('./obs.cjs');
const {StudioBridge} = require('./bridge.cjs');

const panel = path.join(__dirname, 'ui', 'index.html');
const panelUrl = pathToFileURL(panel).href;
const obs = new ObsControl();
const processes = {
  obs: new LocalProcess('obs'),
  unreal: new LocalProcess('unreal', {restartDelays: [2500, 10000], audit}),
};
const windows = new Map();
let state;
let stateFile;
let bridge;
let nativeArgs = [];
let saving = Promise.resolve();
let operation = null;
let closing = false;

function save() {
  saving = saving.catch(() => {}).then(() => atomicJson(stateFile, state));
  return saving;
}

function audit(event) {
  const entry = JSON.stringify({at: new Date().toISOString(), event});
  fs.appendFile(path.join(app.getPath('userData'), 'studio-events.ndjson'), `${entry}\n`, {mode: 0o600}).catch(() => {});
}

function openWindow(key) {
  const existing = windows.get(key);
  if (existing) {
    existing.focus();
    return existing;
  }
  const remote = key === 'regie';
  const window = new BrowserWindow({
    width: key === 'monitor' ? 680 : 1150,
    height: key === 'monitor' ? 540 : 790,
    minWidth: 540, minHeight: 420,
    backgroundColor: '#14101e',
    autoHideMenuBar: true,
    title: remote ? 'Vlampie-regie · BESLOTEN STAGING' : 'Vlampie Studio · BESLOTEN STAGING',
    ...projectWindow(state.windows[key], screen.getAllDisplays()),
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      ...(remote ? {partition: 'persist:vlampie-staging'} : {preload: path.join(__dirname, 'preload.cjs')}),
    },
  });
  windows.set(key, window);
  window.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
  const protectNavigation = (event, href) => {
    if (remote ? !validOrigin(href) : href.split('#')[0] !== panelUrl) event.preventDefault();
  };
  window.webContents.on('will-navigate', protectNavigation);
  window.webContents.on('will-redirect', protectNavigation);
  window.on('close', () => {
    if (!window.isMaximized() && !window.isMinimized()) {
      state.windows[key] = window.getBounds();
      save().catch(() => {});
    }
  });
  window.on('closed', () => windows.delete(key));
  if (remote) {
    window.on('page-title-updated', (event) => event.preventDefault());
    window.loadURL(`${STAGING}/regie`).catch(() => {
      if (!window.isDestroyed()) dialog.showMessageBox(window, {type: 'warning', message: 'De besloten stagingregie is onbereikbaar.'});
    });
  } else {
    window.loadFile(panel, {hash: key});
  }
  return window;
}

async function chooseExecutable(kind) {
  if (!Object.hasOwn(BUILDS, kind)) throw Error('Onbekende toepassing.');
  const {canceled, filePaths} = await dialog.showOpenDialog(windows.get('dashboard'), {
    title: `Selecteer ${BUILDS[kind]}`, properties: ['openFile'], filters: [{name: 'Windows-programma', extensions: ['exe']}],
  });
  if (canceled) return;
  if (path.basename(filePaths[0]).toLowerCase() !== BUILDS[kind].toLowerCase()) throw Error(`Selecteer ${BUILDS[kind]}.`);
  state[kind] = filePaths[0];
  await save();
}

async function platformHealth() {
  try {
    const response = await fetch(`${STAGING}/api/health`, {redirect: 'error', signal: AbortSignal.timeout(4500)});
    await response.body?.cancel();
    return response.ok ? `Bereikbaar · HTTP ${response.status}` : `Staging antwoordt met HTTP ${response.status}`;
  } catch {
    return 'Besloten staging onbereikbaar';
  }
}

async function status() {
  return {
    paths: {obs: state.obs, unreal: state.unreal},
    processes: {obs: processes.obs.state, unreal: processes.unreal.state},
    bridge: bridge.status,
    obs: await obs.status().catch(() => null),
    obsPort: state.obsPort,
    obsPasswordSaved: Boolean(state.obsPassword),
  };
}

const actions = {
  async 'open-regie'() { openWindow('regie'); },
  async 'open-monitor'() { openWindow('monitor'); },
  'check-staging': platformHealth,
  'pick-obs': () => chooseExecutable('obs'),
  'pick-unreal': () => chooseExecutable('unreal'),
  'start-obs': () => processes.obs.start(state.obs),
  'start-unreal': () => processes.unreal.start(state.unreal, nativeArgs),
  async 'stop-unreal'() { await bridge.stop(); nativeArgs = []; await processes.unreal.stop(); },
  async 'restart-unreal'() { await processes.unreal.stop(); await processes.unreal.start(state.unreal, nativeArgs, {restart: nativeArgs.length > 0}); },
  async 'obs-connect'({port, password, remember} = {}) {
    const saved = password || (state.obsPassword && safeStorage.isEncryptionAvailable()
      ? safeStorage.decryptString(Buffer.from(state.obsPassword, 'base64')) : '');
    await obs.connect(port, saved);
    state.obsPort = port;
    if (remember && !safeStorage.isEncryptionAvailable()) throw Error('Windows-beveiligde opslag is onbereikbaar.');
    state.obsPassword = remember ? safeStorage.encryptString(saved).toString('base64') : '';
    await save();
  },
  'obs-preview': () => obs.project('preview'),
  'obs-program': () => obs.project('program'),
  'obs-scenes': () => obs.scenes(),
  'obs-prepare': (sceneUuid) => obs.prepareScene(sceneUuid),
  'obs-take': (expectedPreview) => obs.take(expectedPreview),
  'obs-mixer': () => obs.mixer(),
  'obs-audio': ({inputUuid, ...change}) => obs.setAudio(inputUuid, change),
  async 'start-record'() {
    await obs.record(true);
    audit('Lokale opname gestart');
  },
  async 'stop-record'() {
    const result = await obs.record(false);
    audit('Lokale opname gestopt');
    return result.outputPath || 'Opname gestopt';
  },
  async 'start-bridge'(raw) {
    if (!state.unreal) throw Error('Selecteer de verpakte DuindorpLive.exe.');
    if (processes.unreal.child) throw Error('Stop eerst de losse Unreal-sessie.');
    let grant;
    try { grant = JSON.parse(raw); } catch { throw Error('De showgrant moet geldige JSON zijn.'); }
    await bridge.start(grant, async ({nativeDirectory, capture, preview}) => {
      nativeArgs = ['-VlampiePlatformV5', `-VlampiePlatformDirectory=${nativeDirectory}`,
        `-VlampiePlatformCaptureDirectory=${capture}`, `-VlampiePlatformPreviewCaptureDirectory=${preview}`,
        '-nosound', '-windowed', '-ResX=1280', '-ResY=720'];
      await processes.unreal.start(state.unreal, nativeArgs, {restart: true});
    });
  },
  async 'stop-bridge'() {
    await bridge.stop();
    if (nativeArgs.length > 0) {
      nativeArgs = [];
      await processes.unreal.stop();
    }
  },
};

function onlyLocal(event) {
  if (event.senderFrame?.url.split('#')[0] !== panelUrl || event.senderFrame !== event.sender.mainFrame) {
    throw Error('Bediening is alleen beschikbaar in het lokale studiovenster.');
  }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => state && openWindow('dashboard'));
  app.whenReady().then(async () => {
    const data = app.getPath('userData');
    stateFile = path.join(data, 'settings.json');
    await fs.mkdir(data, {recursive: true});
    const packaged = path.join(process.resourcesPath, 'StudioRuntime', 'DuindorpLive.exe');
    const installedNative = app.isPackaged && await fs.stat(packaged).then(stat => stat.isFile(), () => false);
    const defaults = {obs: path.join(process.env.ProgramFiles || 'C:\\Program Files', 'obs-studio', 'bin', '64bit', 'obs64.exe'),
      unreal: installedNative ? packaged : '', obsPort: 4455, windows: {}};
    const saved = await fs.readFile(stateFile, 'utf8').then(JSON.parse).catch(() => ({}));
    state = {...defaults, ...saved};
    bridge = new StudioBridge(path.join(data, 'private-bridge'), audit);
    const staging = session.fromPartition('persist:vlampie-staging');
    const trustedMedia = (permission, origin) => permission === 'media' && validOrigin(origin);
    const mediaAllowed = new WeakSet();
    staging.setPermissionRequestHandler((contents, permission, callback, details) => {
      if (!trustedMedia(permission, details.requestingUrl) || !validOrigin(contents.getURL())) return callback(false);
      const parent = BrowserWindow.fromWebContents(contents);
      dialog.showMessageBox(parent, {
        type: 'question', message: 'Geef de besloten Vlampie-regie toegang tot microfoon of camera?',
        buttons: ['Annuleren', 'Toestaan'], defaultId: 0, cancelId: 0,
      }).then(({response}) => {
        if (response === 1 && !contents.isDestroyed() && validOrigin(contents.getURL())) {
          mediaAllowed.add(contents);
          callback(true);
        } else callback(false);
      }, () => callback(false));
    });
    staging.setPermissionCheckHandler((contents, permission, origin) => trustedMedia(permission, origin) && mediaAllowed.has(contents));
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    ipcMain.handle('studio:status', async (event) => { onlyLocal(event); return status(); });
    ipcMain.handle('studio:native-frame', async (event, role, lastId) => {
      onlyLocal(event);
      const frame = await bridge.frame(role);
      if (!frame) return null;
      if (frame.id === lastId) return {id: frame.id};
      const bitmap = nativeImage.createFromBitmap(frame.pixels, {width: frame.width, height: frame.height});
      const monitor = frame.width === 640 ? bitmap : bitmap.resize({width: 640});
      return {id: frame.id, image: `data:image/jpeg;base64,${monitor.toJPEG(77).toString('base64')}`};
    });
    ipcMain.handle('studio:action', async (event, name, data) => {
      onlyLocal(event);
      if (!Object.hasOwn(actions, name)) throw Error('Onbekende studio-opdracht.');
      if (operation) throw Error('Wacht tot de vorige opdracht is uitgevoerd.');
      operation = name;
      try {
        return {value: await actions[name](data)};
      } catch (error) {
        audit(`Mislukt: ${name}`);
        return {error: error.message};
      } finally { operation = null; }
    });
    openWindow('dashboard');
  }).catch(() => app.exit(1));

  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', (event) => {
    if (closing) return;
    event.preventDefault();
    closing = true;
    const cleanupRuntime = async () => {
      await bridge?.stop();
      await processes.unreal.stop();
    };
    Promise.allSettled([cleanupRuntime(), obs.disconnect(), saving]).finally(() => app.quit());
  });
}
