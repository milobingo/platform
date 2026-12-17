#!/usr/bin/env python3
"""One explicitly requested R4 process recovery, with durable actual receipts.

Begin is single use; poll never spawns. No game, grant, source, permission or
official-audio API exists here. Programme test audio remains a separate DEV
operator action. An uncertain or late recovery never receives a success ACK.
"""
import argparse
import base64
import hashlib
import importlib.util
import json
import os
import pathlib
import re
import select
import signal
import stat
import subprocess
import sys
import threading
import time
import uuid
import urllib.request

RUNTIME = pathlib.Path('/tmp/vlampie-v51-staging-full-show-r4-20261216')
FAULT = pathlib.Path('/tmp/vlampie-v51-native-r4-fault-tools-v1-20261216')
PROGRAMME = pathlib.Path('/tmp/vlampie-v51-programme-full-r4-20261216')
TELEMETRY = pathlib.Path('/tmp/vlampie-v51-telemetry-r4-20261216')
IPC = pathlib.Path('/dev/shm/vlampie-v51-staging-full-show-r4-20261216/ipc')
NODE = '/tmp/vlampie-v5-tools-20261215/node-v24.18.0-linux-x64/bin/node'
ENGINE = '/workspace/Vlampie/apps/UE_5.9.0-preview-2/Engine/Binaries/Linux/UnrealEditor'
GAME = '6927c706-5b2c-4170-8499-9d9a90af449e'
MARKER = 'c8d8db91-117d-4ff4-89f0-7531a088f4e2'
OWNER = '23258f80-b4b4-490b-84a3-81cf5ae0416e'
ORIGIN = 'https://milo-staging.dgwebservices.nl'
BUILD = '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'
ALIAS_LAUNCHER_SHA = '231e559b431717157bb4e7aed005c5cee034708a9721761fa8295e7ebe5a818d'
UUID = re.compile(r'[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}')
HASH = re.compile(r'[a-f0-9]{64}')
LIMITS = {'adapter': 90000, 'programme': 180000, 'native': 450000}


def require(value, message='R4 recovery admission differs'):
    if not value:
        raise ValueError(message)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def canonical(value):
    return digest(json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode())


def milliseconds():
    return int(time.time() * 1000)


def owned_bytes(path, maximum=1048576, modes=(0o600,)):
    require(path.is_absolute() and path.resolve() == path, 'Canonical private input required')
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        st = os.fstat(fd)
        require(stat.S_ISREG(st.st_mode) and st.st_uid == 1000 and st.st_nlink == 1 and stat.S_IMODE(st.st_mode) in modes and 0 < st.st_size <= maximum, 'Private owned input differs')
        raw = os.read(fd, maximum + 1)
        after = os.fstat(fd)
        require(len(raw) == st.st_size and (st.st_ino, st.st_size, st.st_mtime_ns) == (after.st_ino, after.st_size, after.st_mtime_ns), 'Input changed during read')
        return raw
    finally:
        os.close(fd)


def private_bytes(path, maximum=1048576):
    return owned_bytes(path, maximum)


def save(path, value, replace=False):
    raw = json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()
    temp = path.with_name(path.name + '.' + str(uuid.uuid4()) + '.tmp') if replace else path
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(raw); stream.flush(); os.fsync(stream.fileno())
    if replace:
        os.replace(temp, path)
    fd = os.open(path.parent, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def artifact(path):
    raw = private_bytes(path)
    return {'file': str(path), 'bytes': len(raw), 'sha256': digest(raw)}


def archive_stopped_native(directory, old_row, stop_raw_sha):
    require(not pathlib.Path('/proc', str(old_row['pid'])).exists(), 'Native must really be stopped before archiving')
    rows = []
    sources = [(RUNTIME / 'native-vulkan.log', 'prior-native-vulkan.log', False), (IPC / 'platform-v5.json', 'prior-platform-v5.json', True), (IPC / 'response-v5.json', 'prior-response-v5.json', False), (RUNTIME / 'capture/frame.json', 'prior-frame.json', False)]
    for source, name, may_update in sources:
        raw = private_bytes(source, 64 * 1024 * 1024 if name.endswith('.log') else 1048576)
        target = directory / name
        fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'wb') as stream:
            stream.write(raw); stream.flush(); os.fsync(stream.fileno())
        require(target.read_bytes() == raw, 'Archived old native artifact differs')
        if not may_update:
            require(digest(private_bytes(source, 64 * 1024 * 1024 if name.endswith('.log') else 1048576)) == digest(raw), 'Stopped native artifact changed during archive')
        rows.append({'source': str(source), 'file': str(target), 'bytes': len(raw), 'sha256': digest(raw), 'sourceMayContinueUpdating': may_update})
    value = {'version': 1, 'gameId': GAME, 'at': milliseconds(), 'oldIdentity': {k: old_row[k] for k in ['role', 'pid', 'startTicks', 'cmdSha256']}, 'acceptedStopRawSha256': stop_raw_sha, 'sourceRemoved': False, 'files': rows}
    save(directory / 'prior-native-archive.json', value)
    return value


