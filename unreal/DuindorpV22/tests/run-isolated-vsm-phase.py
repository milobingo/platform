#!/usr/bin/env python3
"""Bounded offline VSM phase. Prepare-only unless --execute-isolated is supplied.

No show API, role grant, publisher, audio or WHIP is used. Images are local
diagnostics; completed capture cadence is not received programme cadence.
"""
import argparse
import concurrent.futures
import hashlib
import importlib.util
import json
import os
import pathlib
import re
import shutil
import signal
import stat
import statistics
import subprocess
import time

BUILD = 'a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0'
GAME = '872ae65a-5e20-42f2-9ece-3dbe63e1101a'
ENGINE = '304c13f7-ce5d-49a5-b773-6f74110d6411'
PRESENTATION = '9a7616cd-0983-4f85-9105-639d1b986747'
RESULT = '5cef9562-9257-4f42-8e04-ef089f9f92b9'
GEOMETRY = 'ab98957d8983cc0d866dd58d9b8cdf7af0632b1f1eba7f33865cb06a34387875'
MANIFEST = 'ffcd9a2647f81fcb15a8e80aeca52eed7c43834966d518f9784866328e2b6ad8'
INDEX = '31c6b626749b2b2cfba114eac442af7df12157ab998bfb044280a485794063ed'
TOOLS = pathlib.Path('/tmp/vlampie-v5-vsm-ab-tools-20261215')
BUNDLE = '/tmp/vlampie-v5-vervolg-20261215/project/DuindorpLive.uproject'
PHASES = ('baseline1', 'no-coarse', 'baseline2')
UUID = re.compile(r'^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')


class FrameNotReady(ValueError):
    """An otherwise bound frame is too old; it must never enter a measurement."""


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def private(path, directory=False, limit=65536):
    info = path.lstat()
    require(not path.is_symlink() and info.st_uid == os.getuid() and
            info.st_mode & 0o777 == (0o700 if directory else 0o600) and
            path.resolve() == path, 'Private owned canonical path required')
    require(stat.S_ISDIR(info.st_mode) if directory else
            stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size <= limit,
            'Private regular file/directory bound differs')
    return info


def validate_frame(runtime, frame, now, capture_id=None, epoch=None):
    """Pure validation of a completed *offline* native capture metadata record."""
    runtime = str(runtime)
    require(runtime in {'/tmp/vlampie-v5-vsm-ab-' + p + '-20261215' for p in PHASES}, 'Not an offline phase runtime')
    require(all(type(frame.get(key)) is int for key in ('version', 'generation', 'width', 'height', 'fps', 'slot')), 'Capture profile fields must be integers')
    require(frame.get('version') == 1 and frame.get('gameId') == GAME and
            frame.get('engineId') == ENGINE and frame.get('generation') == 1 and
            frame.get('environment') == 'staging' and frame.get('nativeBuildSha256') == BUILD,
            'Offline frame identity differs')
    require(frame.get('audio') is False and frame.get('width') == 1280 and
            frame.get('height') == 720 and frame.get('fps') == 30 and
            frame.get('pixelFormat') in ('BGRA8', 'RGBA8'), 'Offline video profile differs')
    for key in ('sequence', 'capturedAt', 'writtenAt', 'expiresAt', 'droppedFrames'):
        require(type(frame.get(key)) is int and frame[key] >= 0, 'Noninteger capture counter/clock')
    require(frame['sequence'] > 0 and frame.get('slot') == frame['sequence'] % 3 and
            frame.get('file') == 'frame-' + str(frame['slot']) + ('.bgra' if frame['pixelFormat'] == 'BGRA8' else '.rgba'),
            'Raw frame ring slot differs')
    require(frame['capturedAt'] <= now and frame['capturedAt'] <= frame['writtenAt'] <= now + 50 and frame['expiresAt'] <= now + 10050,
            'Frame clock order or maximum limited lifetime differs')
    require(UUID.fullmatch(frame.get('captureId', '')) is not None and
            UUID.fullmatch(frame.get('epoch', '')) is not None, 'Capture/epoch identity absent')
    require(capture_id is None or frame['captureId'] == capture_id, 'Renderer restarted inside a phase')
    require(epoch is None or frame['epoch'] == epoch, 'Epoch changed inside a phase')
    version = frame.get('appliedVersion', {})
    require(set(version) == {'game', 'studio'} and all(type(v) is int and v >= 1 for v in version.values()), 'Applied version differs')
    if not (now - frame['capturedAt'] <= 500 and now < frame['expiresAt']):
        raise FrameNotReady('A completed frame is not fresh; do not count or decode it')
    return frame


