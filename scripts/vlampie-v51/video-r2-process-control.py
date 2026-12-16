#!/usr/bin/env python3
"""Inspect or explicitly SIGTERM only an identified R2 native/adapter process.

No restart, grant, API, game, source, journal, audio or producer mutation. The
default action only inspects; a signal requires a fresh external 2D checkpoint.
"""
import argparse
import hashlib
import json
import os
import pathlib
import re
import signal
import stat
import time

GAME = 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'
MARKER = 'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0'
OWNER = '23258f80-b4b4-490b-84a3-81cf5ae0416e'
ORIGIN = 'https://milo-staging.dgwebservices.nl'
RUNTIME = pathlib.Path('/tmp/vlampie-v51-staging-full-show-r2-20261216')
TOOLS = pathlib.Path('/tmp/vlampie-v51-native-r2-tools-v2-20261216')
PROJECT = pathlib.Path('/tmp/vlampie-v51-native-20261216/project')
ENGINE = '/workspace/Vlampie/apps/UE_5.9.0-preview-2/Engine/Binaries/Linux/UnrealEditor'
NODE = '/tmp/vlampie-v5-tools-20261215/node-v24.18.0-linux-x64/bin/node'
NODE_SHA = '41a74efb34cbde5c7632cdac0cf8bd1a14d0b8d73dc1e82755014d9a9ce70f5c'
BUILD = '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'
MANIFEST = '5e4f32f1551b1ae06d9b58d644b9ccf68cf3ffdff3b550a78c29714e9c1ed55b'
SHA = re.compile(r'^[a-f0-9]{64}$')
UUID = re.compile(r'^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')


def require(value, message):
    if not value:
        raise ValueError(message)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def owned_bytes(path, maximum=262144):
    require(path.resolve() == path, 'Canonical private input required')
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        info = os.fstat(fd)
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 1000 and info.st_mode & 0o777 == 0o600 and info.st_nlink == 1 and info.st_size <= maximum, 'Private owned single-link input required')
        with os.fdopen(fd, 'rb', closefd=False) as stream:
            return stream.read(maximum + 1)
    finally:
        os.close(fd)


def validate_metadata(value, now):
    require(value.get('version') == 1 and value.get('gameId') == GAME and value.get('fixtureMarker', value.get('marker')) == MARKER and value.get('ownerId') == OWNER and value.get('origin') == ORIGIN and value.get('nativeBuildSha256') == BUILD, 'Only the issued separate R2 fixture is supported')
    require(UUID.fullmatch(value.get('engineId') or '') and type(value.get('generation')) is int and value['generation'] > 0 and type(value.get('expiresAt')) is int and now + 15000 < value['expiresAt'] <= now + 4 * 3600000, 'Actual unexpired R2 pairing required')
    return value


def validate_checkpoint(value, metadata, now):
    require(value.get('version') == 1 and value.get('profile') == 'vlampie-v51-r2-native-incident-checkpoint' and value.get('gameId') == GAME and value.get('marker') == MARKER and value.get('origin') == ORIGIN and value.get('engineId') == metadata['engineId'] and value.get('generation') == metadata['generation'] and value.get('expiresAt') == metadata['expiresAt'], 'The checkpoint belongs to another pairing')
    require(type(value.get('at')) is int and now - 5000 <= value['at'] <= now + 500 and value.get('simulated') is False, 'A fresh actual checkpoint is required')
    require(value.get('paused') is True and value.get('programmeSource') == '2d' and value.get('programmeOutputStatus') == 'verified' and value.get('pending') is False and value.get('windowOpen') is False and value.get('resultOpen') is False and value.get('callActive') is False and value.get('drawHold') is None, 'Pause, clear game holds and verified 2D are mandatory')
    require(value.get('officialResultsAcknowledged') == 7 and value.get('roundIndex') == 2 and value.get('goalIndex') == 0 and UUID.fullmatch(value.get('epoch') or '') and SHA.fullmatch(value.get('drawnSha256') or '') and SHA.fullmatch(value.get('resultsSha256') or ''), 'The complete first-seven-games checkpoint is required')
    producer, frame = value.get('producer', {}), value.get('externalFrame', {})
    require(UUID.fullmatch(producer.get('id') or '') and UUID.fullmatch(producer.get('instanceId') or '') and producer.get('generation') == metadata['generation'] and type(producer.get('until')) is int and producer['until'] > now, 'Current authoritative producer is required')
    require(frame.get('gameId') == GAME and frame.get('source') == '2d' and frame.get('decoded') is True and frame.get('simulated') is False and type(frame.get('capturedAt')) is int and now - 1500 <= frame['capturedAt'] <= now + 500 and type(frame.get('sequence')) is int and frame['sequence'] > 0, 'A fresh independently received and decoded 2D frame is mandatory')
    return value