def role_for(request):
    if request.get('profile') == 'eighth-unreal-loss':
        require(UUID.fullmatch(request.get('resultId') or '') and UUID.fullmatch(request.get('presentationId') or ''))
        return 'native'
    require(request.get('profile') == 'vlampie-v51-r4-safe-process-handover')
    require(request.get('incident') in ['adapter-restart', 'programme-loss'])
    return 'adapter' if request['incident'] == 'adapter-restart' else 'programme'


def validate_request(request, metadata, scope, stop, row, now):
    role = role_for(request)
    b, c = request.get('binding', {}), request.get('checkpoint', {})
    require(request.get('version') == 1 and request.get('phase') == 'recover' and request.get('credentialsIncluded') is False and UUID.fullmatch(request.get('requestId') or ''))
    expected = {'gameId': GAME, 'marker': MARKER, 'ownerId': OWNER, 'origin': ORIGIN, 'generation': metadata['generation'], 'expiresAt': metadata['expiresAt'], 'clientId': scope['clientId'], 'instanceId': scope['instanceId']}
    require(all(b.get(k) == v for k, v in expected.items()), 'Recovery belongs to another original authority')
    require(type(request.get('createdAt')) is int and type(request.get('deadlineAt')) is int and request['createdAt'] <= now + 500 and request['createdAt'] < request['deadlineAt'] <= min(metadata['expiresAt'] - 1000, request['createdAt'] + LIMITS[role]) and now < request['deadlineAt'], 'Original recovery deadline expired or extended')
    require(c.get('gameId') == GAME and c.get('generation') == b['generation'] and c.get('expiresAt') == b['expiresAt'] and c.get('paused') is True and (c.get('source') == '2d' if role == 'native' else c.get('programmeSource') == '2d') and UUID.fullmatch(c.get('epoch') or '') and HASH.fullmatch(c.get('drawnSha256') or ''), 'A paused canonical 2D checkpoint is mandatory')
    require(c.get('marker') == MARKER and c.get('ownerId') == OWNER and c.get('origin') == ORIGIN and c.get('engineId') == metadata['engineId'] and UUID.fullmatch(c.get('nativeCaptureId') or '') and c.get('simulated') is False, 'Checkpoint must identify the actually issued native renderer')
    require(type(c.get('at')) is int and now - 5000 <= c['at'] <= now + 500, 'Fresh recovery checkpoint required before spawn')
    require(stop.get('version') == 1 and stop.get('gameId') == GAME and stop.get('generation') == b['generation'] and stop.get('expiresAt') == b['expiresAt'] and stop.get('phase') == 'stop' and all(stop.get(k) is True for k in ['actualFault', 'signalled', 'processExited', 'kernelExitConfirmed']) and all(stop.get(k) is False for k in ['forced', 'oldCueReplayed', 'scopeExtended', 'credentialsChanged']), 'Actual previous kernel-confirmed stop required')
    require(type(stop.get('at')) is int and stop['at'] <= c['at'] <= now + 500 and stop.get('roleManifestSha256') == row.get('_roleManifestSha256'), 'Recovery must follow this sealed actual stop')
    identity = stop.get('identity', {})
    require(identity.get('role') == role and all(identity.get(k) == row.get(k) for k in ['pid', 'startTicks', 'cmdSha256', 'executable']), 'Stopped identity differs from sealed role manifest')
    if role == 'native':
        require(c.get('resultAcknowledged') is True and c.get('resultId') == request['resultId'] == stop.get('resultId') and c.get('presentationId') == request['presentationId'] == stop.get('presentationId') and HASH.fullmatch(c.get('officialResultSeal') or ''))
    else:
        require(c.get('officialResultsAcknowledged') == 7 and c.get('roundIndex') == 2 and c.get('goalIndex') == 0 and c.get('stopReceiptSha256') == canonical(stop) and c.get('phase') == 'recover' and c.get('incident') == request['incident'] and stop.get('incident') == request['incident'])
        require(c.get('pending') is False and c.get('windowOpen') is False and c.get('resultOpen') is False and c.get('callActive') is False and c.get('drawHold') is None and c.get('simulated') is False)
        require(type(c.get('lossObservedAt')) is int and stop['at'] <= c['lossObservedAt'] <= c['at'], 'Actual stopped-service loss must be observed before recovery')
    return role