def capture_summary(samples):
    """Observed unique completed frames, never inferred missing/queued frames."""
    require(len(samples) >= 2, 'Sustained completed capture not observed')
    seen = []
    previous = None
    for frame in samples:
        if previous is not None:
            require(frame['captureId'] == previous['captureId'] and frame['epoch'] == previous['epoch'], 'Mixed capture/epoch')
            require(frame['sequence'] >= previous['sequence'] and frame['capturedAt'] >= previous['capturedAt'] and
                    frame['droppedFrames'] >= previous['droppedFrames'], 'Capture counter went backwards')
            if frame['sequence'] == previous['sequence']:
                require(frame == previous, 'Same sequence contains different metadata')
                continue
            require(frame['capturedAt'] > previous['capturedAt'], 'Distinct completed frames share a clock')
        seen.append(frame)
        previous = frame
    require(len(seen) >= 2, 'Only one unique completed frame')
    first, last = seen[0], seen[-1]
    seconds = (last['capturedAt'] - first['capturedAt']) / 1000
    intervals = sorted(b['capturedAt'] - a['capturedAt'] for a, b in zip(seen, seen[1:]))
    return {'measurementSeconds': seconds, 'uniqueCompletedFramesObserved': len(seen),
            'observedCompletedFpsLowerBound': (len(seen) - 1) / seconds,
            'enqueuedSequenceFpsDiagnosticOnly': (last['sequence'] - first['sequence']) / seconds,
            'droppedFramesDelta': last['droppedFrames'] - first['droppedFrames'],
            'intervalMs': {'p50': statistics.median(intervals), 'p95': intervals[int((len(intervals) - 1) * .95)], 'max': max(intervals)},
            'first': first, 'last': last, 'programmeReceived': False}


def save(path, value):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'w') as stream:
        json.dump(value, stream, indent=2)
        stream.write('\n')
        stream.flush()
        os.fsync(stream.fileno())
    fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def cvar_query_events(lines):
    """Parse resolved query evidence before clipping its diagnostic log text."""
    query = re.compile(r'r\.Shadow\.Virtual\.NonNanite\.IncludeInCoarsePages\s*=\s*"?([01])"?')
    origin = re.compile(r'\bLastSetBy:\s*([A-Za-z0-9_]+)\b')
    events = []
    for line in lines:
        match, last_set = query.search(line), origin.search(line)
        if match is None or last_set is None or last_set.start() < match.end() or re.fullmatch(r'[\"\s]*', line[match.end():last_set.start()]) is None:
            continue
        events.append({'value': int(match.group(1)), 'lastSetBy': last_set.group(1),
                       'lineLength': len(line), 'matchOffset': match.start(),
                       'lineSha256': sha(line.encode()), 'diagnosticPrefix': line[:500]})
    return events



def confirmed_cvar_query(events, expected):
    """Only the final resolved query can confirm this phase's actual setting."""
    require(type(expected) is int and expected in (0, 1) and bool(events) and
            events[-1]['value'] == expected,
            'Actual process CVar value was not confirmed by the last read-only query')
    return events[-1]