def validate_argv(role, args):
    if role == 'adapter':
        require(args == [NODE, str(TOOLS / 'bridge/adapter.mjs'), str(RUNTIME / 'private/adapter.json')], 'Only the exact new R2 adapter command is supported')
        return
    require(role == 'native' and len(args) > 2 and args[0] == ENGINE and args[1] == str(PROJECT / 'DuindorpLive.uproject'), 'Only the existing B5 native executable/project is supported')
    required = ['-game', '-VlampiePlatformV5', '-VlampiePrivateBroadcastV5', '-VlampieV51Diagnostics', '-VlampieV51ShadowQueue', '-nosound', '-RenderOffScreen', '-ResX=1280', '-ResY=720']
    require(all(args.count(item) == 1 for item in required), 'Integrated B5 presentation/audio isolation differs')
    paths = {'-VlampiePlatformDirectory=': str(RUNTIME / 'ipc'), '-VlampiePlatformCaptureDirectory=': str(RUNTIME / 'capture'), '-VlampiePlatformPreviewCaptureDirectory=': str(RUNTIME / 'preview-capture'), '-abslog=': str(RUNTIME / 'native-vulkan.log')}
    for prefix, path in paths.items():
        require([item for item in args if item.startswith(prefix)] == [prefix + path], 'Foreign or duplicated native runtime')
    allowed = set(required + [args[0], args[1], '-ForceRes', '-Windowed', '-ini:Engine:[SystemSettings]:r.DefaultBackBufferPixelFormat=0', '-ini:Engine:[/Script/Engine.RendererSettings]:r.DefaultBackBufferPixelFormat=0', '-vulkan', '-UseGlobalVulkanLoader', '-DDC-NoDefaultGraph', '-DDC-ForceMemoryCache', '-NoSplash', '-Unattended', '-NoMessaging', '-NoZenAutoLaunch', '-notraceserver', '-traceautostart=0', '-ExecCmds=t.MaxFPS 60', '-stdout', '-FullStdOutLogOutput', '-DDC=(EnginePak=InstalledEnginePak,VlampieLocal=(Type=FileSystem,Path=' + str(RUNTIME / 'ddc') + ',DeleteUnused=false,PromptIfMissing=false,DeprecationWarning=false))', *[prefix + path for prefix, path in paths.items()]])
    require(all(item in allowed for item in args) and len(args) == len(set(args)), 'Unexpected native command arguments')


def process_identity(pid, role):
    require(type(pid) is int and pid > 1, 'An actual positive PID is required')
    root = pathlib.Path('/proc') / str(pid)
    require(root.stat().st_uid == 1000, 'Only an owned studio process is supported')
    raw = (root / 'cmdline').read_bytes()
    args = [item.decode() for item in raw.split(b'\0') if item]
    validate_argv(role, args)
    state = (root / 'stat').read_text().split(') ', 1)[1].split()
    require(state[0] not in ['Z', 'X'], 'The process has already ended')
    require(str((root / 'exe').resolve()) == (NODE if role == 'adapter' else ENGINE), 'Actual process executable differs')
    return {'pid': pid, 'role': role, 'startTicks': state[19], 'cmdSha256': digest(raw), 'executable': NODE if role == 'adapter' else ENGINE}


def validate_native_checkpoint(packet, receipt, proof, metadata, now):
    for value in [packet, receipt]:
        require(value.get('gameId') == GAME and value.get('engineId') == metadata['engineId'] and value.get('generation') == metadata['generation'] and value.get('environment') == ORIGIN and value.get('profile') == 'duindorp-v22', 'Native binding differs from the authoritative checkpoint')
    require(receipt.get('status') == 'applied' and packet.get('sessionId') == receipt.get('sessionId') and packet.get('sequence') == receipt.get('sequence') and type(receipt.get('capturedAt')) is int and now - 1500 <= receipt['capturedAt'] <= now + 500 and packet.get('expiresAt', 0) > now, 'A fresh actual native ACK is required')
    snapshot = packet.get('snapshot', {})
    require(snapshot.get('epoch') == proof['epoch'] and snapshot.get('roundIndex') == 2 and snapshot.get('goalIndex') == 0 and snapshot.get('hold') == 'pause' and packet.get('programmeSource') == '2d' and receipt.get('programmeSource') == '2d', 'Native pause/round/source differs from the checkpoint')
    drawn = snapshot.get('drawn')
    require(isinstance(drawn, list) and receipt.get('drawn') == drawn and digest(json.dumps(drawn, separators=(',', ':')).encode()) == proof['drawnSha256'] and receipt.get('localAudio') is False and receipt.get('audioOwner') == 'existing-output' and receipt.get('nativeBuildSha256') == BUILD, 'Native board/audio/build differs from the checkpoint')
    return True


def validate_adapter_binding(value, metadata):
    require(all(value.get(key) == metadata[key] for key in ['gameId', 'engineId', 'generation']) and value.get('environment') == ORIGIN and value.get('nativeDirectory') == str(RUNTIME / 'ipc') and value.get('sidecarUrl') == 'http://127.0.0.1:18058/bridge' and value.get('journalFile') == str(RUNTIME / 'private/adapter-journal.json') and value.get('localTokenFile') == str(RUNTIME / 'private/native-local-token.txt'), 'The actual private adapter config belongs to another pairing')
    return True


