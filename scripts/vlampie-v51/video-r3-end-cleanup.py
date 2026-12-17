#!/usr/bin/env python3
"""Read-only by default: final cleanup of exactly the issued R3 probe roles.

No network, restart, grant, game, source or broad process control exists here.
A fresh completed ordinary shutdown admits one bounded preservation/identity
inspection. Explicit SIGTERM uses pidfds; failed waits never escalate.
"""
import argparse
import hashlib
import importlib.util
import json
import os
import pathlib
import select
import signal
import stat
import time

GAME = 'fe57ac30-6154-4f65-8c5a-59709715438b'
MARKER = 'b2a9ee00-4733-4992-b3c3-497dc70d7112'
OWNER = '23258f80-b4b4-490b-84a3-81cf5ae0416e'
ORIGIN = 'https://milo-staging.dgwebservices.nl'
RUNTIME = pathlib.Path('/tmp/vlampie-v51-staging-full-show-r3-20261216')
TOOLS = pathlib.Path('/tmp/vlampie-v51-native-r3-tools-v1-20261216')
PROGRAMME = pathlib.Path('/tmp/vlampie-v51-programme-full-r3-20261216')
TELEMETRY = pathlib.Path('/tmp/vlampie-v51-telemetry-r3-20261216')
OBSERVER = pathlib.Path('/tmp/vlampie-v51-output-observer-r3-20261216')
PROJECT = pathlib.Path('/tmp/vlampie-v51-native-20261216/project')
ORIGINAL = pathlib.Path('/workspace/Vlampie/DuindorpLiveV22/project')
ORIGINAL_MANIFEST = pathlib.Path('/workspace/Vlampie/Codex-V51-20261216/originals-before.json')
ORIGINAL_MANIFEST_SHA = '625654d7d2f1a75fada3850399bb095a7bfd8847b094af8402e9d066d98ae2c4'
BUILD = '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'
NODE = '/tmp/vlampie-v5-tools-20261215/node-v24.18.0-linux-x64/bin/node'
NODE_SHA = '41a74efb34cbde5c7632cdac0cf8bd1a14d0b8d73dc1e82755014d9a9ce70f5c'
ENGINE = '/workspace/Vlampie/apps/UE_5.9.0-preview-2/Engine/Binaries/Linux/UnrealEditor'
REQUIRED_ROLES = {'native', 'adapter', 'sidecar', 'geometry', 'programme-jpeg', 'preview-jpeg', 'programme', 'telemetry'}
OPTIONAL_ROLES = {'resources', 'output-observer'}


def require(value, message):
    if not value:
        raise ValueError(message)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def is_sha(value):
    return isinstance(value, str) and len(value) == 64 and all(c in '0123456789abcdef' for c in value)


def canonical(value):
    return digest(json.dumps(value, sort_keys=True, separators=(',', ':')).encode())


