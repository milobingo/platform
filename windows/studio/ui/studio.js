const byId = (id) => document.getElementById(id);
const set = (id, value) => { byId(id).textContent = value; };
const button = (action) => document.querySelector(`[data-action="${action}"]`);
let busy = false;
let refreshing = false;
let initialized = false;
let expectedPreview = null;
const frameIds = new Map();
let readingFrames = false;

if (location.hash === '#monitor') document.body.classList.add('monitor');

function feedback(message, error = false) {
  set('feedback', message);
  byId('feedback').classList.toggle('error', error);
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const {paths, processes, obs, obsPort, obsManaged, obsPasswordSaved, bridge, compositor, desktopOnly, paired} = await window.studio.status();
    set('environment', desktopOnly ? 'LOKALE REGIE · BESLOTEN STAGING · ZONDER MEEGELEVERDE 3D-SPELER' : 'BESLOTEN STAGING');
    set('unreal-path', paths.unreal || 'De 3D-speler ontbreekt in deze testversie. De lokale OBS-proef is beschikbaar.');
    button('start-unreal').disabled = button('restart-unreal').disabled = button('stop-unreal').disabled = !paths.unreal;
    set('obs-path', paths.obs || 'Selecteer obs64.exe');
    set('unreal-status', processes.unreal);
    set('obs-status', processes.obs);
    set('bridge-status', bridge);
    set('compositor-status', compositor.status);
    byId('obs-websocket-config').hidden = obsManaged;
    byId('test-signals').hidden = !obsManaged || paired || compositor.active;
    button('obs-test-signals').disabled = Boolean(obs?.recording || obs?.streaming);
    set('preview-label', paired ? 'Native Preview' : 'OBS Preview');
    set('program-label', paired ? 'Native uitvoer' : 'OBS Program');
    byId('livekit-config').hidden = !obsManaged;
    byId('start-livekit').disabled = !obs || !compositor.active || obs.streaming;
    button('stop-staging-stream').disabled = !obs?.streaming;
    button('stop-compositor').disabled = !compositor.active;
    if (compositor.active) {
      expectedPreview = null;
      button('take-scene').disabled = true;
    }
    set('preview-title', obs?.preview || '—');
    set('program-title', obs?.program || '—');
    set('broadcast-state', obs ? `${obs.recording ? `Opname ${obs.timecode} · ` : ''}${obs.streaming ? 'OBS streamt' : 'OBS verbonden'}` : 'OBS niet verbonden');
    set('video-status', obs ? `${obs.width} × ${obs.height} · ${obs.fps.toFixed(2)} fps · Renderverlies ${obs.renderSkipped} · Uitvoerverlies ${obs.outputSkipped}` :
      (obsManaged ? 'Start OBS of zet direct een testbeeld klaar.' : 'Verbind OBS via de lokale WebSocket.'));
    button('start-record').disabled = !obs || obs.recording;
    button('stop-record').disabled = !obs?.recording;
    button('obs-preview').disabled = !obs?.preview;
    button('obs-program').disabled = !obs?.program;
    if (!initialized) {
      byId('obs-port').value = obsPort;
      byId('obs-remember').checked = obsPasswordSaved;
      feedback('Lokale regie beschikbaar.');
      initialized = true;
    }
  } catch {
    feedback('Kan de lokale status niet ophalen.', true);
  } finally {
    refreshing = false;
  }
}

async function act(name, data) {
  if (busy) return undefined;
  busy = true;
  feedback('Bezig…');
  try {
    const {value, error} = await window.studio.action(name, data);
    feedback(error || (typeof value === 'string' ? value : 'Opdracht verwerkt.'), Boolean(error));
    return error ? undefined : {value};
  } catch {
    feedback('Opdracht geweigerd.', true);
  } finally {
    busy = false;
    await refresh();
  }
}