def inspect(pid, role, checkpoint, expected_ticks):
    require(os.getuid() == 1000, 'Inspect and signal as the studio user')
    metadata_raw = owned_bytes(RUNTIME / 'private/session-metadata.json')
    metadata = validate_metadata(json.loads(metadata_raw), int(time.time() * 1000))
    if role == 'adapter':
        validate_adapter_binding(json.loads(owned_bytes(RUNTIME / 'private/adapter.json')), metadata)
    proof_raw = owned_bytes(checkpoint)
    proof = validate_checkpoint(json.loads(proof_raw), metadata, int(time.time() * 1000))
    manifest_raw = owned_bytes(TOOLS / 'bundle-manifest.json')
    require(digest(manifest_raw) == MANIFEST, 'The independently transferred bundle differs')
    manifest = json.loads(manifest_raw)
    adapter = next(item for item in manifest['files'] if item['path'] == 'bridge/adapter.mjs')
    require(digest(owned_bytes(TOOLS / 'bridge/adapter.mjs', 1024 * 1024)) == adapter['sha256'], 'R2 adapter bytes differ')
    require(digest(pathlib.Path(NODE).read_bytes()) == NODE_SHA and digest((PROJECT / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so').read_bytes()) == BUILD, 'Node/B5 executable bytes differ')
    identity = process_identity(pid, role)
    require(identity['startTicks'] == str(expected_ticks), 'PID was reused or process identity changed')
    packet_raw = owned_bytes(RUNTIME / 'ipc/platform-v5.json')
    native_receipt = json.loads(owned_bytes(RUNTIME / 'ipc/response-v5.json'))
    require(packet_raw == owned_bytes(RUNTIME / 'ipc/platform-v5.json'), 'Native application changed during inspection; refresh the checkpoint')
    validate_native_checkpoint(json.loads(packet_raw), native_receipt, proof, metadata, int(time.time() * 1000))
    validate_checkpoint(proof, metadata, int(time.time() * 1000))
    value = {'version': 1, 'gameId': GAME, 'marker': MARKER, 'generation': metadata['generation'], 'engineId': metadata['engineId'], 'expiresAt': metadata['expiresAt'], 'identity': identity, 'metadataSha256': digest(metadata_raw), 'checkpointSha256': digest(proof_raw), 'epoch': proof['epoch'], 'drawnSha256': proof['drawnSha256'], 'resultsSha256': proof['resultsSha256'], 'freshNativePauseAndBoardValidated': True, 'signal': 'SIGTERM', 'restart': False, 'sourceChanged': False}
    value['identitySha256'] = digest(json.dumps(value, sort_keys=True, separators=(',', ':')).encode())
    return value


def terminate(pid, role, checkpoint, ticks, approved, wait_seconds):
    first = inspect(pid, role, checkpoint, ticks)
    require(first['identitySha256'] == approved, 'The explicit inspected identity approval differs')
    require(hasattr(os, 'pidfd_open') and hasattr(signal, 'pidfd_send_signal'), 'A PID-bound signal is required; no PID-only fallback')
    fd = os.pidfd_open(pid)
    try:
        second = inspect(pid, role, checkpoint, ticks)
        require(second == first, 'Process/pairing/checkpoint changed before the signal')
        signal.pidfd_send_signal(fd, signal.SIGTERM, None, 0)
        deadline = time.monotonic() + wait_seconds
        while time.monotonic() < deadline:
            try:
                process_identity(pid, role)
            except (FileNotFoundError, ProcessLookupError, ValueError):
                return {**first, 'signalled': True, 'processExited': True, 'forced': False}
            time.sleep(0.1)
        return {**first, 'signalled': True, 'processExited': False, 'forced': False, 'reason': 'Bounded wait ended; inspect manually, no escalation'}
    finally:
        os.close(fd)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--role', choices=['native', 'adapter'], required=True)
    parser.add_argument('--pid', type=int, required=True)
    parser.add_argument('--start-ticks', required=True)
    parser.add_argument('--checkpoint', type=pathlib.Path, required=True)
    parser.add_argument('--sigterm-own', help='Exact SHA-256 from the immediately preceding inspect result')
    parser.add_argument('--wait-seconds', choices=[0, 10, 15], type=int, default=10)
    args = parser.parse_args()
    if args.sigterm_own:
        result = terminate(args.pid, args.role, args.checkpoint, args.start_ticks, args.sigterm_own, args.wait_seconds)
    else:
        result = {**inspect(args.pid, args.role, args.checkpoint, args.start_ticks), 'signalled': False, 'defaultAction': 'read-only'}
    print(json.dumps(result))


if __name__ == '__main__':
    main()
