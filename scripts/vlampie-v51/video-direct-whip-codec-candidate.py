#!/usr/bin/env python3
"""Separate candidate3 enabling only the already-installed pinned NVENC headers."""
import argparse
import hashlib
import importlib.util
import json
import os
import pathlib
import time

STATIC_SHA = 'a1594d8fc19f9eddf0fc1181283b5eda6eda5992b6c7e5d44cb0165b1a55f961'


def load_static():
    path = pathlib.Path(__file__).with_name('video-direct-whip-static-candidate.py')
    if hashlib.sha256(path.read_bytes()).hexdigest() != STATIC_SHA:
        raise ValueError('The preserved candidate2 source must remain unchanged')
    spec = importlib.util.spec_from_file_location('v51_direct_whip_static', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def configure_argv(static, prefix):
    return static.configure_argv(prefix) + ['--enable-ffnvcodec']


def compile_candidate():
    static = load_static()
    base = static.load_base()
    base.require(os.getuid() != 0, 'Private builds never run as root')
    os.sched_setaffinity(0, {max(os.sched_getaffinity(0))})
    os.nice(19)
    base.capacity()
    root = static.ROOT
    base.require(base.digest(root / 'sources.json') == static.SOURCES_SHA, 'Same signed source receipt required')
    sources = json.loads((root / 'sources.json').read_bytes())
    for row in sources['sources']:
        base.require(base.digest(root / row['file']) == row['sha256'], 'Signed source archive changed')
    failure = (root / '21-static-ffmpeg-configure.log').read_text()
    base.require('ERROR: nvenc requested, but not all dependencies are satisfied: ffnvcodec' in failure,
                 'Only the actual candidate2 disabled-autodetect dependency failure may be repaired')
    base.require(not (static.CANDIDATE / 'build.json').exists(), 'Do not replace a successful candidate2')
    prefix = root / 'prefix'
    base.require((prefix / 'include/ffnvcodec/nvEncodeAPI.h').is_file() and
                 (prefix / 'lib/pkgconfig/ffnvcodec.pc').is_file(), 'Pinned private codec headers required')
    candidate = root / 'codec-candidate3'
    candidate.mkdir(mode=0o700)
    base.save(candidate / 'intent.json', {'version': 1, 'candidate': 3, 'at': int(time.time() * 1000),
              'baseSourceSha256': static.BASE_SHA, 'staticSourceSha256': STATIC_SHA,
              'candidateSourceSha256': base.digest(pathlib.Path(__file__)), 'sourcesSha256': static.SOURCES_SHA,
              'candidate2ConfigureLogSha256': base.digest(root / '21-static-ffmpeg-configure.log'),
              'onlyConfigurationDeltaFromCandidate2': '--enable-ffnvcodec',
              'prefixFiles': [{'file': str(p.relative_to(prefix)), 'bytes': p.stat().st_size, 'sha256': base.digest(p)}
                              for p in sorted(prefix.rglob('*')) if p.is_file()],
              'gpuUsed': False, 'publisherStarted': False})
    phases = [base.run(configure_argv(static, prefix), '31-codec-ffmpeg-configure', candidate, 120)]
    phases.append(base.run(['make', '-j1', 'ffmpeg'], '32-codec-ffmpeg-build', candidate, 900))
    binary = candidate / 'ffmpeg'
    phases.append(base.run([str(binary), '-hide_banner', '-h', 'muxer=whip'], '33-codec-whip-capability', timeout=10))
    phases.append(base.run([str(binary), '-hide_banner', '-h', 'encoder=h264_nvenc'], '34-codec-nvenc-capability', timeout=10))
    base.require('WHIP' in (root / '33-codec-whip-capability.log').read_text() and
                 'h264_nvenc' in (root / '34-codec-nvenc-capability.log').read_text(), 'Actual compiled capabilities required')
    result = {'version': 1, 'profile': 'vlampie-v51-direct-whip-codec-build', 'candidate': 3,
              'at': int(time.time() * 1000), 'binary': str(binary), 'binaryBytes': binary.stat().st_size,
              'binarySha256': base.digest(binary), 'sourcesSha256': static.SOURCES_SHA,
              'baseSourceSha256': static.BASE_SHA, 'staticSourceSha256': STATIC_SHA,
              'candidateSourceSha256': base.digest(pathlib.Path(__file__)), 'phases': phases,
              'gpuEncodeTested': False, 'whipSessionTested': False, 'endToEnd30fpsClaimed': False,
              'existingMediaChanged': False, 'originalFailuresPreserved': True, 'systemPackagesChanged': False}
    base.save(candidate / 'build.json', result)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--compile-codec-candidate3', action='store_true')
    args = parser.parse_args()
    value = compile_candidate() if args.compile_codec_candidate3 else {
        'version': 1, 'candidate': 3, 'readOnly': True, 'staticSourceSha256': STATIC_SHA,
        'onlyConfigurationDeltaFromCandidate2': '--enable-ffnvcodec', 'gpuUsed': False, 'publisherStarted': False}
    print(json.dumps(value, separators=(',', ':')))


if __name__ == '__main__':
    main()
