const {app, BrowserWindow, dialog, ipcMain, nativeImage, safeStorage, screen, session} = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {setTimeout: delay} = require('node:timers/promises');
const {STAGING, BUILDS, atomicJson, validOrigin, projectWindow, nativeLaunchArguments, LocalProcess} = require('./control.cjs');
const {ObsControl} = require('./obs.cjs');
const {StudioBridge} = require('./bridge.cjs');
const {initializeManagedObs} = require('./managed-obs.cjs');
const {prepareTestSignals} = require('./test-signals.cjs');

const panel = path.join(__dirname, 'ui', 'index.html');
const panelUrl = pathToFileURL(panel).href;
const obs = new ObsControl();
const managedObs = path.join(process.resourcesPath, 'OBSStudio', 'bin', '64bit', 'obs64.exe');
const packaged = path.join(process.resourcesPath, 'StudioRuntime', 'DuindorpLive.exe');
const desktopOnly = app.isPackaged && !require('node:fs').existsSync(packaged);
if (desktopOnly && !app.commandLine.hasSwitch('user-data-dir')) {
  // Keep unpacked test runs and their recordings separate from the installer.
  const data = path.join(path.dirname(process.execPath), 'StudioData');
  require('node:fs').mkdirSync(data, {recursive: true});
  app.setPath('userData', data);
}
const usesManagedObs = () => app.isPackaged && state.obs === managedObs;
const processes = {
  obs: new LocalProcess('obs'),
  unreal: new LocalProcess('unreal', {restartDelays: [2500, 10000], audit}),
};
const windows = new Map();
let state;
let stateFile;
let runtimeData;
let bridge;
let nativeArgs = [];
let saving = Promise.resolve();
let operation = null;
let closing = false;
let obsStartup = null;
let compositor = null;
let compositorStatus = 'Niet gekoppeld';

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
    compositor: {active: Boolean(compositor), status: compositorStatus},
    obs: obsStartup ? null : await obs.status().catch(() => null),
    obsPort: state.obsPort,
    obsManaged: usesManagedObs(),
    desktopOnly,
    paired: Boolean(bridge.binding),
    obsPasswordSaved: Boolean(state.obsPassword),
  };
}

function savedObsPassword() {
  return state.obsPassword && safeStorage.isEncryptionAvailable()
    ? safeStorage.decryptString(Buffer.from(state.obsPassword, 'base64')) : '';
}

async function ensureObs() {
  if (obsStartup) return obsStartup;
  obsStartup = (async () => {
    const current = await obs.status().catch(() => null);
    if (current?.program && (!usesManagedObs() || current.preview)) return;
    const managed = usesManagedObs() ? await initializeManagedObs(managedObs, path.join(runtimeData, 'recordings')) : null;
    const port = managed?.port ?? state.obsPort;
    const password = managed?.password ?? savedObsPassword();
    state.obsPort = port;
    const connect = () => obs.connect(port, password).catch(() => {});
    if (password && !obs.connected) await connect();
    if (closing) return;
    const startingOwnedObs = !obs.connected;
    if (startingOwnedObs) await processes.obs.start(state.obs, managed?.launchArgs);
    if (!password) return;
    const deadline = Date.now() + 150000;
    while (!closing && Date.now() < deadline) {
      if (!obs.connected) await connect();
      if (obs.connected) {
        const ownedPortable = Boolean(managed && processes.obs.child);
        if (await obs.readyForStudio({ownedPortable}).catch(() => false)) return;
      } else if (startingOwnedObs && !processes.obs.child) {
        throw Error('OBS is afgesloten vóór de WebSocket-verbinding.');
      }
      await delay(2500);
    }
    if (!closing) throw Error(obs.connected ? 'OBS is verbonden, maar de scènes zijn nog niet gereed.' :
      'OBS gestart, WebSocket-verbinding nog onbevestigd.');
  })();
  try { await obsStartup; } finally { obsStartup = null; }
}

async function stopCompositor() {
  if (!compositor) return;
  compositor.cancel.abort();
  await compositor.task;
  compositorStatus = 'Niet gekoppeld';
}

