const {createHash} = require('node:crypto');
const {once} = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const {WebSocketServer} = require('ws');
const {ObsControl} = require('./obs.cjs');
const {prepareTestSignals} = require('./test-signals.cjs');
const signalDirectory = require('node:path').join(__dirname, 'test-signals');

function localStudio() {
  const obs = new ObsControl();
  const actions = [];
  const inputs = [];
  const settings = new Map();
  const scenes = [{sceneUuid: 'original', sceneName: 'Regie'}];
  const state = {
    GetRecordStatus: {outputActive: false}, GetStreamStatus: {outputActive: false},
    GetStudioModeEnabled: {studioModeEnabled: true}, GetSpecialInputs: {},
    GetSceneList: {currentProgramSceneUuid: 'original', currentPreviewSceneUuid: 'original', scenes},
    GetInputList: {inputs},
  };
  obs.call = async (op, data) => {
    actions.push(op);
    if (Object.hasOwn(state, op)) return state[op];
    if (op === 'CreateScene') {
      const scene = {sceneName: data.sceneName, sceneUuid: 'id' + scenes.length};
      scenes.push(scene);
      return scene;
    }
    if (op === 'CreateInput') {
      const input = {inputName: data.inputName, inputKind: data.inputKind, inputUuid: 'in-' + data.sceneUuid};
      inputs.push(input);
      settings.set(input.inputUuid, data.inputSettings);
      return input;
    }
    if (op === 'SetInputAudioMonitorType') return assert.equal(data.monitorType, 'OBS_MONITORING_TYPE_NONE');
    if (op === 'GetInputSettings') return {inputSettings: settings.get(data.inputUuid)};
    if (op === 'GetSceneItemList') return {sceneItems: [{sourceUuid: 'in-' + data.sceneUuid, sceneItemEnabled: true}]};
    if (op === 'SetCurrentPreviewScene') { state.GetSceneList.currentPreviewSceneUuid = data.sceneUuid; return; }
    assert.fail('Unexpected OBS action: ' + op);
  };
  return {state, actions, settings, prepare: () => prepareTestSignals(obs, signalDirectory)};
}

test('local signals create two offline inputs and prepare only Preview, reusing verified scenes after a TAKE', async () => {
  const {state, actions, settings, prepare} = localStudio();
  const first = await prepare();
  assert.equal(first.name, 'Vlampie testbeeld A');
  assert.equal(state.GetSceneList.currentProgramSceneUuid, 'original');
  assert.equal(state.GetSceneList.currentPreviewSceneUuid, first.preview);
  assert.ok([...settings.values()].every(item => item.is_local_file && item.looping && item.local_file.startsWith(signalDirectory)));
  state.GetSceneList.currentProgramSceneUuid = first.preview;
  assert.equal((await prepare()).name, 'Vlampie testbeeld B');
  assert.equal(actions.filter(action => action === 'CreateScene').length, 2);
  assert.equal(actions.filter(action => action === 'CreateInput').length, 2);
  assert.equal(state.GetSceneList.currentProgramSceneUuid, first.preview);
});

test('offline signals reject active outputs, global audio devices, and non-studio mode before any edit', async () => {
  for (const [command, value] of Object.entries({
    GetRecordStatus: {outputActive: true}, GetStreamStatus: {outputActive: true},
    GetSpecialInputs: {mic1: 'Mic'}, GetStudioModeEnabled: {studioModeEnabled: false},
  })) {
    const {state, actions, prepare} = localStudio();
    state[command] = value;
    await assert.rejects(prepare(), /studiomodus|microfoon/);
    assert.ok(actions.every(action => action.startsWith('Get')));
  }
});

test('offline signals never replace a similarly named scene or a changed media source', async () => {
  const {state, settings, actions, prepare} = localStudio();
  state.GetSceneList.scenes.push({sceneName: 'Vlampie testbeeld B', sceneUuid: 'other'});
  await assert.rejects(prepare(), /overschreven/);
  assert.ok(actions.every(action => action.startsWith('Get')));
  state.GetSceneList.scenes.pop();
  await prepare();
  settings.get('in-id2').local_file = 'someone-else.mp4';
  actions.length = 0;
  await assert.rejects(prepare(), /overschreven/);
  assert.ok(actions.every(action => action.startsWith('Get')));
});

test('OBS may acknowledge the request before changing Preview, without repeating the request', async () => {
  const obs = new ObsControl();
  let writes = 0, reads = 0;
  const scenes = [{sceneUuid: 'one'}, {sceneUuid: 'two'}];
  obs.call = async (op) => {
    if (op === 'GetStudioModeEnabled') return {studioModeEnabled: true};
    if (op === 'SetCurrentPreviewScene') { writes++; return; }
    assert.equal(op, 'GetSceneList');
    return {scenes, currentPreviewSceneUuid: ++reads >= 3 ? 'two' : 'one', currentProgramSceneUuid: 'pgm'};
  };
  await obs.prepareScene('two');
  assert.equal(writes, 1);
  assert.equal(reads, 3);
});

