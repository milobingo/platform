#!/usr/bin/env python3
"""Prepare new R3 tools only. Never starts a process, issues a grant or edits V22."""
import argparse
import importlib.util
import hashlib
import json
import os
import pathlib
import re
import shutil
import subprocess
import time

REPO = pathlib.Path(__file__).resolve().parents[2]
GAME = 'fe57ac30-6154-4f65-8c5a-59709715438b'
MARKER = 'b2a9ee00-4733-4992-b3c3-497dc70d7112'
ORIGIN = 'https://milo-staging.dgwebservices.nl'
OWNER = '23258f80-b4b4-490b-84a3-81cf5ae0416e'
RUNTIME = '/tmp/vlampie-v51-staging-full-show-r3-20261216'
IPC = '/dev/shm/vlampie-v51-staging-full-show-r3-20261216/ipc'
POD_TOOLS = '/tmp/vlampie-v51-native-r3-tools-v1-20261216'
PROJECT = '/tmp/vlampie-v51-native-20261216/project'
NODE = '/tmp/vlampie-v5-tools-20261215/node-v24.18.0-linux-x64/bin/node'
BUILD = '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'
UUID = re.compile(r'^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def put(path, data):
    path.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    with path.open('xb') as stream:
        stream.write(data if isinstance(data, bytes) else data.encode())
    path.chmod(0o600)


def json_bytes(value):
    return (json.dumps(value, indent=2, sort_keys=True) + '\n').encode()


def validate_issued(value, now, scope):
    helper = REPO / 'unreal/DuindorpV22/runtime-v51-full-r3/private_issued_scope_v51_r3.py'
    if not helper.is_file():
        helper = pathlib.Path(__file__).resolve().parent / 'native/private_issued_scope_v51_r3.py'
    spec = importlib.util.spec_from_file_location('v51_r3_issued_scope', helper)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.validate_r3_issued_scope(scope, value, now)
    if not isinstance(value, dict) or value.get('version') != 1 or value.get('gameId') != GAME or value.get('fixtureMarker', value.get('marker')) != MARKER or value.get('ownerId') != OWNER or value.get('origin') != ORIGIN or value.get('nativeBuildSha256') != BUILD:
        raise ValueError('The issued metadata must belong to this separate R3 fixture')
    generation, expiry = value.get('generation'), value.get('expiresAt')
    if not UUID.fullmatch(value.get('engineId') or '') or type(generation) is not int or generation < 1 or type(expiry) is not int or not now + 30000 < expiry <= now + 4 * 3600000:
        raise ValueError('An actual unexpired engine pairing is required; templates cannot start')
    return value


def configurations(metadata=None):
    # Null values are deliberate: creating a bundle is never authorisation.
    engine, generation = (metadata.get('engineId'), metadata.get('generation')) if metadata else (None, None)
    base = {'environment': ORIGIN, 'gameId': GAME, 'engineId': engine, 'generation': generation}
    adapter_binding = {'expiresAt': metadata.get('expiresAt') if metadata else None, 'ownerId': OWNER, 'fixtureMarker': MARKER}
    private = RUNTIME + '/private'
    return {
        'session-metadata.template.json': {'version': 1, 'origin': ORIGIN, 'gameId': GAME, 'ownerId': OWNER, 'fixtureMarker': MARKER, 'nativeBuildSha256': BUILD, 'engineId': engine, 'generation': generation, 'expiresAt': metadata.get('expiresAt') if metadata else None},
        'sidecar.template.json': {**base, 'origin': ORIGIN, 'port': 18068, 'grantTokenFile': private + '/engine-grant.txt', 'localTokenFile': private + '/native-local-token.txt', 'sequenceFile': private + '/engine-sequence.json'},
        'adapter.template.json': {**base, **adapter_binding, 'sidecarUrl': 'http://127.0.0.1:18068/bridge', 'localTokenFile': private + '/native-local-token.txt', 'journalFile': private + '/adapter-journal.json', 'nativeDirectory': IPC, 'pollMs': 250, 'nativeTimeoutMs': 8000, 'allowPrivatePreparation': True, 'allowPrivateBroadcast': True, 'resultArtifactDirectory': IPC + '/results', 'resultSourceDirectory': POD_TOOLS + '/bridge/vendor/duindorp-v22-20261215', 'previewDirectory': RUNTIME + '/preview-jpeg', 'nativeBuildSha256': BUILD},
        'geometry.template.json': {'version': 1, 'profile': 'duindorp-v22', 'nativeDirectory': IPC, 'sourceDirectory': POD_TOOLS + '/bridge/vendor/duindorp-v22-20261215'}
    }


def verify_bundle(root):
    manifest = json.loads((root / 'bundle-manifest.json').read_text())
    if manifest.get('version') != 1 or manifest.get('gameId') != GAME or manifest.get('marker') != MARKER or manifest.get('podTools') != POD_TOOLS or manifest.get('runtime') != RUNTIME or manifest.get('startsProcesses') is not False:
        raise ValueError('Wrong R3 bundle manifest')
    expected = set()
    for item in manifest['files']:
        relative = pathlib.PurePosixPath(item['path'])
        if relative.is_absolute() or '..' in relative.parts or str(relative) in expected:
            raise ValueError('Unsafe or duplicate bundle path')
        expected.add(str(relative)); path = root / relative
        if path.is_symlink() or not path.is_file() or path.stat().st_nlink != 1 or path.stat().st_mode & 0o777 != 0o600 or path.stat().st_size != item['bytes'] or sha(path) != item['sha256']:
            raise ValueError('Bundle bytes or permissions differ: ' + str(relative))
    actual = {str(p.relative_to(root)) for p in root.rglob('*') if p.is_file()} - {'bundle-manifest.json'}
    if actual != expected:
        raise ValueError('Unexpected or missing bundle files')
    return manifest


def prepare(root, build_bridge=True):
    if root != root.resolve() or root.exists():
        raise ValueError('Use a new canonical directory; existing runtimes cannot be overwritten')
    root.mkdir(mode=0o700)
    source_files = []
    def copy(relative, destination):
        source = REPO / relative
        put(root / destination, source.read_bytes())
        source_files.append({'path': relative, 'sha256': sha(source)})
    for source in sorted((REPO / 'unreal/DuindorpV22/runtime-v51-full-r3').iterdir()):
        if source.is_file():
            copy(str(source.relative_to(REPO)), 'native/' + source.name)
    for name in ['video-r3-receiver-stop.py', 'video-r3-end-cleanup.py', 'video-r3-process-control.py', 'video-r3-resource-sample.py', 'video-postshow-native-preflight.py', 'video-postshow-native-config.json']:
        copy('scripts/vlampie-v51/' + name, 'diagnostics/' + name)
    if build_bridge:
        subprocess.run(['node', 'scripts/vlampie-v51/video-build-bridge-r3.mjs', str(root / 'bridge')], cwd=REPO, check=True, stdout=subprocess.DEVNULL)
    vendor = REPO / 'scripts/vlampie-v5/vendor/duindorp-v22-20261215'
    for source in sorted(vendor.rglob('*')):
        if source.is_file() and '__pycache__' not in source.parts:
            target = root / 'bridge/vendor/duindorp-v22-20261215' / source.relative_to(vendor)
            if target.exists():
                if target.read_bytes() != source.read_bytes():
                    raise ValueError('Vendored bridge/source contract differs')
            else:
                copy(str(source.relative_to(REPO)), str(target.relative_to(root)))
    copy('scripts/vlampie-v51/prepare-native-r3-bundle.py', 'prepare-native-r3-bundle.py')
    for name, value in configurations().items():
        put(root / 'templates' / name, json_bytes(value))
    put(root / 'Start-R3-Native.sh', '#!/usr/bin/env bash\nset -euo pipefail\n[[ $# == 0 ]] || { echo "No runtime or pairing overrides are accepted" >&2; exit 64; }\nhere="$(cd -- "$(dirname -- "$0")" && pwd -P)"\nexec bash "$here/native/Start-Private-Broadcast-V51-Full.sh" ' + PROJECT + ' ' + RUNTIME + ' --preview\n')
    put(root / 'NOT-STARTED.json', json_bytes({'version': 1, 'ready': False, 'reason': 'Actual R3 engineId, producer generation, immutable expiry and scoped grant have not been issued', 'gameId': GAME, 'marker': MARKER, 'runtime': RUNTIME, 'nativeBuildSha256': BUILD, 'startsProcesses': False, 'createsCredentials': False}))
    files = [{'path': str(p.relative_to(root)), 'bytes': p.stat().st_size, 'sha256': sha(p)} for p in sorted(root.rglob('*')) if p.is_file()]
    manifest = {'version': 1, 'gameId': GAME, 'marker': MARKER, 'origin': ORIGIN, 'ownerId': OWNER, 'runtime': RUNTIME, 'podTools': POD_TOOLS, 'nativeBuildSha256': BUILD, 'startsProcesses': False, 'createsCredentials': False, 'files': files, 'sourceFiles': source_files}
    put(root / 'bundle-manifest.json', json_bytes(manifest))
    verify_bundle(root)
    return manifest


def materialize(root):
    verify_bundle(root)
    private = pathlib.Path(RUNTIME) / 'private'
    source = private / 'session-metadata.json'
    for path in [pathlib.Path(RUNTIME), private]:
        info = path.lstat()
        if path.is_symlink() or path.resolve() != path or not path.is_dir() or info.st_uid != 1000 or info.st_mode & 0o777 != 0o700:
            raise ValueError('Issued R3 runtime must be canonical, UID1000 and private')
    info = source.lstat()
    if os.getuid() != 1000 or source.is_symlink() or info.st_uid != 1000 or info.st_mode & 0o777 != 0o600 or info.st_nlink != 1:
        raise ValueError('Issued metadata must be owned and private')
    scope_path = private / 'issued-scope.json'
    info = scope_path.lstat()
    if scope_path.is_symlink() or info.st_uid != 1000 or info.st_mode & 0o777 != 0o600 or info.st_nlink != 1:
        raise ValueError('Actual immutable installation scope must be owned and private')
    raw = source.read_bytes(); scope_raw = scope_path.read_bytes(); metadata = validate_issued(json.loads(raw), int(time.time() * 1000), json.loads(scope_raw))
    if any((private / name).exists() for name in ['adapter.json', 'sidecar.json', 'geometry.json', 'adapter-journal.json', 'engine-sequence.json', 'native-local-token.txt']):
        raise ValueError('An existing pairing or journal cannot be overwritten')
    configs = configurations(metadata)
    for name in ['sidecar', 'adapter', 'geometry']:
        put(private / (name + '.json'), json_bytes(configs[name + '.template.json']))
    return {'version': 1, 'gameId': GAME, 'generation': metadata['generation'], 'expiresAt': metadata['expiresAt'], 'issuedMetadataSha256': hashlib.sha256(raw).hexdigest(), 'issuedScopeSha256': hashlib.sha256(scope_raw).hexdigest(), 'startsProcesses': False, 'grantRead': False, 'credentialsCreated': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=pathlib.Path)
    parser.add_argument('--verify-bundle', action='store_true')
    parser.add_argument('--materialize-issued', action='store_true')
    args = parser.parse_args()
    if args.verify_bundle and args.materialize_issued:
        parser.error('Choose one operation')
    if args.materialize_issued:
        result = materialize(args.directory)
    elif args.verify_bundle:
        manifest = verify_bundle(args.directory)
        result = {'version': 1, 'verified': True, 'files': len(manifest['files']), 'manifestSha256': sha(args.directory / 'bundle-manifest.json'), 'startsProcesses': False}
    else:
        manifest = prepare(args.directory)
        result = {'version': 1, 'prepared': True, 'files': len(manifest['files']), 'manifestSha256': sha(args.directory / 'bundle-manifest.json'), 'startsProcesses': False, 'credentialsCreated': False}
    print(json.dumps(result))


if __name__ == '__main__':
    main()
