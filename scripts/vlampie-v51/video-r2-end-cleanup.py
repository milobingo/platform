#!/usr/bin/env python3
"""Final R2 cleanup admission, separate from the seven-result fault tests.

Default is read-only. Only a fresh ordinary owner-API shutdown checkpoint and
the separately hashed, actual latest process manifest admit PID-bound SIGTERM.
No API call, restart, grant change, name/group kill or escalation is provided.
"""
import argparse
import hashlib
import json
import os
import pathlib
import select
import signal
import stat
import time

GAME = 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'
MARKER = 'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0'
OWNER = '23258f80-b4b4-490b-84a3-81cf5ae0416e'
EXPIRY = 1797448310363
RUNTIME = pathlib.Path('/tmp/vlampie-v51-staging-full-show-r2-20261216')
TOOLS = pathlib.Path('/tmp/vlampie-v51-native-r2-tools-v2-20261216')
PROJECT = pathlib.Path('/tmp/vlampie-v51-native-20261216/project')
ORIGINAL = pathlib.Path('/workspace/Vlampie/DuindorpLiveV22/project')
ORIGINAL_MANIFEST = pathlib.Path('/workspace/Vlampie/Codex-V51-20261216/originals-before.json')
ORIGINAL_MANIFEST_SHA = '625654d7d2f1a75fada3850399bb095a7bfd8847b094af8402e9d066d98ae2c4'
BUILD = '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'
META_SHA = '0bfb9827fec322562d8fba4920c691a06f5b8025631ab94d56aa20d1075347df'
NODE = '/tmp/vlampie-v5-tools-20261215/node-v24.18.0-linux-x64/bin/node'
ENGINE = '/workspace/Vlampie/apps/UE_5.9.0-preview-2/Engine/Binaries/Linux/UnrealEditor'
PROGRAMMES = [pathlib.Path('/tmp/' + name) for name in [
    'vlampie-v51-programme-full-r2-20261216',
    'vlampie-v51-programme-full-r2-recovery-20261216',
    'vlampie-v51-programme-full-r2-after-seven-20261216']]
TELEMETRY = pathlib.Path('/tmp/vlampie-v51-telemetry-r2-gen9-20261216')
CURRENT_PROGRAMME = pathlib.Path('/tmp/vlampie-v51-programme-full-r2-recovery2-20261216')
DIAGNOSTIC_ADAPTER = pathlib.Path('/tmp/vlampie-v51-r2-adapter-exitdiag-20261216')
OUTPUT_OBSERVER = pathlib.Path('/tmp/vlampie-v51-output-observer-r2-20261216')
REQUIRED_ROLES = {'native', 'adapter', 'sidecar', 'geometry', 'programme-jpeg', 'preview-jpeg', 'programme', 'telemetry', 'output-observer'}


def require(value, message):
    if not value:
        raise ValueError(message)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def canonical(value):
    return sha(json.dumps(value, sort_keys=True, separators=(',', ':')).encode())


def is_sha(value):
    return isinstance(value, str) and len(value) == 64 and all(c in '0123456789abcdef' for c in value)


def owned(path, maximum=4 * 1024 * 1024):
    require(path.is_absolute() and path.resolve() == path and not path.is_symlink(), 'Canonical own file required')
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        st = os.fstat(fd)
        require(stat.S_ISREG(st.st_mode) and st.st_uid == 1000 and st.st_nlink == 1 and not st.st_mode & 0o077 and st.st_size <= maximum, 'Private own file required')
        raw = os.read(fd, maximum + 1)
        require(len(raw) == st.st_size, 'Private file changed or is too large')
        return raw
    finally:
        os.close(fd)


