#!/usr/bin/env python3
"""Read-only pins/commands for the isolated post-show cold/warm native test.

This program cannot launch or stop a renderer. The separately printed command
is only for after the complete private staging rehearsal has been released.
No API, provider, audio, grant or native IPC mutation is performed here.
"""
import argparse
import hashlib
import json
import os
import pathlib

PROJECT = '/tmp/vlampie-v51-native-20261216/project'
ENGINE = '/workspace/Vlampie/apps/UE_5.9.0-preview-2'
PREFIX = '/tmp/vlampie-v51-video-B5-original-A-queue32-'
PINS = {
    'nativeBuildSha256': '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6',
    'renderAssetManifestSha256': '71b2cd54b8a38c27d9bd6574fe7186a7917d2b8d8975664c7afd98831bebefc0',
    'shadowQueuePluginSha256': '7e5fa0e603e86656dab4034a26cf4371b145c509f274712a6e56c5df28a58a5b',
    'shadowQueueManifestSha256': 'd0f10a9f534701af162978a29248c2137633383806672245b88dc23f6794b3b8',
    'engineChangelist': 60738873, 'contentFiles': 468, 'nativeSources': 29,
    'pluginSources': 3, 'privateShaders': 40,
    'originalManifestSha256': '625654d7d2f1a75fada3850399bb095a7bfd8847b094af8402e9d066d98ae2c4',
    'originalFilesSha256': '5971ccc3a7e0b7a4cd798e17d682994b5dbdbd5bfcc48a24d24a2f99ac530f00',
    'originalFiles': 490,
}
DIAGNOSTIC = '/tmp/vlampie-v51-native-20261216/tools/postshow/video-native-diagnostic.py'
DIAGNOSTIC_SHA = '1ed2fd93dbb17426901e04491c8b5bf6f31b80098611b7555d9444656444652c'
FLAGS = ['--preview', '--full-grand', '--case82', '--render-fps', '60', '--shadow-queue']
SAFETY = {'fullShowMustBeReleasedFirst': True, 'noActiveOwnRenderer': True,
          'neverStopOtherProcesses': True, 'freshRuntimeOnly': True,
          'originalAssets': True, 'shadowFlagsUnchanged': True,
          'warningSuppression': False, 'api': False, 'officialServerResult': False,
          'audio': False, 'programmeReceived': False}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    require(not path.is_symlink() and path.resolve() == path and path.is_file(), 'Canonical regular pinned file required')
    return hashlib.sha256(path.read_bytes()).hexdigest()


def pinned(path, expected):
    require(digest(path) == expected, 'Pinned file bytes differ: ' + str(path))


def validate_config(value):
    require(value.get('version') == 1 and value.get('profile') == 'vlampie-v51-postshow-native-quality' and value.get('runAsUid') == 1000, 'Wrong post-show profile')
    require(value.get('project') == PROJECT and value.get('engine') == ENGINE and value.get('diagnostic') == DIAGNOSTIC and value.get('diagnosticSha256') == DIAGNOSTIC_SHA, 'Wrong native project or command')
    require(value.get('originalProject') == '/workspace/Vlampie/DuindorpLiveV22/project' and value.get('originalManifest') == '/workspace/Vlampie/Codex-V51-20261216/originals-before.json', 'Wrong preservation scope')
    require(value.get('pins') == PINS and value.get('safety') == SAFETY, 'Post-show pins or safety scope differ')
    for profile in ['cold', 'warm']:
        run = value.get('runs', {}).get(profile, {})
        require(run.get('runtime') == PREFIX + profile + '-grand-case82-20261216', 'Only fresh isolated post-show targets are permitted')
        require(run.get('flags') == (['--cold'] if profile == 'cold' else []) + FLAGS, 'Unapproved native options')
        require(run.get('cacheSeed') == (None if profile == 'cold' else PREFIX + 'cold-grand-case82-20261216/ddc'), 'Unapproved warm cache')
    require(set(value.get('runs', {})) == {'cold', 'warm'}, 'Only the cold/warm pair is supported')
    return value


def command(config, profile):
    run = config['runs'][profile]
    argv = ['python3', config['diagnostic'], '--runtime', run['runtime'], '--native-project', config['project'], *run['flags']]
    if run['cacheSeed'] is not None:
        argv += ['--cache-seed', run['cacheSeed']]
    return argv + ['--execute-local-only']