def actual_identity(pid, role, expected_argv=None):
    proc = pathlib.Path('/proc') / str(pid)
    st = (proc / 'stat').read_text(); fields = st[st.rfind(')') + 2:].split()
    raw = (proc / 'cmdline').read_bytes(); args = [v.decode() for v in raw.split(b'\0') if v]
    require(proc.stat().st_uid == 1000 and fields[0] not in ['Z', 'X'], 'New process is not live and owned')
    executable = str((proc / 'exe').resolve())
    require(executable == (ENGINE if role == 'native' else NODE), 'Target has not entered its expected executable')
    if expected_argv is not None:
        require(args == expected_argv, 'Target command changed')
    return {'role': role, 'pid': pid, 'uid': 1000, 'startTicks': fields[19], 'cmdSha256': digest(raw), 'executable': executable, 'argv': args}


def neutral_packet(packet, checkpoint, metadata, role, old_session):
    s = packet.get('snapshot', {})
    require(packet.get('gameId') == GAME and packet.get('engineId') == metadata['engineId'] and packet.get('generation') == metadata['generation'] and packet.get('environment') == ORIGIN and packet.get('profile') == 'duindorp-v22')
    require(packet.get('recovery') is True and packet.get('reveal') is None and packet.get('replayAudio') is False and packet.get('programmeSource') == '2d' and all(c.get('recovered') is True for c in packet.get('commands', [])), 'No historical cue may replay')
    require(s.get('epoch') == checkpoint['epoch'] and canonical(s.get('drawn')) == checkpoint['drawnSha256'] and s.get('hold') == 'pause' and s.get('audio') == {'owner': 'existing-output', 'speaking': False, 'mouth': 0} and not s.get('callMagic') and not s.get('resultTimeline'))
    if role == 'adapter':
        require(packet.get('sessionId') != old_session)
        require(packet.get('resultPresentation', {}).get('mode') not in ['start', 'continue'])
    else:
        require(not packet.get('resultPresentation') and not s.get('result'))
    return packet


def matching_native(packet, receipt, frame, metadata, checkpoint, role, now):
    require(receipt.get('status') == 'applied' and receipt.get('sessionId') == packet.get('sessionId') and receipt.get('sequence') == packet.get('sequence') and receipt.get('gameId') == GAME and receipt.get('engineId') == metadata['engineId'] and receipt.get('generation') == metadata['generation'] and receipt.get('nativeBuildSha256') == BUILD and receipt.get('localAudio') is False and receipt.get('audioOwner') == 'existing-output')
    require(type(receipt.get('capturedAt')) is int and now - 1500 <= receipt['capturedAt'] <= now + 500 and receipt.get('drawn') == packet['snapshot']['drawn'] and receipt.get('appliedVersion') == packet['snapshot'].get('version') and receipt.get('programmeSource') == '2d' and receipt.get('programmeConfirmed') is False)
    require(frame.get('gameId') == GAME and frame.get('generation') == metadata['generation'] and frame.get('engineId') == metadata['engineId'] and frame.get('epoch') == checkpoint['epoch'] and frame.get('captureId') == receipt.get('captureId') and UUID.fullmatch(frame.get('captureId') or '') and type(frame.get('capturedAt')) is int and now - 1500 <= frame['capturedAt'] <= now + 500)
    require((frame['captureId'] != checkpoint['nativeCaptureId']) if role == 'native' else (frame['captureId'] == checkpoint['nativeCaptureId']))
    if role == 'native':
        require(receipt.get('resultState', {}).get('released') is False)
    return {'recovery': True, 'reveal': None, 'replayAudio': False, 'allCommandsRecovered': True, 'packetSha256': canonical(packet), 'receiptSequence': receipt['sequence'], 'nativeCapturedAt': receipt['capturedAt']}


