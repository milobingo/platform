const byId = (id) => document.getElementById(id);
const set = (id, value) => { byId(id).textContent = value; };
const button = (action) => document.querySelector(`[data-action="${action}"]`);
let busy = false;
let refreshing = false;
let initialized = false;

if (location.hash === '#monitor') document.body.classList.add('monitor');

function feedback(message, error = false) {
  set('feedback', message);
  byId('feedback').classList.toggle('error', error);
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const {paths, processes, obs, obsPort, obsPasswordSaved, bridge} = await window.studio.status();
    set('unreal-path', paths.unreal || 'Selecteer de verpakte DuindorpLive.exe');
    set('obs-path', paths.obs || 'Selecteer obs64.exe');
    set('unreal-status', processes.unreal);
    set('obs-status', processes.obs);
    set('bridge-status', bridge);
    set('preview-title', obs?.preview || '—');
    set('program-title', obs?.program || '—');
    set('broadcast-state', obs ? `${obs.recording ? `Opname ${obs.timecode} · ` : ''}${obs.streaming ? 'OBS streamt' : 'OBS verbonden'}` : 'OBS niet verbonden');
    set('video-status', obs ? `${obs.width} × ${obs.height} · ${obs.fps.toFixed(2)} fps · Renderverlies ${obs.renderSkipped} · Uitvoerverlies ${obs.outputSkipped}` : 'Verbind OBS via de lokale WebSocket.');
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
  if (busy) return;
  busy = true;
  feedback('Bezig…');
  try {
    const {value, error} = await window.studio.action(name, data);
    feedback(error || value || 'Opdracht verwerkt.', Boolean(error));
  } catch {
    feedback('Opdracht geweigerd.', true);
  } finally {
    busy = false;
    await refresh();
  }
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (target) act(target.dataset.action);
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

refresh();
setInterval(refresh, 2500);