def validate_checkpoint(value, now):
    closed_media = value.get('profile') == 'vlampie-v51-r2-closed-media-end-cleanup'
    require(value.get('version') == 1 and value.get('profile') in ['vlampie-v51-r2-normal-end-cleanup', 'vlampie-v51-r2-closed-media-end-cleanup'] and value.get('gameId') == GAME and value.get('marker') == MARKER and value.get('ownerId') == OWNER and value.get('generation') == 9 and value.get('expiresAt') == EXPIRY and value.get('origin') == 'https://milo-staging.dgwebservices.nl', 'Only the issued R2 shutdown is permitted')
    require(type(value.get('at')) is int and now - 30000 <= value['at'] <= now + 500 and now < EXPIRY, 'Fresh unextended shutdown checkpoint required')
    require(value.get('normalApiOnly') is True and value.get('scopeExtended') is False and value.get('programmeSourceBeforeRevoke') == '2d', 'Ordinary owner shutdown of the same 2D source required')
    if closed_media:
        require(value.get('mediaRecovered') is False and value.get('outputVerifiedNow') is False and value.get('historical2Donly') is True and value.get('programmeOutputBeforeRevoke') == 'unavailable', 'The failed-media shutdown must not claim recovered or verified output')
        failed = value.get('failedMedia', {})
        receiver = failed.get('receiver', {})
        publisher = failed.get('publisher', {})
        require(receiver.get('rawSha256') == '5fceebec000981d74d8510f4604645788d4cac59f0731c1ed2ac6822f4515dbb' and receiver.get('bytes') == 797142549 and receiver.get('recordingId') == 'c4795fb2-514d-46e6-9374-9a958226fe7c', 'Only the actual failed R2 receiver recording may be closed')
        require(all(receiver.get(key) is True for key in ['failed', 'containerFinalized', 'rawRehashConfirmed', 'browserClosed', 'receiverKernelExitConfirmed']) and receiver.get('flushedAt') == 1797445090179 and receiver['flushedAt'] <= value['at'], 'The failed recording must be flushed, rehashed and closed')
        require(publisher.get('identity') == {'pid': 232628, 'uid': 1000, 'startTicks': '255562331', 'cmdSha256': '914e543e95920d3e769a3f6d4d8483e000b5921c9ae048bd53ffd436b109ff97'} and publisher.get('kernelExitObserved') is True and publisher.get('kernelExitMethod') == 'proc-stat-enoent' and type(publisher.get('observedAt')) is int and 1797444931057 <= publisher['observedAt'] <= value['at'] and publisher.get('reportedFailureAt') == 1797444931057 and publisher.get('diagnosticSha256') == '17dd215eb10f1081721026e69d7e7d0e71b7b3f0f35dd479401216539539fa23', 'Actual sole-publisher absence and immutable failure evidence required')
        official = value.get('officialStateSeal', {})
        require(official == {'drawnCount': 51, 'epoch': '727ead9a-a55b-4351-8960-dbb58e5394e9', 'drawCommitId': '6da151dc-8e50-48e2-a655-5a6458b03e66', 'lastNumber': 23, 'officialAudioStarted': True, 'officialAudioEnded': False}, 'The partial official announcement must remain explicitly incomplete')
        require(value.get('preserved', {}).get('partialOfficialAudio') is True, 'Partial audio must not be reported as completed')
    else:
        require(value.get('programmeOutputBeforeRevoke') == 'verified', 'Ordinary owner shutdown after verified 2D required')
    for key in ['broadcastEnded', 'engineGrantRevoked', 'compositorGrantRevoked', 'obsAccessRevoked', 'controlExpired', 'producerExpired']:
        require(value.get(key) is True, 'Server shutdown/revocation is not complete: ' + key)
    preserved = value.get('preserved', {})
    require(preserved.get('status') in ['running', 'ended', 'finished'] and (preserved.get('paused') is True or preserved['status'] in ['ended', 'finished']), 'Finale or a preserved manual pause required')
    require(all(preserved.get(key) is False for key in ['pending', 'resultHold', 'windowOpen', 'call', 'drawHold']), 'Open gameplay work must be resolved through normal APIs first')
    require(is_sha(value.get('canonicalBeforeSha256')) and value.get('canonicalBeforeSha256') == value.get('canonicalAfterSha256'), 'Normal cleanup must preserve the official state')
    actions = value.get('actions', [])
    require(len(actions) == 4 and [a.get('name') for a in actions] == ['broadcast-stop', 'revoke-engine', 'revoke-compositor', 'revoke-obs'], 'Four ordinary API results are required')
    action_reference = value['at']
    if closed_media and 'originalCleanupAt' in value:
        require(value.get('originalCleanupAt') == 1797445416261 and value.get('originalCleanupCheckpointSha256') == '8d341c83081617a45954acfb98d7f0bfddc86daf40caa5b66b84ecf9bf4e005c' and value.get('revalidatedAt') == value['at'], 'Only the actual completed cleanup may be read-only revalidated')
        observation = value.get('revalidation', {})
        require(observation.get('method') == 'same-existing-context-inert-readonly-tab' and observation.get('ordinaryGetRequests') == 6 and all(observation.get(key) is False for key in ['appBundleLoaded', 'producerBooted', 'scopeExtended']) and observation.get('apiMutations') == 0, 'Current revocation must be revalidated without replaying API actions')
        action_reference = value['originalCleanupAt']
    require(all(a.get('status') == 200 and type(a.get('at')) is int and a['at'] <= a.get('responseAt', 0) <= action_reference and action_reference - a['at'] <= 180000 for a in actions), 'The original normal API operations did not succeed within their original shutdown window')
    return value


