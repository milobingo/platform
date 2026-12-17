#!/usr/bin/env python3
"""Exact issued R2, paused2D/first-seven process admission. Default read-only.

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
PROGRAMME = pathlib.Path('/tmp/vlampie-v51-programme-full-r2-20261216')
TELEMETRY = pathlib.Path('/tmp/vlampie-v51-telemetry-r2-gen9-20261216')
# The sole actually started R2 processes, not process names or an arbitrary PID.
PROCESSES = {
    'adapter': (228058, '254821655', '9122483ec3ca5186b18e8aecc7d1cf8ba8cfbc18cea726670a87ebcd925ff281'),
    'programme': (228293, '254852888', '044b0466654010d4aedc17423469ef6a0c0fe222573571af787a88d6e6bbbeb9'),
    'telemetry': (228512, '254862747', '2f211125fe32cf765b698bcfed9247bd16ac084e3f98e2a38bb00f40ac4c2130'),
}
PINNED = {
    PROGRAMME / 'launch-route-ready.mjs': 'b577da445051957cea477704e973958db761ae765e0f39a95ef6e27bf48b6ff9',
    PROGRAMME / 'run.mjs': 'cbb2db0caa55176e94fe2938ae8c566924f3c15a71af0365b15ca10251f618a5',
    PROGRAMME / 'config-route-ready.json': 'dbab9e5d577b52a63be3d3a8e28b984914f2426086b7ed6c203ddcc64dca88d8',
    TELEMETRY / 'telemetry-gen9.mjs': '46f6a59d751d36a20e7b54c31b7a58fa6fcc6c59bb5129bb062b91cb0e3dbda8',
    TELEMETRY / 'server-config-full-r2.json': '1eb61a67758667e38c4901bf08f2bc49428c894b43ccef679ff6eebbcb483576',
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
    if role == 'adapter':
        inspected = base.inspect(PROCESSES[role][0], role, checkpoint, PROCESSES[role][1])
        require(inspected['identity']['cmdSha256'] == PROCESSES[role][2], 'Adapter process changed')
    else:
        for path, digest in PINNED.items():
            require(base.digest(base.owned_bytes(path, 1024 * 1024)) == digest, 'Pinned programme/telemetry file changed')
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