test('unconfirmed preview, third-party selection and a changed program cannot arm TAKE', async () => {
  for (const [preview, program] of [['one','pgm'], ['operator','pgm'], ['two','other']]) {
    const obs = new ObsControl({requestTimeoutMs: 1});
    let writes = 0;
    obs.call = async op => {
      if (op === 'GetStudioModeEnabled') return {studioModeEnabled: true};
      if (op === 'SetCurrentPreviewScene') { writes++; return; }
      assert.equal(op, 'GetSceneList');
      return {scenes: [{sceneUuid: 'two'}], currentPreviewSceneUuid: writes ? preview : 'one',
        currentProgramSceneUuid: writes ? program : 'pgm'};
    };
    await assert.rejects(obs.prepareScene('two'), /onbevestigd/);
    assert.equal(writes, 1);
  }
});

const hash = (value) => createHash('sha256').update(value).digest('base64');

test('portable OBS waits for Program before enabling Studio Mode and verifies both mixes afterwards', async () => {
  const obs = new ObsControl();
  const calls = [];
  const state = {
    GetSceneList: {currentProgramSceneName: null, currentPreviewSceneName: 'Scène'},
    GetStudioModeEnabled: {studioModeEnabled: false},
    GetRecordStatus: {outputActive: false}, GetStreamStatus: {outputActive: false},
  };
  obs.call = async (command, data) => {
    calls.push([command, data]);
    return state[command];
  };
  const ready = () => obs.readyForStudio({ownedPortable: true});
  assert.equal(await ready(), false);
  assert.deepEqual(calls.map(([name]) => name), ['GetSceneList']);
  state.GetSceneList = {currentProgramSceneName: 'Scène', currentPreviewSceneName: null};
  assert.equal(await obs.readyForStudio(), true);
  for (const command of ['GetRecordStatus', 'GetStreamStatus']) {
    state[command].outputActive = true;
    assert.equal(await ready(), false);
    state[command].outputActive = false;
  }
  assert.equal(calls.some(([name]) => name.startsWith('Set')), false);
  assert.equal(await ready(), false);
  state.GetStudioModeEnabled.studioModeEnabled = true;
  assert.equal(await ready(), false);
  state.GetSceneList.currentPreviewSceneName = 'Scène';
  assert.equal(await ready(), true);
  assert.deepEqual(calls.filter(([name]) => !name.startsWith('Get')), [
    ['SetStudioModeEnabled', {studioModeEnabled: true}],
  ]);
});

async function fixture(t, requiresPassword = true) {
  const server = new WebSocketServer({host: '127.0.0.1', port: 0});
  const commands = [];
  const obs = new ObsControl();
  let recording = false;
  let streaming = false;
  let service = {};
  let previewUuid = 'plingo';
  server.on('connection', (socket) => {
    const challenge = {salt: 'test-salt', challenge: 'test-challenge'};
    socket.send(JSON.stringify({op: 0, d: {obsWebSocketVersion: '5.6.0', rpcVersion: 1,
      ...(requiresPassword ? {authentication: challenge} : {})}}));
    socket.on('message', (message) => {
      const {op, d} = JSON.parse(message);
      if (op === 1) {
        if (requiresPassword && d.authentication !== hash(hash('fixture-password' + challenge.salt) + challenge.challenge)) {
          socket.close(4009, 'Authentication failed');
          return;
        }
        socket.send(JSON.stringify({op: 2, d: {negotiatedRpcVersion: 1}}));
        return;
      }
      commands.push(d.requestType);
      if (d.requestType === 'StartRecord') recording = true;
      if (d.requestType === 'StopRecord') recording = false;
      if (d.requestType === 'StartStream') streaming = true;
      if (d.requestType === 'StopStream') streaming = false;
      if (d.requestType === 'SetStreamServiceSettings') service = d.requestData;
      if (d.requestType === 'SetCurrentPreviewScene') previewUuid = d.requestData.sceneUuid;
      const response = {
        GetRecordStatus: {outputActive: recording, outputTimecode: '00:00:02.000'},
        GetStreamStatus: {outputActive: streaming}, GetStudioModeEnabled: {studioModeEnabled: true},
        GetStreamServiceSettings: service,
        GetSceneList: {currentProgramSceneName: 'Studio', currentPreviewSceneName: 'Plingo', currentPreviewSceneUuid: previewUuid,
          scenes: [{sceneName: 'Plingo', sceneUuid: 'plingo'}, {sceneName: 'Wide', sceneUuid: 'wide'}]},
        GetVideoSettings: {outputWidth: 1280, outputHeight: 720, fpsNumerator: 30, fpsDenominator: 1},
        GetStats: {renderSkippedFrames: 0, outputSkippedFrames: 0},
        StopRecord: {outputPath: 'recording.mkv'},
      };
      socket.send(JSON.stringify({op: 7, d: {...d, requestStatus: {code: 100, result: true}, responseData: response[d.requestType]}}));
    });
  });
  t.after(async () => {
    await obs.disconnect();
    await new Promise((done) => server.close(done));
  });
  await once(server, 'listening');
  return {obs, port: server.address().port, commands};
}

