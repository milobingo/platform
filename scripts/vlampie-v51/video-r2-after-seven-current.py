#!/usr/bin/env python3
"""Exact actual recovery2 R2, paused2D/first-seven process admission. Default read-only.

Standalone companion to the frozen92a9 guard. Never restarts a process or edits
media, secrets, source, grants or game state. Explicit immediately-inspected SHA
is mandatory for one owned PID-bound SIGTERM; no kill/name/force fallback.
"""
import argparse
import hashlib
import importlib.util
import json
import os
import pathlib
import select
import signal
import time

COMPANION = pathlib.Path(__file__).with_name('video-r2-process-control.py')
COMPANION_SHA = '92a9a254287a3d2fd17d61cf3feca5bf82e8b489a6b9c211e710abccc5cccfe9'
if COMPANION.is_symlink() or hashlib.sha256(COMPANION.read_bytes()).hexdigest() != COMPANION_SHA:
    raise ValueError('Frozen separate R2 safety companion differs')
spec = importlib.util.spec_from_file_location('r2_after_seven_base', COMPANION)
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
require = base.require
META_SHA = '0bfb9827fec322562d8fba4920c691a06f5b8025631ab94d56aa20d1075347df'
EXPIRY = 1797448310363
PROGRAMME = pathlib.Path('/tmp/vlampie-v51-programme-full-r2-recovery2-20261216')
TELEMETRY = pathlib.Path('/tmp/vlampie-v51-telemetry-r2-gen9-20261216')
# The sole actually started R2 processes, not process names or an arbitrary PID.
PROCESSES = {
    'adapter': (232032, '255483392', '09e6565adafe4f52d55f04b66c8c16836beeb5a2b17a4d21a42cd9da5c3e6878'),
    'programme': (232628, '255562331', '914e543e95920d3e769a3f6d4d8483e000b5921c9ae048bd53ffd436b109ff97'),
    'telemetry': (232901, '255568788', '76adf55fdf061fe825345b4bc3ae1e695abe19f6ec0334492a3cff3b9348182b'),
}
PINNED = {
    PROGRAMME / 'launch-recovery-gpu-checked-v3.mjs': '70992a3756e2662e1e3fc000337a7a54f664889a11eabf284b16e510f586c19f',
    PROGRAMME / 'run-v3.mjs': '4b108c5980893755f0d293528a38cd4f516fbab9290e84783333c152035a8184',
    PROGRAMME / 'config-recovery.json': '8fe9372c3e917b632fc30ad8e42da5d6188b188078dc440d62eebfcd16bcd9e5',
    TELEMETRY / 'telemetry-gen9.mjs': '46f6a59d751d36a20e7b54c31b7a58fa6fcc6c59bb5129bb062b91cb0e3dbda8',
    PROGRAMME / 'private/telemetry-config-recovery.json': '518a8d74348102cce7346eacb15d68be536ff47d4c95b4f18e68dde0c39eace3',
    pathlib.Path('/tmp/vlampie-v51-r2-adapter-exitdiag-20261216/adapter.mjs'): '4a2a311e46d0f258f16c30970e6426b6065e156ab898adeabbf7fe30c7d9cfe4',
    base.RUNTIME / 'private/adapter.json': '8f77e54f05b123b19b333141f40519a721128caa1b5a00bb92f6871536a652e0',
    pathlib.Path('/tmp/vlampie-v51-output-observer-r2-20261216/observer.mjs'): '5f57c38ce769ec6f09c2bdff204b35dedc8f4ab127862743d34787d7338b7fd6',
}


def canonical_sha(value):
    return base.digest(json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode())


def validate_scope(proof, metadata, now):
    base.validate_metadata(metadata, now)
    require(metadata['generation'] == 9 and metadata['expiresAt'] == EXPIRY, 'Only the actual unextended gen9 scope is supported')
    base.validate_checkpoint(proof, metadata, now)
    require(proof.get('ownerId') == base.OWNER and proof.get('nativeCaptureId') and all(base.SHA.fullmatch(proof.get(k) or '') for k in ['canonicalSha256', 'grantsSha256']), 'Full actual checkpoint hashes are mandatory')
    return proof


