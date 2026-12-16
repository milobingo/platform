#!/usr/bin/env python3
"""Capture one actual first recovery application, without acting on any process.

Private R2 only, separate from the frozen native/v2 bundle. Default validates
only. --observe polls existing atomic IPC/capture JSON for at most420seconds.
No API, audio, grant, source, game, process launch/signal or replay operation.
"""
import argparse
import hashlib
import importlib.util
import json
import os
import pathlib
import time

BASE = pathlib.Path(__file__).with_name('video-r2-process-control.py')
if BASE.is_symlink() or hashlib.sha256(BASE.read_bytes()).hexdigest() != '92a9a254287a3d2fd17d61cf3feca5bf82e8b489a6b9c211e710abccc5cccfe9':
    raise ValueError('Frozen separate R2 safety companion differs')
spec = importlib.util.spec_from_file_location('r2_recovery_guard', BASE)
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
require = base.require


def checkpoint(value, metadata, now):
    base.validate_metadata(metadata, now)
    require(value.get('version') == 1 and value.get('profile') == 'vlampie-v51-r2-eighth-native-fault' and value.get('gameId') == base.GAME and value.get('engineId') == metadata['engineId'] and value.get('generation') == metadata['generation'] and value.get('expiresAt') == metadata['expiresAt'] and value.get('origin') == base.ORIGIN and value.get('marker') == base.MARKER, 'Recovery belongs to another actual R2 binding')
    require(type(value.get('at')) is int and now - 5000 <= value['at'] <= now + 500 and value.get('source') == '2d' and value.get('paused') is True and value.get('resultAcknowledged') is True and value.get('simulated') is False, 'Fresh paused2D/acknowledged recovery checkpoint required')
    require(all(base.UUID.fullmatch(value.get(k) or '') for k in ['epoch', 'resultId', 'presentationId', 'nativeCaptureId']) and base.SHA.fullmatch(value.get('drawnSha256') or '') and len(value.get('firstSeven', [])) == 7, 'Exact eighth-result recovery identity required')
    return value


def applied(packet, receipt, frame, proof, metadata, now):
    for value in [packet, receipt, frame]:
        require(value.get('gameId') == base.GAME and value.get('engineId') == metadata['engineId'] and value.get('generation') == metadata['generation'] and value.get('environment') == base.ORIGIN, 'Recovery sample binding differs')
    require(packet.get('recovery') is True and packet.get('replayAudio') is False and packet.get('reveal') is None and isinstance(packet.get('commands'), list) and all(c.get('recovered') is True for c in packet['commands']), 'Only an actual non-replaying recovery packet qualifies')
    snap = packet.get('snapshot', {})
    require(snap.get('epoch') == proof['epoch'] and snap.get('hold') == 'pause' and packet.get('programmeSource') == receipt.get('programmeSource') == '2d' and base.digest(json.dumps(snap.get('drawn'), separators=(',', ':')).encode()) == proof['drawnSha256'], 'Recovery must retain the canonical board and paused2D source')
    require(packet.get('expiresAt', 0) > now and type(packet.get('issuedAt')) is int and now - 1500 <= packet['issuedAt'] <= now + 500 and receipt.get('status') == 'applied' and packet.get('sessionId') == receipt.get('sessionId') and packet.get('sequence') == receipt.get('sequence') and receipt.get('appliedVersion') == snap.get('version'), 'Actual matching recovery application required')
    capture = receipt.get('captureId')
    require(base.UUID.fullmatch(capture or '') and capture != proof['nativeCaptureId'] and capture == frame.get('captureId') and receipt.get('nativeBuildSha256') == frame.get('nativeBuildSha256') == base.BUILD and receipt.get('localAudio') is False and receipt.get('audioOwner') == 'existing-output' and receipt.get('resultState', {}).get('released') is False, 'A new native capture with neutral un-released result and existing audio owner is required')
    require(type(receipt.get('capturedAt')) is int and now - 1500 <= receipt['capturedAt'] <= now + 500 and frame.get('role') == 'programme' and frame.get('epoch') == proof['epoch'] and frame.get('audio') is False and frame.get('width') == 1280 and frame.get('height') == 720 and type(frame.get('capturedAt')) is int and now - 500 <= frame['capturedAt'] <= now + 500 and frame.get('expiresAt', 0) > now and type(frame.get('sequence')) is int and frame['sequence'] > 0, 'Actual new720p capture metadata required; not proof of received pixels')
    return {'version': 1, 'gameId': base.GAME, 'engineId': metadata['engineId'], 'generation': metadata['generation'], 'phase': 'recover', 'at': now, 'nativeRecovered': True, 'oldCueReplayed': False, 'captureId': capture, 'receiptSequence': receipt['sequence'], 'sourceSequence': frame['sequence'], 'sourceCapturedAt': frame['capturedAt'], 'resultId': proof['resultId'], 'presentationId': proof['presentationId'], 'recoveryPacket': {'recovery': True, 'replayAudio': False, 'reveal': None, 'allCommandsRecovered': True}, 'programmeReceived': False, 'sourceChanged': False, 'localAudio': False}