async function launchCompositor(raw, prepare) {
  if (compositor) throw Error('Verbreek eerst de bestaande OBS-showkoppeling.');
  let value;
  try { value = JSON.parse(raw); } catch { throw Error('De OBS-showkoppeling moet geldige JSON zijn.'); }
  const {token, gameId, engineId, generation} = readGrant(value);
  if (bridge.binding?.gameId !== gameId || bridge.binding?.generation !== generation || bridge.binding.engineId === engineId) {
    throw Error('Gebruik de aparte OBS-grant voor dezelfde gekoppelde stagingshow.');
  }
  const obsLink = new URL(value.obsLink);
  const unrealWindow = /^[^\r\n]{1,400}:UnrealWindow:DuindorpLive(?:-Win64-(?:Shipping|Development))?\.exe$/i;
  if (!validOrigin(obsLink) || typeof value.unrealWindow !== 'string' || !unrealWindow.test(value.unrealWindow)) {
    throw Error('Gebruik de besloten staginglink en de exacte Unreal-vensternaam in OBS.');
  }
  await ensureObs();
  if (!await obs.status()) throw Error('Verbind OBS eerst via de lokale WebSocket.');
  const {ensureProtectedDirectory, prepareObs, runCompositor} = await import(pathToFileURL(path.join(__dirname, 'dist-bridge', 'platform.mjs')).href);
  const directory = path.join(app.getPath('userData'), 'private-obs');
  await ensureProtectedDirectory(directory);
  if (closing || bridge.binding?.gameId !== gameId || bridge.binding?.generation !== generation) {
    throw Error('De gekoppelde Unreal-show is gestopt.');
  }
  const config = {
    origin: STAGING, obsUrl: `ws://127.0.0.1:${state.obsPort}`, gameId, engineId, generation,
    journalFile: path.join(directory, `${gameId}-${engineId}-${generation}.json`),
    audioInput: value.audioInput, scenes: value.scenes, unrealWindow: value.unrealWindow,
  };
  const socket = {request: (type, input) => obs.call(type, input), close() {}};
  if (prepare) {
    await prepareObs(socket, config, obsLink.href, {credentialFiles: false});
    return 'OBS-scènes voorbereid. Kies en controleer de besloten 2D-scène vóór het koppelen.';
  }
  const run = {cancel: new AbortController(), task: null};
  compositorStatus = 'Koppelt met OBS en staging…';
  compositor = run;
  run.task = runCompositor(config, {
    signal: run.cancel.signal,
    connect: async () => socket,
    credentials: {token, link: obsLink.href},
    onPoll: (proof) => {
      run.proof = proof?.videoActive ? {source: proof.source, scene: proof.scene, at: Date.now()} : null;
      compositorStatus = proof?.videoActive ? `Staging · OBS Program ${proof.source.toUpperCase()}` : 'Staging gekoppeld · OBS-beeld onbevestigd';
      if (bridge.binding?.gameId !== gameId || bridge.binding?.generation !== generation) run.cancel.abort();
    },
  }).catch(() => {
    if (!run.cancel.signal.aborted) audit('OBS-showkoppeling onderbroken');
  }).finally(() => {
    compositor = null;
    compositorStatus = 'OBS-showkoppeling gestopt';
  });
}