def identity(role):
    require(role in PROCESSES, 'Unsupported process role')
    pid, ticks, command = PROCESSES[role]
    root = pathlib.Path('/proc') / str(pid)
    require(root.stat().st_uid == 1000, 'Foreign process owner')
    raw = (root / 'cmdline').read_bytes()
    stat = (root / 'stat').read_text().split(') ', 1)[1].split()
    require(stat[0] not in ['Z', 'X'] and stat[19] == ticks and base.digest(raw) == command and str((root / 'exe').resolve()) == base.NODE, 'Exact own process identity changed')
    return {'pid': pid, 'role': role, 'startTicks': ticks, 'cmdSha256': command, 'executable': base.NODE}


def inspect(role, checkpoint):
    require(os.getuid() == 1000, 'Inspect and signal as the studio user')
    now = int(time.time() * 1000)
    raw = base.owned_bytes(base.RUNTIME / 'private/session-metadata.json')
    require(base.digest(raw) == META_SHA, 'Issued metadata changed')
    metadata = json.loads(raw)
    proof = validate_scope(json.loads(base.owned_bytes(checkpoint)), metadata, now)
    for path, digest in PINNED.items():
        require(base.digest(base.owned_bytes(path, 1024 * 1024)) == digest, 'Pinned current source/config changed')
    require(base.digest(pathlib.Path(base.NODE).read_bytes()) == base.NODE_SHA, 'Node executable changed')
    packet_raw = base.owned_bytes(base.RUNTIME / 'ipc/platform-v5.json')
    receipt_raw = base.owned_bytes(base.RUNTIME / 'ipc/response-v5.json')
    require(packet_raw == base.owned_bytes(base.RUNTIME / 'ipc/platform-v5.json'), 'Native application changed during inspection')
    base.validate_native_checkpoint(json.loads(packet_raw), json.loads(receipt_raw), proof, metadata, int(time.time() * 1000))
    value = {'version': 1, 'gameId': base.GAME, 'generation': 9, 'expiresAt': EXPIRY, 'incident': 'adapter-restart' if role == 'adapter' else 'programme-loss', 'phase': 'stop', 'identity': identity(role), 'metadataSha256': base.digest(raw), 'checkpointSha256': canonical_sha(proof), 'scopeExtended': False, 'credentialsChanged': False, 'restart': False, 'sourceChanged': False, 'oldCueReplayed': False}
    value['identitySha256'] = base.digest(json.dumps(value, sort_keys=True, separators=(',', ':')).encode())
    return value


def terminate(role, checkpoint, approval, wait_seconds=5):
    require(type(wait_seconds) is int and 0 <= wait_seconds <= 5, 'Bounded five-second exit wait only')
    first = inspect(role, checkpoint)
    require(first['identitySha256'] == approval, 'Use only the immediately inspected exact identity SHA')
    require(hasattr(os, 'pidfd_open') and hasattr(signal, 'pidfd_send_signal'), 'Kernel PID-bound control required')
    fd = os.pidfd_open(first['identity']['pid'])
    try:
        require(inspect(role, checkpoint) == first, 'Process/pairing/checkpoint changed before the signal')
        signal.pidfd_send_signal(fd, signal.SIGTERM, None, 0)
        exited = bool(select.select([fd], [], [], wait_seconds)[0])
        return {**first, 'at': int(time.time() * 1000), 'actualFault': True, 'signalled': True, 'processExited': exited, 'kernelExitConfirmed': exited, 'forced': False}
    finally:
        os.close(fd)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--role', choices=list(PROCESSES), required=True)
    parser.add_argument('--checkpoint', type=pathlib.Path, required=True)
    parser.add_argument('--sigterm-own')
    args = parser.parse_args()
    result = terminate(args.role, args.checkpoint, args.sigterm_own) if args.sigterm_own else {**inspect(args.role, args.checkpoint), 'signalled': False, 'defaultAction': 'read-only'}
    print(json.dumps(result, separators=(',', ':')))


if __name__ == '__main__':
    main()
