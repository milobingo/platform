"""Shared, read-only admission for the separate R3 fault tools.

Authority and process identities always come from the actual original issued
scope, adoption and separately hashed role manifest. No PID/generation/expiry
is compiled into these tools. Loading this module performs no runtime action.
"""
import hashlib
import importlib.util
import json
import os
import pathlib
import select
import signal
import time

PINS = {'video-r3-process-control.py': 'a0699a2cd6848048fd33c2913ac86d286a893cdcc552bf5edd406d20b9e7085c', 'video-r3-end-cleanup.py': 'ace02310a6e58ff4ddacdf019030fd44afc677e6fb2084929144b684294e83d8'}


def load(name):
    path = pathlib.Path(__file__).with_name(name)
    if path.is_symlink() or hashlib.sha256(path.read_bytes()).hexdigest() != PINS[name]:
        raise ValueError('Frozen R3 safety companion differs')
    spec = importlib.util.spec_from_file_location('r3_fault_' + name.replace('.', '_'), path)
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    return module


base, end = load('video-r3-process-control.py'), load('video-r3-end-cleanup.py')
require = base.require
FILES = {'diagnostics/' + n for n in [*PINS, 'video-r3-fault-common.py', 'video-r3-after-seven-process.py', 'video-r3-eighth-process-control.py']} | {'native/private_issued_scope_v51_r3.py'}


def canonical_sha(value):
    return base.digest(json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode())


def validate_scope(metadata, scope, now):
    base.validate_metadata(metadata, now, scope)
    return metadata


def validate_role_manifest(value, scope, metadata, scope_sha, metadata_sha, role):
    require(role in ['adapter', 'programme', 'native'], 'Only the three exact R3 incident roles are supported')
    end.validate_manifest(value, scope, metadata, scope_sha, metadata_sha)
    return next(row for row in value['processes'] if row['role'] == role)


def verify_bundle(expected):
    require(base.SHA.fullmatch(expected or ''), 'Actual separate fault bundle SHA required')
    root = pathlib.Path(__file__).resolve().parents[1]
    raw = end.file_bytes(root / 'bundle-manifest.json', 131072)
    require(base.digest(raw) == expected, 'Separate fault bundle manifest changed')
    manifest = json.loads(raw)
    require(manifest.get('version') == 1 and manifest.get('profile') == 'vlampie-v51-r3-separate-fault-tools' and manifest.get('gameId') == base.GAME and manifest.get('scopeIssued') is False and {f.get('path') for f in manifest.get('files', [])} == FILES and len(manifest['files']) == len(FILES), 'Exact source-only R3 fault bundle required')
    for item in manifest['files']:
        path = root / item['path']; data = end.file_bytes(path, 1048576, False)
        require(len(data) == item.get('bytes') and base.digest(data) == item.get('sha256'), 'Fault helper or scope source changed')


def binding_and_role(manifest_path, manifest_sha, role, fault_bundle_sha, native_bundle_sha):
    require(os.getuid() == 1000, 'Inspect and signal as the studio user')
    verify_bundle(fault_bundle_sha)
    require(base.SHA.fullmatch(native_bundle_sha or ''), 'Actual native bundle manifest SHA required')
    base.MANIFEST = native_bundle_sha
    require(base.digest(base.owned_bytes(base.TOOLS / 'bundle-manifest.json')) == native_bundle_sha, 'Native bundle changed')
    scope_raw = base.owned_bytes(base.RUNTIME / 'private/issued-scope.json')
    metadata_raw = base.owned_bytes(base.RUNTIME / 'private/session-metadata.json')
    scope, metadata = json.loads(scope_raw), json.loads(metadata_raw)
    validate_scope(metadata, scope, int(time.time() * 1000))
    require(manifest_path.parent == base.RUNTIME / 'private' and manifest_path.name.startswith('fault-roles-') and manifest_path.suffix == '.json' and base.SHA.fullmatch(manifest_sha or ''), 'Separate exact private role manifest required')
    raw = base.owned_bytes(manifest_path, 1048576)
    require(base.digest(raw) == manifest_sha, 'Actual role manifest changed')
    row = validate_role_manifest(json.loads(raw), scope, metadata, base.digest(scope_raw), base.digest(metadata_raw), role)
    actual = end.actual_identity(row)
    require(actual.get('alreadyGone') is False, 'This exact owned process has already ended')
    for item in row['files']:
        data = end.file_bytes(pathlib.Path(item['path']), 67108864 if role == 'native' else 4194304, item['private'])
        require(len(data) == item['bytes'] and base.digest(data) == item['sha256'], 'Actual selected process source/config changed')
    require(base.digest(pathlib.Path(base.NODE).read_bytes()) == base.NODE_SHA and base.digest((base.PROJECT / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so').read_bytes()) == base.BUILD, 'Existing Node/B5 changed')
    identity = {k: row[k] for k in ['pid', 'role', 'startTicks', 'cmdSha256', 'executable']}
    return scope, metadata, identity, base.digest(scope_raw), base.digest(metadata_raw)


def terminate(inspect, approved, wait_seconds):
    require(type(wait_seconds) is int and 0 <= wait_seconds <= 5, 'Bounded five-second exit wait only')
    first = inspect()
    require(first['identitySha256'] == approved, 'Use only the immediately inspected exact identity SHA')
    require(hasattr(os, 'pidfd_open') and hasattr(signal, 'pidfd_send_signal'), 'Kernel PID-bound control required')
    fd = os.pidfd_open(first['identity']['pid'])
    try:
        require(inspect() == first, 'Process/pairing/checkpoint changed before the signal')
        signal.pidfd_send_signal(fd, signal.SIGTERM, None, 0)
        exited = bool(select.select([fd], [], [], wait_seconds)[0])
        return {**first, 'at': int(time.time() * 1000), 'actualFault': True, 'signalled': True, 'processExited': exited, 'kernelExitConfirmed': exited, 'forced': False}
    finally:
        os.close(fd)
