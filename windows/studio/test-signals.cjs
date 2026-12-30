const fs = require('node:fs/promises');
const path = require('node:path');

async function assertIdle(obs) {
  const [record, stream, studio, special] = await Promise.all([
    obs.call('GetRecordStatus'), obs.call('GetStreamStatus'),
    obs.call('GetStudioModeEnabled'), obs.call('GetSpecialInputs'),
  ]);
  if (record.outputActive !== false || stream.outputActive !== false || studio.studioModeEnabled !== true) {
    throw Error('Start de beeldproef in de studiomodus, zonder lopende opname of uitzending.');
  }
  if (!special || Object.values(special).some(Boolean)) {
    throw Error('Schakel eerst de globale microfoon- en desktopbronnen van OBS uit.');
  }
}

// Only create new, local sources. A scene with the same name must already
// contain exactly this source. Never overwrite an operator's collection.
async function prepareTestSignals(obs, directory) {
  await assertIdle(obs);
  const initial = await obs.call('GetSceneList');
  if (!initial.currentProgramSceneUuid || !initial.currentPreviewSceneUuid) throw Error('Wacht op Program en Preview.');
  const {inputs} = await obs.call('GetInputList');
  const signals = [];
  for (const letter of ['A', 'B']) {
    const file = path.join(directory, `Vlampie-${letter}.mp4`);
    if (!(await fs.stat(file)).isFile()) throw Error('Het lokale testbeeld ontbreekt.');
    const sceneName = `Vlampie testbeeld ${letter}`;
    const inputName = `Vlampie testsignaal ${letter}`;
    const scene = initial.scenes.find(item => item.sceneName === sceneName);
    const input = inputs.find(item => item.inputName === inputName);
    if (scene || input) {
      const conflict = Error(`Controleer de bestaande OBS-bronnen van ${sceneName}. Er is niets overschreven.`);
      if (!scene || !input || input.inputKind !== 'ffmpeg_source') throw conflict;
      const {sceneItems} = await obs.call('GetSceneItemList', {sceneUuid: scene.sceneUuid});
      const {inputSettings} = await obs.call('GetInputSettings', {inputUuid: input.inputUuid});
      if (sceneItems.length !== 1 || sceneItems[0].sourceUuid !== input.inputUuid ||
          !sceneItems[0].sceneItemEnabled || inputSettings.local_file !== file || !inputSettings.looping ||
          inputSettings.is_local_file === false) throw conflict;
    }
    signals.push({sceneName, inputName, file, sceneUuid: scene?.sceneUuid});
  }
  for (const signal of signals) {
    if (signal.sceneUuid) continue;
    const {sceneName, inputName, file} = signal;
    const {sceneUuid} = await obs.call('CreateScene', {sceneName});
    signal.sceneUuid = sceneUuid;
    const {inputUuid} = await obs.call('CreateInput', {
      sceneUuid, inputName, inputKind: 'ffmpeg_source', sceneItemEnabled: true,
      inputSettings: {is_local_file: true, local_file: file, looping: true, restart_on_activate: false, close_when_inactive: false},
    });
    await obs.call('SetInputAudioMonitorType', {inputUuid, monitorType: 'OBS_MONITORING_TYPE_NONE'});
  }
  await assertIdle(obs);
  const {currentProgramSceneUuid} = await obs.call('GetSceneList');
  if (initial.currentProgramSceneUuid !== currentProgramSceneUuid) throw Error('Program is gewijzigd. Controleer de scènes.');
  const next = signals.find(signal => signal.sceneUuid !== currentProgramSceneUuid);
  await obs.prepareScene(next.sceneUuid);
  const result = await obs.call('GetSceneList');
  if (result.currentPreviewSceneUuid !== next.sceneUuid || result.currentProgramSceneUuid !== currentProgramSceneUuid) {
    throw Error('Preview is onbevestigd. Controleer de OBS-scènes.');
  }
  return {preview: next.sceneUuid, name: next.sceneName, scenes: result.scenes.map(({sceneUuid, sceneName}) => ({sceneUuid, sceneName}))};
}

module.exports = {prepareTestSignals};