def persist_measurements(runtime, measurements):
    """Preserve actual observations durably before any late log interpretation."""
    path = runtime / 'vsm-phase-measurements.json'
    save(path, measurements)
    return {'path': path.name, 'sha256': sha(path.read_bytes()), 'fsynced': True,
            'observedSamples': len(measurements['samples']), 'reconstructed': False}


def matching_process(pid, runtime):
    path = pathlib.Path('/proc') / str(pid)
    try:
        require(path.stat().st_uid == 1000, 'Own renderer UID differs')
        args = [v.decode() for v in (path / 'cmdline').read_bytes().split(b'\0') if v]
        phase = next((p for p in PHASES if runtime.name == 'vlampie-v5-vsm-ab-' + p + '-20261215'), None)
        launcher = phase is not None and args == ['bash', str(TOOLS / ('Launch-' + phase + '.sh'))]
        renderer = args[0].endswith('/UnrealEditor') and BUNDLE in args and \
            '-VlampiePlatformDirectory=' + str(runtime / 'ipc') in args and \
            '-nosound' in args and '-VlampiePrivateBroadcastV5' not in args
        require(launcher or renderer, 'Refusing to signal another renderer')
        return True
    except FileNotFoundError:
        return False


def stop_renderer(process, runtime):
    if process.poll() is not None:
        return
    require(matching_process(process.pid, runtime), 'Own renderer no longer matches')
    process.send_signal(signal.SIGTERM)
    try:
        process.wait(timeout=30)
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError('Own renderer did not exit after SIGTERM; no signal escalation performed') from exc


def image(runtime, frame, destination):
    """Double-read atomic metadata and inode before decoding one bounded raw slot."""
    from PIL import Image
    metadata = runtime / 'capture/frame.json'
    before_bytes = metadata.read_bytes()
    before = json.loads(before_bytes)
    if before != frame:
        return None
    path = runtime / 'capture' / frame['file']
    info = private(path, limit=1280 * 720 * 4)
    require(info.st_size == 1280 * 720 * 4, 'Raw size differs')
    raw = path.read_bytes()
    after = path.stat()
    if metadata.read_bytes() != before_bytes or (info.st_ino, info.st_size, info.st_mtime_ns) != (after.st_ino, after.st_size, after.st_mtime_ns):
        return None
    pixels = Image.frombytes('RGBA', (1280, 720), raw, 'raw', 'BGRA' if frame['pixelFormat'] == 'BGRA8' else 'RGBA')
    pixels.convert('RGB').save(destination, 'JPEG', quality=90)
    destination.chmod(0o600)
    fd = os.open(destination, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)
    return {'path': destination.name, 'sequence': frame['sequence'], 'capturedAt': frame['capturedAt'],
            'metadataSha256': sha(before_bytes), 'rawSha256': sha(raw), 'imageSha256': sha(destination.read_bytes()),
            'localDiagnosticOnly': True, 'programmeReceived': False}


def collect_image_future(job, images, snapshot_races, observed_at, wait=False):
    """Consume once, including expected ring-snapshot races; never mask receipts."""
    future = job['future']
    if future is None or not wait and not future.done():
        return
    # Release the completed job before result() can raise. Otherwise an outer
    # snapshot-race catch could encounter this same failed future every poll
    # and never reach the native receipt or end-window checks again.
    job['future'] = None
    try:
        item = future.result()
    except (FileNotFoundError, json.JSONDecodeError) as error:
        race = type(error).__name__
    else:
        if item is not None:
            images.append(item)
            return
        race = 'SnapshotChanged'
    require(len(snapshot_races) < 2048, 'Too many image snapshot races; preserve failure')
    snapshot_races.append({'observedAt': observed_at, 'kind': race,
                           'imageCounted': False, 'programmeReceived': False})


