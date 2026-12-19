const {mkdir} = require('node:fs/promises');
const {randomUUID} = require('node:crypto');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {setTimeout: delay} = require('node:timers/promises');
const {readGrant} = require('./control.cjs');

class StudioBridge {
  #active = null;
  status = 'Niet gekoppeld';

  constructor(directory, audit) {
    this.directory = directory;
    this.audit = audit;
  }

  async start(value, beforeAdapter) {
    if (this.#active) throw Error('Verbreek eerst de vorige koppeling.');
    const {token, ...binding} = readGrant(value);
    const run = {cancel: new AbortController(), sidecar: null, task: null};
    this.#active = run;
    this.status = 'Koppelt…';
    const pairing = path.join(this.directory, `${binding.gameId}-${binding.engineId}-${binding.generation}`);
    const nativeDirectory = path.join(pairing, 'native');
    const localTokenFile = path.join(pairing, `local-token-${randomUUID()}`);
    const paths = {localTokenFile, grantTokenFile: path.join(pairing, 'unused-grant-path'), sequenceFile: path.join(pairing, 'sequence.json')};
    run.task = (async () => {
      const {startSidecar, createAdapter} = await import(pathToFileURL(path.join(__dirname, 'dist-bridge', 'platform.mjs')).href);
      await mkdir(nativeDirectory, {recursive: true, mode: 0o700});
      run.cancel.signal.throwIfAborted();
      run.sidecar = await startSidecar({...binding, ...paths, origin: binding.environment, port: 0}, {grantToken: token});
      run.cancel.signal.throwIfAborted();
      await beforeAdapter(nativeDirectory);
      const adapter = await createAdapter({
        ...binding, nativeDirectory, localTokenFile,
        sidecarUrl: `http://127.0.0.1:${run.sidecar.port}/bridge`,
        journalFile: path.join(pairing, 'applied.json'),
      });
      let announced = false;
      while (!run.cancel.signal.aborted) {
        await adapter.step();
        this.status = adapter.status.applied ? 'Officiële stand bevestigd · 2D Program' : 'Wacht op bevestiging van Unreal';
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
      try {
        await run.sidecar?.close();
      } finally {
        this.#active = null;
        if (run.cancel.signal.aborted) this.status = 'Niet gekoppeld';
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
}

module.exports = {StudioBridge};