def verify_inputs(config):
    project = pathlib.Path(config['project'])
    pinned(pathlib.Path(config['diagnostic']), config['diagnosticSha256'])
    pinned(project / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so', PINS['nativeBuildSha256'])
    receipt = json.loads((project / 'Platform-V5-Build-Receipt.json').read_text())
    require(receipt.get('compiled') is True and receipt['binary']['sha256'] == PINS['nativeBuildSha256'] and len(receipt['source']) == PINS['nativeSources'], 'Native receipt differs')
    for item in receipt['source']:
        require(item['path'].startswith('Source/') and '..' not in pathlib.PurePosixPath(item['path']).parts, 'Wrong native source path')
        pinned(project / item['path'], item['sha256'])
    pinned(project / 'Platform-V51-Render-Assets.json', PINS['renderAssetManifestSha256'])
    assets = json.loads((project / 'Platform-V51-Render-Assets.json').read_text())
    require(assets['nativeBuildSha256'] == PINS['nativeBuildSha256'] and len(assets['files']) == PINS['contentFiles'], 'Wrong render content')
    require({p.relative_to(project).as_posix() for p in (project / 'Content').rglob('*') if p.is_file()} == {item['path'] for item in assets['files']}, 'Content inventory differs')
    for item in assets['files']:
        require(item['path'].startswith('Content/') and '..' not in pathlib.PurePosixPath(item['path']).parts, 'Wrong render path')
        pinned(project / item['path'], item['sha256'])
    pinned(project / 'Plugins/VlampieV51ShadowQueue/Binaries/Linux/libUnrealEditor-VlampieV51ShadowQueue.so', PINS['shadowQueuePluginSha256'])
    plugin = json.loads((project / 'Platform-V51-ShadowQueue-Build.json').read_text())
    require(plugin.get('compiled') is True and plugin['binary']['sha256'] == PINS['shadowQueuePluginSha256'] and len(plugin['source']) == PINS['pluginSources'], 'Wrong plugin receipt')
    for item in plugin['source']:
        require(item['path'].startswith('Plugins/VlampieV51ShadowQueue/') and '..' not in pathlib.PurePosixPath(item['path']).parts, 'Wrong plugin source path')
        pinned(project / item['path'], item['sha256'])
    pinned(project / 'Platform-V51-ShadowQueue.json', PINS['shadowQueueManifestSha256'])
    shaders = json.loads((project / 'Platform-V51-ShadowQueue.json').read_text())
    require(shaders.get('queueFactor') == 32 and shaders.get('directory') == 'Shaders/VlampieV51VirtualShadowMaps32' and len(shaders['files']) == PINS['privateShaders'], 'Wrong shader scope')
    folder = project / shaders['directory']
    require({p.name for p in folder.iterdir()} == {item['path'] for item in shaders['files']}, 'Shader inventory differs')
    for item in shaders['files']:
        name = item['path']
        require(name and '/' not in name and '..' not in name, 'Wrong shader path')
        original = pathlib.Path(ENGINE) / 'Engine/Shaders/Private/VirtualShadowMaps' / name
        pinned(original, item['engineSha256'])
        pinned(folder / name, item['sha256'])
        expected = original.read_bytes()
        if name == 'VirtualShadowMapBuildPerPageDrawCommands.usf':
            old = b'#define MARKING_JOB_QUEUE_SIZE (NUM_THREADS_PER_GROUP * 2U)'
            require(expected.count(old) == 1, 'Wrong original queue definition')
            expected = expected.replace(old, b'#define MARKING_JOB_QUEUE_SIZE (NUM_THREADS_PER_GROUP * 32U)')
        require((folder / name).read_bytes() == expected, 'The shader changed more than queue capacity')
    version = json.loads((pathlib.Path(ENGINE) / 'Engine/Build/Build.version').read_text())
    require([version.get(k) for k in ['MajorVersion', 'MinorVersion', 'PatchVersion', 'Changelist']] == [5, 9, 0, PINS['engineChangelist']], 'Wrong actual engine')
    manifest_path = pathlib.Path(config['originalManifest'])
    pinned(manifest_path, PINS['originalManifestSha256'])
    original = json.loads(manifest_path.read_text())
    require(original.get('count') == PINS['originalFiles'] and original.get('sha256') == PINS['originalFilesSha256'], 'Wrong original preservation manifest')
    base = pathlib.Path(config['originalProject'])
    require({p.relative_to(base).as_posix() for p in base.rglob('*') if p.is_file()} == {item['path'] for item in original['files']}, 'Original project inventory differs')
    for item in original['files']:
        require('..' not in pathlib.PurePosixPath(item['path']).parts, 'Wrong original file path')
        pinned(base / item['path'], item['sha256'])


def active_renderers():
    result = []
    for process in pathlib.Path('/proc').iterdir():
        if process.name.isdigit():
            try:
                if process.stat().st_uid == 1000 and b'-VlampiePlatformV5' in (process / 'cmdline').read_bytes().split(b'\0'):
                    result.append(int(process.name))
            except (FileNotFoundError, PermissionError, ProcessLookupError):
                pass
    return sorted(result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', required=True)
    parser.add_argument('--profile', required=True, choices=['cold', 'warm'])
    args = parser.parse_args()
    require(os.getuid() == 1000, 'Read the owned inputs as the studio user')
    config = validate_config(json.loads(pathlib.Path(args.config).read_text()))
    verify_inputs(config)
    run = config['runs'][args.profile]
    blocked = []
    active = active_renderers()
    if active:
        blocked.append('An own renderer is active; never start during the full rehearsal')
    if pathlib.Path(run['runtime']).exists():
        blocked.append('The diagnostic runtime already exists; preserve its evidence')
    if args.profile == 'warm':
        source = pathlib.Path(config['runs']['cold']['runtime'])
        try:
            cold = json.loads((source / 'diagnostic-result.json').read_text())
            require(cold.get('status') == 'completed' and cold.get('nativeBuildSha256') == PINS['nativeBuildSha256'] and cold.get('cold') is True and cold.get('preview') is True and cold.get('shadowQueueCandidate') is True and cold.get('renderFpsCap') == 60 and (source / 'ddc').is_dir() and not (source / 'ddc').is_symlink(), 'The exact completed cold cache is required')
        except (FileNotFoundError, ValueError):
            blocked.append('Complete and preserve the exact cold run before the warm run')
    print(json.dumps({'version': 1, 'profile': args.profile, 'pinsVerified': True,
                      'originalFilesUnchanged': 490, 'canRunAfterFullShowRelease': not blocked,
                      'activeNativePids': active, 'blockedReasons': blocked,
                      'commandAsUid1000': command(config, args.profile),
                      'startsRenderer': False, 'stopsProcesses': False,
                      'api': False, 'audio': False, 'programmeReceived': False}, separators=(',', ':')))


if __name__ == '__main__':
    main()