def resource(pid):
    base = pathlib.Path('/proc') / str(pid)
    try:
        status = (base / 'status').read_text().splitlines()
        values = {row.split(':', 1)[0]: row.split(':', 1)[1].strip() for row in status if ':' in row}
        fields = (base / 'stat').read_text().rsplit(')', 1)[1].split()
        value = {'capturedAt': int(time.time() * 1000), 'pid': pid, 'cpuTicks': int(fields[11]) + int(fields[12]),
                 'clockTicksPerSecond': os.sysconf('SC_CLK_TCK'), 'rssKiB': int(values['VmRSS'].split()[0]),
                 'peakRssKiB': int(values['VmHWM'].split()[0]), 'threads': int(values['Threads'])}
        try:
            output = subprocess.run(['nvidia-smi', '--query-compute-apps=pid,used_memory', '--format=csv,noheader,nounits'],
                                    capture_output=True, text=True, timeout=.8, check=True).stdout
            value['ownVramMiB'] = sum(int(row.split(',')[1].strip()) for row in output.splitlines() if row.split(',')[0].strip() == str(pid))
        except (OSError, ValueError, subprocess.SubprocessError):
            value['ownVramMiB'] = None
        return value
    except (FileNotFoundError, KeyError):
        return None


def resource_preflight():
    memory = pathlib.Path('/proc/meminfo').read_text().splitlines()
    available = int(next(row.split()[1] for row in memory if row.startswith('MemAvailable:')))
    require(available >= 8 * 1024 * 1024, 'Keep at least8GiB available RAM for the isolated phase')
    output = subprocess.run(['nvidia-smi', '--query-gpu=index,memory.free,utilization.gpu', '--format=csv,noheader,nounits'],
                            capture_output=True, text=True, timeout=3, check=True).stdout.splitlines()
    require(len(output) == 1, 'Expected exactly the existing single-GPU environment')
    index, free, utilization = map(lambda value: int(value.strip()), output[0].split(','))
    require(free >= 4096, 'Keep at least4GiB free VRAM before starting the own isolated renderer')
    return {'memAvailableKiB': available, 'gpuIndex': index, 'gpuFreeMiB': free,
            'gpuUtilizationPercentBefore': utilization, 'loadAverageBefore': list(os.getloadavg()),
            'otherProcessesModified': False}