def helper(name):
    path = pathlib.Path(__file__).resolve().with_name(name)
    if name == 'private_issued_scope_v51_r3.py':
        path = pathlib.Path(__file__).resolve().parents[2] / 'unreal/DuindorpV22/runtime-v51-full-r3' / name
        if not path.is_file():
            path = pathlib.Path(__file__).resolve().parent.parent / 'native' / name
    spec = importlib.util.spec_from_file_location('r3_cleanup_' + name.replace('.', '_'), path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def file_bytes(path, maximum=4 * 1024 * 1024, private=True):
    require(path.is_absolute() and path.resolve() == path, 'Canonical own file required')
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        before = os.fstat(fd)
        require(stat.S_ISREG(before.st_mode) and before.st_uid == 1000 and before.st_nlink == 1 and not before.st_mode & (0o077 if private else 0o022) and before.st_size <= maximum, 'Private config or non-writable owned source required')
        with os.fdopen(fd, 'rb', closefd=False) as stream:
            raw = stream.read(maximum + 1)
        after = os.fstat(fd)
        require(len(raw) == before.st_size and (after.st_ino, after.st_size, after.st_mtime_ns) == (before.st_ino, before.st_size, before.st_mtime_ns), 'Input changed during inspection')
        return raw
    finally:
        os.close(fd)


def validate_binding(scope, metadata, now):
    helper('private_issued_scope_v51_r3.py').validate_r3_issued_scope(scope, metadata, now)
    return metadata


def validate_checkpoint(value, scope, metadata, now, original=None, original_raw=None):
    validate_binding(scope, metadata, now)
    require(value.get('version') == 1 and value.get('profile') == 'vlampie-v51-r3-normal-end-cleanup' and all(value.get(k) == v for k, v in {'gameId': GAME, 'marker': MARKER, 'ownerId': OWNER, 'origin': ORIGIN, 'generation': metadata['generation'], 'expiresAt': metadata['expiresAt']}.items()), 'Only the actual R3 normal shutdown is accepted')
    require(type(value.get('at')) is int and now - 30000 <= value['at'] <= now + 500 and value.get('normalApiOnly') is True and value.get('scopeExtended') is False, 'Fresh unextended ordinary shutdown required')
    require(value.get('programmeSourceBeforeRevoke') == '2d' and value.get('programmeOutputBeforeRevoke') == 'verified', 'Actual verified 2D before revoke required')
    require(all(value.get(k) is True for k in ['broadcastEnded', 'engineGrantRevoked', 'compositorGrantRevoked', 'obsAccessRevoked', 'controlExpired', 'producerExpired', 'receiverFinalized', 'rawRehashConfirmed']), 'Shutdown, natural expiry, raw rehash or revocation is incomplete')
    require(is_sha(value.get('receiverProofSha256')) and is_sha(value.get('receiverFinalizationSha256')), 'Actual independent receiver/finalization pins required')
    preserved = value.get('preserved', {})
    require(preserved.get('status') in ['running', 'ended', 'finished'] and (preserved.get('paused') is True or preserved['status'] in ['ended', 'finished']) and all(preserved.get(k) is False for k in ['pending', 'resultHold', 'windowOpen', 'call', 'drawHold']), 'No open official work may be stopped by cleanup')
    require(is_sha(value.get('canonicalBeforeSha256')) and value.get('canonicalAfterSha256') == value['canonicalBeforeSha256'], 'Official state must be preserved')
    actions = value.get('actions', [])
    require(len(actions) == 4 and [a.get('name') for a in actions] == ['broadcast-stop', 'revoke-engine', 'revoke-compositor', 'revoke-obs'], 'The four distinct ordinary operations are required')
    reference = value['at']
    if 'originalCleanupAt' in value:
        require(isinstance(original, dict) and isinstance(original_raw, bytes) and 'originalCleanupAt' not in original and digest(original_raw) == value.get('originalCleanupCheckpointSha256') and original['at'] == value['originalCleanupAt'] and value.get('revalidatedAt') == value['at'], 'Exact immutable original cleanup provenance required')
        validate_checkpoint(original, scope, metadata, original['at'])
        retained = {k: v for k, v in value.items() if k not in ['at', 'originalCleanupAt', 'originalCleanupCheckpointSha256', 'revalidatedAt', 'revalidation']}
        require(retained == {k: v for k, v in original.items() if k != 'at'}, 'Read-only reseal changed historical actions or official shutdown facts')
        observation = value.get('revalidation', {})
        require(observation == {'method': 'same-existing-context-inert-readonly-tab', 'ordinaryGetRequests': 6, 'appBundleLoaded': False, 'producerBooted': False, 'scopeExtended': False, 'apiMutations': 0}, 'Only current read-only revocation revalidation is accepted')
        reference = original['at']
    require(all(a.get('status') == 200 and type(a.get('at')) is int and type(a.get('responseAt')) is int and a['at'] <= a['responseAt'] <= reference and reference - a['at'] <= 180000 for a in actions), 'Original four operations must succeed within the original shutdown window')
    return value


def validate_argv(role, args):
    require(isinstance(args, list) and all(isinstance(a, str) and '\0' not in a for a in args), 'Actual argument vector required')
    fixed = {
        'adapter': [NODE, str(TOOLS / 'bridge/adapter.mjs'), str(RUNTIME / 'private/adapter.json')],
        'sidecar': [NODE, str(TOOLS / 'bridge/sidecar.mjs'), str(RUNTIME / 'private/sidecar.json')],
        'geometry': [NODE, str(TOOLS / 'bridge/geometry-worker.mjs'), str(RUNTIME / 'private/geometry.json')],
        'programme-jpeg': ['python3', '-B', str(TOOLS / 'native/private-jpeg-capture-v51.py'), '--runtime', str(RUNTIME)],
        'preview-jpeg': ['python3', '-B', str(TOOLS / 'native/private-preview-jpeg-v51.py'), '--runtime', str(RUNTIME), '--fps', '8'],
        'programme': [NODE, str(PROGRAMME / 'run.mjs'), str(PROGRAMME / 'private/config.json')],
        'telemetry': [NODE, str(TELEMETRY / 'telemetry.mjs'), str(TELEMETRY / 'private/config.json')],
        'output-observer': [NODE, str(OBSERVER / 'observer.mjs'), str(OBSERVER / 'private/config.json')],
    }
    if role == 'adapter':
        helper('video-r3-process-control.py').validate_argv(role, args)
    elif role in ['programme', 'telemetry']:
        # Finite operator-created configurations; no glob or arbitrary path.
        owner = PROGRAMME if role == 'programme' else TELEMETRY
        configs = [str(owner / 'private' / name) for name in ['config.json', 'config-attempt2.json', 'config-after-storage-repair.json', 'config-after-publication-repair.json', 'config-after-planned-loss.json']]
        require(len(args) == 3 and args[:2] == fixed[role][:2] and args[2] in configs, 'Foreign role/source/config or unplanned attempt rejected')
    elif role in fixed:
        require(args == fixed[role], 'Foreign role/source/config or old runtime rejected')
    elif role == 'native':
        helper('video-r3-process-control.py').validate_argv(role, args)
    elif role == 'resources':
        require(len(args) == 9 and args[:5] == ['python3', '-B', str(TOOLS / 'diagnostics/video-r3-resource-sample.py'), '--runtime', str(RUNTIME)] and args[5] == '--pid' and args[6].isdigit() and args[7] == '--start-ticks' and args[8].isdigit(), 'Exact R3 resource observer required')
    else:
        require(False, 'Unknown process role')


def required_files(row):
    role, args = row['role'], row['argv']
    if role == 'native':
        return [(PROJECT / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so', False)]
    if role in ['programme-jpeg', 'preview-jpeg', 'resources']:
        return [(pathlib.Path(args[2]), False)]
    return [(pathlib.Path(args[1]), False), (pathlib.Path(args[2]), True)]


def validate_manifest(value, scope, metadata, scope_sha, metadata_sha):
    require(value.get('version') == 1 and value.get('profile') == 'vlampie-v51-r3-actual-final-processes' and all(value.get(k) == v for k, v in {'gameId': GAME, 'marker': MARKER, 'ownerId': OWNER, 'generation': metadata['generation'], 'expiresAt': metadata['expiresAt'], 'issuedScopeSha256': scope_sha, 'metadataSha256': metadata_sha}.items()), 'Actual new R3 process manifest must match original issuance/adoption')
    rows = value.get('processes', [])
    roles = [row.get('role') for row in rows]
    require(REQUIRED_ROLES <= set(roles) <= REQUIRED_ROLES | OPTIONAL_ROLES and len(roles) == len(set(roles)) and len({r.get('pid') for r in rows}) == len(rows), 'Exactly known distinct owned R3 process roles required')
    for row in rows:
        require(type(row.get('pid')) is int and row['pid'] > 1 and row.get('uid') == 1000 and isinstance(row.get('startTicks'), str) and row['startTicks'].isdigit() and is_sha(row.get('cmdSha256')), 'Actual PID/start/UID/command pins required')
        validate_argv(row['role'], row.get('argv'))
        expected = ENGINE if row['role'] == 'native' else '/usr/bin/python3.12' if row['role'] in ['programme-jpeg', 'preview-jpeg', 'resources'] else NODE
        require(row.get('executable') == expected and digest(('\0'.join(row['argv']) + '\0').encode()) == row['cmdSha256'], 'Executable or actual command hash differs')
        files = row.get('files', [])
        expected_files = [(str(p), private) for p, private in required_files(row)]
        require([(f.get('path'), f.get('private')) for f in files] == expected_files and all(is_sha(f.get('sha256')) and type(f.get('bytes')) is int and f['bytes'] > 0 for f in files), 'Exact source/config pins required')
        if row['role'] == 'native':
            require(files[0]['sha256'] == BUILD, 'Only the existing unchanged B5 module is supported')
    native = next(row for row in rows if row['role'] == 'native')
    for row in rows:
        if row['role'] == 'resources':
            require(row['argv'][6] == str(native['pid']) and row['argv'][8] == native['startTicks'], 'Resource observer belongs to another native process')
    return value


def actual_identity(row):
    root = pathlib.Path('/proc') / str(row['pid'])
    try:
        info = root.stat()
    except FileNotFoundError:
        return {**row, 'alreadyGone': True}
    state = (root / 'stat').read_text().split(') ', 1)[1].split()
    require(info.st_uid == 1000 and state[19] == row['startTicks'], 'PID reused or foreign UID')
    if state[0] in ['Z', 'X']:
        return {**row, 'alreadyGone': True}
    raw = (root / 'cmdline').read_bytes()
    require(digest(raw) == row['cmdSha256'] and str((root / 'exe').resolve()) == row['executable'] and raw.split(b'\0')[:-1] == [v.encode() for v in row['argv']], 'Actual executable/arguments differ')
    return {**row, 'alreadyGone': False}


def verify_files(manifest):
    for row in manifest['processes']:
        for item in row['files']:
            raw = file_bytes(pathlib.Path(item['path']), 4 * 1024 * 1024, item['private'])
            require(len(raw) == item['bytes'] and digest(raw) == item['sha256'], 'Source or configuration changed')
    require(digest(pathlib.Path(NODE).read_bytes()) == NODE_SHA, 'Node executable changed')


def verify_originals():
    started = time.monotonic()
    require(not ORIGINAL_MANIFEST.is_symlink() and digest(ORIGINAL_MANIFEST.read_bytes()) == ORIGINAL_MANIFEST_SHA, 'Original preservation manifest differs')
    manifest = json.loads(ORIGINAL_MANIFEST.read_bytes())
    require(manifest.get('count') == 490 and len(manifest.get('files', [])) == 490, 'Original490 inventory differs')
    require({p.relative_to(ORIGINAL).as_posix() for p in ORIGINAL.rglob('*') if p.is_file()} == {r['path'] for r in manifest['files']}, 'Original files added/removed')
    for row in manifest['files']:
        path = ORIGINAL / row['path']
        require(path.resolve() == path and not path.is_symlink() and digest(path.read_bytes()) == row['sha256'], 'Original file changed')
        require(time.monotonic() - started <= 60, 'Read-only original verification exceeded its 60-second budget')
    require(digest((PROJECT / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so').read_bytes()) == BUILD, 'B5 native module differs')
    return {'originalFilesUnchanged': 490, 'originalManifestSha256': ORIGINAL_MANIFEST_SHA, 'nativeBuildSha256': BUILD}


def read_binding(scope_sha, metadata_sha):
    require(os.getuid() == 1000 and is_sha(scope_sha) and is_sha(metadata_sha), 'Actual independent R3 issuance/adoption hashes and studio UID required')
    raw_scope = file_bytes(RUNTIME / 'private/issued-scope.json')
    raw_metadata = file_bytes(RUNTIME / 'private/session-metadata.json')
    require(digest(raw_scope) == scope_sha and digest(raw_metadata) == metadata_sha, 'Original issued metadata bytes changed')
    scope, metadata = json.loads(raw_scope), json.loads(raw_metadata)
    validate_binding(scope, metadata, int(time.time() * 1000))
    return scope, metadata


def read_checkpoint(scope, metadata):
    raw = file_bytes(RUNTIME / 'private/normal-end-cleanup-checkpoint.json')
    value = json.loads(raw)
    original_raw = file_bytes(RUNTIME / 'private/normal-end-cleanup-checkpoint-original.json') if 'originalCleanupAt' in value else None
    validate_checkpoint(value, scope, metadata, int(time.time() * 1000), json.loads(original_raw) if original_raw else None, original_raw)
    return raw


def capture_manifest(rows, scope, metadata, scope_sha, metadata_sha):
    value = {'version': 1, 'profile': 'vlampie-v51-r3-actual-final-processes', 'gameId': GAME, 'marker': MARKER, 'ownerId': OWNER, 'generation': metadata['generation'], 'expiresAt': metadata['expiresAt'], 'issuedScopeSha256': scope_sha, 'metadataSha256': metadata_sha, 'processes': []}
    for row in rows:
        validate_argv(row.get('role'), row.get('argv'))
        actual = actual_identity(row)
        require(not actual['alreadyGone'], 'Capture the actual launch identity while its exact process is alive')
        files = []
        for path, private in required_files(row):
            raw = file_bytes(path, 4 * 1024 * 1024, private)
            files.append({'path': str(path), 'private': private, 'sha256': digest(raw), 'bytes': len(raw)})
        value['processes'].append({**row, 'files': files})
    return validate_manifest(value, scope, metadata, scope_sha, metadata_sha)


def inspect(manifest_sha, scope_sha, metadata_sha):
    admitted = int(time.time() * 1000)
    scope, metadata = read_binding(scope_sha, metadata_sha)
    raw = file_bytes(RUNTIME / 'private/end-cleanup-processes.json')
    require(is_sha(manifest_sha) and digest(raw) == manifest_sha, 'Independently captured role manifest changed')
    manifest = validate_manifest(json.loads(raw), scope, metadata, scope_sha, metadata_sha)
    checkpoint = read_checkpoint(scope, metadata)  # Current server facts before costly immutable-source I/O.
    verify_files(manifest)
    preservation = verify_originals()
    read_binding(scope_sha, metadata_sha)
    require(read_checkpoint(scope, metadata) == checkpoint and int(time.time() * 1000) - admitted <= 60000, 'One admitted cleanup exceeded its bounded I/O budget or checkpoint changed')
    rows = [actual_identity(row) for row in manifest['processes']]
    value = {'version': 1, 'gameId': GAME, 'marker': MARKER, 'generation': metadata['generation'], 'expiresAt': metadata['expiresAt'], 'manifestSha256': manifest_sha, 'issuedScopeSha256': scope_sha, 'metadataSha256': metadata_sha, 'checkpointSha256': digest(checkpoint), 'processes': rows, **preservation, 'normalApiCheckpointValidated': True, 'checkpointFreshAtAdmission': True, 'serverApiQueriedByCleanupTool': False, 'signal': 'SIGTERM', 'forced': False, 'restart': False}
    value['identitySha256'] = canonical(value)
    return value


def terminate(manifest_sha, scope_sha, metadata_sha, approval):
    started = time.monotonic()
    first = inspect(manifest_sha, scope_sha, metadata_sha)
    require(first['identitySha256'] == approval and hasattr(os, 'pidfd_open') and hasattr(signal, 'pidfd_send_signal'), 'Exact inspection approval and kernel PID-bound control required')
    handles = []
    try:
        for row in first['processes']:
            if not row['alreadyGone']:
                handles.append((row, os.pidfd_open(row['pid'])))
        scope, metadata = read_binding(scope_sha, metadata_sha)
        require(digest(read_checkpoint(scope, metadata)) == first['checkpointSha256'] and digest(file_bytes(RUNTIME / 'private/end-cleanup-processes.json')) == manifest_sha and time.monotonic() - started <= 60, 'Admission, original expiry, manifest or checkpoint changed before signalling')
        for row, _ in handles:
            require(actual_identity(row) == row, 'Owned kernel process changed after pidfd_open')
        sent = set()
        for row, fd in handles:
            try:
                signal.pidfd_send_signal(fd, signal.SIGTERM, None, 0)
                sent.add(fd)
            except ProcessLookupError:
                pass
        pending = {fd for _, fd in handles}
        deadline = time.monotonic() + 15
        while pending and time.monotonic() < deadline:
            pending -= set(select.select(list(pending), [], [], max(0, deadline - time.monotonic()))[0])
        return {**first, 'at': int(time.time() * 1000), 'inspectionOnly': False, 'results': [{'role': row['role'], 'pid': row['pid'], 'signalled': fd in sent, 'kernelExitConfirmed': fd not in pending, 'forced': False} for row, fd in handles], 'allSignalledProcessesExited': not pending, 'preservationAfter': verify_originals(), 'logsAndRuntimeFilesPreserved': True}
    finally:
        for _, fd in handles:
            os.close(fd)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--scope-sha256', required=True)
    parser.add_argument('--metadata-sha256', required=True)
    parser.add_argument('--manifest-sha256')
    parser.add_argument('--capture-from', type=pathlib.Path, help='Private actual launch identities; creates one new role manifest, no signal')
    parser.add_argument('--prehash', action='store_true', help='Read-only original490/B5 warming/verification; no signal')
    parser.add_argument('--sigterm-own', help='Exact immediately inspected identity hash; never escalates')
    args = parser.parse_args()
    scope, metadata = read_binding(args.scope_sha256, args.metadata_sha256)
    require(not (args.prehash and args.capture_from) and not (args.sigterm_own and (args.prehash or args.capture_from)), 'Use one explicit operation')
    if args.prehash:
        result = {**verify_originals(), 'inspectionOnly': True, 'signalSent': False}
    elif args.capture_from:
        require(args.capture_from == RUNTIME / 'private/actual-launch-identities.json', 'Exact private actual launch identity input required')
        result = capture_manifest(json.loads(file_bytes(args.capture_from))['processes'], scope, metadata, args.scope_sha256, args.metadata_sha256)
        output = RUNTIME / 'private/end-cleanup-processes.json'
        with os.fdopen(os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600), 'w') as out:
            out.write(json.dumps(result, sort_keys=True, separators=(',', ':')) + '\n')
            out.flush()
            os.fsync(out.fileno())
        result = {'manifestSha256': digest(file_bytes(output)), 'roles': len(result['processes']), 'inspectionOnly': True, 'signalSent': False}
    else:
        require(is_sha(args.manifest_sha256), 'Actual independently recorded role manifest hash required')
        result = terminate(args.manifest_sha256, args.scope_sha256, args.metadata_sha256, args.sigterm_own) if args.sigterm_own else {**inspect(args.manifest_sha256, args.scope_sha256, args.metadata_sha256), 'inspectionOnly': True, 'signalSent': False}
    print(json.dumps(result, separators=(',', ':')))


if __name__ == '__main__':
    main()