def context(intent):
    manifest_raw = private_bytes(FAULT / 'bundle-manifest.json')
    require(digest(manifest_raw) == intent['faultToolsManifestSha256'])
    manifest = json.loads(manifest_raw)
    for row in manifest['files']:
        source = FAULT / row['path']; raw = source.read_bytes()
        require(source.resolve() == source and not source.is_symlink() and len(raw) == row['bytes'] and digest(raw) == row['sha256'])
    path = FAULT / 'diagnostics/video-r4-fault-common.py'
    spec = importlib.util.spec_from_file_location('r4_recovery_common', path)
    common = importlib.util.module_from_spec(spec); spec.loader.exec_module(common)
    common.verify_bundle(intent['faultToolsManifestSha256'])
    require(digest(common.base.owned_bytes(common.base.TOOLS / 'bundle-manifest.json')) == intent['nativeToolsManifestSha256'])
    scope_raw = private_bytes(RUNTIME / 'private/issued-scope.json'); metadata_raw = private_bytes(RUNTIME / 'private/session-metadata.json')
    scope, metadata = json.loads(scope_raw), json.loads(metadata_raw)
    common.validate_scope(metadata, scope, milliseconds())
    roles_raw = private_bytes(pathlib.Path(intent['roleManifest']))
    require(digest(roles_raw) == intent['roleManifestSha256'])
    roles = json.loads(roles_raw)
    common.end.validate_manifest(roles, scope, metadata, digest(scope_raw), digest(metadata_raw))
    stop_path = pathlib.Path(intent['stopReceipt'])
    require(stop_path.parent.parent == RUNTIME / 'private/fault-transfers' and UUID.fullmatch(stop_path.parent.name) and stop_path.name == 'actual-stop.json', 'Only the actual accepted stop artifact is supported')
    stop_raw = private_bytes(stop_path)
    require(digest(stop_raw) == intent['stopReceiptSha256'])
    stop = json.loads(stop_raw); role = role_for(intent['request'])
    require(stop.get('metadataSha256') == digest(metadata_raw) and stop.get('issuedScopeSha256') == digest(scope_raw) and stop.get('faultToolsManifestSha256') == intent['faultToolsManifestSha256'], 'Accepted stop must retain the exact original scope, adoption and tools')
    row = next(r for r in roles['processes'] if r['role'] == role)
    row = {**row, '_roleManifestSha256': intent['roleManifestSha256']}
    validate_request(intent['request'], metadata, scope, stop, row, milliseconds())
    require(not pathlib.Path('/proc', str(row['pid'])).exists(), 'Old stopped PID is still present; never start twice')
    for item in row['files']:
        raw = common.end.file_bytes(pathlib.Path(item['path']), 67108864 if role == 'native' else 4194304, item['private'])
        require(digest(raw) == item['sha256'] and len(raw) == item['bytes'])
    require(digest(pathlib.Path(NODE).read_bytes()) == common.base.NODE_SHA and digest((common.base.PROJECT / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so').read_bytes()) == BUILD)
    return common, scope, metadata, roles, row, stop


def progress(directory, intent, **extra):
    value = {'version': 1, 'profile': 'vlampie-v51-r4-actual-recovery-pending', 'pending': True, 'requestId': intent['request']['requestId'], 'requestSha256': canonical(intent['request']), 'gameId': GAME, 'generation': intent['request']['binding']['generation'], 'at': milliseconds(), 'originalDeadlineAt': intent['request']['deadlineAt'], 'spawnRepeated': False, 'receiptCreated': False, 'identity': None, 'launchReceiptSha256': None, 'beginIntentSha256': digest(private_bytes(directory / 'intent.json')), 'targetLaunchPending': not (directory / 'spawn-created.json').exists(), **extra}
    for key, file in [('controllerIdentity', 'controller-actual.json'), ('launchReceiptSha256', 'spawn-created.json')]:
        path = directory / file
        if path.exists():
            value[key] = json.loads(private_bytes(path)) if key == 'controllerIdentity' else digest(private_bytes(path))
    save(directory / 'progress.json', value, True)
    return value


def worker(directory):
    intent = json.loads(private_bytes(directory / 'intent.json'))
    common, scope, metadata, roles, row, stop = context(intent)
    request, role = intent['request'], role_for(intent['request'])
    checkpoint = request['checkpoint']; old = json.loads(private_bytes(IPC / 'platform-v5.json'))
    old_session = old.get('sessionId'); selected = []; watching = True

    def watch():
        while watching and milliseconds() < request['deadlineAt']:
            try:
                raw = private_bytes(IPC / 'platform-v5.json'); packet = json.loads(raw)
                neutral_packet(packet, checkpoint, metadata, role, old_session)
                if packet['issuedAt'] >= request['createdAt'] and packet['expiresAt'] > milliseconds():
                    if not selected:
                        save(directory / 'first-neutral-recovery-packet.json', packet)
                        selected.append(packet)
            except (OSError, ValueError, KeyError):
                pass
            time.sleep(.005)

    thread = None
    if role in ['adapter', 'native']:
        thread = threading.Thread(target=watch, daemon=True); thread.start()
    argv = list(row['argv'])
    env = {**os.environ, 'HOME': '/home/ubuntu', 'TMPDIR': '/tmp', 'PLAYWRIGHT_BROWSERS_PATH': '/tmp/vlampie-v5-browser-r2-20261215/browsers', 'LD_LIBRARY_PATH': '/tmp/vlampie-v5-vulkan-loader-20261215/deps/usr/lib/x86_64-linux-gnu:/usr/lib/x86_64-linux-gnu'}
    if role == 'native':
        launcher = common.base.TOOLS / 'native/Start-Private-Broadcast-V51-Full.sh'
        require(digest(owned_bytes(launcher, modes=(0o600,))) == ALIAS_LAUNCHER_SHA)
        archive_stopped_native(directory, row, intent['stopReceiptSha256'])
        argv = ['bash', str(launcher), str(common.base.PROJECT), str(RUNTIME), '--preview']
    if role == 'programme':
        argv, telemetry_argv = prepare_programme(directory, common, roles, row)
    require(milliseconds() < request['deadlineAt'] and milliseconds() < scope['expiresAt'])
    log = os.open(directory / 'target.log', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        target = subprocess.Popen(argv, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, start_new_session=True, env=env)
    finally:
        os.close(log)
    save(directory / 'spawn-created.json', {'at': milliseconds(), 'pid': target.pid, 'argv': argv, 'requestSha256': canonical(request), 'scopeExtended': False})
    identity = None; progress_at = 0
    try:
        while milliseconds() < min(request['deadlineAt'], scope['expiresAt']):
            try:
                identity = actual_identity(target.pid, role, None if role == 'native' else argv)
                common.end.validate_argv(role, identity['argv'])
                if not (directory / 'actual-process.json').exists():
                    save(directory / 'actual-process.json', identity)
            except (OSError, ValueError):
                require(target.poll() is None, 'Requested target exited before verified recovery')
                if milliseconds() - progress_at >= 500:
                    progress(directory, intent, requestedRole=role, targetPendingExec=True); progress_at = milliseconds()
                time.sleep(.05); continue
            if role in ['adapter', 'native'] and selected:
                try:
                    receipt = json.loads(private_bytes(IPC / 'response-v5.json'))
                    frame = json.loads(private_bytes(RUNTIME / 'capture/frame.json'))
                    packet = selected[0]
                    # Preserve the first neutral packet, but a later equally
                    # neutral packet may be the actually matching native ACK.
                    latest = json.loads(private_bytes(IPC / 'platform-v5.json'))
                    neutral_packet(latest, checkpoint, metadata, role, old_session)
                    recovery = matching_native(latest, receipt, frame, metadata, checkpoint, role, milliseconds())
                    save(directory / 'matching-recovery-packet.json', latest)
                    save(directory / 'matching-native-ack.json', receipt)
                    result = {'version': 1, 'gameId': GAME, 'generation': metadata['generation'], 'phase': 'recover', 'at': milliseconds(), 'identity': {k: identity[k] for k in ['role', 'pid', 'startTicks', 'cmdSha256']}, 'oldCueReplayed': False, 'scopeExtended': False, 'credentialsChanged': False, 'sameSessionConfiguration': True, 'recoveryPacket': recovery, 'firstRecoveryPacketSha256': canonical(packet)}
                    if role == 'native':
                        result.update(nativeRecovered=True, captureId=frame['captureId'])
                    else:
                        result.update(recovered=True, incident=request['incident'])
                    result['artifacts'] = {name: artifact(directory / path) for name, path in [('actualProcess', 'actual-process.json'), ('firstRecoveryPacket', 'first-neutral-recovery-packet.json'), ('matchingRecoveryPacket', 'matching-recovery-packet.json'), ('nativeAck', 'matching-native-ack.json')]}
                    if role == 'native':
                        result['artifacts']['priorNativeArchive'] = artifact(directory / 'prior-native-archive.json')
                    require(milliseconds() < min(request['deadlineAt'], scope['expiresAt']), 'No late recovery receipt')
                    save(directory / 'result.json', {'receipt': result}); return
                except (OSError, ValueError, KeyError):
                    pass
            elif role == 'programme':
                facts = programme_ready(directory, common, request, identity, telemetry_argv, env)
                if facts:
                    require(milliseconds() < min(request['deadlineAt'], scope['expiresAt']), 'No late recovery receipt')
                    save(directory / 'result.json', {'programmeRecovery': facts, 'needsOrdinaryTestAudio': True}); return
            if milliseconds() - progress_at >= 500:
                progress(directory, intent, identity={k: identity[k] for k in ['role', 'pid', 'startTicks', 'cmdSha256']}, requestedRole=role, targetPendingExec=False); progress_at = milliseconds()
            time.sleep(.025 if role != 'programme' else .2)
        raise ValueError('Original recovery deadline reached; no late ACK')
    finally:
        watching = False
        if thread:
            thread.join(timeout=.1)


def prepare_programme(directory, common, roles, old):
    config = PROGRAMME / 'private/config-after-planned-loss.json'
    old_cfg = json.loads(private_bytes(pathlib.Path(old['argv'][2])))
    new_cfg = json.loads(private_bytes(config))
    require({k: v for k, v in old_cfg.items() if k not in ['workDirectory', 'viewer']} == {k: v for k, v in new_cfg.items() if k not in ['workDirectory', 'viewer']}, 'No source/control/grant configuration may change')
    require(new_cfg['workDirectory'] == str(PROGRAMME / 'run-after-planned-loss'))
    validate_viewer(old_cfg['viewer'], new_cfg['viewer'], milliseconds(), new_cfg['expiresAt'])
    telemetry = next(r for r in roles['processes'] if r['role'] == 'telemetry')
    for item in telemetry['files']:
        data = common.end.file_bytes(pathlib.Path(item['path']), 4194304, item['private'])
        require(digest(data) == item['sha256'] and len(data) == item['bytes'])
    tele_cfg = TELEMETRY / 'private/config-after-planned-loss.json'
    before = json.loads(private_bytes(pathlib.Path(telemetry['argv'][2]))); after = json.loads(private_bytes(tele_cfg))
    work = pathlib.Path(new_cfg['workDirectory'])
    require({k: v for k, v in before.items() if k != 'outputBrowserFile'} == {k: v for k, v in after.items() if k != 'outputBrowserFile'} and after['outputBrowserFile'] == str(work / 'browser.json'))
    journal = pathlib.Path(old_cfg['workDirectory']) / 'compositor.json'; raw = private_bytes(journal)
    value = json.loads(raw)
    require(value['gameId'] == GAME and value['generation'] == new_cfg['generation'] and value['engineId'] == new_cfg['engineId'] and value['source'] == '2d' and type(value['sequence']) is int and value['sequence'] > 0)
    require(not work.exists())
    work.mkdir(mode=0o700)
    fd = os.open(work / 'compositor.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(raw); stream.flush(); os.fsync(stream.fileno())
    save(directory / 'sealed-compositor-journal.json', {'source': str(journal), 'sha256': digest(raw), 'sequence': value['sequence'], 'commandsSha256': canonical(value['commands']), 'oldKernelExitVerified': True})
    actual = common.end.actual_identity(telemetry)
    if not actual['alreadyGone']:
        handle = os.pidfd_open(telemetry['pid'])
        try:
            require(common.end.actual_identity(telemetry) == actual)
            signal.pidfd_send_signal(handle, signal.SIGTERM, None, 0)
            require(bool(select.select([handle], [], [], 5)[0]), 'Old telemetry did not exit; no escalation')
        finally:
            os.close(handle)
    save(directory / 'old-telemetry-stopped.json', {'identity': actual, 'normalSigtermOnly': not actual['alreadyGone'], 'kernelExitConfirmed': True, 'forced': False})
    return [NODE, str(PROGRAMME / 'run.mjs'), str(config)], [NODE, str(TELEMETRY / 'telemetry.mjs'), str(tele_cfg)]


def validate_viewer(before, after, now, expires_at):
    require({k: v for k, v in before.items() if k != 'token'} == {k: v for k, v in after.items() if k != 'token'} and set(after) == {'url', 'token', 'room', 'publisherIdentity'}, 'Only the existing subscribe token may refresh')
    token = after.get('token')
    require(isinstance(token, str) and len(token) < 8192 and len(token.split('.')) == 3)
    segment = token.split('.')[1]; claims = json.loads(base64.urlsafe_b64decode(segment + '=' * (-len(segment) % 4)))
    video = claims.get('video', {})
    require(type(claims.get('exp')) is int and now + 15000 < claims['exp'] * 1000 <= min(expires_at + 1000, now + 180000), 'A fresh bounded ordinary viewer token is required')
    require(video.get('room') == 'programme-' + GAME and video.get('roomJoin') is True and video.get('canSubscribe') is True and video.get('canPublish') is False and video.get('canPublishData') is False, 'The viewer cannot acquire publish permissions')
    return True


def programme_ready(directory, common, request, identity, telemetry_argv, env):
    work = PROGRAMME / 'run-after-planned-loss'
    try:
        observation = json.loads(private_bytes(work / 'latest-observation.json'))
        sample, source = observation['sample'], observation['sourceState']; now = milliseconds()
        require(observation['source'] == '2d' and observation['width'] == 1280 and observation['height'] == 720 and now - 1500 <= observation['at'] <= now + 500 and sample['connected'] is True and sample['frames'] > 2 and sample['lastFrameAt'] > request['createdAt'] and now - sample['lastFrameAt'] < 1500 and source['stopped'] is False and source['captureDiagnostic']['guard']['ready'] is True)
        require(source['connectionState'] == 'connected' and all(any(t.get('kind') == kind and t.get('readyState') == 'live' for t in source['captureDiagnostic']['tracks']) for kind in ['audio', 'video']))
        if not (directory / 'new-telemetry-created.json').exists():
            log = os.open(directory / 'new-telemetry.log', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            try:
                target = subprocess.Popen(telemetry_argv, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, start_new_session=True, env=env)
            finally:
                os.close(log)
            save(directory / 'new-telemetry-created.json', {'pid': target.pid, 'argv': telemetry_argv, 'at': now})
            return None
        meta = json.loads(private_bytes(directory / 'new-telemetry-created.json'))
        telemetry = actual_identity(meta['pid'], 'telemetry', telemetry_argv)
        common.end.validate_argv('telemetry', telemetry['argv'])
        cfg = json.loads(private_bytes(pathlib.Path(telemetry_argv[2])))
        api_request = urllib.request.Request('http://127.0.0.1:19123/observations', headers={'Authorization': 'Bearer ' + cfg['secret']})
        # Explicit no-proxy loopback. This is the existing read-only observer;
        # not a game, provider, publication or control request.
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(api_request, timeout=1) as response:
            require(response.status == 200 and int(response.headers.get('Content-Length', 0)) <= 65536)
            observed = json.loads(response.read(65537)); native, output = observed.get('native', {}), observed.get('output', {})
        require(observed.get('gameId') == GAME and observed.get('generation') == cfg['generation'] and observed.get('expiresAt') == cfg['expiresAt'] and observed.get('apiWrites') == 0 and observed.get('providerRequests') == 0 and observed.get('controlAvailable') is False)
        require(all(v and v.get('gameId') == GAME and v.get('generation') == cfg['generation'] and type(v.get('at')) is int and now - 1500 <= v['at'] <= now + 500 for v in [native, output]) and output.get('actualOutputStage') is True)
        save(directory / 'new-telemetry-actual.json', telemetry)
        return {'version': 1, 'gameId': GAME, 'generation': request['binding']['generation'], 'incident': 'programme-loss', 'phase': 'recover', 'at': milliseconds(), 'identity': {k: identity[k] for k in ['role', 'pid', 'startTicks', 'cmdSha256']}, 'recovered': True, 'oldCueReplayed': False, 'scopeExtended': False, 'credentialsChanged': False, 'sameSessionConfiguration': True, 'telemetryReattached': True, 'telemetryIdentity': telemetry, 'mediaObservationAt': observation['at'], 'sealedCompositorJournalSha256': json.loads(private_bytes(directory / 'sealed-compositor-journal.json'))['sha256'], 'artifacts': {name: artifact(directory / path) for name, path in [('actualProcess', 'actual-process.json'), ('actualTelemetry', 'new-telemetry-actual.json'), ('compositorCarry', 'sealed-compositor-journal.json')]}}
    except (OSError, ValueError, KeyError):
        return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--begin', action='store_true'); action.add_argument('--poll'); action.add_argument('--worker', type=pathlib.Path)
    parser.add_argument('--request-part', nargs='+', default=[])
    parser.add_argument('--request-sha256'); parser.add_argument('--role-manifest'); parser.add_argument('--role-manifest-sha256')
    parser.add_argument('--stop-receipt'); parser.add_argument('--stop-receipt-sha256')
    parser.add_argument('--fault-tools-manifest-sha256'); parser.add_argument('--native-tools-manifest-sha256'); parser.add_argument('--self-sha256', required=True)
    args = parser.parse_args()
    require(HASH.fullmatch(args.self_sha256 or '') and digest(pathlib.Path(__file__).read_bytes()) == args.self_sha256)
    if os.getuid() == 0:
        os.setgroups([1000]); os.setgid(1000); os.setuid(1000)
    require(os.getuid() == 1000 and os.getgid() == 1000, 'Only the owned studio user may recover a role')
    os.umask(0o077)
    if args.worker:
        try:
            worker(args.worker)
        except Exception:
            if not (args.worker / 'result.json').exists():
                save(args.worker / 'result.json', {'ok': False, 'code': 'v51_r4_recovery_unconfirmed', 'at': milliseconds(), 'successReceiptCreated': False})
        return
    if args.begin:
        require(args.request_part and all(len(v) <= 3000 for v in args.request_part) and sum(map(len, args.request_part)) <= 1398104)
        raw = base64.b64decode(''.join(args.request_part), validate=True); require(len(raw) <= 1048576)
        request = json.loads(raw); require(canonical(request) == args.request_sha256)
        directory = RUNTIME / 'private' / ('recovery-' + request['requestId'])
        require(all(HASH.fullmatch(v or '') for v in [args.role_manifest_sha256, args.stop_receipt_sha256, args.fault_tools_manifest_sha256, args.native_tools_manifest_sha256]))
        intent = {'request': request, 'roleManifest': args.role_manifest, 'roleManifestSha256': args.role_manifest_sha256, 'stopReceipt': args.stop_receipt, 'stopReceiptSha256': args.stop_receipt_sha256, 'faultToolsManifestSha256': args.fault_tools_manifest_sha256, 'nativeToolsManifestSha256': args.native_tools_manifest_sha256, 'selfSha256': args.self_sha256}
        context(intent)  # No directory/spawn on a rejected or expired request.
        require(not directory.exists(), 'A recovery request is single use, including uncertain failure')
        directory.mkdir(mode=0o700); save(directory / 'intent.json', intent)
        proc = subprocess.Popen(['python3', '-B', str(pathlib.Path(__file__).resolve()), '--worker', str(directory), '--self-sha256', args.self_sha256], stdin=subprocess.DEVNULL, stdout=(directory / 'controller.log').open('xb'), stderr=subprocess.STDOUT, start_new_session=True)
        root = pathlib.Path('/proc', str(proc.pid)); st = (root / 'stat').read_text(); fields = st[st.rfind(')') + 2:].split()
        controller = {'pid': proc.pid, 'uid': root.stat().st_uid, 'startTicks': fields[19], 'cmdSha256': digest((root / 'cmdline').read_bytes())}
        save(directory / 'controller-actual.json', controller)
        value = progress(directory, intent, observationOnly=False, requestedRole=role_for(request), targetPendingExec=True, controllerIdentity=controller)
    else:
        require(UUID.fullmatch(args.poll or '')); directory = RUNTIME / 'private' / ('recovery-' + args.poll)
        intent = json.loads(private_bytes(directory / 'intent.json')); require(intent['selfSha256'] == args.self_sha256)
        end = min(milliseconds() + 15000, intent['request']['deadlineAt'])
        while milliseconds() < end and not (directory / 'result.json').exists():
            time.sleep(.1)
        scope = json.loads(private_bytes(RUNTIME / 'private/issued-scope.json'))
        require(scope.get('gameId') == GAME and scope.get('generation') == intent['request']['binding']['generation'] and scope.get('expiresAt') == intent['request']['binding']['expiresAt'] and milliseconds() < min(intent['request']['deadlineAt'], scope['expiresAt']), 'No late result may be acknowledged')
        value = json.loads(private_bytes(directory / 'result.json')) if (directory / 'result.json').exists() else {**json.loads(private_bytes(directory / 'progress.json')), 'observationOnly': True}
    print(json.dumps(value, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main()
