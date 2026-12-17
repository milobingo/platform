#!/usr/bin/env python3
"""Prepare a separate, uncompiled local VSM isolation candidate; never run it.

No renderer, build, audio, grant, API, project or installed B5 file is modified.
The only mutation is an explicitly requested new private source output folder.
"""
import argparse
import hashlib
import json
import math
import os
import pathlib

REPO = pathlib.Path(__file__).resolve().parents[2]
PREVIEW = 'unreal/DuindorpV22/Source/DuindorpLive/VlampiePlatformPreviewV51.inl'
PREVIEW_SHA = '764376a4ead4ff84d610bac2f1f71cca791bc7ed16248ccdd246a25132d4e943'
EXTENSION = 'unreal/DuindorpV22/offline-vsm-v51/VlampieOfflineShadowIsolationV51.inl'
OLD_B5_SHA = '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'
RUNTIMES = {
    '2u': '/tmp/vlampie-v51-video-vsm-isolation-2u-20261217',
    '32u': '/tmp/vlampie-v51-video-vsm-isolation-32u-20261217',
}
GROUPS = ('baseline', 'rect-lights', 'static-studio')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def derive_preview(raw):
    """Two exact additions only; the original compiled B5 source stays intact."""
    require(sha(raw) == PREVIEW_SHA, 'The frozen B5 preview source changed')
    anchor = b'    void ApplyShadowDiagnosticGroupV51()\n    {\n'
    stop = b'    void StopPlatformPreviewV51()\n    {\n'
    require(raw.count(anchor) == raw.count(stop) == 1, 'Expected hooks absent')
    result = raw.replace(anchor, b'    #include "VlampieOfflineShadowIsolationV51.inl"\n' + anchor +
                         b'        if(FParse::Param(FCommandLine::Get(),TEXT("VlampieV51OfflineShadowControl")))\n'
                         b'        {TickOfflineShadowIsolationV51();return;}\n')
    result = result.replace(stop, stop + b'        RestoreOfflineShadowIsolationV51();\n')
    require(inverse_preview(result) == raw, 'The candidate changed other B5 logic')
    return result


def inverse_preview(raw):
    return raw.replace(b'    #include "VlampieOfflineShadowIsolationV51.inl"\n', b'').replace(
        b'        if(FParse::Param(FCommandLine::Get(),TEXT("VlampieV51OfflineShadowControl")))\n'
        b'        {TickOfflineShadowIsolationV51();return;}\n', b'').replace(
        b'        RestoreOfflineShadowIsolationV51();\n', b'')


def validate_context(binding, *, runtime, flags, source='2d', private_broadcast=None):
    require(runtime in RUNTIMES.values(), 'Exact separate offline runtime required')
    require(binding.get('environment') == 'offline-vsm-only' and
            binding.get('offlineDiagnostic') == 'v51-shadow-isolation' and
            binding.get('noPlatformAuthority') is True and source == '2d' and
            private_broadcast is None, 'Platform/private authority is forbidden')
    require({'-VlampieV51OfflineDiagnostic', '-VlampieV51OfflineShadowControl'} <= set(flags) and
            '-VlampiePrivateBroadcastV5' not in flags and
            not any(x.startswith('-VlampieV51ShadowDiagnosticGroup=') for x in flags),
            'Explicit exclusive offline control flags required')
    return binding


def validate_control(value, *, session, build, now, previous=None):
    require(type(value) is dict and set(value) == {
        'version', 'profile', 'sequence', 'group', 'sessionId',
        'nativeBuildSha256', 'expiresAt'}, 'Exact local control keys required')
    require(type(value['version']) is int and value['version'] == 1 and
            value['profile'] == 'local-offline-vsm-isolation', 'Wrong local profile')
    require(type(value['sequence']) is int and 1 <= value['sequence'] <= 2**53-1,
            'Invalid monotone sequence')
    require(value['group'] in GROUPS and value['sessionId'] == session and
            value['nativeBuildSha256'] == build, 'Different session/build/group')
    require(type(value['expiresAt']) in (int, float) and math.isfinite(value['expiresAt']) and
            now < value['expiresAt'] <= now + 5000, 'Expired or oversized local control lease')
    if previous is not None:
        require(value['sequence'] > previous['sequence'] or value == previous,
                'Old sequence or same-sequence control substitution')
    return value


