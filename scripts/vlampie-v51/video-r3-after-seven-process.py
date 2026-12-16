#!/usr/bin/env python3
"""R3 adapter/programme stop admission after seven actually delivered games.

Default read-only. No restart, API, source, credential, grant, audio or game
mutation. Explicit fresh inspection SHA permits one owned pidfd SIGTERM.
"""
import argparse
import importlib.util
import json
import pathlib
import time

spec = importlib.util.spec_from_file_location('r3_after_seven_common', pathlib.Path(__file__).with_name('video-r3-fault-common.py'))
common = importlib.util.module_from_spec(spec); spec.loader.exec_module(common)
base, require = common.base, common.require


def validate_scope(proof, metadata, scope, now):
    common.validate_scope(metadata, scope, now)
    base.validate_checkpoint(proof, metadata, now)
    require(proof['producer']['id'] == scope['clientId'] and proof['producer']['instanceId'] == scope['instanceId'], 'Checkpoint producer must be the actually issued authority')
    require(proof.get('ownerId') == base.OWNER and base.UUID.fullmatch(proof.get('nativeCaptureId') or '') and all(base.SHA.fullmatch(proof.get(k) or '') for k in ['canonicalSha256', 'grantsSha256']), 'Full actual checkpoint hashes/capture are mandatory')
    return proof


def inspect(role, checkpoint, role_manifest, role_sha, fault_sha, native_sha):
    require(role in ['adapter', 'programme'], 'Only adapter/programme are safe after-seven incidents')
    scope, metadata, identity, scope_sha, metadata_sha = common.binding_and_role(role_manifest, role_sha, role, fault_sha, native_sha)
    proof = validate_scope(json.loads(base.owned_bytes(checkpoint)), metadata, scope, int(time.time() * 1000))
    packet_raw = base.owned_bytes(base.IPC / 'platform-v5.json'); receipt_raw = base.owned_bytes(base.IPC / 'response-v5.json')
    require(packet_raw == base.owned_bytes(base.IPC / 'platform-v5.json'), 'Native application changed during inspection')
    base.validate_native_checkpoint(json.loads(packet_raw), json.loads(receipt_raw), proof, metadata, int(time.time() * 1000))
    validate_scope(proof, metadata, scope, int(time.time() * 1000))
    value = {'version': 1, 'gameId': base.GAME, 'generation': metadata['generation'], 'expiresAt': metadata['expiresAt'], 'incident': 'adapter-restart' if role == 'adapter' else 'programme-loss', 'phase': 'stop', 'identity': identity, 'metadataSha256': metadata_sha, 'issuedScopeSha256': scope_sha, 'checkpointSha256': common.canonical_sha(proof), 'roleManifestSha256': role_sha, 'faultToolsManifestSha256': fault_sha, 'scopeExtended': False, 'credentialsChanged': False, 'restart': False, 'sourceChanged': False, 'oldCueReplayed': False}
    value['identitySha256'] = base.digest(json.dumps(value, sort_keys=True, separators=(',', ':')).encode())
    return value


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--role', choices=['adapter', 'programme'], required=True)
    p.add_argument('--checkpoint', type=pathlib.Path, required=True)
    p.add_argument('--role-manifest', type=pathlib.Path, required=True)
    p.add_argument('--role-manifest-sha256', required=True)
    p.add_argument('--fault-tools-manifest-sha256', required=True)
    p.add_argument('--native-tools-manifest-sha256', required=True)
    p.add_argument('--sigterm-own')
    args = p.parse_args()
    read = lambda: inspect(args.role, args.checkpoint, args.role_manifest, args.role_manifest_sha256, args.fault_tools_manifest_sha256, args.native_tools_manifest_sha256)
    value = common.terminate(read, args.sigterm_own, 5) if args.sigterm_own else {**read(), 'signalled': False, 'defaultAction': 'read-only'}
    print(json.dumps(value, separators=(',', ':')))


if __name__ == '__main__':
    main()
