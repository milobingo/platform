#!/usr/bin/env python3
"""One separate static-link candidate after the preserved FFmpeg/Opus failure.

Default is read-only. Uses the exact previously signed archives and private
Opus/header installation. No system install, GPU work or WHIP publication.
"""
import argparse
import hashlib
import importlib.util
import json
import os
import pathlib
import time

BASE_SHA = '36bfbbd9005400c5714bc1c650baa4e91adfd19d992c42fd62f036f9206f37ef'
SOURCES_SHA = 'd62928550e29959b9830c89604d4d036b2edb2243c71c337fb5d9ce79ae0c1f2'
ROOT = pathlib.Path('/dev/shm/vlampie-v51-direct-whip-build-20261216')
CANDIDATE = ROOT / 'static-candidate2'


def load_base():
    path = pathlib.Path(__file__).with_name('video-direct-whip-build.py')
    if hashlib.sha256(path.read_bytes()).hexdigest() != BASE_SHA:
        raise ValueError('The preserved original builder must remain byte-identical')
    spec = importlib.util.spec_from_file_location('v51_direct_whip_base', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def configure_argv(prefix):
    return [str(ROOT / 'source/ffmpeg-8.0.4/configure'), '--prefix=' + str(prefix),
            '--disable-autodetect', '--disable-everything', '--disable-debug', '--disable-doc',
            '--disable-ffplay', '--disable-ffprobe', '--disable-x86asm', '--enable-version3',
            '--enable-openssl', '--enable-libopus', '--enable-nvenc', '--pkg-config-flags=--static',
            '--enable-encoder=h264_nvenc,libopus,pcm_s16le', '--enable-decoder=rawvideo,pcm_s16le,h264,aac,opus',
            '--enable-demuxer=rawvideo,wav,mov,matroska', '--enable-muxer=whip,mp4,matroska,null,framemd5',
            '--enable-protocol=file,pipe,http,https,tcp,tls,udp', '--enable-parser=h264,opus,aac',
            '--enable-filter=scale,format,aresample,aformat,null,anull,trim,atrim,setpts,asetpts',
            '--enable-bsf=h264_mp4toannexb', '--extra-cflags=-I' + str(prefix / 'include'),
            '--extra-ldflags=-L' + str(prefix / 'lib')]


def require_known_failure(base):
    base.require(base.digest(ROOT / 'sources.json') == SOURCES_SHA, 'The same verified signed source receipt is required')
    sources = json.loads((ROOT / 'sources.json').read_bytes())
    base.require(sources['ffmpegSigner'] == base.FINGERPRINT and sources['nvCodecHeadersCommit'] == base.NV_COMMIT,
                 'Original signer and exact headers commit are required')
    for row in sources['sources']:
        base.require(base.digest(ROOT / row['file']) == row['sha256'], 'Signed source archive changed')
    failure = (ROOT / '07-ffmpeg-configure.log').read_text()
    detail = (ROOT / 'source/ffmpeg-8.0.4/ffbuild/config.log').read_text()
    base.require('ERROR: opus not found using pkg-config' in failure and 'undefined reference to `sqrt' in detail,
                 'This candidate repairs only the observed static Opus dependency failure')
    base.require(not (ROOT / 'build.json').exists(), 'Do not replace a successful original binary')
    base.require(not CANDIDATE.exists(), 'A candidate is an exclusive single attempt')
    base.require((ROOT / 'prefix/lib/libopus.a').is_file() and (ROOT / 'prefix/lib/pkgconfig/opus.pc').is_file(),
                 'Existing private Opus installation is required')
    return sources


def compile_candidate():
    base = load_base()
    base.require(os.getuid() != 0, 'Private builds never run as root')
    os.sched_setaffinity(0, {max(os.sched_getaffinity(0))})
    os.nice(19)
    base.capacity()
    require_known_failure(base)
    prefix = ROOT / 'prefix'
    prefix_manifest = [{'file': str(p.relative_to(prefix)), 'bytes': p.stat().st_size, 'sha256': base.digest(p)}
                       for p in sorted(prefix.rglob('*')) if p.is_file()]
    CANDIDATE.mkdir(mode=0o700)
    base.save(CANDIDATE / 'intent.json', {'version': 1, 'at': int(time.time() * 1000), 'candidate': 2,
              'baseSourceSha256': BASE_SHA, 'sourcesSha256': SOURCES_SHA, 'prefixFiles': prefix_manifest,
              'originalConfigureLogSha256': base.digest(ROOT / '07-ffmpeg-configure.log'),
              'originalDetailedConfigureLogSha256': base.digest(ROOT / 'source/ffmpeg-8.0.4/ffbuild/config.log'),
              'onlyConfigurationDelta': '--pkg-config-flags=--static', 'gpuUsed': False, 'publisherStarted': False})
    phases = [base.run(configure_argv(prefix), '21-static-ffmpeg-configure', CANDIDATE, 120)]
    phases.append(base.run(['make', '-j1', 'ffmpeg'], '22-static-ffmpeg-build', CANDIDATE, 900))
    binary = CANDIDATE / 'ffmpeg'
    phases.append(base.run([str(binary), '-hide_banner', '-h', 'muxer=whip'], '23-static-whip-capability', timeout=10))
    phases.append(base.run([str(binary), '-hide_banner', '-h', 'encoder=h264_nvenc'], '24-static-nvenc-capability', timeout=10))
    base.require('WHIP' in (ROOT / '23-static-whip-capability.log').read_text() and
                 'h264_nvenc' in (ROOT / '24-static-nvenc-capability.log').read_text(), 'Actual compiled capabilities required')
    result = {'version': 1, 'profile': 'vlampie-v51-direct-whip-static-build', 'candidate': 2,
              'at': int(time.time() * 1000), 'binary': str(binary), 'binaryBytes': binary.stat().st_size,
              'binarySha256': base.digest(binary), 'sourcesSha256': SOURCES_SHA, 'baseSourceSha256': BASE_SHA,
              'candidateSourceSha256': base.digest(pathlib.Path(__file__)), 'phases': phases,
              'gpuEncodeTested': False, 'whipSessionTested': False, 'endToEnd30fpsClaimed': False,
              'existingMediaChanged': False, 'originalFailurePreserved': True, 'systemPackagesChanged': False}
    base.save(CANDIDATE / 'build.json', result)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--compile-static-candidate2', action='store_true')
    args = parser.parse_args()
    value = compile_candidate() if args.compile_static_candidate2 else {
        'version': 1, 'candidate': 2, 'readOnly': True, 'baseSourceSha256': BASE_SHA,
        'sourcesSha256': SOURCES_SHA, 'directory': str(CANDIDATE),
        'onlyConfigurationDelta': '--pkg-config-flags=--static', 'gpuUsed': False, 'publisherStarted': False}
    print(json.dumps(value, separators=(',', ':')))


if __name__ == '__main__':
    main()