def validate_argv(role, args):
    require(isinstance(args, list) and all(isinstance(a, str) and '\0' not in a for a in args), 'Actual argument vector required')
    fixed = {
        'sidecar': [NODE, str(TOOLS / 'bridge/sidecar.mjs'), str(RUNTIME / 'private/sidecar.json')],
        'geometry': [NODE, str(TOOLS / 'bridge/geometry-worker.mjs'), str(RUNTIME / 'private/geometry.json')],
        'programme-jpeg': ['python3', '-B', str(TOOLS / 'native/private-jpeg-capture-v51.py'), '--runtime', str(RUNTIME)],
        'preview-jpeg': ['python3', '-B', str(TOOLS / 'native/private-preview-jpeg-v51.py'), '--runtime', str(RUNTIME), '--fps', '8'],
    }
    if role in fixed:
        require(args == fixed[role], 'Another runtime or command is not eligible')
    elif role == 'adapter':
        require(args in [[NODE, str(TOOLS / 'bridge/adapter.mjs'), str(RUNTIME / 'private/adapter.json')], [NODE, str(DIAGNOSTIC_ADAPTER / 'adapter.mjs'), str(RUNTIME / 'private/adapter.json')]], 'Another adapter/runtime is not eligible')
    elif role == 'output-observer':
        require(args == [NODE, str(OUTPUT_OBSERVER / 'observer.mjs'), str(OUTPUT_OBSERVER / 'private/config.json')], 'Only the actual separate passive observer is eligible')
    elif role == 'native':
        require(args[:2] == [ENGINE, str(PROJECT / 'DuindorpLive.uproject')], 'Another Unreal project is not eligible')
        for token in ['-game', '-VlampiePlatformV5', '-VlampiePrivateBroadcastV5', '-VlampieV51ShadowQueue', '-nosound', '-VlampiePlatformDirectory=' + str(RUNTIME / 'ipc'), '-VlampiePlatformCaptureDirectory=' + str(RUNTIME / 'capture'), '-VlampiePlatformPreviewCaptureDirectory=' + str(RUNTIME / 'preview-capture')]:
            require(args.count(token) == 1, 'Required exact native binding differs')
        require(not any(a.startswith('-VlampiePlatformDirectory=') and a != '-VlampiePlatformDirectory=' + str(RUNTIME / 'ipc') for a in args), 'Ambiguous native scope')
    elif role == 'resources':
        require(len(args) == 9 and args[:5] == ['python3', '-B', str(TOOLS / 'diagnostics/video-full-resource-sample.py'), '--runtime', str(RUNTIME)] and args[5] == '--pid' and args[6].isdigit() and args[7] == '--start-ticks' and args[8].isdigit(), 'Another resource observer is not eligible')
    elif role == 'programme':
        require(len(args) == 2 and args[0] == NODE and (any(args[1] == str(p / name) for p in PROGRAMMES for name in ['launch-route-ready.mjs', 'launch-recovery-gpu-checked.mjs']) or args[1] == str(CURRENT_PROGRAMME / 'launch-recovery-gpu-checked-v3.mjs')), 'Another programme is not eligible')
    elif role == 'telemetry':
        require(len(args) == 3 and args[:2] == [NODE, str(TELEMETRY / 'telemetry-gen9.mjs')] and (args[2] == str(TELEMETRY / 'server-config-full-r2.json') or any(args[2] == str(p / 'private/telemetry-config-recovery.json') for p in [*PROGRAMMES, CURRENT_PROGRAMME])), 'Another telemetry service is not eligible')
    else:
        require(False, 'Unknown process role')


