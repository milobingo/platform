const {OBSWebSocket} = require('obs-websocket-js/json');

class ObsControl {
  #socket = null;
  #pending = null;

  async connect(port, password) {
    if (this.#pending) throw Error('OBS maakt al verbinding.');
    if (!Number.isInteger(port) || port < 1 || port > 65535 || typeof password !== 'string' || !password) {
      throw Error('Vul de WebSocket-poort en het wachtwoord van OBS in.');
    }
    await this.disconnect();
    const socket = new OBSWebSocket();
    this.#pending = socket;
    const timeout = setTimeout(() => socket.disconnect().catch(() => {}), 4000);
    try {
      let requiresPassword = false;
      socket.once('Hello', (hello) => { requiresPassword = Boolean(hello.authentication); });
      await socket.connect(`ws://127.0.0.1:${port}`, password, {rpcVersion: 1});
      if (!requiresPassword) {
        throw Error('Activeer wachtwoordauthenticatie in OBS.');
      }
      socket.once('ConnectionClosed', () => {
        if (this.#socket === socket) this.#socket = null;
      });
      if (this.#pending === socket) this.#socket = socket;
    } catch (error) {
      await socket.disconnect().catch(() => {});
      throw error;
    } finally {
      clearTimeout(timeout);
      if (this.#pending === socket) this.#pending = null;
    }
  }

  async disconnect() {
    const socket = this.#socket;
    this.#socket = null;
    await socket?.disconnect().catch(() => {});
  }

  async call(command, data) {
    if (!this.#socket) throw Error('Verbind eerst met OBS.');
    let timeout;
    try {
      return await Promise.race([
        this.#socket.call(command, data),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(Error('OBS antwoordt niet. Vernieuw status vóór een nieuwe opdracht.')), 4000);
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
  }

  async status() {
    if (!this.#socket) return null;
    const [record, stream, mode, program, video, statistics] = await Promise.all([
      this.call('GetRecordStatus'), this.call('GetStreamStatus'), this.call('GetStudioModeEnabled'),
      this.call('GetCurrentProgramScene'), this.call('GetVideoSettings'), this.call('GetStats'),
    ]);
    const preview = mode.studioModeEnabled ? await this.call('GetCurrentPreviewScene') : null;
    return {
      recording: record.outputActive, timecode: record.outputTimecode, streaming: stream.outputActive,
      preview: preview?.sceneName ?? preview?.currentPreviewSceneName ?? null,
      program: program.sceneName ?? program.currentProgramSceneName,
      width: video.outputWidth, height: video.outputHeight, fps: video.fpsNumerator / video.fpsDenominator,
      renderSkipped: statistics.renderSkippedFrames, outputSkipped: statistics.outputSkippedFrames,
    };
  }

  async project(role) {
    if (!['preview', 'program'].includes(role)) throw Error('Onbekende monitor.');
    if (role === 'preview' && !(await this.call('GetStudioModeEnabled')).studioModeEnabled) {
      throw Error('Schakel Studiomodus in OBS in om Preview te openen.');
    }
    await this.call('OpenVideoMixProjector', {videoMixType: `OBS_WEBSOCKET_VIDEO_MIX_TYPE_${role.toUpperCase()}`});
  }

  async record(active) {
    if ((await this.call('GetRecordStatus')).outputActive === active) return {};
    return this.call(active ? 'StartRecord' : 'StopRecord');
  }
}

module.exports = {ObsControl};