test('authenticated OBS loopback reports independent scene roles and records once', async (t) => {
  const {obs, port, commands} = await fixture(t);
  await assert.rejects(obs.connect(port, 'wrong-password'));
  await obs.connect(port, 'fixture-password');
  const [dashboard, monitor] = await Promise.all([obs.status(), obs.status()]);
  assert.deepEqual(dashboard, {
    recording: false, timecode: '00:00:02.000', streaming: false, preview: 'Plingo', program: 'Studio',
    width: 1280, height: 720, fps: 30, renderSkipped: 0, outputSkipped: 0,
  });
  assert.deepEqual(monitor, dashboard);
  assert.equal(commands.filter((request) => request === 'GetStats').length, 1);
  await obs.project('preview');
  await obs.project('program');
  await obs.record(true);
  await obs.record(true);
  assert.deepEqual(await obs.record(false), {outputPath: 'recording.mkv'});
  assert.equal(commands.filter((name) => name === 'StartRecord').length, 1);
  assert.equal(commands.filter((name) => name === 'OpenVideoMixProjector').length, 2);
  assert.equal(commands.includes('StartStream'), false);
});

test('recording waits for confirmed OBS state and preserves the filename without repeating a command', async () => {
  const obs = new ObsControl();
  const commands = [];
  const reports = [false, false, true, true, true, false];
  obs.call = async (command) => {
    commands.push(command);
    if (command === 'GetRecordStatus') return {outputActive: reports.shift()};
    return command === 'StopRecord' ? {outputPath: 'local.mp4'} : {};
  };
  await obs.record(true);
  assert.deepEqual(await obs.record(false), {outputPath: 'local.mp4'});
  assert.deepEqual(reports, []);
  assert.deepEqual(commands.filter(name => name !== 'GetRecordStatus'), ['StartRecord', 'StopRecord']);
});

test('recording rejects an unconfirmed stop even when OBS returned a path', async () => {
  const obs = new ObsControl({requestTimeoutMs: 1});
  let stops = 0;
  obs.call = async (command) => {
    if (command === 'GetRecordStatus') return {outputActive: true};
    stops++;
    return {outputPath: 'pending.mp4'};
  };
  await assert.rejects(obs.record(false), /stoppen van de opname/);
  assert.equal(stops, 1);
});

test('OBS TAKE verifies the exact prepared preview immediately before transitioning', async (t) => {
  const {obs, port, commands} = await fixture(t);
  await obs.connect(port, 'fixture-password');
  await assert.rejects(obs.prepareScene('missing'), /niet beschikbaar/);
  await obs.prepareScene('wide');
  await assert.rejects(obs.take('plingo'), /Preview is gewijzigd/);
  assert.equal(commands.includes('TriggerStudioModeTransition'), false);
  await obs.take('wide');
  assert.equal(commands.filter((request) => request === 'TriggerStudioModeTransition').length, 1);
});

test('unprotected OBS control connections are rejected', async (t) => {
  const {obs, port} = await fixture(t, false);
  await assert.rejects(obs.connect(port, 'password-required'), /wachtwoordauthenticatie/);
  assert.equal(await obs.status(), null);
});

test('OBS WHIP starts only on the confirmed staging scene and clears its scoped credentials when stopped', async (t) => {
  const {obs, port, commands} = await fixture(t);
  await obs.connect(port, 'fixture-password');
  const bearerToken = 'synthetic-stage-ingress-token';
  const url = `https://milo-staging.dgwebservices.nl/whip/${bearerToken}`;
  const grant = {url, bearerToken};
  await assert.rejects(obs.startStagingStream({...grant, url: url.replace('milo-staging.', 'milo.')}, 'Studio'), /besloten/);
  await assert.rejects(obs.startStagingStream(grant, 'Another show'), /2D-stagingscène/);
  assert.equal(commands.includes('StartStream'), false);
  await obs.startStagingStream(grant, 'Studio');
  assert.equal((await obs.status()).streaming, true);
  await assert.rejects(obs.startStagingStream(grant, 'Studio'), /huidige OBS-uitvoer/);
  await obs.stopStagingStream();
  assert.equal((await obs.status()).streaming, false);
  assert.deepEqual((await obs.call('GetStreamServiceSettings')).streamServiceSettings, {server: '', bearer_token: ''});
  assert.equal(commands.filter((request) => request === 'StartStream').length, 1);
});