def validate_manifest(value):
    require(value.get('version') == 1 and value.get('profile') == 'vlampie-v51-r2-actual-final-processes' and value.get('gameId') == GAME and value.get('generation') == 9 and value.get('expiresAt') == EXPIRY and value.get('metadataSha256') == META_SHA, 'Actual latest R2 process manifest required')
    rows = value.get('processes', [])
    roles = [r.get('role') for r in rows]
    require(REQUIRED_ROLES <= set(roles) <= REQUIRED_ROLES | {'resources'} and len(roles) == len(set(roles)), 'Exactly the known owned roles are permitted')
    require(len({r.get('pid') for r in rows}) == len(rows), 'A process may not have two roles')
    for row in rows:
        require(type(row.get('pid')) is int and row['pid'] > 1 and row.get('uid') == 1000 and isinstance(row.get('startTicks'), str) and row['startTicks'].isdigit() and is_sha(row.get('cmdSha256')), 'PID/start/UID/command evidence required')
        validate_argv(row['role'], row.get('argv'))
        expected = ENGINE if row['role'] == 'native' else '/usr/bin/python3.12' if row['role'] in ['programme-jpeg', 'preview-jpeg', 'resources'] else NODE
        require(row.get('executable') == expected and sha(('\0'.join(row['argv']) + '\0').encode()) == row['cmdSha256'], 'Actual executable/command proof differs')
    native = next(row for row in rows if row['role'] == 'native')
    for row in rows:
        if row['role'] == 'resources':
            require(row['argv'][6] == str(native['pid']) and row['argv'][8] == native['startTicks'], 'Resource observer belongs to another native process')
    return value


