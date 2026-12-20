const {OBSWebSocket} = require('obs-websocket-js/json');
const {setTimeout: delay} = require('node:timers/promises');
const {STAGING} = require('./control.cjs');

function stagingWhipSettings(value) {
  const {url, bearerToken} = value || {};
  const endpoint = URL.canParse(url) ? new URL(url) : null;
  if (!endpoint || endpoint.origin !== STAGING || endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
      typeof bearerToken !== 'string' || !/^[\x21-\x7e]{16,1024}$/.test(bearerToken) ||
      endpoint.pathname !== `/whip/${encodeURIComponent(bearerToken)}`) {
    throw Error('Gebruik de WHIP-gegevens van de eigen besloten staginguitzending.');
  }
  return {streamServiceType: 'whip_custom', streamServiceSettings: {server: endpoint.href, bearer_token: bearerToken}};
}

class ObsControl {
  #socket = null;
  #pending = null;
  #statusTask = null;

  constructor({requestTimeoutMs = 12000} = {}) {
    this.requestTimeoutMs = requestTimeoutMs;
  }

  get connected() { return this.#socket !== null; }

  async connect(port, password) {
    if (this.#pending) throw Error('OBS maakt al verbinding.');
    if (!Number.isInteger(port) || port < 1 || port > 65535 || typeof password !== 'string' || !password) {
      throw Error('Vul de WebSocket-poort en het wachtwoord van OBS in.');
    }
    const socket = new OBSWebSocket();
    this.#pending = socket;
    const timeout = setTimeout(() => socket.disconnect().catch(() => {}), 4000);
    try {
      await this.disconnect();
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
          timeout = setTimeout(() => reject(Error('OBS antwoordt niet. Vernieuw status vóór een nieuwe opdracht.')), this.requestTimeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
  }

  async status() {
    if (!this.#socket) return null;
    if (this.#statusTask?.socket === this.#socket) return this.#statusTask.result;
    const task = {socket: this.#socket, result: this.#readStatus()};
    this.#statusTask = task;
    try { return await task.result; } finally {
      if (this.#statusTask === task) this.#statusTask = null;
    }
  }

  async #readStatus() {
    const [record, stream, scenes, video, statistics] = await Promise.all([
      this.call('GetRecordStatus'), this.call('GetStreamStatus'), this.call('GetSceneList'),
      this.call('GetVideoSettings'), this.call('GetStats'),
    ]);
    return {
      recording: record.outputActive, timecode: record.outputTimecode, streaming: stream.outputActive,
      preview: scenes.currentPreviewSceneName ?? null,
      program: scenes.currentProgramSceneName ?? null,
      width: video.outputWidth, height: video.outputHeight, fps: video.fpsNumerator / video.fpsDenominator,
      renderSkipped: statistics.renderSkippedFrames, outputSkipped: statistics.outputSkippedFrames,
    };
  }

  async readyForStudio({ownedPortable = false} = {}) {
    const scenes = await this.call('GetSceneList');
    if (!scenes?.currentProgramSceneName) return false;
    if (!ownedPortable) return true;
    const {studioModeEnabled} = await this.call('GetStudioModeEnabled');
    if (studioModeEnabled) return Boolean(scenes.currentPreviewSceneName);
    if (studioModeEnabled !== false) return false;
    const [record, stream] = await Promise.all([this.call('GetRecordStatus'), this.call('GetStreamStatus')]);
    if (record?.outputActive !== false || stream?.outputActive !== false) return false;
    await this.call('SetStudioModeEnabled', {studioModeEnabled: true});
    // Wait for a fresh read of both mixes. This must never perform a TAKE.
    return false;
  }

  async project(role) {
    if (!['preview', 'program'].includes(role)) throw Error('Onbekende monitor.');
    if (role === 'preview' && !(await this.call('GetStudioModeEnabled')).studioModeEnabled) {
      throw Error('Schakel Studiomodus in OBS in om Preview te openen.');
    }
    await this.call('OpenVideoMixProjector', {videoMixType: `OBS_WEBSOCKET_VIDEO_MIX_TYPE_${role.toUpperCase()}`});
  }

  async scenes() {
    return (await this.call('GetSceneList')).scenes.map(({sceneName, sceneUuid}) => ({sceneName, sceneUuid}));
  }

  async prepareScene(sceneUuid) {
    if (!(await this.call('GetStudioModeEnabled')).studioModeEnabled) {
      throw Error('Schakel Studiomodus in OBS in om Preview klaar te zetten.');
    }
    const before = await this.call('GetSceneList');
    if (!before.scenes.some((scene) => scene.sceneUuid === sceneUuid)) throw Error('Deze OBS-scène is niet beschikbaar.');
    await this.call('SetCurrentPreviewScene', {sceneUuid});
    // OBS posts the scene change to its UI thread. A successful response may
    // still be followed by the old Preview. Never send the switch twice.
    const deadline = Date.now() + this.requestTimeoutMs;
    do {
      const current = await this.call('GetSceneList');
      if (current.currentProgramSceneUuid !== before.currentProgramSceneUuid) break;
      if (current.currentPreviewSceneUuid === sceneUuid) return;
      if (current.currentPreviewSceneUuid !== before.currentPreviewSceneUuid || Date.now() >= deadline) break;
      await delay(100);
    } while (Date.now() <= deadline);
    throw Error('Preview is onbevestigd. Controleer de OBS-scènes.');
  }

  async take(expectedPreview) {
    const {currentPreviewSceneUuid} = await this.call('GetSceneList');
    if (!expectedPreview || currentPreviewSceneUuid !== expectedPreview) {
      throw Error('Preview is gewijzigd. Controleer het beeld vóór TAKE.');
    }
    await this.call('TriggerStudioModeTransition');
  }

  async mixer() {
    const {inputs} = await this.call('GetInputList');
    const audio = await Promise.all(inputs.slice(0, 40).map(async ({inputName, inputUuid}) => {
      try {
        const [gain, mute, routing] = await Promise.all([
          this.call('GetInputVolume', {inputUuid}), this.call('GetInputMute', {inputUuid}),
          this.call('GetInputAudioTracks', {inputUuid}),
        ]);
        return {inputName, inputUuid, volumeDb: gain.inputVolumeDb, muted: mute.inputMuted, tracks: routing.inputAudioTracks};
      } catch {
        return null;
      }
    }));
    return audio.filter(Boolean);
  }

  async setAudio(inputUuid, change) {
    if (!(await this.mixer()).some(input => input.inputUuid === inputUuid)) throw Error('Deze OBS-audiobron is niet beschikbaar.');
    if (typeof change.muted === 'boolean') await this.call('SetInputMute', {inputUuid, inputMuted: change.muted});
    if (Number.isFinite(change.volumeDb) && change.volumeDb >= -60 && change.volumeDb <= 6) {
      await this.call('SetInputVolume', {inputUuid, inputVolumeDb: change.volumeDb});
    }
  }

  async record(active) {
    if ((await this.call('GetRecordStatus')).outputActive === active) return {};
    const result = await this.call(active ? 'StartRecord' : 'StopRecord');
    // OBS can return the filename while the muxer is still finalizing the MP4.
    // Observe the state change without resending the operator's command.
    const deadline = Date.now() + this.requestTimeoutMs;
    do {
      if ((await this.call('GetRecordStatus')).outputActive === active) return result;
      if (Date.now() >= deadline) break;
      await delay(200);
    } while (Date.now() <= deadline);
    throw Error(active ? 'OBS heeft de opnamestart nog niet bevestigd.' :
      'OBS heeft het stoppen van de opname nog niet bevestigd.');
  }

  async startStagingStream(grant, expectedScene) {
    const config = stagingWhipSettings(grant);
    const {currentProgramSceneName} = await this.call('GetSceneList');
    if (!expectedScene || currentProgramSceneName !== expectedScene || (await this.call('GetStreamStatus')).outputActive) {
      throw Error('Controleer eerst de bevestigde 2D-stagingscène en de huidige OBS-uitvoer.');
    }
    await this.call('SetStreamServiceSettings', config);
    await this.call('StartStream');
  }

  async stopStagingStream() {
    const {streamServiceType, streamServiceSettings} = await this.call('GetStreamServiceSettings');
    if (streamServiceType !== 'whip_custom') throw Error('OBS gebruikt een andere uitzendservice.');
    stagingWhipSettings({url: streamServiceSettings.server, bearerToken: streamServiceSettings.bearer_token});
    if ((await this.call('GetStreamStatus')).outputActive) await this.call('StopStream');
    if (!(await this.call('GetStreamStatus')).outputActive) {
      await this.call('SetStreamServiceSettings', {streamServiceType, streamServiceSettings: {server: '', bearer_token: ''}});
    }
  }
}

module.exports = {ObsControl, stagingWhipSettings};
