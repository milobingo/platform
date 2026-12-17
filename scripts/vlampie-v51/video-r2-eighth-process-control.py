#!/usr/bin/env python3
"""Separate opt-in native-only fault admission DURING R2's eighth Plingo.

The original paused-2D process guard is unchanged. This source is not installed
or executed automatically. Default inspect only; actual SIGTERM needs the fresh
Node-generated first-seven/received-3D checkpoint and exact pidfd identity.
No restart, grant, source, API, winner, timeline or audio mutation is implemented.
"""
import argparse
import hashlib
import importlib.util
import json
import os
import pathlib
import signal
import select
import time

BASE_PATH = pathlib.Path(__file__).with_name('video-r2-process-control.py')
BASE_SHA = '92a9a254287a3d2fd17d61cf3feca5bf82e8b489a6b9c211e710abccc5cccfe9'
if BASE_PATH.is_symlink() or hashlib.sha256(BASE_PATH.read_bytes()).hexdigest() != BASE_SHA:
    raise ValueError('The separate frozen paused-2D safety guard differs')
spec = importlib.util.spec_from_file_location('r2_frozen_process_guard', BASE_PATH)
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
require = base.require


def canonical_sha(value):
    return base.digest(json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode())


def validate_checkpoint(value, metadata, now):
    base.validate_metadata(metadata, now)
    require(value.get('version') == 1 and value.get('profile') == 'vlampie-v51-r2-eighth-native-fault' and value.get('gameId') == base.GAME and value.get('marker') == base.MARKER and value.get('origin') == base.ORIGIN and value.get('ownerId') == base.OWNER and value.get('engineId') == metadata['engineId'] and value.get('generation') == metadata['generation'] and value.get('expiresAt') == metadata['expiresAt'], 'The received eighth-game checkpoint belongs to another pairing')
    require(type(value.get('at')) is int and now - 5000 <= value['at'] <= now + 500 and value.get('source') == '3d' and value.get('programmeReceived') is True and value.get('simulated') is False, 'Fresh actually received 3D proof is required')
    require(all(base.UUID.fullmatch(value.get(key) or '') for key in ['epoch', 'resultId', 'presentationId', 'clockId', 'nativeCaptureId']) and value.get('nativeBuildSha256') == base.BUILD and all(base.SHA.fullmatch(value.get(key) or '') for key in ['geometrySha256', 'drawnSha256', 'resultsSha256', 'officialResultSeal']), 'Exact native/result/clock and canonical hashes are required')
    require(value.get('nativeFrameCount') == 2460 and type(value.get('nativeFrame')) is int and 600 <= value['nativeFrame'] < 2310 and type(value.get('positionMs')) is int and 20000 <= value['positionMs'] < 77000 and type(value.get('nativeSourceSequence')) is int and value['nativeSourceSequence'] > 0, 'Only the middle of the eighth 82-second Plingo may be interrupted')
    films = value.get('firstSeven')
    require(isinstance(films, list) and len(films) == 7 and len({film.get('resultId') for film in films}) == 7, 'Seven unique received films must be preserved first')
    for index, code in enumerate(['plingo', 'race', 'stack', 'wheel', 'case', 'pusher', 'midnight']):
        film = films[index]
        require(film.get('ordinal') == index + 1 and film.get('gameCode') == code and base.UUID.fullmatch(film.get('resultId') or '') and film['resultId'] != value['resultId'] and base.SHA.fullmatch(film.get('recordingSha256') or '') and film.get('recordingSha256') == film.get('verifiedPrefixSha256') and type(film.get('bytes')) is int and film['bytes'] >= 100000 and type(film.get('verifiedAt')) is int and now - 300000 < film['verifiedAt'] <= now + 500, 'The orchestrator must rehash each original actually received prefix')
    return value


