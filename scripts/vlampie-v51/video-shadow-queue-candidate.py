#!/usr/bin/env python3
"""Copy the pinned UE VSM directory and change only its local job queue size.

No installed Engine file, material, mesh, light, warning or overflow flag is
modified. The source plugin enables this private mapping only with its flag.
"""
import argparse
import hashlib
import json
import os
import pathlib
import time

ENGINE = pathlib.Path('/workspace/Vlampie/apps/UE_5.9.0-preview-2')
ALLOWED_PROJECTS = [pathlib.Path('/tmp/vlampie-v51-native-20261216/project'), pathlib.Path('/tmp/vlampie-v51-shadow-queue-candidate-20261216/project')]
SHADER = 'VirtualShadowMapBuildPerPageDrawCommands.usf'
ENGINE_SHADER_SHA256 = 'c32c74a2786f2632edf80387792f66631265415bdc6af44b407092cac4ffe432'
ORIGINAL = b'#define MARKING_JOB_QUEUE_SIZE (NUM_THREADS_PER_GROUP * 2U)'


def transform(raw, factor):
    if factor not in [32, 48] or hashlib.sha256(raw).hexdigest() != ENGINE_SHADER_SHA256 or raw.count(ORIGINAL) != 1:
        raise ValueError('Only the exact pinned UE shader and bounded queue candidate are supported')
    result = raw.replace(ORIGINAL, b'#define MARKING_JOB_QUEUE_SIZE (NUM_THREADS_PER_GROUP * ' + str(factor).encode() + b'U)')
    if result.replace(b'* ' + str(factor).encode() + b'U)', b'* 2U)', 1) != raw:
        raise ValueError('The candidate changed more than the queue capacity')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--project', required=True)
    parser.add_argument('--factor', type=int, choices=[32, 48], default=32)
    parser.add_argument('--execute-local-only', action='store_true')
    args = parser.parse_args()
    project = pathlib.Path(args.project)
    if os.getuid() != 1000 or project not in ALLOWED_PROJECTS or project.resolve() != project:
        raise ValueError('Only the separate owned V5.1 project copy is supported')
    version = json.loads((ENGINE / 'Engine/Build/Build.version').read_text())
    if [version.get(k) for k in ['MajorVersion', 'MinorVersion', 'PatchVersion', 'Changelist']] != [5, 9, 0, 60738873]:
        raise ValueError('The actual Unreal build differs')
    load_balancer = ENGINE / 'Engine/Source/Runtime/Renderer/Private/InstanceCulling/InstanceCullingLoadBalancer.h'
    if 'static constexpr uint32 ThreadGroupSize = 64U;' not in load_balancer.read_text():
        raise ValueError('The actual shader thread group size differs')
    source = ENGINE / 'Engine/Shaders/Private/VirtualShadowMaps'
    inputs = sorted(source.iterdir())
    if len(inputs) != 40 or any(p.is_symlink() or not p.is_file() for p in inputs):
        raise ValueError('The pinned complete VSM shader directory differs')
    modified = transform((source / SHADER).read_bytes(), args.factor)
    if not args.execute_local_only:
        print(json.dumps({'preflightPassed': True, 'written': False, 'queueFactor': args.factor}))
        return
    os.umask(0o077)
    folder = 'Shaders/VlampieV51VirtualShadowMaps' + str(args.factor)
    destination = project / folder
    destination.mkdir(parents=True, mode=0o700, exist_ok=False)
    files = []
    for path in inputs:
        raw = path.read_bytes()
        output = modified if path.name == SHADER else raw
        target = destination / path.name
        target.write_bytes(output)
        target.chmod(0o600)
        files.append({'path': path.name, 'bytes': len(output), 'sha256': hashlib.sha256(output).hexdigest(), 'engineSha256': hashlib.sha256(raw).hexdigest()})
    manifest = {'version': 1, 'at': int(time.time() * 1000), 'engineChangelist': 60738873, 'directory': folder,
                'queueFactor': args.factor, 'threadGroupSize': 64, 'stockJobsPerGroup': 128,
                'candidateJobsPerGroup': 64 * args.factor, 'queueSharedBytes': 8 * 64 * args.factor,
                'changedFiles': [SHADER], 'onlyChangedDefinition': 'MARKING_JOB_QUEUE_SIZE',
                'installedEngineModified': False, 'warningCodeChanged': False, 'overflowCodeChanged': False,
                'materialsChanged': False, 'shadowCastingChanged': False, 'files': files}
    out = project / 'Platform-V51-ShadowQueue.json'
    with out.open('x') as stream:
        json.dump(manifest, stream, separators=(',', ':'))
    out.chmod(0o600)
    print(json.dumps({'manifest': str(out), 'sha256': hashlib.sha256(out.read_bytes()).hexdigest(), 'queueSharedBytes': manifest['queueSharedBytes'], 'renderQualified': False}))


if __name__ == '__main__':
    main()