def prepare(phase):
    require(os.getuid() == 1000 and phase in PHASES, 'Run only as the existing unprivileged renderer user')
    private(TOOLS, True)
    private(TOOLS / 'plan.json')
    plan = json.loads((TOOLS / 'plan.json').read_text())
    require(plan.get('mode') == 'offline-case-vsm-ab' and plan.get('gameId') == GAME and
            plan.get('nativeBuildSha256') == BUILD and plan.get('fixtureIndexSha256') == INDEX and
            plan.get('api') is False and plan.get('whip') is False and plan.get('localAudio') is False,
            'Only the pinned offline plan is executable')
    for item in plan['files']:
        relative = pathlib.Path(item['path'])
        require(not relative.is_absolute() and '..' not in relative.parts, 'Plan file escapes tools directory')
        path = TOOLS / relative
        # Shell launchers are executable; every other private artifact is data.
        if path.name.startswith('Launch-'):
            info = path.lstat()
            require(info.st_uid == 1000 and info.st_mode & 0o777 == 0o700 and not path.is_symlink() and info.st_nlink == 1, 'Launcher ownership differs')
        else:
            private(path, limit=64 * 1024 * 1024)
        require(sha(path.read_bytes()) == item['sha256'], 'Prepared tool changed')
    cache_spec = importlib.util.spec_from_file_location('offline_vsm_cache', TOOLS / 'seed-vsm-cache.py')
    cache = importlib.util.module_from_spec(cache_spec)
    cache_spec.loader.exec_module(cache)
    seed_hash = cache.cache_manifest(TOOLS / 'ddc-seed')['treeSha256']
    previous_phase = PHASES.index(phase) - 1
    if previous_phase >= 0:
        prior_path = pathlib.Path('/tmp/vlampie-v5-vsm-ab-' + PHASES[previous_phase] + '-20261215') / 'vsm-phase-proof.json'
        private(prior_path, limit=64 * 1024 * 1024)
        prior = json.loads(prior_path.read_text())
        require(prior.get('phase') == PHASES[previous_phase] and prior.get('cacheTreeSha256') == seed_hash and
                prior.get('fullGeometrySeconds') == 82 and prior.get('nativeBuildSha256') == BUILD and
                prior.get('fixtureIndexSha256') == INDEX and prior.get('caseFirstEndAt') is not None,
                'Phases must finish in A1/B/A2 order using the byte-identical cache seed')
    require(sha((TOOLS / 'fixture-index.json').read_bytes()) == INDEX, 'Offline index differs')
    artifact = TOOLS / 'offline-case60/results' / PRESENTATION
    for filename, digest in [('geometry.bin', GEOMETRY), ('manifest.json', MANIFEST)]:
        private(artifact / filename, limit=64 * 1024 * 1024)
        require(sha((artifact / filename).read_bytes()) == digest, 'Case60 artifact differs')
    case = json.loads((TOOLS / 'fixture-index.json').read_text())['cases'][0]
    p = case['request']['canonical']
    require(p['gameId'] == GAME and p['id'] == PRESENTATION and p['resultId'] == RESULT and
            p['gameCode'] == 'case' and p['durationSeconds'] == 60 and case['geometry']['frameCount'] == 2460,
            'Only the complete82-second offline Case is permitted')
    runtime = pathlib.Path('/tmp/vlampie-v5-vsm-ab-' + phase + '-20261215')
    require(not runtime.exists() and not runtime.is_symlink(), 'Phase is single-use; retain previous evidence')
    # Avoid a second own native job, including any actually paired R3 renderer.
    for process in pathlib.Path('/proc').iterdir():
        if not process.name.isdigit():
            continue
        try:
            if process.stat().st_uid != 1000:
                continue
            args = (process / 'cmdline').read_bytes().split(b'\0')
            require(b'-VlampiePlatformV5' not in args, 'Another own V5 renderer is active; no parallel GPU phase')
        except (FileNotFoundError, PermissionError):
            pass
    return plan, runtime, artifact, seed_hash, resource_preflight()


