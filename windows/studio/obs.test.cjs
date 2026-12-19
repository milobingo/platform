const {createHash} = require('node:crypto');
const {once} = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const {WebSocketServer} = require('ws');
const {ObsControl} = require('./obs.cjs');

const hash = (value) => createHash('sha256').update(value).digest('base64');

async function fixture(t, requiresPassword = true) {
  const server = new WebSocketServer({host: '127.0.0.1', port: 0});
  const commands = [];
  const obs = new ObsControl();
  let recording = false;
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
      if (d.requestType === 'SetCurrentPreviewScene') previewUuid = d.requestData.sceneUuid;
      const response = {
        GetRecordStatus: {outputActive: recording, outputTimecode: '00:00:02.000'},
        GetStreamStatus: {outputActive: false}, GetStudioModeEnabled: {studioModeEnabled: true},
        GetCurrentProgramScene: {sceneName: 'Studio'}, GetCurrentPreviewScene: {sceneName: 'Plingo', sceneUuid: previewUuid},
        GetSceneList: {scenes: [{sceneName: 'Plingo', sceneUuid: 'plingo'}, {sceneName: 'Wide', sceneUuid: 'wide'}]},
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
  assert.deepEqual(await obs.status(), {
    recording: false, timecode: '00:00:02.000', streaming: false, preview: 'Plingo', program: 'Studio',
    width: 1280, height: 720, fps: 30, renderSkipped: 0, outputSkipped: 0,
  });
  await obs.project('preview');
  await obs.project('program');
  await obs.record(true);
  await obs.record(true);
  assert.deepEqual(await obs.record(false), {outputPath: 'recording.mkv'});
  assert.equal(commands.filter((name) => name === 'StartRecord').length, 1);
  assert.equal(commands.filter((name) => name === 'OpenVideoMixProjector').length, 2);
  assert.equal(commands.includes('StartStream'), false);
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
