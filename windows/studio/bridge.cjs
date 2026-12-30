const {randomUUID} = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {setTimeout: delay} = require('node:timers/promises');
const {readGrant} = require('./control.cjs');
const {readNativeFrame} = require('./native-monitor.cjs');

class StudioBridge {
  #active = null;
  status = 'Niet gekoppeld';

  constructor(directory, audit, {geometryExecutable} = {}) {
    this.directory = directory;
    this.audit = audit;
    this.geometryExecutable = geometryExecutable;
  }

  get binding() {
    return this.#active?.binding ?? null;
  }

  async start(value, beforeAdapter) {
    if (this.#active) throw Error('Verbreek eerst de vorige koppeling.');
    const {token, ...binding} = readGrant(value);
    const run = {binding, cancel: new AbortController(), sidecar: null, task: null};
    this.#active = run;
    this.status = 'Koppelt…';
    const pairing = path.join(this.directory, `${binding.gameId}-${binding.engineId}-${binding.generation}`);
    const nativeDirectory = path.join(pairing, 'native');
    const capture = path.join(pairing, 'capture');
    const preview = path.join(pairing, 'preview-capture');
    const sourceDirectory = path.join(this.directory, 'v22-geometry-source');
    const localTokenFile = path.join(pairing, `local-token-${randomUUID()}`);
    const paths = {localTokenFile, grantTokenFile: path.join(pairing, 'unused-grant-path'), sequenceFile: path.join(pairing, 'sequence.json')};
    run.task = (async () => {
      const {startSidecar, createAdapter, ensureProtectedDirectory, installGeometrySource, createGeometryWorker} = await import(pathToFileURL(path.join(__dirname, 'dist-bridge', 'platform.mjs')).href);
      for (const directory of [this.directory, pairing, nativeDirectory, capture, preview]) {
        await ensureProtectedDirectory(directory);
      }
      let geometry = null;
      if (this.geometryExecutable) {
        const installed = await fs.lstat(sourceDirectory).then(() => true, error => {
          if (error.code !== 'ENOENT') throw error;
          return false;
        });
        if (!installed) await installGeometrySource(sourceDirectory);
        geometry = await createGeometryWorker({version: 1, profile: 'duindorp-v22', nativeDirectory, sourceDirectory}, {
          exporterExecutable: this.geometryExecutable, signal: run.cancel.signal,
        });
      }
      run.cancel.signal.throwIfAborted();
      run.sidecar = await startSidecar({...binding, ...paths, origin: binding.environment, port: 0}, {grantToken: token});
      run.cancel.signal.throwIfAborted();
      await beforeAdapter({nativeDirectory, capture, preview});
      const adapter = await createAdapter({
        ...binding, nativeDirectory, localTokenFile,
        sidecarUrl: `http://127.0.0.1:${run.sidecar.port}/bridge`,
        journalFile: path.join(pairing, 'applied.json'),
        allowPrivateBroadcast: true,
        ...(geometry ? {allowPrivatePreparation: true, resultSourceDirectory: sourceDirectory,
          resultArtifactDirectory: path.join(nativeDirectory, 'results')} : {}),
      });
      if (geometry) {
        run.geometryTask = (async () => {
          while (!run.cancel.signal.aborted) {
            await geometry.step();
            await delay(500, null, {signal: run.cancel.signal});
          }
        })().catch(() => {
          if (!run.cancel.signal.aborted) {
            run.geometryFailed = true;
            this.audit('Native spelvoorbereiding onderbroken');
          }
        });
      }
      let announced = false;
      const monitor = {pairing, binding};
      while (!run.cancel.signal.aborted) {
        await adapter.step();
        run.monitor = adapter.status.applied ? monitor : null;
        this.status = adapter.status.applied ? (run.geometryFailed ? 'Officiële stand bevestigd · spelvoorbereiding onderbroken' : 'Officiële stand bevestigd') : 'Wacht op bevestiging van Unreal';
        if (adapter.status.applied && !announced) {
          announced = true;
          this.audit('Studio-stand bevestigd');
        }
        await delay(Math.max(adapter.config.pollMs, adapter.status.retryAfterMs || 0), null, {signal: run.cancel.signal});
      }
    })().catch(() => {
      if (!run.cancel.signal.aborted) {
        this.status = 'Koppeling gestopt · controleer rechten en Unreal-ontvangst';
        this.audit('Studio-koppeling onderbroken');
      }
    }).finally(async () => {
      const stopped = run.cancel.signal.aborted;
      run.cancel.abort();
      try {
        await Promise.all([run.geometryTask, run.sidecar?.close()]);
      } finally {
        this.#active = null;
        if (stopped) this.status = 'Niet gekoppeld';
      }
    });
    run.task.catch(() => this.audit('Sidecar kon niet gecontroleerd afsluiten'));
  }

  async stop() {
    const run = this.#active;
    if (!run) return;
    run.cancel.abort();
    await run.task;
  }

  async frame(role) {
    const monitor = this.#active?.monitor;
    if (!monitor) return null;
    const image = await readNativeFrame(monitor.pairing, monitor.binding, role);
    return this.#active?.monitor === monitor ? image : null;
  }
}

module.exports = {StudioBridge};