def execute(phase):
    plan, runtime, artifact, seed_hash, preflight = prepare(phase)
    save(TOOLS / ('phase-' + phase + '-operator.json'), {'version': 1, 'pid': os.getpid(), 'phase': phase,
         'sourceSha256': sha(pathlib.Path(__file__).read_bytes()), 'startedAt': int(time.time() * 1000), 'runtime': str(runtime)})
    log_path = TOOLS / ('phase-' + phase + '-launcher.log')
    log_fd = os.open(log_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    native = driver = None
    samples, resources, images, transitions = [], [], [], []
    image_job, image_snapshot_races = {'future': None}, []
    resource_future = None
    started = time.monotonic()
    try:
        with os.fdopen(log_fd, 'wb') as log:
            native = subprocess.Popen(['bash', str(TOOLS / ('Launch-' + phase + '.sh'))], stdout=log, stderr=subprocess.STDOUT)
            while not (runtime / 'ipc').is_dir():
                require(native.poll() is None and time.monotonic() - started < 60, 'Offline launcher failed before IPC creation')
                time.sleep(.05)
            shutil.copytree(artifact, runtime / 'ipc/results' / PRESENTATION)
            (runtime / 'images').mkdir(mode=0o700)
            driver_log = open(runtime / 'protocol.log', 'xb')
            os.chmod(runtime / 'protocol.log', 0o600)
            driver = subprocess.Popen(['python3', '-B', str(TOOLS / 'native-protocol-rehearsal.py'), '--isolated-fixture',
                                      '--runtime', str(runtime), '--fixture-index', str(TOOLS / 'fixture-index.json'),
                                      '--games', 'case', '--full-duration', '--render-mode', 'gpu', '--startup-seconds', '600', '--wait-fresh-capture'],
                                     stdout=driver_log, stderr=subprocess.STDOUT)
            last_sequence, capture_id, epoch, first_case, first_end, last_signature = 0, None, None, None, None, None
            freshness_skipped, latest_valid_capture, skipped_frames = 0, None, {}
            next_image = next_resource = 0
            with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
                while time.monotonic() - started < 1000:
                    now = int(time.time() * 1000)
                    require(native.poll() is None, 'Native process exited during the isolated measurement')
                    start_path = runtime / 'vsm-case-start.json'
                    if first_case is None and start_path.exists():
                        private(start_path)
                        start_proof = json.loads(start_path.read_text())
                        start_receipt = start_proof.get('receipt', {})
                        start_state = start_receipt.get('resultState', {})
                        require(start_proof.get('officialServerResult') is False and start_proof.get('localAudio') is False and
                                start_receipt.get('gameId') == GAME and start_receipt.get('engineId') == ENGINE and
                                start_receipt.get('generation') == 1 and start_receipt.get('nativeBuildSha256') == BUILD and
                                start_state.get('presentationId') == PRESENTATION and start_state.get('resultId') == RESULT and
                                start_state.get('geometrySha256') == GEOMETRY and start_state.get('released') is True and
                                type(start_proof.get('observedAt')) is int and start_proof['observedAt'] <= now,
                                'Offline original start acknowledgement differs')
                        first_case = start_proof['observedAt']
                    if first_case is None:
                        require(time.monotonic() - started < 600, 'No active Case within the bounded cold startup wait')
                    else:
                        fresh_anchor = first_case if latest_valid_capture is None else latest_valid_capture
                        require(now - fresh_anchor <= 5000,
                                'Active Case lost fresh completed capture for more than5seconds')
                    try:
                        frame_bytes = (runtime / 'capture/frame.json').read_bytes()
                        frame = json.loads(frame_bytes)
                        now = int(time.time() * 1000)
                        validate_frame(runtime, frame, now, capture_id, epoch)
                        latest_valid_capture = frame['capturedAt']
                        if capture_id is None:
                            capture_id, epoch = frame['captureId'], frame['epoch']
                        if frame['sequence'] != last_sequence:
                            require(frame['sequence'] > last_sequence, 'Capture sequence reversed')
                            last_sequence = frame['sequence']
                            # Atomic metadata proves the slot completed; preserve actual observed metadata.
                            if (runtime / 'capture/frame.json').read_bytes() == frame_bytes:
                                samples.append(frame)
                        collect_image_future(image_job, images, image_snapshot_races, now)
                        if now >= next_image and image_job['future'] is None and len(images) < 720:
                            image_job['future'] = pool.submit(image, runtime, frame, runtime / 'images' / ('frame-' + str(frame['sequence']) + '.jpg'))
                            next_image = now + 1000
                        receipt_bytes = (runtime / 'ipc/response-v5.json').read_bytes()
                        response = json.loads(receipt_bytes)
                        if (runtime / 'ipc/response-v5.json').read_bytes() != receipt_bytes:
                            continue
                        state = response.get('resultState', {})
                        if response.get('nativeBuildSha256') == BUILD and state.get('presentationId') == PRESENTATION and state.get('released'):
                            require(state.get('resultId') == RESULT and state.get('geometrySha256') == GEOMETRY and
                                    response.get('gameId') == GAME and response.get('engineId') == ENGINE and
                                    response.get('generation') == 1 and response.get('environment') == 'staging' and
                                    response.get('localAudio') is False, 'Offline result receipt differs')
                            signature = (state.get('frame'), state.get('visibleMeshes'), state.get('paused'))
                            if signature != last_signature:
                                transitions.append({'observedAt': now, 'nativeCapturedAt': frame['capturedAt'], 'resultState': state,
                                                    'receiptSha256': sha(receipt_bytes)})
                                last_signature = signature
                            if state.get('frame') == 2459 and first_end is None:
                                first_end = now
                        if resource_future and resource_future.done():
                            item = resource_future.result()
                            if item:
                                resources.append(item)
                            resource_future = None
                        if now >= next_resource and resource_future is None:
                            resource_future = pool.submit(resource, native.pid)
                            next_resource = now + 1000
                        if first_end is not None and now - first_end >= 10000:
                            break
                    except FrameNotReady:
                        freshness_skipped += 1
                        key = str(frame['captureId']) + ':' + str(frame['sequence'])
                        if key not in skipped_frames:
                            require(len(skipped_frames) < 2048, 'Too many stale completed frames; preserve failure')
                            skipped_frames[key] = {'firstObservedAt': now, 'lastObservedAt': now, 'polls': 0, 'metadata': frame}
                        skipped_frames[key]['lastObservedAt'] = now
                        skipped_frames[key]['polls'] += 1
                    except (FileNotFoundError, json.JSONDecodeError):
                        pass
                    if driver.poll() not in (None, 0):
                        raise RuntimeError('Offline protocol failed; preserve log without declaring success')
                    time.sleep(.005)
                require(first_end is not None, 'Complete Case animation did not reach its actual last frame')
                require(driver.wait(timeout=15) == 0, 'Offline protocol failed after capture')
                driver_log.close()
                collect_image_future(image_job, images, image_snapshot_races, int(time.time() * 1000), wait=True)
                if resource_future:
                    item = resource_future.result()
                    if item:
                        resources.append(item)
        case_samples = [frame for frame in samples if frame['capturedAt'] >= first_case]
        require(case_samples[-1]['capturedAt'] - first_case >= 90000, 'Full82-second case and warning window were not captured')
        cache_proof = json.loads((runtime / 'vsm-cache-proof.json').read_text())
        require(cache_proof.get('equal') is True and cache_proof.get('copySha256') == seed_hash and
                cache_proof.get('sourceAfterSha256') == seed_hash, 'Per-phase cache copy differs from the original seed')
        measurement_record = persist_measurements(runtime, {'version': 1, 'phase': phase,
            'sourceSha256': sha(pathlib.Path(__file__).read_bytes()), 'nativeBuildSha256': BUILD,
            'fixtureIndexSha256': INDEX, 'gameId': GAME, 'presentationId': PRESENTATION,
            'caseFirstObservedAt': first_case, 'caseFirstEndAt': first_end,
            'samples': samples, 'resources': resources, 'images': images,
            'resultTransitions': transitions, 'imageSnapshotRaces': image_snapshot_races,
            'uncountedStaleFrames': list(skipped_frames.values()),
            'criteria': {'maximumCountedFrameAgeMs': 500, 'activeCaptureLossLimitMs': 5000,
                         'fullGeometrySeconds': 82, 'postEndWarningWindowMs': 10000},
            'reconstructed': False, 'api': False, 'whip': False, 'localAudio': False,
            'officialServerResult': False, 'programmeReceived': False})
        log_lines = (runtime / 'native-vulkan.log').read_text(errors='replace').splitlines()
        warnings = [line[:500] for line in log_lines if 'Non-Nanite Marking Job Queue overflow' in line]
        query_events = cvar_query_events(log_lines)
        expected_cvar = 0 if phase == 'no-coarse' else 1
        resolved_cvar = confirmed_cvar_query(query_events, expected_cvar)
        proof = {'version': 1, 'mode': 'isolated-vsm-phase', 'phase': phase, 'nativeBuildSha256': BUILD,
                 'fixtureIndexSha256': INDEX, 'gameId': GAME, 'presentationId': PRESENTATION,
                 'geometrySha256': GEOMETRY, 'fullGeometrySeconds': 82, 'postEndWarningWindowMs': 10000,
                 'caseFirstObservedAt': first_case, 'caseFirstEndAt': first_end,
                 'cacheTreeSha256': seed_hash, 'cacheCopySha256': cache_proof['copySha256'],
                 'resourcePreflight': preflight,
                 'invalidFreshnessPollsSkipped': freshness_skipped, 'maximumCountedFrameAgeMs': 500,
                 'uncountedStaleFrames': list(skipped_frames.values()),
                 'actualProcessCvarQueryEvents': query_events, 'expectedProcessCvarValue': expected_cvar,
                 'finalResolvedProcessCvarQuery': resolved_cvar,
                 'durableMeasurementRecord': measurement_record,
                 'capture': capture_summary(case_samples), 'allCapture': capture_summary(samples),
                 'caseWindowFromStartAckSeconds': (case_samples[-1]['capturedAt'] - first_case) / 1000,
                 'caseWindowFromStartAckFpsLowerBound': len(case_samples) / ((case_samples[-1]['capturedAt'] - first_case) / 1000),
                 'resultTransitions': transitions, 'resources': resources, 'images': images,
                 'imageSnapshotRaces': image_snapshot_races,
                 'warningLog': 'native-vulkan.log', 'firstPerTypeWarningLogEvents': warnings,
                 'warningLogCountIsNotRecurrenceCount': True, 'warningsSuppressed': False, 'api': False, 'whip': False,
                 'localAudio': False, 'officialServerResult': False, 'programmeReceived': False, 'candidateVerified': False}
        save(runtime / 'vsm-phase-proof.json', proof)
        return {'phase': phase, 'proof': str(runtime / 'vsm-phase-proof.json'), 'programmeReceived': False}
    finally:
        try:
            if driver and driver.poll() is None:
                driver.terminate()
                driver.wait(timeout=10)
        finally:
            if native:
                stop_renderer(native, runtime)


def stop_operator(phase):
    private(TOOLS, True)
    record_path = TOOLS / ('phase-' + phase + '-operator.json')
    private(record_path)
    record = json.loads(record_path.read_text())
    require(record.get('phase') == phase and record.get('sourceSha256') == sha(pathlib.Path(__file__).read_bytes()) and
            type(record.get('pid')) is int and record['pid'] > 1, 'Own phase operator identity differs')
    process = pathlib.Path('/proc') / str(record['pid'])
    require(process.stat().st_uid == 1000, 'Own phase operator UID differs')
    args = [v.decode() for v in (process / 'cmdline').read_bytes().split(b'\0') if v]
    require(args[0].endswith('/python3') or args[0] == 'python3', 'Unexpected phase executable')
    filtered = [a for a in args[1:] if a != '-B']
    require(filtered == [str(TOOLS / 'run-isolated-vsm-phase.py'), '--phase', phase, '--execute-isolated'], 'Refusing to stop another process')
    os.kill(record['pid'], signal.SIGTERM)
    return {'stopRequested': True, 'phase': phase, 'pid': record['pid'], 'signal': 'SIGTERM', 'signalEscalation': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--phase', choices=PHASES, required=True)
    parser.add_argument('--execute-isolated', action='store_true')
    parser.add_argument('--stop-isolated', action='store_true')
    args = parser.parse_args()
    require(not (args.execute_isolated and args.stop_isolated), 'Choose one bounded action')
    if args.stop_isolated:
        print(json.dumps(stop_operator(args.phase)))
        return
    if args.execute_isolated:
        def terminate(signum, _frame):
            raise SystemExit(128 + signum)
        signal.signal(signal.SIGTERM, terminate)
        value = execute(args.phase)
    else:
        _, runtime, _, _, preflight = prepare(args.phase)
        value = {'validated': True, 'phase': args.phase, 'runtime': str(runtime), 'resourcePreflight': preflight, 'sessionStarted': False}
    print(json.dumps(value))


if __name__ == '__main__':
    main()
