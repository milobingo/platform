#!/usr/bin/env python3
"""One read-only actual adapter recovery packet on paused2D after seven games.

Start the observer BEFORE the single authorised adapter restart. It changes no
process, grant, source, game, audio or native command. Default validates only.
"""
import argparse
import hashlib
import importlib.util
import json
import os
import pathlib
import time

COMPANION = pathlib.Path(__file__).with_name('video-r2-process-control.py')
if COMPANION.is_symlink() or hashlib.sha256(COMPANION.read_bytes()).hexdigest() != '92a9a254287a3d2fd17d61cf3feca5bf82e8b489a6b9c211e710abccc5cccfe9':
    raise ValueError('Frozen separate R2 safety companion differs')
spec = importlib.util.spec_from_file_location('r2_adapter_observe_base', COMPANION)
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
require = base.require
META_SHA = '0bfb9827fec322562d8fba4920c691a06f5b8025631ab94d56aa20d1075347df'


def checkpoint(value, metadata, now):
    base.validate_metadata(metadata, now)
    require(metadata['generation'] == 9 and metadata['expiresAt'] == 1797448310363, 'Only the actual unextended gen9 scope is supported')
    require(value.get('version') == 1 and value.get('profile') == 'vlampie-v51-r2-native-incident-checkpoint' and value.get('incident') == 'adapter-restart' and value.get('phase') == 'recover' and value.get('gameId') == base.GAME and value.get('marker') == base.MARKER and value.get('ownerId') == base.OWNER and value.get('origin') == base.ORIGIN and value.get('engineId') == metadata['engineId'] and value.get('generation') == metadata['generation'] and value.get('expiresAt') == metadata['expiresAt'], 'The recovery checkpoint belongs to another request/binding')
    require(type(value.get('at')) is int and now - 5000 <= value['at'] <= now + 500 and value.get('simulated') is False and type(value.get('lossObservedAt')) is int and value['lossObservedAt'] <= value['at'] and base.SHA.fullmatch(value.get('stopReceiptSha256') or ''), 'Fresh actual loss/recovery checkpoint required')
    require(value.get('paused') is True and value.get('programmeSource') == '2d' and value.get('pending') is False and value.get('windowOpen') is False and value.get('resultOpen') is False and value.get('callActive') is False and value.get('drawHold') is None and value.get('officialResultsAcknowledged') == 7 and value.get('roundIndex') == 2 and value.get('goalIndex') == 0, 'Only the safe after-seven checkpoint is supported')
    require(all(base.UUID.fullmatch(value.get(k) or '') for k in ['epoch', 'nativeCaptureId']) and all(base.SHA.fullmatch(value.get(k) or '') for k in ['drawnSha256', 'resultsSha256', 'canonicalSha256', 'grantsSha256']), 'Actual capture/board/checkpoint hashes required')
    return value


def applied(packet, receipt, frame, proof, metadata, now):
    for v in [packet, receipt, frame]:
        require(v.get('gameId') == base.GAME and v.get('engineId') == metadata['engineId'] and v.get('generation') == 9 and v.get('environment') == base.ORIGIN, 'Recovery sample binding differs')
    require(packet.get('recovery') is True and packet.get('replayAudio') is False and packet.get('reveal') is None and isinstance(packet.get('commands'), list) and all(c.get('recovered') is True for c in packet['commands']), 'An actual non-replaying recovery packet is mandatory')
    s = packet.get('snapshot', {})
    require(s.get('epoch') == proof['epoch'] and s.get('roundIndex') == 2 and s.get('goalIndex') == 0 and s.get('hold') == 'pause' and s.get('audio', {}).get('speaking') is False and s.get('audio', {}).get('mouth') == 0 and packet.get('programmeSource') == receipt.get('programmeSource') == '2d', 'Recovery must retain the exact paused2D scene and neutral presenter')
    require(base.digest(json.dumps(s.get('drawn'), separators=(',', ':')).encode()) == proof['drawnSha256'] and receipt.get('drawn') == s.get('drawn'), 'Canonical board changed')
    require(packet.get('expiresAt', 0) > now and type(packet.get('issuedAt')) is int and now - 1500 <= packet['issuedAt'] <= now + 500 and receipt.get('status') == 'applied' and packet.get('sessionId') == receipt.get('sessionId') and packet.get('sequence') == receipt.get('sequence') and receipt.get('appliedVersion') == s.get('version') and type(receipt.get('capturedAt')) is int and now - 1500 <= receipt['capturedAt'] <= now + 500, 'Fresh matching native application required')
    require(receipt.get('captureId') == proof['nativeCaptureId'] == frame.get('captureId') and receipt.get('nativeBuildSha256') == frame.get('nativeBuildSha256') == base.BUILD and receipt.get('localAudio') is False and receipt.get('audioOwner') == 'existing-output', 'Adapter recovery must preserve the same native capture/audio owner')
    require(frame.get('role') == 'programme' and frame.get('epoch') == proof['epoch'] and frame.get('audio') is False and frame.get('width') == 1280 and frame.get('height') == 720 and type(frame.get('capturedAt')) is int and now - 500 <= frame['capturedAt'] <= now + 500 and frame.get('expiresAt', 0) > now and type(frame.get('sequence')) is int and frame['sequence'] > 0, 'Actual fresh720p capture metadata required')
    return {'version': 1, 'gameId': base.GAME, 'generation': 9, 'phase': 'recover', 'at': now, 'incident': 'adapter-restart', 'nativeApplied': True, 'oldCueReplayed': False, 'captureId': receipt['captureId'], 'receiptSequence': receipt['sequence'], 'sourceSequence': frame['sequence'], 'recoveryPacket': {'recovery': True, 'replayAudio': False, 'reveal': None, 'allCommandsRecovered': True}, 'programmeReceived': False, 'sourceChanged': False, 'localAudio': False}


def observe(path, execute=False):
    require(os.getuid() == 1000, 'Observe as the actual studio user')
    metadata_raw = base.owned_bytes(base.RUNTIME / 'private/session-metadata.json')
    require(base.digest(metadata_raw) == META_SHA, 'Issued metadata changed')
    metadata = json.loads(metadata_raw)
    proof_raw = base.owned_bytes(path)
    proof = checkpoint(json.loads(proof_raw), metadata, int(time.time() * 1000))
    if not execute:
        return {'version': 1, 'gameId': base.GAME, 'generation': 9, 'defaultAction': 'validate-only', 'observed': False, 'signalsSent': False}
    target = base.RUNTIME / 'private/adapter-recovery-after-seven.json'
    require(not target.exists() and not target.is_symlink(), 'Preserve the previous observation; no automatic overwrite')
    deadline = min(int(time.time() * 1000) + 75000, metadata['expiresAt'] - 15000)
    while int(time.time() * 1000) < deadline:
        now = int(time.time() * 1000)
        require(base.owned_bytes(base.RUNTIME / 'private/session-metadata.json') == metadata_raw and base.owned_bytes(path) == proof_raw, 'The issued scope or checkpoint changed')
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
    raise ValueError('No matching actual recovery application observed before the bounded deadline')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--checkpoint', required=True, type=pathlib.Path)
    parser.add_argument('--observe', action='store_true')
    args = parser.parse_args()
    print(json.dumps(observe(args.checkpoint, args.observe), separators=(',', ':')))


if __name__ == '__main__':
    main()