def plan():
    return {
        'version': 1, 'profile': 'local-offline-vsm-isolation-preparation',
        'sourceOnly': True, 'compiled': False, 'nativeRunsPerformed': 0,
        'originalB5Sha256': OLD_B5_SHA,
        'originalFiles': 490,
        'candidateMustUseSeparateProjectAndBinary': True,
        'requiredRelease': {'fullR4ShowEnded': True, 'recording7200Released': True,
                            'ordinaryRevocationsComplete': True, 'allOwnLiveRolesExited': True},
        'binding': {'environment': 'offline-vsm-only', 'offlineDiagnostic': 'v51-shadow-isolation',
                    'noPlatformAuthority': True, 'programmeSource': '2d', 'audio': False},
        'requiredFlags': ['-VlampieV51OfflineDiagnostic', '-VlampieV51OfflineShadowControl'],
        'forbiddenFlags': ['-VlampiePrivateBroadcastV5', '-VlampieV51ShadowDiagnosticGroup='],
        'queueRuns': [{'factor': factor, 'runtime': runtime, 'queue32PluginEnabled': factor == '32u',
                       'groups': ['baseline', 'rect-lights', 'baseline', 'static-studio', 'baseline']}
                      for factor, runtime in RUNTIMES.items()],
        'sameWarmCacheForBothRuns': True,
        'scenariosPerGroup': [
            {'name': 'empty-wide', 'seconds': 30},
            {'name': 'fixed-host-detail', 'seconds': 6},
            {'name': 'fixed-prize-and-floor-detail', 'seconds': 6},
            {'name': 'grand-opening', 'seconds': 30, 'samplePositionsMs': [5000, 15000, 28000]},
            {'name': 'grand-intro', 'seconds': 45, 'samplePositionsMs': [5000, 22000, 43000]},
            {'name': 'grand-finale', 'seconds': 20, 'samplePositionsMs': [5000, 10000, 18000]},
            {'name': 'fictitious-case82', 'seconds': 82, 'samplePositionsMs': [2000, 41000, 80000]},
        ],
        'qualityRegions': ['floor-contact-shadow', 'host-skin', 'gold-and-brass', 'volumetric-fog'],
        'control': {'file': 'ipc/vsm-shadow-control-v51.json', 'maxBytes': 2048,
                    'maxLeaseMs': 5000, 'refreshMs': 1000, 'response': 'ipc/vsm-shadow-response-v51.json',
                    'restoreOnInvalidExpiredOrChangedContext': True,
                    'restoreBeforeEveryDifferentGroup': True, 'restoreAtClose': True},
        'evidenceRequired': ['native-build-and-source-hashes', 'original490-before-after',
                             'original-B5-before-after', 'A-content-and-queue-shader-pins',
                             'original-and-current-flags-sha256', 'actual-changed-component-paths',
                             'source-and-preview-frame-timestamps', 'real-natural-Grand-end-receipts',
                             'real-Case-frame2459-receipt', 'unfiltered-warning-and-fallback-logs',
                             'per-stage-completed-frame-gap-distribution', 'paired-region-stills'],
        'warningSuppression': False, 'privateBroadcastAllowed': False,
        'platformIntegrationAllowed': False, 'officialResultReplay': False,
        'gpuOrChromiumStartedByThisTool': False,
        'executionDriverReady': True,
        'remainingBeforeExecution': ['Actual separate Unreal compile after release',
                                     'Actual offline baseline/group/revert assertions and paired visual review'],
    }


def write_new(path, raw):
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(raw)
        stream.flush()
        os.fsync(stream.fileno())


def prepare_source(destination):
    destination = pathlib.Path(destination)
    require(destination.is_absolute() and destination.resolve() == destination and
            not destination.exists(), 'New canonical source-only output required')
    require(destination.parent.is_dir() and destination.parent.stat().st_uid == os.getuid() and
            destination.parent.stat().st_mode & 0o777 == 0o700, 'Private owned parent required')
    original = (REPO / PREVIEW).read_bytes()
    extension = (REPO / EXTENSION).read_bytes()
    destination.mkdir(mode=0o700)
    outputs = {'VlampiePlatformPreviewV51.inl': derive_preview(original),
               'VlampieOfflineShadowIsolationV51.inl': extension}
    for name in ['video-offline-vsm-isolation.py','video-offline-vsm-measure.py',
                 'video-native-diagnostic.py','video-postshow-native-preflight.py',
                 'video-postshow-native-config.json']:
        outputs[name] = (REPO/'scripts/vlampie-v51'/name).read_bytes()
    for name, raw in outputs.items():
        write_new(destination / name, raw)
    value = {**plan(), 'basePreviewSourceSha256': sha(original),
             'sourceFiles': [{'path': name, 'sha256': sha(raw), 'bytes': len(raw)}
                             for name, raw in outputs.items()]}
    write_new(destination / 'source-manifest.json', (json.dumps(value, indent=2)+'\n').encode())
    fd = os.open(destination, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--prepare-source')
    args = parser.parse_args()
    print(json.dumps(prepare_source(args.prepare_source) if args.prepare_source else plan(), indent=2))


if __name__ == '__main__':
    main()
