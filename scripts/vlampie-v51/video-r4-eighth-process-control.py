#!/usr/bin/env python3
"""Separate opt-in R4 native-only stop DURING the eighth Plingo.

Default inspect only. Actual original issued scope and hashed live role manifest
replace historical PID/generation pins. No restart, API, winner, timeline,
source, permission or audio mutation is implemented.
"""
import argparse
import importlib.util
import json
import pathlib
import time
spec = importlib.util.spec_from_file_location('r4_eighth_common', pathlib.Path(__file__).with_name('video-r4-fault-common.py'))
common = importlib.util.module_from_spec(spec); spec.loader.exec_module(common)
base, require = common.base, common.require


def canonical_sha(value):
    return base.digest(json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode())


def validate_checkpoint(value, metadata, scope, now):
    common.validate_scope(metadata, scope, now)
    require(value.get('version') == 1 and value.get('profile') == 'vlampie-v51-r4-eighth-native-fault' and value.get('gameId') == base.GAME and value.get('marker') == base.MARKER and value.get('origin') == base.ORIGIN and value.get('ownerId') == base.OWNER and value.get('engineId') == metadata['engineId'] and value.get('generation') == metadata['generation'] and value.get('expiresAt') == metadata['expiresAt'], 'The received eighth-game checkpoint belongs to another pairing')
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


def inspect(checkpoint_path, role_manifest, role_sha, fault_sha, native_sha):
    scope, metadata, identity, scope_sha, metadata_sha = common.binding_and_role(role_manifest, role_sha, 'native', fault_sha, native_sha)
    checkpoint = validate_checkpoint(json.loads(base.owned_bytes(checkpoint_path)), metadata, scope, int(time.time() * 1000))
    packet_raw = base.owned_bytes(base.IPC / 'platform-v5.json')
    receipt = json.loads(base.owned_bytes(base.IPC / 'response-v5.json'))
    require(packet_raw == base.owned_bytes(base.IPC / 'platform-v5.json'), 'Native application changed during inspection')
    validate_native(json.loads(packet_raw), receipt, checkpoint, metadata, int(time.time() * 1000))
    validate_checkpoint(checkpoint, metadata, scope, int(time.time() * 1000))
    value = {'version': 1, 'gameId': base.GAME, 'generation': metadata['generation'], 'expiresAt': metadata['expiresAt'], 'phase': 'stop', 'resultId': checkpoint['resultId'], 'presentationId': checkpoint['presentationId'], 'identity': identity, 'metadataSha256': metadata_sha, 'issuedScopeSha256': scope_sha, 'checkpointSha256': canonical_sha(checkpoint), 'roleManifestSha256': role_sha, 'faultToolsManifestSha256': fault_sha, 'oldCueReplayed': False, 'sourceChanged': False, 'restart': False, 'scopeExtended': False, 'credentialsChanged': False}
    value['identitySha256'] = base.digest(json.dumps(value, sort_keys=True, separators=(',', ':')).encode())
    return value


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--checkpoint', required=True, type=pathlib.Path)
    p.add_argument('--role-manifest', required=True, type=pathlib.Path)
    p.add_argument('--role-manifest-sha256', required=True)
    p.add_argument('--fault-tools-manifest-sha256', required=True)
    p.add_argument('--native-tools-manifest-sha256', required=True)
    p.add_argument('--sigterm-own')
    args = p.parse_args()
    read = lambda: inspect(args.checkpoint, args.role_manifest, args.role_manifest_sha256, args.fault_tools_manifest_sha256, args.native_tools_manifest_sha256)
    result = common.terminate(read, args.sigterm_own, 5) if args.sigterm_own else {**read(), 'signalled': False, 'defaultAction': 'read-only'}
    print(json.dumps(result, separators=(',', ':')))


if __name__ == '__main__':
    main()
