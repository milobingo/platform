#!/usr/bin/env python3
"""Private, fictitious file-IPC qualification on the actual V22 actor.

This never uses a game API, cookies, participants, a provider or programme lease.
It REFUSES to replace any other show's binding. Its receipt explicitly says
`officialServerResult: false`. A separate staging-API rehearsal is still needed.
"""
import argparse, copy, hashlib, json, os, pathlib, struct, time, uuid, zlib

def final_visible_meshes(raw):
    """Follow the original sparse geometry visibility stream, including its exit."""
    magic, fps, frame_count, objects = struct.unpack_from('<4i', raw)
    assert magic == 13009 and fps == 30
    offset = 16
    for _ in range(objects):
        vertices, indices = struct.unpack_from('<2i', raw, offset)
        offset += 8 + 32 + vertices * 24 + indices * 4
    visible = [False] * objects
    for _ in range(frame_count):
        offset += 24
        while True:
            item, = struct.unpack_from('<i', raw, offset)
            offset += 4
            if item == -1:
                break
            shown, = struct.unpack_from('<i', raw, offset)
            offset += 4
            visible[item] = bool(shown)
            if shown:
                offset += 40
    assert offset == len(raw)
    return sum(visible)

def atomic(path, value):
    temp = path.with_suffix(path.suffix + '.probe-tmp')
    fd = os.open(temp, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, 'w') as stream:
        json.dump(value, stream, ensure_ascii=False, separators=(',', ':'))
    os.replace(temp, path)


def wait_native_receipt(read_receipt, session, sequence, validate, timeout_seconds,
                        clock=time.monotonic, sleep=time.sleep):
    """Poll only until the original deadline, including its final bounded read."""
    deadline = clock() + timeout_seconds
    while clock() <= deadline:
        try:
            receipt = read_receipt()
            if receipt.get('sessionId') == session and receipt.get('sequence') == sequence:
                # Reading/parsing must also finish inside the original budget.
                if clock() > deadline:
                    break
                validate(receipt)
                return receipt
        except (FileNotFoundError, json.JSONDecodeError):
            pass
        remaining = deadline - clock()
        if remaining <= 0:
            break
        sleep(min(.025, remaining))
    raise RuntimeError('No real native receipt; this is not a successful runtime test')