async function showMixer() {
  const result = await act('obs-mixer');
  if (!result) return;
  byId('mixer').replaceChildren(...result.value.map(input => {
    const row = document.createElement('div');
    row.className = 'row';
    const name = document.createElement('strong');
    const channels = Object.keys(input.tracks).filter(track => input.tracks[track]);
    name.textContent = `${input.inputName} · Track ${channels.join(', ') || 'uit'}`;
    const gain = document.createElement('input');
    gain.type = 'range';
    gain.min = '-60';
    gain.max = '6';
    gain.step = '1';
    gain.value = input.volumeDb;
    gain.setAttribute('aria-label', `Niveau ${input.inputName} in dB`);
    gain.addEventListener('change', () => act('obs-audio', {inputUuid: input.inputUuid, volumeDb: gain.valueAsNumber}));
    const mute = document.createElement('button');
    mute.textContent = input.muted ? 'Geluid aan' : 'Dempen';
    mute.addEventListener('click', async () => {
      if (await act('obs-audio', {inputUuid: input.inputUuid, muted: !input.muted})) await showMixer();
    });
    row.append(name, gain, mute);
    return row;
  }));
}

function showScenes(scenes) {
  byId('obs-scenes').replaceChildren(...scenes.map(scene => new Option(scene.sceneName, scene.sceneUuid)));
  button('prepare-scene').disabled = scenes.length === 0;
}

document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const {action} = target.dataset;
  if (action === 'refresh-mixer') return showMixer();
  if (action === 'obs-test-signals') {
    expectedPreview = null;
    button('take-scene').disabled = true;
    const result = await act(action);
    if (result) {
      showScenes(result.value.scenes);
      expectedPreview = result.value.preview;
      byId('obs-scenes').value = expectedPreview;
      button('take-scene').disabled = false;
      feedback(`${result.value.name} staat klaar. Controleer OBS Preview, druk op TAKE en start dan een lokale opname.`);
    }
  } else if (action === 'refresh-scenes') {
    const result = await act('obs-scenes');
    if (result) showScenes(result.value);
  } else if (action === 'prepare-scene') {
    const scene = byId('obs-scenes').value;
    expectedPreview = null;
    button('take-scene').disabled = true;
    if (await act('obs-prepare', scene)) {
      expectedPreview = scene;
      button('take-scene').disabled = false;
    }
  } else if (action === 'take-scene') {
    if (await act('obs-take', expectedPreview)) {
      expectedPreview = null;
      button('take-scene').disabled = true;
    }
  } else await act(action);
});

byId('obs-config').addEventListener('submit', (event) => {
  event.preventDefault();
  const password = byId('obs-password');
  act('obs-connect', {port: byId('obs-port').valueAsNumber, password: password.value, remember: byId('obs-remember').checked});
  password.value = '';
});

byId('bridge-config').addEventListener('submit', (event) => {
  event.preventDefault();
  const grant = byId('bridge-grant');
  act('start-bridge', grant.value);
  grant.value = '';
});

byId('compositor-config').addEventListener('submit', (event) => {
  event.preventDefault();
  const grant = byId('compositor-grant');
  const prepare = event.submitter?.value === 'prepare';
  act('configure-compositor', {raw: grant.value, prepare});
  if (!prepare) grant.value = '';
});

byId('livekit-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const grant = byId('livekit-grant');
  act('start-staging-stream', grant.value);
  grant.value = '';
});

refresh();
setInterval(refresh, 2500);

setInterval(async () => {
  if (readingFrames || document.hidden) return;
  readingFrames = true;
  try {
    await Promise.all(['preview', 'programme'].map(async role => {
      const image = byId(`native-${role}`);
      const frame = await window.studio.nativeFrame(role, frameIds.get(role)).catch(() => null);
      if (!frame) {
        image.hidden = true;
        image.removeAttribute('src');
        frameIds.delete(role);
      } else if (frame.image) {
        frameIds.set(role, frame.id);
        image.src = frame.image;
        image.hidden = false;
      }
    }));
  } finally { readingFrames = false; }
}, 180);