const actions = {
  async 'open-regie'() { openWindow('regie'); },
  async 'open-monitor'() { openWindow('monitor'); },
  'check-staging': platformHealth,
  'pick-obs': () => chooseExecutable('obs'),
  'pick-unreal': () => chooseExecutable('unreal'),
  'start-obs': ensureObs,
  'start-unreal': () => processes.unreal.start(state.unreal, bridge.binding && nativeArgs.length ? nativeArgs : nativeLaunchArguments(runtimeData)),
  async 'stop-unreal'() { await stopCompositor(); await bridge.stop(); nativeArgs = []; await processes.unreal.stop(); },
  async 'restart-unreal'() {
    await processes.unreal.stop();
    const paired = Boolean(bridge.binding && nativeArgs.length);
    await processes.unreal.start(state.unreal, paired ? nativeArgs : nativeLaunchArguments(runtimeData), {restart: paired});
  },
  async 'obs-connect'({port, password, remember} = {}) {
    if (compositor) throw Error('Verbreek eerst de OBS-showkoppeling.');
    if (usesManagedObs()) return ensureObs();
    const saved = password || savedObsPassword();
    await obs.connect(port, saved);
    state.obsPort = port;
    if (remember && !safeStorage.isEncryptionAvailable()) throw Error('Windows-beveiligde opslag is onbereikbaar.');
    state.obsPassword = remember ? safeStorage.encryptString(saved).toString('base64') : '';
    await save();
  },
  'obs-preview': () => obs.project('preview'),
  'obs-program': () => obs.project('program'),
  'obs-scenes': () => obs.scenes(),
  async 'obs-test-signals'() {
    if (!usesManagedObs() || compositor || bridge.binding) {
      throw Error('Gebruik de ingebouwde OBS zonder gekoppelde show voor deze lokale proef.');
    }
    await ensureObs();
    if (!processes.obs.child || compositor || bridge.binding) throw Error('Start OBS vanuit deze regie zonder gekoppelde show.');
    return prepareTestSignals(obs, path.join(process.resourcesPath, 'TestSignals'));
  },
  'obs-prepare': (sceneUuid) => {
    if (compositor) throw Error('Bereid Program voor vanuit de gekoppelde stagingregie.');
    return obs.prepareScene(sceneUuid);
  },
  'obs-take': (expectedPreview) => {
    if (compositor) throw Error('Gebruik TAKE in de gekoppelde stagingregie.');
    return obs.take(expectedPreview);
  },
  'configure-compositor': ({raw, prepare} = {}) => launchCompositor(raw, prepare === true),
  'stop-compositor': stopCompositor,
  'obs-mixer': () => obs.mixer(),
  'obs-audio': ({inputUuid, ...change}) => obs.setAudio(inputUuid, change),
  async 'start-staging-stream'(raw) {
    const proof = compositor?.proof;
    if (!usesManagedObs() || proof?.source !== '2d' || Date.now() - proof.at > 4000) {
      throw Error('Koppel de ingebouwde OBS en bevestig het besloten 2D Program.');
    }
    let grant;
    try { grant = JSON.parse(raw); } catch { throw Error('De WHIP-gegevens moeten geldige JSON zijn.'); }
    await obs.startStagingStream(grant, proof.scene);
    audit('Besloten OBS-uitzending gestart');
  },
  async 'stop-staging-stream'() {
    if (!usesManagedObs()) throw Error('Deze actie is voor de ingebouwde OBS.');
    await obs.stopStagingStream();
    audit('Besloten OBS-uitzending gestopt');
  },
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
    let grant;
    try { grant = JSON.parse(raw); } catch { throw Error('De showgrant moet geldige JSON zijn.'); }
    await bridge.start(grant, async (pairing) => {
      const args = nativeLaunchArguments(runtimeData, pairing);
      await processes.unreal.stop();
      nativeArgs = args;
      await processes.unreal.start(state.unreal, nativeArgs, {restart: true});
    });
    ensureObs().catch(() => audit('OBS kon niet automatisch starten'));
  },
  async 'stop-bridge'() {
    await stopCompositor();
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
    const installedNative = app.isPackaged && await fs.stat(packaged).then(stat => stat.isFile(), () => false);
    runtimeData = installedNative ? path.join(path.dirname(process.execPath), 'StudioData') : data;
    await fs.mkdir(runtimeData, {recursive: true});
    const node = path.join(process.resourcesPath, 'GeometryNode', 'node.exe');
    const geometryExecutable = installedNative && await fs.stat(node).then(stat => stat.isFile(), () => false) ? node : undefined;
    const installedObs = app.isPackaged && await fs.stat(managedObs).then(stat => stat.isFile(), () => false);
    const defaults = {obs: installedObs ? managedObs : path.join(process.env.ProgramFiles || 'C:\\Program Files', 'obs-studio', 'bin', '64bit', 'obs64.exe'),
      unreal: installedNative ? packaged : '', obsPort: 4455, windows: {}};
    const saved = await fs.readFile(stateFile, 'utf8').then(JSON.parse).catch(() => ({}));
    state = {...defaults, ...saved};
    bridge = new StudioBridge(path.join(runtimeData, 'private-bridge'), audit, {geometryExecutable});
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
    if (installedNative && state.unreal === packaged) {
      processes.unreal.start(packaged, nativeLaunchArguments(runtimeData), {restart: true}).catch(() => audit('Ingebouwde Unreal-speler kon niet starten'));
      ensureObs().catch(() => audit('OBS kon niet automatisch starten'));
    }
  }).catch(() => app.exit(1));

  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', (event) => {
    if (closing) return;
    event.preventDefault();
    closing = true;
    const cleanupRuntime = async () => {
      await stopCompositor();
      await bridge?.stop();
      await processes.unreal.stop();
      if (usesManagedObs() && processes.obs.child) {
        const output = await obs.status().catch(() => null);
        if (output && !output.streaming && !output.recording) await processes.obs.stop();
      }
    };
    Promise.allSettled([cleanupRuntime().finally(() => obs.disconnect()), saving]).finally(() => app.quit());
  });
}
