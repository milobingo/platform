const {spawn, execFile} = require('node:child_process');
const {randomUUID} = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {promisify} = require('node:util');

const STAGING = 'https://milo-staging.dgwebservices.nl';
const BUILDS = {obs: 'obs64.exe', unreal: 'DuindorpLive.exe'};
const execute = promisify(execFile);

async function atomicJson(file, value) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, JSON.stringify(value, null, 2), {flag: 'wx', mode: 0o600});
    await fs.rename(temporary, file);
  } finally {
    await fs.rm(temporary, {force: true});
  }
}

function validOrigin(value, origin = STAGING) {
  try {
    return new URL(value).origin === origin;
  } catch {
    return false;
  }
}

function projectWindow(bounds, displays) {
  if (!bounds || ![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isInteger) ||
      bounds.width < 400 || bounds.height < 260) return {};
  return displays.some(({workArea}) => bounds.x >= workArea.x && bounds.y >= workArea.y &&
    bounds.x + bounds.width <= workArea.x + workArea.width &&
    bounds.y + bounds.height <= workArea.y + workArea.height) ? bounds : {};
}

function readGrant(value) {
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  if (!value || !uuid.test(value.gameId) || !uuid.test(value.engineId) || value.environment !== STAGING ||
      !Number.isSafeInteger(value.generation) || value.generation < 1 ||
      typeof value.token !== 'string' || !/^[\x21-\x7e]{24,4096}$/.test(value.token)) {
    throw Error('Gebruik een enginegrant voor één besloten stagingshow.');
  }
  return {gameId: value.gameId, engineId: value.engineId, generation: value.generation, environment: STAGING, token: value.token};
}

class LocalProcess {
  constructor(kind) {
    this.kind = kind;
    this.child = null;
    this.state = 'Gestopt';
  }

  async start(file, args = []) {
    if (this.child) return;
    if (!path.isAbsolute(file) || path.basename(file).toLowerCase() !== BUILDS[this.kind].toLowerCase()) {
      throw Error(`Selecteer ${BUILDS[this.kind]}.`);
    }
    if (!(await fs.stat(file)).isFile()) throw Error('Het geselecteerde bestand ontbreekt.');
    if (this.child) return;
    const child = spawn(file, args, {cwd: path.dirname(file), stdio: 'ignore'});
    this.child = child;
    this.state = 'Start…';
    child.once('exit', (code) => {
      this.child = null;
      this.state = code === 0 || this.state === 'Stopt…' ? 'Gestopt' : 'Onverwacht afgesloten';
    });
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve);
      child.once('error', () => {
        this.child = null;
        this.state = 'Start mislukt';
        reject(Error(`${this.kind} kon niet starten.`));
      });
    });
    if (this.child === child) this.state = 'Actief';
  }

  async stop() {
    const child = this.child;
    if (!child || this.state === 'Stopt…') return;
    this.state = 'Stopt…';
    let timeout;
    let onExit;
    const done = new Promise((resolve, reject) => {
      onExit = resolve;
      child.once('exit', onExit);
      timeout = setTimeout(() => reject(Error('Sluit het Unreal-venster om verder te gaan.')), 8000);
    });
    try {
      await Promise.all([
        done,
        execute(path.join(process.env.SystemRoot, 'System32', 'taskkill.exe'), ['/PID', String(child.pid), '/T'], {windowsHide: true, timeout: 8000}),
      ]);
    } catch (error) {
      if (this.child === child) this.state = 'Actief';
      throw error;
    } finally {
      clearTimeout(timeout);
      child.removeListener('exit', onExit);
    }
  }
}

module.exports = {STAGING, BUILDS, atomicJson, validOrigin, projectWindow, readGrant, LocalProcess};
