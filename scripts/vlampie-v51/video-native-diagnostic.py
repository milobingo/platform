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
    p.add_argument('--preview', action='store_true')
    p.add_argument('--full-grand', action='store_true')
    p.add_argument('--execute-local-only', action='store_true')
    p.add_argument('--cold', action='store_true')
    p.add_argument('--shadow-group', choices=['rect-lights','spot-lights','directional-lights','static-studio'])
    a = p.parse_args()
    root = pathlib.Path(a.runtime)
    require(str(root).startswith('/tmp/vlampie-v51-video-') and root.resolve() == root and not root.exists(), 'A new isolated private runtime is required')
    require(os.getuid() == 1000, 'Run as the studio user, never root')
    receipt = json.loads((PROJECT / 'Platform-V5-Build-Receipt.json').read_text())
    build = digest(PROJECT / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so')
    require(receipt.get('compiled') is True and build == receipt['binary']['sha256'], 'Native build receipt differs')
    for item in receipt['source']:
        require(digest(PROJECT / item['path']) == item['sha256'], 'Native source differs')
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
        shutil.copytree(SEED, root / 'ddc')
    else:
        (root / 'ddc').mkdir(mode=0o700)
    binding = {'version': 1, 'profile': 'duindorp-v22', 'gameId': str(uuid.uuid4()), 'engineId': str(uuid.uuid4()), 'generation': 1, 'environment': 'staging'}
    atomic(root / 'ipc/binding-v5.json', binding)
    session, epoch = str(uuid.uuid4()), str(uuid.uuid4())
    sequence = revision = 0
    active_move = None
    snapshot = {'version': {'game': 1, 'studio': 1}, 'roundIndex': 0, 'round': 1, 'goalIndex': 0, 'goal': 1, 'epoch': epoch,
                'drawn': [], 'lastNumber': None, 'commitId': None, 'scene': 'standby', 'hold': None, 'camera': 'wide', 'preview': 'host',
                'previewMove': None, 'cameraMove': None, 'audio': {'speaking': False, 'mouth': 0}, 'result': None}
    expiry = time.monotonic() + 1200
    logs = open(root / 'native-stdout.log', 'xb')
    argv = [str(ENGINE / 'Engine/Binaries/Linux/UnrealEditor'), str(PROJECT / 'DuindorpLive.uproject'), '-game', '-VlampiePlatformV5', '-VlampieV51Diagnostics',
            '-VlampiePlatformDirectory=' + str(root / 'ipc'), '-VlampiePlatformCaptureDirectory=' + str(root / 'capture'),
            '-RenderOffScreen', '-ForceRes', '-Windowed', '-ini:Engine:[SystemSettings]:r.DefaultBackBufferPixelFormat=0',
            '-ini:Engine:[/Script/Engine.RendererSettings]:r.DefaultBackBufferPixelFormat=0', '-vulkan', '-UseGlobalVulkanLoader',
            '-DDC=(EnginePak=InstalledEnginePak,VlampieLocal=(Type=FileSystem,Path=' + str(root / 'ddc') + ',DeleteUnused=false,PromptIfMissing=false,DeprecationWarning=false))',
            '-DDC-NoDefaultGraph', '-DDC-ForceMemoryCache', '-nosound', '-NoSplash', '-Unattended', '-NoMessaging', '-NoZenAutoLaunch', '-notraceserver', '-traceautostart=0',
            '-ResX=1280', '-ResY=720', '-ExecCmds=t.MaxFPS 30,r.Shadow.Virtual.NonNanite.NumPageAreaDiagSlots -1', '-stdout', '-FullStdOutLogOutput', '-abslog=' + str(root / 'native-vulkan.log')]
    if a.shadow_group:
        argv += ['-VlampieV51OfflineDiagnostic', '-VlampieV51ShadowDiagnosticGroup=' + a.shadow_group]
    if a.preview:
        argv.append('-VlampiePlatformPreviewCaptureDirectory=' + str(root / 'preview-capture'))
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
            elapsed = min(active_move['durationMs'], max(0, round((time.monotonic() - active_move['started']) * 1000)))
            snapshot['cameraMove'] = {'id': active_move['id'], 'move': active_move['move'], 'status': 'finished' if elapsed == active_move['durationMs'] else 'running', 'positionMs': elapsed, 'durationMs': active_move['durationMs']}
        now = int(time.time() * 1000)
        atomic(root / 'ipc/platform-v5.json', {**binding, 'brandId': 'vlampie', 'sessionId': session, 'sequence': sequence, 'issuedAt': now, 'expiresAt': now + 10000,
               'recovery': recovery, 'replayAudio': False, 'programmeSource': '2d', 'snapshot': copy.deepcopy(snapshot), 'commands': commands or []})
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
        atomic(root / 'diagnostic-result.json', {'version': 1, 'status': 'completed', 'nativeBuildSha256': build, 'preview': a.preview, 'cold': a.cold, 'shadowDiagnosticGroup': a.shadow_group,
               'stages': stages, 'api': False, 'localAudio': False, 'officialServerResult': False, 'programmeReceived': False})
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