def validate_native(packet, receipt, checkpoint, metadata, now):
    for value in [packet, receipt]:
        require(value.get('gameId') == base.GAME and value.get('engineId') == metadata['engineId'] and value.get('generation') == metadata['generation'] and value.get('environment') == base.ORIGIN and value.get('profile') == 'duindorp-v22', 'Actual native binding differs')
    require(packet.get('sessionId') == receipt.get('sessionId') and packet.get('sequence') == receipt.get('sequence') and packet.get('expiresAt', 0) > now and receipt.get('status') == 'applied' and type(receipt.get('capturedAt')) is int and now - 1500 <= receipt['capturedAt'] <= now + 500, 'Fresh matching native application is required')
    snap, result = packet.get('snapshot', {}), receipt.get('resultState', {})
    timeline = snap.get('resultTimeline', {})
    require(snap.get('epoch') == checkpoint['epoch'] and snap.get('roundIndex') == 2 and snap.get('goalIndex') == 1 and snap.get('hold') not in ['pause', 'call', 'bingo', 'window'] and packet.get('programmeSource') == receipt.get('programmeSource') == '3d' and timeline.get('playing') is True and timeline.get('clockId') == checkpoint['clockId'] and timeline.get('resultId') == checkpoint['resultId'] and timeline.get('presentationId') == checkpoint['presentationId'] and checkpoint['positionMs'] <= timeline.get('positionMs', -1) < 77000, 'The eighth native game must really still be playing under the same server clock')
    require(result.get('loaded') is True and result.get('released') is True and result.get('finalFrameApplied') is False and result.get('externalClockBound') is True and result.get('externalClockFresh') is True and result.get('resultId') == checkpoint['resultId'] and result.get('presentationId') == checkpoint['presentationId'] and result.get('gameCode') == 'plingo' and result.get('geometrySha256') == checkpoint['geometrySha256'] and result.get('frameCount') == 2460 and checkpoint['nativeFrame'] <= result.get('frame', -1) < 2310 and receipt.get('captureId') == checkpoint['nativeCaptureId'], 'Applied partial Plingo geometry/capture differs or already ended')
    require(snap.get('result', {}).get('acknowledged') is False and receipt.get('drawn') == snap.get('drawn') and canonical_sha(snap.get('drawn')) == checkpoint['drawnSha256'] and receipt.get('nativeBuildSha256') == base.BUILD and receipt.get('localAudio') is False and receipt.get('audioOwner') == 'existing-output', 'The unannounced result, board or single audio owner changed')


def inspect(pid, ticks, checkpoint_path):
    require(os.getuid() == 1000, 'Only the owned studio user may inspect this native process')
    metadata_raw = base.owned_bytes(base.RUNTIME / 'private/session-metadata.json')
    metadata = base.validate_metadata(json.loads(metadata_raw), int(time.time() * 1000))
    checkpoint = validate_checkpoint(json.loads(base.owned_bytes(checkpoint_path)), metadata, int(time.time() * 1000))
    require(base.digest(base.owned_bytes(base.TOOLS / 'bundle-manifest.json')) == base.MANIFEST and base.digest((base.PROJECT / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so').read_bytes()) == base.BUILD, 'Existing final v2/B5 pins differ')
    identity = base.process_identity(pid, 'native')
    require(identity['startTicks'] == str(ticks), 'PID was reused')
    packet_raw = base.owned_bytes(base.RUNTIME / 'ipc/platform-v5.json')
    receipt = json.loads(base.owned_bytes(base.RUNTIME / 'ipc/response-v5.json'))
    require(packet_raw == base.owned_bytes(base.RUNTIME / 'ipc/platform-v5.json'), 'Native application changed during inspection')
    validate_native(json.loads(packet_raw), receipt, checkpoint, metadata, int(time.time() * 1000))
    validate_checkpoint(checkpoint, metadata, int(time.time() * 1000))
    result = {'version': 1, 'gameId': base.GAME, 'generation': metadata['generation'], 'phase': 'stop', 'resultId': checkpoint['resultId'], 'presentationId': checkpoint['presentationId'], 'identity': identity, 'metadataSha256': base.digest(metadata_raw), 'checkpointSha256': canonical_sha(checkpoint), 'oldCueReplayed': False, 'sourceChanged': False, 'restart': False}
    result['identitySha256'] = base.digest(json.dumps(result, sort_keys=True, separators=(',', ':')).encode())
    return result


def terminate(pid, ticks, checkpoint, approved):
    first = inspect(pid, ticks, checkpoint)
    require(first['identitySha256'] == approved, 'Use only the immediately inspected exact identity SHA')
    require(hasattr(os, 'pidfd_open') and hasattr(signal, 'pidfd_send_signal'), 'A PID-bound signal is mandatory')
    fd = os.pidfd_open(pid)
    try:
        require(inspect(pid, ticks, checkpoint) == first, 'Process or admission changed before SIGTERM')
        signal.pidfd_send_signal(fd, signal.SIGTERM, None, 0)
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            # PID reuse, exec or a changed argv is not exit evidence. The kernel
            # makes this exact pidfd readable only when its process has exited.
            ready, _, _ = select.select([fd], [], [], min(.05, max(0, deadline - time.monotonic())))
            if fd in ready:
                return {**first, 'at': int(time.time() * 1000), 'actualFault': True, 'signalled': True, 'processExited': True, 'forced': False}
        return {**first, 'at': int(time.time() * 1000), 'actualFault': True, 'signalled': True, 'processExited': False, 'forced': False}
    finally:
        os.close(fd)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--pid', required=True, type=int)
    p.add_argument('--start-ticks', required=True)
    p.add_argument('--checkpoint', required=True, type=pathlib.Path)
    p.add_argument('--sigterm-own')
    args = p.parse_args()
    result = terminate(args.pid, args.start_ticks, args.checkpoint, args.sigterm_own) if args.sigterm_own else {**inspect(args.pid, args.start_ticks, args.checkpoint), 'signalled': False, 'defaultAction': 'read-only'}
    print(json.dumps(result, separators=(',', ':')))


if __name__ == '__main__':
    main()