def observe(proof_path, execute=False):
    require(os.getuid() == 1000, 'Observe as the actual studio user')
    now = int(time.time() * 1000)
    metadata_raw = base.owned_bytes(base.RUNTIME / 'private/session-metadata.json')
    metadata = json.loads(metadata_raw)
    proof_raw = base.owned_bytes(proof_path)
    proof = checkpoint(json.loads(proof_raw), metadata, now)
    require(base.digest(base.owned_bytes(base.TOOLS / 'bundle-manifest.json')) == base.MANIFEST, 'Frozen v2 manifest differs')
    if not execute:
        return {'version': 1, 'gameId': base.GAME, 'generation': metadata['generation'], 'defaultAction': 'validate-only', 'observed': False, 'signalsSent': False}
    target = base.RUNTIME / 'private' / ('native-recovery-' + proof['presentationId'] + '.json')
    require(not target.exists() and not target.is_symlink(), 'A recovery observation already exists; preserve it')
    deadline = min(now + 420000, metadata['expiresAt'] - 15000)
    while int(time.time() * 1000) < deadline:
        now = int(time.time() * 1000)
        require(base.owned_bytes(base.RUNTIME / 'private/session-metadata.json') == metadata_raw and base.owned_bytes(proof_path) == proof_raw, 'The issued scope or checkpoint changed during observation')
        try:
            raw = base.owned_bytes(base.RUNTIME / 'ipc/platform-v5.json')
            receipt_raw = base.owned_bytes(base.RUNTIME / 'ipc/response-v5.json')
            frame_raw = base.owned_bytes(base.RUNTIME / 'capture/frame.json')
            require(raw == base.owned_bytes(base.RUNTIME / 'ipc/platform-v5.json'), 'Atomic packet changed; retry observation')
            evidence = applied(json.loads(raw), json.loads(receipt_raw), json.loads(frame_raw), proof, metadata, now)
        except (FileNotFoundError, json.JSONDecodeError, ValueError):
            time.sleep(.02)
            continue
        evidence.update({'packetSha256': base.digest(raw), 'receiptSha256': base.digest(receipt_raw), 'frameMetadataSha256': base.digest(frame_raw), 'checkpointSha256': base.digest(proof_raw), 'observerSha256': base.digest(pathlib.Path(__file__).read_bytes())})
        fd = os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, 'w') as stream:
            json.dump(evidence, stream, separators=(',', ':'))
            stream.flush()
            os.fsync(stream.fileno())
        return evidence
    raise ValueError('No matching actual recovery application was observed before the bounded deadline')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--checkpoint', required=True, type=pathlib.Path)
    parser.add_argument('--observe', action='store_true')
    args = parser.parse_args()
    print(json.dumps(observe(args.checkpoint, args.observe), separators=(',', ':')))


if __name__ == '__main__':
    main()
