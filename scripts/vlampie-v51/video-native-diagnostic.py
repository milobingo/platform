#!/usr/bin/env python3
"""Bounded local native V5.1 renderer/independent-preview diagnostic.

This never uses staging APIs, provider credentials, audio or an official result.
All writes are in a fresh private runtime. Its JSONL counts actual completed
source frames, not a configured frame rate. The game state stays empty.
"""
import argparse
import copy
import hashlib
import json
import os
import pathlib
import shutil
import signal
import statistics
import subprocess
import time
import uuid

PROJECT = pathlib.Path('/tmp/vlampie-v51-native-20261216/project')
ENGINE = pathlib.Path('/workspace/Vlampie/apps/UE_5.9.0-preview-2')
LOADER = '/tmp/vlampie-v5-vulkan-loader-20261215/deps/usr/lib/x86_64-linux-gnu'
SEED = pathlib.Path('/tmp/vlampie-v5-vsm-ab-tools-20261215/ddc-seed')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def atomic(path, value):
    temp = path.with_suffix('.tmp')
    raw = json.dumps(value, separators=(',', ':')).encode()
    fd = os.open(temp, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(raw)
    os.replace(temp, path)


def cadence(samples):
    unique = []
    for item in samples:
        if not unique or item['sequence'] != unique[-1]['sequence']:
            if unique:
                require(item['captureId'] == unique[-1]['captureId'] and item['sequence'] > unique[-1]['sequence'], 'Capture was replaced or went backwards')
            unique.append(item)
    if len(unique) < 2:
        return {'observedFrames': len(unique), 'measured': False}
    intervals = sorted(b['capturedAt'] - a['capturedAt'] for a, b in zip(unique, unique[1:]))
    elapsed = (unique[-1]['capturedAt'] - unique[0]['capturedAt']) / 1000
    return {'measured': True, 'observedFrames': len(unique), 'measurementSeconds': elapsed,
            'observedCompletedFps': (len(unique) - 1) / elapsed,
            'sourceSequenceDelta': unique[-1]['sequence'] - unique[0]['sequence'],
            'nativeDroppedDelta': unique[-1]['droppedFrames'] - unique[0]['droppedFrames'],
            'intervalMs': {name: intervals[int((len(intervals) - 1) * fraction)] for name, fraction in [('p50', .5), ('p95', .95), ('p99', .99), ('max', 1)]},
            'receiverMeasurement': False}


def validate_frame(frame, binding, build, role, now):
    require(frame.get('role') == role and frame.get('audio') is False, 'Capture role/audio differs')
    require(all(frame.get(key) == binding[key] for key in ['gameId', 'engineId', 'generation', 'environment']), 'Capture binding differs')
    require(frame.get('nativeBuildSha256') == build and frame.get('width') == (640 if role == 'preview' else 1280) and frame.get('height') == (360 if role == 'preview' else 720), 'Build/resolution differs')
    require(type(frame.get('sequence')) is int and frame['sequence'] > 0 and frame.get('slot') == frame['sequence'] % 3, 'Sequence/ring differs')
    require(frame.get('capturedAt', 0) <= frame.get('writtenAt', 0) <= now + 50 and 0 <= now - frame['capturedAt'] <= 500 and now < frame['expiresAt'], 'Completed frame not fresh')
    return frame


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--runtime', required=True)
    p.add_argument('--native-project', choices=[str(PROJECT), '/tmp/vlampie-v51-baseline-20261216/project', '/tmp/vlampie-v51-nanite-candidate-20261216/project'], default=str(PROJECT))
    p.add_argument('--case82', action='store_true')
    p.add_argument('--result-incidents', action='store_true')
    p.add_argument('--preview', action='store_true')
    p.add_argument('--shadow-queue', action='store_true')
    p.add_argument('--render-fps', type=int, choices=[30, 60], default=30)
    p.add_argument('--full-grand', action='store_true')
    p.add_argument('--camera-incidents', action='store_true')
    p.add_argument('--call-effects', action='store_true')
    p.add_argument('--execute-local-only', action='store_true')
    p.add_argument('--cold', action='store_true')
    p.add_argument('--cache-seed', choices=[str(SEED), '/tmp/vlampie-v51-video-baseline-cold-20261216/ddc', '/tmp/vlampie-v51-video-B4-static-A2-20261216/ddc', '/tmp/vlampie-v51-nanite-candidate-20261216/ddc', '/tmp/vlampie-v51-video-B5-original-A-queue32-cold-grand-case82-20261216/ddc'], default=str(SEED))
    p.add_argument('--shadow-group', choices=['rect-lights','spot-lights','directional-lights','static-studio'])
    a = p.parse_args()
    root = pathlib.Path(a.runtime)
    project = pathlib.Path(a.native_project)
    require(project.resolve() == project, 'Canonical separate native project required')
    require(str(root).startswith('/tmp/vlampie-v51-video-') and root.resolve() == root and not root.exists(), 'A new isolated private runtime is required')
    require(os.getuid() == 1000, 'Run as the studio user, never root')
    receipt = json.loads((project / 'Platform-V5-Build-Receipt.json').read_text())
    build = digest(project / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so')
    require(receipt.get('compiled') is True and build == receipt['binary']['sha256'], 'Native build receipt differs')
    for item in receipt['source']:
        require(digest(project / item['path']) == item['sha256'], 'Native source differs')
    for process in pathlib.Path('/proc').iterdir():
        if process.name.isdigit():
            try:
                require(not (process.stat().st_uid == 1000 and b'-VlampiePlatformV5' in (process / 'cmdline').read_bytes().split(b'\0')), 'Another own renderer is active')
            except (FileNotFoundError, PermissionError, ProcessLookupError):
                pass
    if not a.execute_local_only:
        print(json.dumps({'preflightPassed': True, 'build': build, 'preview': a.preview, 'started': False, 'api': False}))
        return
    os.umask(0o077)
    root.mkdir(mode=0o700)
    for name in ['ipc', 'capture', 'preview-capture', 'xdg']:
        (root / name).mkdir(mode=0o700)
    if not a.cold:
        shutil.copytree(pathlib.Path(a.cache_seed), root / 'ddc')
    else:
        (root / 'ddc').mkdir(mode=0o700)
    binding = {'version': 1, 'profile': 'duindorp-v22', 'gameId': str(uuid.uuid4()), 'engineId': str(uuid.uuid4()), 'generation': 1, 'environment': 'staging'}
    case_template = None
    if a.case82:
        case_template = json.loads(pathlib.Path('/tmp/vlampie-v5-vsm-ab-baseline1-20261215/ipc/private-result-v5.json').read_text())
        require(case_template['privateResult']['gameCode'] == 'case' and case_template['artifact']['sha256'] == 'ab98957d8983cc0d866dd58d9b8cdf7af0632b1f1eba7f33865cb06a34387875', 'Only the preserved fictitious offline Case82 is allowed')
        binding['gameId'] = case_template['privateResult']['gameId']
    atomic(root / 'ipc/binding-v5.json', binding)
    session, epoch = str(uuid.uuid4()), case_template['privateResult']['epoch'] if case_template else str(uuid.uuid4())
    sequence = revision = 0
    active_move = None
    result_cue = None
    call_effect = None
    snapshot = {'version': {'game': 1, 'studio': 1}, 'roundIndex': 0, 'round': 1, 'goalIndex': 0, 'goal': 1, 'epoch': epoch,
                'drawn': [], 'lastNumber': None, 'commitId': None, 'scene': 'standby', 'hold': None, 'camera': 'wide', 'preview': 'host',
                'previewMove': None, 'cameraMove': None, 'audio': {'speaking': False, 'mouth': 0}, 'result': None}
    expiry = time.monotonic() + 1200
    logs = open(root / 'native-stdout.log', 'xb')
    argv = [str(ENGINE / 'Engine/Binaries/Linux/UnrealEditor'), str(project / 'DuindorpLive.uproject'), '-game', '-VlampiePlatformV5', '-VlampieV51Diagnostics',
            '-VlampiePlatformDirectory=' + str(root / 'ipc'), '-VlampiePlatformCaptureDirectory=' + str(root / 'capture'),
            '-RenderOffScreen', '-ForceRes', '-Windowed', '-ini:Engine:[SystemSettings]:r.DefaultBackBufferPixelFormat=0',
            '-ini:Engine:[/Script/Engine.RendererSettings]:r.DefaultBackBufferPixelFormat=0', '-vulkan', '-UseGlobalVulkanLoader',
            '-DDC=(EnginePak=InstalledEnginePak,VlampieLocal=(Type=FileSystem,Path=' + str(root / 'ddc') + ',DeleteUnused=false,PromptIfMissing=false,DeprecationWarning=false))',
            '-DDC-NoDefaultGraph', '-DDC-ForceMemoryCache', '-nosound', '-NoSplash', '-Unattended', '-NoMessaging', '-NoZenAutoLaunch', '-notraceserver', '-traceautostart=0',
            '-ResX=1280', '-ResY=720', '-ExecCmds=t.MaxFPS ' + str(a.render_fps), '-stdout', '-FullStdOutLogOutput', '-abslog=' + str(root / 'native-vulkan.log')]
    if a.shadow_group:
        argv += ['-VlampieV51OfflineDiagnostic', '-VlampieV51ShadowDiagnosticGroup=' + a.shadow_group]
    if a.preview:
        argv.append('-VlampiePlatformPreviewCaptureDirectory=' + str(root / 'preview-capture'))
    if a.shadow_queue:
        require(project == PROJECT, 'Only the separate B5 original-assets queue candidate is supported')
        argv.append('-VlampieV51ShadowQueue')
    env = {'HOME': '/home/ubuntu', 'PATH': '/usr/bin:/bin', 'XDG_RUNTIME_DIR': str(root / 'xdg'), 'LD_LIBRARY_PATH': LOADER + ':/usr/lib/x86_64-linux-gnu'}
    proc = subprocess.Popen(argv, env=env, stdout=logs, stderr=subprocess.STDOUT, start_new_session=True)
    atomic(root / 'intent.json', {'version': 1, 'pid': proc.pid, 'startedAt': int(time.time() * 1000), 'argv': argv, 'nativeBuildSha256': build, 'api': False, 'officialServerResult': False, 'localAudio': False})
    stop = False
    def finish(_sig, _frame):
        nonlocal stop
        stop = True
    signal.signal(signal.SIGTERM, finish)
    signal.signal(signal.SIGINT, finish)
    rows = open(root / 'capture-samples.jsonl', 'x')
    stages = []
    next_packet = 0
    def packet(commands=None, recovery=False):
        nonlocal sequence, revision, next_packet
        sequence += 1
        revision += bool(commands)
        snapshot['version']['studio'] = 1 + revision
        if active_move:
            elapsed = active_move['positionMs'] if active_move.get('paused') else min(active_move['durationMs'], max(0, round((time.monotonic() - active_move['started']) * 1000)))
            status = active_move.get('status') or ('paused' if active_move.get('paused') else 'finished' if elapsed == active_move['durationMs'] else 'running')
            snapshot['cameraMove'] = {'id': active_move['id'], 'move': active_move['move'], 'status': status, 'positionMs': elapsed, 'durationMs': active_move['durationMs']}
        now = int(time.time() * 1000)
        if call_effect:
            elapsed = max(0, now - call_effect['startedAt'])
            snapshot['callMagic'] = {**call_effect, 'elapsedMs': elapsed} if elapsed < call_effect['durationMs'] else None
            # Explicit local-only envelope stub, never a provider/audio sample.
            snapshot['audio'] = {'owner': 'existing-output', 'speaking': elapsed < call_effect['durationMs'], 'mouth': .65 if elapsed < call_effect['durationMs'] else 0}
        atomic(root / 'ipc/platform-v5.json', {**binding, 'brandId': 'vlampie', 'sessionId': session, 'sequence': sequence, 'issuedAt': now, 'expiresAt': now + 10000,
               'recovery': recovery, 'replayAudio': False, 'programmeSource': '2d', 'snapshot': copy.deepcopy(snapshot), 'commands': commands or [], **({'resultPresentation': result_cue} if result_cue else {})})
        next_packet = time.monotonic() + .25
    def command(kind, payload):
        return {'id': str(uuid.uuid4()), 'type': kind, 'payload': payload, 'recovered': False}
    def observe(seconds, stage):
        started = time.monotonic()
        samples = {'programme': [], 'preview': []}
        seen = {'programme': None, 'preview': None}
        image_saved = set()
        while not stop and time.monotonic() - started < seconds and time.monotonic() < expiry:
            require(proc.poll() is None, 'Renderer exited')
            if time.monotonic() >= next_packet:
                packet()
            for role, folder in [('programme', 'capture'), ('preview', 'preview-capture')]:
                try:
                    frame = json.loads((root / folder / 'frame.json').read_text())
                    validate_frame(frame, binding, build, role, int(time.time() * 1000))
                    if frame['sequence'] != seen[role]:
                        samples[role].append(frame)
                        rows.write(json.dumps({'stage': stage, 'observedAt': int(time.time() * 1000), **frame}) + '\n')
                        seen[role] = frame['sequence']
                        image_key = role + '-' + stage
                        if time.monotonic() - started > seconds / 2 and image_key not in image_saved:
                            before = (root / folder / 'frame.json').read_bytes()
                            raw = (root / folder / frame['file']).read_bytes()
                            if json.loads(before) == frame and before == (root / folder / 'frame.json').read_bytes() and len(raw) == frame['width'] * frame['height'] * 4:
                                from PIL import Image
                                image = Image.frombytes('RGBA', (frame['width'], frame['height']), raw, 'raw', 'BGRA' if frame['pixelFormat'] == 'BGRA8' else 'RGBA').convert('RGB')
                                image.save(root / (image_key + '.jpg'), 'JPEG', quality=95)
                                atomic(root / (image_key + '-image.json'), {'frame': frame, 'observedAt': int(time.time() * 1000), 'jpegSha256': digest(root / (image_key + '.jpg'))})
                                if role == 'programme':
                                    atomic(root / ('receipt-' + stage + '-mid.json'), json.loads((root / 'ipc/response-v5.json').read_text()))
                                image_saved.add(image_key)
                except (FileNotFoundError, json.JSONDecodeError, ValueError):
                    pass
            time.sleep(.005)
        rows.flush()
        os.fsync(rows.fileno())
        result = {'stage': stage, 'durationSeconds': time.monotonic() - started, 'source': {role: cadence(data) for role, data in samples.items()}}
        stages.append(result)
        atomic(root / ('stage-' + stage + '.json'), result)
        return samples
    try:
        startup_deadline = time.monotonic() + 600
        while time.monotonic() < startup_deadline and not stop:
            packet(recovery=True)
            time.sleep(.25)
            try:
                r = json.loads((root / 'ipc/response-v5.json').read_text())
                f = json.loads((root / 'capture/frame.json').read_text())
                validate_frame(f, binding, build, 'programme', int(time.time() * 1000))
                if r.get('status') == 'applied' and r.get('nativeBuildSha256') == build:
                    break
            except (FileNotFoundError, json.JSONDecodeError, ValueError):
                pass
        else:
            raise RuntimeError('No fresh completed frame before bounded startup deadline')
        observe(30, 'empty-studio')
        if a.preview:
            # A prepared moving camera must have a separate real capture while
            # Program stays on its current wide shot. This is not a TAKE.
            atomic(root / 'receipt-preview-independent-before.json', json.loads((root / 'ipc/response-v5.json').read_text()))
            preview_move_id = str(uuid.uuid4())
            snapshot['previewMove'] = {'id': preview_move_id, 'move': 'grand-intro', 'positionMs': 0, 'durationMs': 45000}
            packet([command('camera.move.prepare', {'moveId': preview_move_id, 'move': 'grand-intro'})])
            observe(20, 'preview-independent-grand-intro')
            atomic(root / 'receipt-preview-independent-after.json', json.loads((root / 'ipc/response-v5.json').read_text()))
            snapshot['previewMove'] = None
            packet()
        if a.full_grand:
            for move, duration in [('grand-opening', 30000), ('grand-intro', 45000), ('grand-finale', 20000)]:
                move_id = str(uuid.uuid4())
                snapshot['previewMove'] = {'id': move_id, 'move': move, 'positionMs': 0, 'durationMs': duration}
                packet([command('camera.move.prepare', {'moveId': move_id, 'move': move})])
                observe(1, move + '-prepare')
                active_move = {'id': move_id, 'move': move, 'durationMs': duration, 'started': time.monotonic()}
                packet([command('camera.move.take', {'moveId': move_id, 'move': move, 'durationMs': duration})])
                observe(duration / 1000 + 1, move)
                atomic(root / ('receipt-' + move + '.json'), json.loads((root / 'ipc/response-v5.json').read_text()))
                active_move = None
                snapshot['cameraMove'] = None
        if case_template:
            private = copy.deepcopy(case_template['privateResult'])
            artifact = copy.deepcopy(case_template['artifact'])
            source = pathlib.Path(artifact['path'])
            require(digest(source) == artifact['sha256'], 'The fixed offline Case82 geometry changed')
            destination = root / 'ipc/results' / private['id']
            destination.mkdir(parents=True, mode=0o700)
            (root / 'ipc/results').chmod(0o700)
            shutil.copyfile(source, destination / 'geometry.bin')
            (destination / 'geometry.bin').chmod(0o600)
            artifact['path'] = str(destination / 'geometry.bin')
            now = int(time.time() * 1000)
            atomic(root / 'ipc/private-result-v5.json', {**binding, 'brandId': 'vlampie', 'sessionId': session,
                'sequence': sequence + 1, 'issuedAt': now, 'expiresAt': now + 10000,
                'privateResult': private, 'artifact': artifact})
            deadline = time.monotonic() + 8
            while time.monotonic() < deadline:
                packet()
                time.sleep(.1)
                ready = root / 'ipc/private-result-response-v5.json'
                if ready.exists() and json.loads(ready.read_text()).get('status') == 'loaded':
                    break
            else:
                raise RuntimeError('The same offline Case82 did not load privately')
            snapshot['scene'] = 'minigame'
            winner = next(e for e in private['entrants'] if e['id'] == private['winnerId'])
            snapshot['result'] = {'id': private['resultId'], 'acknowledged': True, 'presenting': True,
                                  'winner': {'name': winner['label'], 'ticket': winner['ticket']}}
            result_cue = {'id': private['id'], 'resultId': private['resultId'], 'mode': 'start'}
            packet()
            observe(83, 'case82')
            atomic(root / 'receipt-case82-last.json', json.loads((root / 'ipc/response-v5.json').read_text()))
            if a.result_incidents:
                # This is the preserved fictitious LOCAL geometry, never an
                # official result. Inspect actual component-build counters.
                ended = json.loads((root / 'ipc/response-v5.json').read_text())['resultState']
                require(ended['finalFrameApplied'] and ended['geometryBuilds'] == 1, 'First reveal rebuilt its already prepared native geometry')
                snapshot['result']['presenting'] = False
                packet()
                observe(1, 'result-hidden')
                snapshot['result']['presenting'] = True
                result_cue['mode'] = 'continue'
                packet()
                observe(1, 'result-restored')
                restored = json.loads((root / 'ipc/response-v5.json').read_text())['resultState']
                require(restored['frame'] == ended['frame'] and restored['geometryBuilds'] == 1 and restored['geometryRewinds'] == 1, 'Restoring the same validated result rebuilt or restarted it')
                now = int(time.time() * 1000)
                atomic(root / 'ipc/private-result-v5.json', {**binding, 'brandId': 'vlampie', 'sessionId': session,
                    'sequence': sequence + 1, 'issuedAt': now, 'expiresAt': now + 10000, 'privateResult': private, 'artifact': artifact})
                observe(1, 'result-duplicate-preparation')
                duplicate = json.loads((root / 'ipc/response-v5.json').read_text())['resultState']
                require(duplicate['geometryBuilds'] == 1 and duplicate['frame'] == ended['frame'], 'Duplicate preparation rebuilt or replayed native geometry')
                # A genuinely different local result must clear the old frame
                # state and build again. Keep the same validated geometry,
                # canonical winner index and isolated fixture; change identity.
                private = copy.deepcopy(private)
                private['id'], private['resultId'] = str(uuid.uuid4()), str(uuid.uuid4())
                canonical = {key: private[key] for key in ['mode', 'version', 'id', 'profile', 'gameId', 'resultId', 'roundIndex', 'goalIndex', 'epoch', 'gameCode', 'winnerId', 'seed', 'preparedAt', 'durationSeconds', 'entrants']}
                canonical['entrants'] = [{key: entry[key] for key in ['id', 'label', 'ticket']} for entry in private['entrants']]
                artifact = {**artifact, 'preparationHash': hashlib.sha256(json.dumps(canonical, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()}
                snapshot['result'] = None
                result_cue = None
                packet()
                now = int(time.time() * 1000)
                atomic(root / 'ipc/private-result-v5.json', {**binding, 'brandId': 'vlampie', 'sessionId': session,
                    'sequence': sequence + 1, 'issuedAt': now, 'expiresAt': now + 10000, 'privateResult': private, 'artifact': artifact})
                deadline = time.monotonic() + 8
                while time.monotonic() < deadline:
                    packet()
                    time.sleep(.1)
                    current = json.loads((root / 'ipc/response-v5.json').read_text())['resultState']
                    if current['loaded'] and current['presentationId'] == private['id']:
                        break
                else:
                    raise RuntimeError('The distinct local result did not load')
                require(current['geometryBuilds'] == 2 and not current['visible'] and not current['released'] and current['frame'] == -1, 'A different result reused or exposed the previous result state')
                atomic(root / 'receipt-result-new-hidden.json', json.loads((root / 'ipc/response-v5.json').read_text()))
                snapshot['result'] = {'id': private['resultId'], 'acknowledged': True, 'presenting': True, 'winner': {'name': winner['label'], 'ticket': winner['ticket']}}
                result_cue = {'id': private['id'], 'resultId': private['resultId'], 'mode': 'start'}
                packet()
                observe(2, 'result-new-start')
                current = json.loads((root / 'ipc/response-v5.json').read_text())['resultState']
                require(current['geometryBuilds'] == 2 and current['presentationId'] == private['id'] and 0 <= current['frame'] < 120, 'A different result did not start from its own beginning')
                atomic(root / 'receipt-result-new-start.json', json.loads((root / 'ipc/response-v5.json').read_text()))
                snapshot['hold'] = 'pause'
                packet()
                observe(1, 'result-pausing')
                paused = json.loads((root / 'ipc/response-v5.json').read_text())['resultState']
                observe(2, 'result-paused')
                held = json.loads((root / 'ipc/response-v5.json').read_text())['resultState']
                require(paused['frame'] == held['frame'] and paused['positionMs'] == held['positionMs'] and held['geometryBuilds'] == 2, 'A paused native result advanced or rebuilt geometry')
                atomic(root / 'receipt-result-paused.json', json.loads((root / 'ipc/response-v5.json').read_text()))
                snapshot['hold'] = None
                packet()
                observe(2, 'result-resumed')
                resumed = json.loads((root / 'ipc/response-v5.json').read_text())['resultState']
                require(resumed['frame'] > held['frame'] and resumed['geometryBuilds'] == 2, 'A resumed native result did not continue with the same geometry')
                atomic(root / 'receipt-result-resumed.json', json.loads((root / 'ipc/response-v5.json').read_text()))
        if a.camera_incidents:
            result_cue = None
            snapshot['result'] = None
            snapshot['scene'] = 'standby'
            for move, duration in [('grand-opening', 30000), ('grand-intro', 45000), ('grand-finale', 20000)]:
                move_id = str(uuid.uuid4())
                snapshot['previewMove'] = {'id': move_id, 'move': move, 'positionMs': 0, 'durationMs': duration}
                packet([command('camera.move.prepare', {'moveId': move_id, 'move': move})])
                observe(1, move + '-incident-prepare')
                active_move = {'id': move_id, 'move': move, 'durationMs': duration, 'started': time.monotonic()}
                packet([command('camera.move.take', {'moveId': move_id, 'move': move, 'durationMs': duration})])
                observe(2, move + '-incident-running')
                active_move['positionMs'] = round((time.monotonic() - active_move['started']) * 1000)
                active_move['paused'] = True
                packet([command('camera.move.pause', {'moveId': move_id})])
                observe(1, move + '-incident-pausing')
                paused = json.loads((root / 'ipc/response-v5.json').read_text())
                observe(2, move + '-incident-paused')
                held = json.loads((root / 'ipc/response-v5.json').read_text())
                require(paused['cameraState'] == held['cameraState'] and held['cameraMove']['status'] == 'paused', 'A paused Grand camera actually moved')
                atomic(root / ('receipt-' + move + '-paused.json'), held)
                active_move['started'] = time.monotonic() - active_move['positionMs'] / 1000
                active_move['paused'] = False
                packet([command('camera.move.resume', {'moveId': move_id})])
                observe(2, move + '-incident-resumed')
                resumed = json.loads((root / 'ipc/response-v5.json').read_text())
                require(resumed['cameraMove']['status'] == 'running' and resumed['cameraMove']['positionMs'] > held['cameraMove']['positionMs'], 'Grand resume did not actually progress')
                atomic(root / ('receipt-' + move + '-resumed.json'), resumed)
                packet(recovery=True)
                observe(1, move + '-incident-recovery')
                recovered = json.loads((root / 'ipc/response-v5.json').read_text())
                require(recovered['cameraMove']['status'] == 'paused', 'Grand recovery resumed without a conscious action')
                atomic(root / ('receipt-' + move + '-recovered.json'), recovered)
                active_move['positionMs'] = recovered['cameraMove']['positionMs']
                active_move['paused'] = True
                active_move['status'] = 'cancelled'
                packet([command('camera.move.cancel', {'moveId': move_id})])
                observe(1, move + '-incident-cancelled')
                cancelled = json.loads((root / 'ipc/response-v5.json').read_text())
                require(cancelled['cameraMove']['status'] == 'cancelled', 'Grand cancellation was not actually applied')
                atomic(root / ('receipt-' + move + '-cancelled.json'), cancelled)
                active_move = None
                snapshot['cameraMove'] = None
        if a.call_effects:
            result_cue = None
            snapshot['result'] = None
            snapshot['scene'] = 'caller'
            snapshot['hold'] = 'call'
            for choice, duration in [('stars', 9000), ('bubbles', 6000)]:
                call_effect = {'version': 1, 'callId': str(uuid.uuid4()), 'magicId': str(uuid.uuid4()), 'choice': choice, 'startedAt': int(time.time() * 1000), 'durationMs': duration, 'boundToLiveCall': True}
                packet()
                observe(duration / 1000 + 1, 'local-call-' + choice)
                mid = json.loads((root / ('receipt-local-call-' + choice + '-mid.json')).read_text())
                require(mid['presenterVisualState']['actorBound'] and mid['presenterVisualState']['mouthApplied'] > .01, 'The actual host components did not receive the explicit local lip stub')
                if choice == 'bubbles':
                    require(mid['callVisualState']['nativeBubbles'] and mid['callVisualState']['visibleBubbleComponents'] > 0, 'No actual native bubble components became visible')
            call_effect = None
            snapshot['callMagic'] = None
            snapshot['audio'] = {'owner': 'existing-output', 'speaking': False, 'mouth': 0}
            snapshot['hold'] = 'pause'
            packet()
            observe(2, 'local-call-neutral')
            neutral = json.loads((root / 'ipc/response-v5.json').read_text())
            require(neutral['presenterVisualState']['mouthApplied'] <= .001 and neutral['callVisualState']['visibleBubbleComponents'] == 0, 'Native host/bubbles did not return to neutral after stopping')
            atomic(root / 'receipt-local-call-neutral.json', neutral)
        atomic(root / 'diagnostic-result.json', {'version': 1, 'status': 'completed', 'nativeBuildSha256': build, 'preview': a.preview, 'cold': a.cold, 'renderFpsCap': a.render_fps, 'captureFpsCap': 30, 'shadowDiagnosticGroup': a.shadow_group,
               'stages': stages, 'shadowQueueCandidate': a.shadow_queue, 'cacheSeed': None if a.cold else a.cache_seed, 'localLipInputStub': a.call_effects, 'api': False, 'localAudio': False, 'officialServerResult': False, 'programmeReceived': False})
    except BaseException as error:
        atomic(root / 'diagnostic-failure.json', {'type': type(error).__name__, 'reason': str(error), 'stages': stages, 'api': False})
        raise
    finally:
        rows.close()
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=45)
            except subprocess.TimeoutExpired:
                atomic(root / 'shutdown-open.json', {'pid': proc.pid, 'reason': 'Native did not exit after normal SIGTERM; no force kill'})
        logs.close()


if __name__ == '__main__':
    main()