def verify_originals():
    require(not ORIGINAL_MANIFEST.is_symlink() and sha(ORIGINAL_MANIFEST.read_bytes()) == ORIGINAL_MANIFEST_SHA, 'Original preservation manifest differs')
    manifest = json.loads(ORIGINAL_MANIFEST.read_text())
    require(manifest.get('count') == 490 and len(manifest.get('files', [])) == 490, 'Original490 inventory differs')
    require({p.relative_to(ORIGINAL).as_posix() for p in ORIGINAL.rglob('*') if p.is_file()} == {r['path'] for r in manifest['files']}, 'Original project files were added or removed')
    for row in manifest['files']:
        path = ORIGINAL / row['path']
        require(path.resolve() == path and not path.is_symlink() and sha(path.read_bytes()) == row['sha256'], 'An original project file changed')
    require(sha((PROJECT / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so').read_bytes()) == BUILD, 'B5 native module differs')
    return {'originalFilesUnchanged': 490, 'originalManifestSha256': ORIGINAL_MANIFEST_SHA, 'nativeBuildSha256': BUILD}


def actual_identity(row):
    root = pathlib.Path('/proc') / str(row['pid'])
    try:
        st = root.stat()
    except FileNotFoundError:
        return {**row, 'alreadyGone': True}
    state = (root / 'stat').read_text().split(') ', 1)[1].split()
    require(st.st_uid == 1000 and state[19] == row['startTicks'], 'PID was reused or belongs to someone else')
    if state[0] in ['Z', 'X']:
        return {**row, 'alreadyGone': True}
    raw = (root / 'cmdline').read_bytes()
    require(sha(raw) == row['cmdSha256'] and str((root / 'exe').resolve()) == row['executable'], 'Process command or executable changed')
    require(raw.split(b'\0')[:-1] == [v.encode() for v in row['argv']], 'Actual argument vector changed')
    return {**row, 'alreadyGone': state[0] in ['Z', 'X']}


def inspect(manifest_path, manifest_sha, checkpoint_path):
    require(os.getuid() == 1000 and manifest_path == RUNTIME / 'private/end-cleanup-processes.json' and checkpoint_path == RUNTIME / 'private/normal-end-cleanup-checkpoint.json', 'Only the actual R2 private handover is permitted')
    raw = owned(manifest_path)
    require(is_sha(manifest_sha) and sha(raw) == manifest_sha, 'The independently recorded actual process manifest changed')
    manifest = validate_manifest(json.loads(raw))
    meta = owned(RUNTIME / 'private/session-metadata.json')
    require(sha(meta) == META_SHA, 'Issued session metadata changed')
    checkpoint_raw = owned(checkpoint_path)
    validate_checkpoint(json.loads(checkpoint_raw), int(time.time() * 1000))
    preservation = verify_originals()
    rows = [actual_identity(row) for row in manifest['processes']]
    value = {'version': 1, 'gameId': GAME, 'generation': 9, 'expiresAt': EXPIRY, 'manifestSha256': manifest_sha, 'checkpointSha256': sha(checkpoint_raw), 'processes': rows, **preservation, 'normalApiCheckpointValidated': True, 'serverApiQueriedByCleanupTool': False, 'signal': 'SIGTERM', 'forced': False, 'restart': False}
    value['identitySha256'] = canonical(value)
    return value


def terminate(manifest_path, manifest_sha, checkpoint_path, approval):
    first = inspect(manifest_path, manifest_sha, checkpoint_path)
    require(first['identitySha256'] == approval and hasattr(os, 'pidfd_open') and hasattr(signal, 'pidfd_send_signal'), 'Immediate exact inspection and kernel PID-bound control required')
    handles = []
    try:
        for row in first['processes']:
            if not row['alreadyGone']:
                handles.append((row, os.pidfd_open(row['pid'])))
        require(inspect(manifest_path, manifest_sha, checkpoint_path) == first, 'State, source, shutdown or process identity changed before signalling')
        sent = set()
        for row, fd in handles:
            try:
                signal.pidfd_send_signal(fd, signal.SIGTERM, None, 0)
                sent.add(fd)
            except ProcessLookupError:
                pass  # The same kernel process exited naturally; check pidfd below.
        pending = {fd for _, fd in handles}
        deadline = time.monotonic() + 10
        while pending and time.monotonic() < deadline:
            pending -= set(select.select(list(pending), [], [], max(0, deadline - time.monotonic()))[0])
        results = [{'role': row['role'], 'pid': row['pid'], 'signalled': fd in sent, 'kernelExitConfirmed': fd not in pending, 'forced': False} for row, fd in handles]
        return {**first, 'at': int(time.time() * 1000), 'inspectionOnly': False, 'results': results, 'allSignalledProcessesExited': not pending, 'preservationAfter': verify_originals(), 'logsAndRuntimeFilesPreserved': True}
    finally:
        for _, fd in handles:
            os.close(fd)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest-sha256', required=True)
    parser.add_argument('--sigterm-own')
    args = parser.parse_args()
    manifest = RUNTIME / 'private/end-cleanup-processes.json'
    checkpoint = RUNTIME / 'private/normal-end-cleanup-checkpoint.json'
    result = terminate(manifest, args.manifest_sha256, checkpoint, args.sigterm_own) if args.sigterm_own else {**inspect(manifest, args.manifest_sha256, checkpoint), 'inspectionOnly': True, 'signalSent': False}
    print(json.dumps(result, separators=(',', ':')))


if __name__ == '__main__':
    main()