def heartbeat_verified_end(packet, expected, clock=time.monotonic, sleep=time.sleep):
    """Keep the verified still valid for12s; never create a new command/cue."""
    expected = copy.deepcopy(expected)
    if not (expected.get('loaded') is True and expected.get('released') is True and
            expected.get('visible') is True and expected.get('localAudio') is False and
            type(expected.get('frameCount')) is int and expected['frameCount'] > 0 and
            type(expected.get('frame')) is int and
            expected.get('frame') == expected['frameCount'] - 1):
        raise ValueError('Only an already verified final still can be heartbeated')
    started = clock()
    deadline = started + 12
    count = 0
    last_verified = None
    while clock() < deadline:
        remaining = deadline - clock()
        if remaining <= 0:
            break
        if remaining < .025 and count:
            # Do not create a new IPC intent in a sub-poll tail. The previous
            # real ACK and its unchanged10s-valid packet still cover this tail.
            sleep(remaining)
            break
        receipt = packet(commands=[], recovery=False, timeout_seconds=min(8, remaining))
        if receipt.get('resultState') != expected or receipt.get('commands') != [] or receipt.get('localAudio') is not False:
            raise RuntimeError('The verified end still or empty command contract changed')
        count += 1
        last_verified = clock()
        if count > 256:
            raise RuntimeError('The bounded end heartbeat clock did not advance')
        sleep(min(.25, max(0, deadline - clock())))
    if last_verified is None or last_verified - started < 10:
        raise RuntimeError('The verified end window did not reach ten seconds')
    return {'version': 1, 'requestedSeconds': 12, 'observedSeconds': clock() - started,
            'lastVerifiedSeconds': last_verified - started,
            'emptyHeartbeatCount': count, 'unchangedResultState': expected, 'commandsEmpty': True,
            'localAudio': False, 'officialServerResult': False, 'programmeConfirmed': False}

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--isolated-fixture', action='store_true', required=True)
    parser.add_argument('--runtime', required=True)
    parser.add_argument('--fixture-index', required=True)
    parser.add_argument('--games', default='plingo')
    parser.add_argument('--full-duration', action='store_true')
    parser.add_argument('--render-mode', choices=['unknown', 'nullrhi', 'gpu'], default='unknown')
    parser.add_argument('--startup-seconds', type=int, default=8)
    parser.add_argument('--wait-fresh-capture', action='store_true', help='Offline VSM only: do not start a cue before a genuinely fresh bound GPU frame')
    args = parser.parse_args()
    if not 8 <= args.startup_seconds <= 600:
        raise SystemExit('The isolated startup wait must be bounded between 8 and 600 seconds')
    root = pathlib.Path(args.runtime).resolve(strict=True)
    if not str(root).startswith('/tmp/vlampie-') or root.stat().st_mode & 0o077:
        raise SystemExit('An owned private rehearsal directory is required')
    ipc = root / 'ipc'
    index = json.loads(pathlib.Path(args.fixture_index).read_text())
    if index.get('isolatedFixture') is not True or index.get('officialServerResult') is not False:
        raise SystemExit('Only the explicit fictitious fixture index is supported')
    first = index['cases'][0]['request']['canonical']
    binding = {'version': 1, 'profile': 'duindorp-v22', 'gameId': first['gameId'], 'environment': 'staging',
               'engineId': '304c13f7-ce5d-49a5-b773-6f74110d6411', 'generation': 1}
    if (ipc / 'binding-v5.json').exists():
        previous = json.loads((ipc / 'binding-v5.json').read_text())
        if any(previous.get(k) != binding[k] for k in ['gameId', 'engineId', 'generation']):
            raise SystemExit('Another show or engine owns this directory; refusing to replace its binding')
    atomic(ipc / 'binding-v5.json', binding)
    session = str(uuid.uuid4())
    sequence = 0
    revision = 1
    # Re-running this isolated probe must respect the real actor's monotonic
    # studio revision, even though the new transport session starts at one.
    if (ipc / 'response-v5.json').exists():
        previous_receipt = json.loads((ipc / 'response-v5.json').read_text())
        if previous_receipt.get('gameId') == binding['gameId']:
            revision = max(revision, previous_receipt.get('appliedVersion', {}).get('studio', 0) + 1)
    snapshot = {'version': {'game': 1, 'studio': 1}, 'roundIndex': 0, 'round': 1, 'goalIndex': 0, 'goal': 1,
                'epoch': first['epoch'], 'drawn': [29], 'lastNumber': 29, 'commitId': str(uuid.uuid4()),
                'scene': 'standby', 'hold': None, 'camera': 'wide', 'preview': 'wide', 'previewMove': None, 'cameraMove': None,
                'audio': {'speaking': False, 'mouth': 0}, 'result': None}
    result_cue = None
    observations = []
    def packet(commands=None, recovery=False, timeout_seconds=8):
        nonlocal sequence, revision
        sequence += 1
        revision += bool(commands)
        snapshot['version']['studio'] = revision
        now = int(time.time() * 1000)
        p = {**binding, 'brandId': 'vlampie', 'sessionId': session, 'sequence': sequence, 'issuedAt': now,
             'expiresAt': now + 10000, 'recovery': recovery, 'replayAudio': False, 'programmeSource': '2d',
             'snapshot': copy.deepcopy(snapshot), 'commands': commands or []}
        if result_cue:
            p['resultPresentation'] = result_cue
        atomic(ipc / 'platform-v5.json', p)
        def validate(receipt):
            assert receipt['status'] == 'applied', receipt
            assert receipt['drawn'] == [29] and receipt['localAudio'] is False
            assert receipt['programmeConfirmed'] is False and receipt['audioOwner'] == 'existing-output'
        return wait_native_receipt(
            lambda: json.loads((ipc / 'response-v5.json').read_text()),
            session, sequence, validate, timeout_seconds)
    def maintain(seconds):
        until = time.monotonic() + seconds
        receipt = None
        while time.monotonic() < until:
            receipt = packet()
            time.sleep(min(.25, max(0, until - time.monotonic())))
        return receipt
    def command(kind, payload):
        return {'id': str(uuid.uuid4()), 'type': kind, 'payload': payload, 'recovered': False}
    # Only the empty initial snapshot may be retried while the isolated editor
    # starts. No game preparation, command, reveal or live authority exists yet.
    startup_deadline = time.monotonic() + args.startup_seconds
    while True:
        try:
            remaining = startup_deadline - time.monotonic()
            if remaining <= 0:
                raise RuntimeError('The bounded isolated startup wait expired')
            initial = packet(recovery=True, timeout_seconds=min(8, remaining))
            break
        except RuntimeError:
            if time.monotonic() >= startup_deadline:
                raise
    build = initial['nativeBuildSha256']
    assert len(build) == 64 and initial['controlProtocolVersion'] == 3
    fresh_capture_proofs = []
    def await_fresh_capture():
        if not args.wait_fresh_capture:
            return
        import importlib.util
        spec = importlib.util.spec_from_file_location('offline_vsm_capture', pathlib.Path(__file__).with_name('run-isolated-vsm-phase.py'))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        while time.monotonic() < startup_deadline:
            receipt = packet(recovery=False)
            try:
                path = root / 'capture/frame.json'
                raw_frame = path.read_bytes()
                frame = json.loads(raw_frame)
                module.validate_frame(root, frame, int(time.time() * 1000), initial['captureId'], first['epoch'])
                if path.read_bytes() != raw_frame or frame['appliedVersion'] != receipt['appliedVersion']:
                    continue
                fresh_capture_proofs.append({'observedAt': int(time.time() * 1000), 'frame': frame,
                                              'metadataSha256': hashlib.sha256(raw_frame).hexdigest(),
                                              'beforeResultRelease': result_cue is None, 'officialServerResult': False})
                return
            except (FileNotFoundError, json.JSONDecodeError, module.FrameNotReady):
                pass
            time.sleep(.025)
        raise RuntimeError('No fresh bound GPU frame before the offline cue; release withheld')
    await_fresh_capture()
    # Preparation changes only metadata. A paused Grand pose is exactly stable.
    for move, duration in [('grand-opening',30000),('grand-intro',45000),('grand-finale',20000)]:
        move_id = str(uuid.uuid4())
        before = packet()['cameraState']
        snapshot['previewMove'] = {'id': move_id, 'move': move, 'positionMs': 0, 'durationMs': duration}
        prepared = packet([command('camera.move.prepare', {'move': move, 'moveId': move_id})])
        assert abs(prepared['cameraState']['position']['x'] - before['position']['x']) < .01
        take = packet([command('camera.move.take', {'moveId': move_id, 'move': move, 'durationMs': duration})])
        assert take['commands'][0]['status'] == 'applied'
        snapshot['cameraMove'] = {'id': move_id, 'move': move, 'status': 'running', 'positionMs': 1200, 'durationMs': duration}
        running = packet()
        pause = packet([command('camera.move.pause', {'moveId': move_id})])
        position = pause['cameraMove']['positionMs']
        snapshot['cameraMove'].update(status='paused', positionMs=position)
        paused = maintain(.5)
        assert paused['cameraMove']['positionMs'] == position
        assert paused['cameraState'] == packet()['cameraState']
        stale = packet([command('camera.move.resume', {'moveId': str(uuid.uuid4())})])
        assert stale['commands'][0]['status'] == 'failed'
        resumed = packet([command('camera.move.resume', {'moveId': move_id})])
        assert resumed['commands'][0]['status'] == 'applied'
        snapshot['cameraMove']['status'] = 'running'
        cancelled = packet([command('camera.move.cancel', {'moveId': move_id})])
        assert cancelled['commands'][0]['status'] == 'applied'
        snapshot['cameraMove']['status'] = 'cancelled'
        observations.append({'move': move, 'prepareKeptProgramme': True, 'take': True, 'pause': True, 'resume': True, 'staleRejected': True, 'cancel': True})
    packet([command('camera.reset', {})])
    snapshot['cameraMove'] = None
    for case in index['cases']:
        if case['gameCode'] not in args.games.split(','):
            continue
        p = case['request']['canonical']
        manifest = json.loads((ipc / 'results' / p['id'] / 'manifest.json').read_text())
        raw = (ipc / 'results' / p['id'] / 'geometry.bin').read_bytes()
        assert hashlib.sha256(raw).hexdigest() == case['geometry']['sha256']
        artifact = {**manifest, 'version': 1, 'profile': 'duindorp-v22', 'path': str(ipc / 'results' / p['id'] / 'geometry.bin'),
                    'bytes': len(raw), 'crc32': zlib.crc32(raw), 'frameCount': case['geometry']['frameCount']}
        snapshot['result'] = None
        snapshot['scene'] = 'minigame'
        snapshot['hold'] = None
        result_cue = None
        packet()
        def prepare(private_result, art):
            nonlocal sequence
            sequence += 1
            now = int(time.time() * 1000)
            request = {**binding, 'brandId': 'vlampie', 'sessionId': session, 'sequence': sequence,
                       'issuedAt': now, 'expiresAt': now + 10000, 'privateResult': private_result, 'artifact': art}
            atomic(ipc / 'private-result-v5.json', request)
            deadline = time.monotonic() + 8
            while time.monotonic() < deadline:
                try:
                    reply = json.loads((ipc / 'private-result-response-v5.json').read_text())
                    if reply.get('sessionId') == session and reply.get('sequence') == sequence:
                        return reply
                except (FileNotFoundError, json.JSONDecodeError):
                    pass
                time.sleep(.025)
            raise RuntimeError('No private native load receipt')
        loaded = prepare(p, artifact)
        assert loaded['status'] == 'loaded' and loaded['visible'] is False and loaded['localAudio'] is False
        hidden = packet()['resultState']
        assert hidden['loaded'] is True and hidden['visibleMeshes'] == 0
        for label, changed_p, changed_a in [('seed', {**p,'seed': p['seed'] + 1}, artifact),
                                            ('winner', {**p,'winnerId': p['entrants'][0]['id']}, artifact),
                                            ('hash', p, {**artifact,'sha256':'0'*64})]:
            invalid = prepare(changed_p, changed_a)
            assert invalid['status'] == 'failed', (label, invalid)
        winner = next(e for e in p['entrants'] if e['id'] == p['winnerId'])
        await_fresh_capture()
        snapshot['result'] = {'id': p['resultId'], 'acknowledged': True, 'presenting': True,
                              'winner': {'name': winner['label'], 'ticket': winner['ticket']}}
        result_cue = {'id': p['id'], 'resultId': p['resultId'], 'mode': 'start'}
        start = packet()
        if args.wait_fresh_capture:
            atomic(root / 'vsm-case-start.json', {'version': 1, 'observedAt': int(time.time() * 1000),
                   'cue': result_cue, 'receipt': start, 'freshCaptureBeforeCue': fresh_capture_proofs[-1],
                   'officialServerResult': False, 'programmeConfirmed': False, 'localAudio': False})
        maintain(1)
        snapshot['hold'] = 'pause'
        paused = packet()['resultState']['frame']
        after = maintain(.5)['resultState']['frame']
        assert paused == after
        snapshot['hold'] = None
        duplicate = prepare(p, artifact)
        assert duplicate['status'] == 'loaded'
        continued = packet()['resultState']['frame']
        assert continued >= paused
        if args.full_duration:
            ended = maintain(manifest['totalSeconds'] + 1)
        else:
            result_cue['mode'] = 'restore'
            ended = packet()
        assert ended['resultState']['frame'] == case['geometry']['frameCount'] - 1
        # V22 deliberately lowers its podium before the final frame. Zero meshes
        # at that point is correct; the official winner remains in the HUD.
        expected_final_visible = final_visible_meshes(raw)
        assert ended['resultState']['visible'] is True
        assert ended['resultState']['visibleMeshes'] == expected_final_visible
        end_heartbeat = heartbeat_verified_end(packet, ended['resultState']) if args.wait_fresh_capture else None
        observations.append({'gameCode': case['gameCode'], 'scenario': case['scenario'], 'hidden': True, 'paused': True,
                             'duplicateNoReplay': True, 'wrongSeedRejected': True, 'wrongWinnerRejected': True, 'wrongHashRejected': True,
                             'lastFrame': ended['resultState']['frame'], 'frameCount': case['geometry']['frameCount'],
                             'winnerId': p['winnerId'], 'fullDuration': args.full_duration,
                             'expectedFinalVisibleMeshes': expected_final_visible, 'nativeResultState': ended['resultState']})
        if end_heartbeat:
            observations[-1]['postEndEmptyHeartbeat'] = end_heartbeat
        print(json.dumps(observations[-1]), flush=True)
    proof = {'version': 1, 'profile': 'duindorp-v22', 'isolatedFixture': True, 'simulatedEngine': False,
             'officialServerResult': False, 'programmeConfirmed': False, 'localAudio': False, 'renderMode': args.render_mode,
             'gpuFramesVerified': False, 'nativeBuildSha256': build,
             'sourceFingerprint': index['sourceFingerprint'], 'exporterSha256': index['exporterSha256'],
             'freshCaptureBeforeCue': fresh_capture_proofs,
             'observations': observations}
    atomic(root / 'isolated-native-protocol-proof.json', proof)
    # Do not keep a runtime alive after this probe. With no fresh packet the actor
    # safely freezes; linking a real staging grant is a separate explicit action.
    print(json.dumps({'status':'passed','observations':len(observations),'officialServerResult':False,'nativeBuildSha256':build}),flush=True)

if __name__ == '__main__':
    main()
