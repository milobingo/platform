#!/usr/bin/env python3
"""Isolated FFmpeg WHIP/NVENC toolchain, never an actual programme publisher.

Default prints the plan. Sources and a single-core build live in a new DEV
tmpfs directory. This tool has no game IDs, provider keys or WHIP destinations.
It never changes system packages, existing FFmpeg, Unreal or media processes.
"""
import argparse
import hashlib
import json
import os
import pathlib
import resource
import shutil
import signal
import stat
import subprocess
import tarfile
import time

ROOT = pathlib.Path('/dev/shm/vlampie-v51-direct-whip-build-20261216')
FINGERPRINT = 'FCF986EA15E6E293A5644F10B4322F04D67658D8'
NV_COMMIT = 'e844e5b26f46bb77479f063029595293aa8f812d'
OPUS_SHA = '65c1d2f78b9f2fb20082c38cbe47c951ad5839345876e46941612ee87f9a7ce1'
MAX_BYTES = 768 * 1024 * 1024
SOURCES = {
    'ffmpeg-8.0.4.tar.xz': 'https://ffmpeg.org/releases/ffmpeg-8.0.4.tar.xz',
    'ffmpeg-8.0.4.tar.xz.asc': 'https://ffmpeg.org/releases/ffmpeg-8.0.4.tar.xz.asc',
    'ffmpeg-devel.asc': 'https://ffmpeg.org/ffmpeg-devel.asc',
    'opus-1.5.2.tar.gz': 'https://downloads.xiph.org/releases/opus/opus-1.5.2.tar.gz',
    'nv-codec-headers.tar.gz': 'https://codeload.github.com/FFmpeg/nv-codec-headers/tar.gz/' + NV_COMMIT,
}


def require(value, message):
    if not value:
        raise ValueError(message)


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for data in iter(lambda: f.read(1048576), b''):
            h.update(data)
    return h.hexdigest()


def save(path, value):
    data = json.dumps(value, separators=(',', ':')).encode()
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'wb') as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    return hashlib.sha256(data).hexdigest()


def capacity():
    available = int(next(line.split()[1] for line in open('/proc/meminfo') if line.startswith('MemAvailable:'))) * 1024
    require(available >= 4 * 1024**3, 'Keep at least four GiB available for the actual rehearsal')
    fs = os.statvfs('/dev/shm')
    require(fs.f_bavail * fs.f_frsize >= MAX_BYTES, 'The separate tmpfs build budget is unavailable')
    if ROOT.exists():
        require(ROOT.is_dir() and not ROOT.is_symlink() and ROOT.stat().st_uid == os.getuid() and ROOT.stat().st_mode & 0o777 == 0o700, 'Exact owned build directory required')
        require(private_bytes() <= MAX_BYTES, 'Stop at the fixed private build byte budget')


def environment():
    # No provider/application environment is passed to downloaded build tools.
    env = {k: os.environ[k] for k in ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'all_proxy', 'no_proxy'] if k in os.environ}
    return {**env, 'PATH': '/usr/bin:/bin', 'LANG': 'C', 'LC_ALL': 'C', 'TMPDIR': str(ROOT / 'tmp'), 'PKG_CONFIG_PATH': str(ROOT / 'prefix/lib/pkgconfig')}


def child_limits():
    os.sched_setaffinity(0, {max(os.sched_getaffinity(0))})
    os.nice(19)
    resource.setrlimit(resource.RLIMIT_AS, (MAX_BYTES, MAX_BYTES))
    resource.setrlimit(resource.RLIMIT_FSIZE, (64 * 1024 * 1024, 64 * 1024 * 1024))


def private_bytes():
    total = 0
    for path in ROOT.rglob('*'):
        try:
            value = path.stat()
        except FileNotFoundError:
            continue  # Compiler temporary file was atomically replaced/removed.
        if stat.S_ISREG(value.st_mode):
            total += value.st_size
    return total


def run(argv, name, cwd=ROOT, timeout=600, byte_budget=MAX_BYTES, output_file=None):
    capacity()
    log = output_file if output_file is not None else ROOT / (name + '.log')
    fd = os.open(log, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    started = time.monotonic()
    peak_bytes = 0
    with os.fdopen(fd, 'wb') as out:
        child = subprocess.Popen(argv, cwd=cwd, env=environment(), stdout=out, stderr=subprocess.STDOUT, preexec_fn=child_limits, start_new_session=True)
        try:
            while child.poll() is None:
                peak_bytes = max(peak_bytes, private_bytes())
                if peak_bytes > byte_budget or time.monotonic() - started > timeout:
                    raise ValueError('Owned build byte/time budget exceeded; normal SIGTERM only')
                time.sleep(1)
        finally:
            if child.poll() is None:
                # Only this newly created build process group; never media/Unreal.
                require(os.getpgid(child.pid) == child.pid, 'Owned build group changed; do not signal')
                try:
                    os.killpg(child.pid, signal.SIGTERM)
                except ProcessLookupError:
                    pass
                try:
                    child.wait(timeout=5)
                except subprocess.TimeoutExpired as error:
                    raise ValueError('Owned build did not exit after SIGTERM; no escalation') from error
    require(child.returncode == 0, 'Build phase failed; preserve and inspect ' + str(log))
    return {'argv': argv, 'seconds': time.monotonic() - started, 'peakPrivateBytes': max(peak_bytes, private_bytes()), 'log': str(log), 'logSha256': digest(log)}


def extract_source(archive, destination):
    with tarfile.open(archive) as source:
        members = source.getmembers()
        require(len(members) <= 30000 and sum(m.size for m in members) <= 300 * 1024 * 1024, 'Bounded source archive required')
        source.extractall(destination, filter='data')


def prepare():
    capacity()
    require(all(shutil.which(x) for x in ['curl', 'gpg', 'gpgv', 'gcc', 'make', 'pkg-config']), 'Existing local build tools are required; do not install globally')
    ROOT.mkdir(mode=0o700)
    for name in ['tmp', 'prefix', 'gnupg', 'source']:
        (ROOT / name).mkdir(mode=0o700)
    files = []
    for index, (name, url) in enumerate(SOURCES.items()):
        target = ROOT / name
        run(['curl', '--disable', '--fail', '--location', '--silent', '--show-error', '--proto', '=https', '--proto-redir', '=https', '--max-time', '60', '--limit-rate', '512k', url], 'download-' + str(index), timeout=65, output_file=target)
        require(target.stat().st_size <= 32 * 1024 * 1024, 'Source archive exceeded its bound')
        files.append({'file': name, 'url': url, 'bytes': target.stat().st_size, 'sha256': digest(target)})
    require(digest(ROOT / 'opus-1.5.2.tar.gz') == OPUS_SHA, 'Official Opus digest differs')
    run(['gpg', '--no-options', '--batch', '--homedir', str(ROOT / 'gnupg'), '--dearmor', '--output', str(ROOT / 'ffmpeg-release.gpg'), str(ROOT / 'ffmpeg-devel.asc')], '01-release-key', timeout=10)
    run(['gpgv', '--status-fd', '1', '--keyring', str(ROOT / 'ffmpeg-release.gpg'), str(ROOT / 'ffmpeg-8.0.4.tar.xz.asc'), str(ROOT / 'ffmpeg-8.0.4.tar.xz')], '02-release-signature', timeout=10)
    require(('VALIDSIG ' + FINGERPRINT + ' ') in (ROOT / '02-release-signature.log').read_text(), 'The documented FFmpeg release signer differs')
    for archive in ['ffmpeg-8.0.4.tar.xz', 'opus-1.5.2.tar.gz', 'nv-codec-headers.tar.gz']:
        extract_source(ROOT / archive, ROOT / 'source')
    value = {'version': 1, 'profile': 'vlampie-v51-direct-whip-sources', 'at': int(time.time() * 1000), 'root': str(ROOT), 'sources': files, 'ffmpegSigner': FINGERPRINT, 'nvCodecHeadersCommit': NV_COMMIT, 'singleCoreNice19': True, 'buildByteBudget': MAX_BYTES, 'gpuUsed': False, 'publisherStarted': False, 'systemPackagesChanged': False}
    save(ROOT / 'sources.json', value)
    return value


def compile_toolchain():
    capacity()
    sources = json.loads((ROOT / 'sources.json').read_bytes())
    require(sources['root'] == str(ROOT) and sources['ffmpegSigner'] == FINGERPRINT and sources['nvCodecHeadersCommit'] == NV_COMMIT, 'Verified fixed sources required')
    for row in sources['sources']:
        require(digest(ROOT / row['file']) == row['sha256'], 'Prepared sources changed')
    save(ROOT / 'compile-intent.json', {'version': 1, 'at': int(time.time() * 1000), 'attempt': 1, 'singleCoreNice19': True, 'gpuUsed': False, 'publisherStarted': False})
    prefix = ROOT / 'prefix'
    opus = ROOT / 'source/opus-1.5.2'
    ffmpeg = ROOT / 'source/ffmpeg-8.0.4'
    headers = ROOT / ('source/nv-codec-headers-' + NV_COMMIT)
    phases = []
    phases.append(run(['./configure', '--prefix=' + str(prefix), '--disable-shared', '--enable-static', '--with-pic', '--disable-doc', '--disable-extra-programs'], '03-opus-configure', opus, 60))
    phases.append(run(['make', '-j1'], '04-opus-build', opus, 600))
    phases.append(run(['make', '-j1', 'install'], '05-opus-private-install', opus, 60))
    phases.append(run(['make', 'PREFIX=' + str(prefix), 'install'], '06-private-headers-install', headers, 30))
    argv = ['./configure', '--prefix=' + str(prefix), '--disable-autodetect', '--disable-everything', '--disable-debug', '--disable-doc', '--disable-ffplay', '--disable-ffprobe', '--disable-x86asm', '--enable-version3', '--enable-openssl', '--enable-libopus', '--enable-nvenc', '--enable-encoder=h264_nvenc,libopus,pcm_s16le', '--enable-decoder=rawvideo,pcm_s16le,h264,aac,opus', '--enable-demuxer=rawvideo,wav,mov,matroska', '--enable-muxer=whip,mp4,matroska,null,framemd5', '--enable-protocol=file,pipe,http,https,tcp,tls,udp', '--enable-parser=h264,opus,aac', '--enable-filter=scale,format,aresample,aformat,null,anull,trim,atrim,setpts,asetpts', '--enable-bsf=h264_mp4toannexb', '--extra-cflags=-I' + str(prefix / 'include'), '--extra-ldflags=-L' + str(prefix / 'lib')]
    phases.append(run(argv, '07-ffmpeg-configure', ffmpeg, 120))
    phases.append(run(['make', '-j1', 'ffmpeg'], '08-ffmpeg-build', ffmpeg, 900))
    binary = ffmpeg / 'ffmpeg'
    phases.append(run([str(binary), '-hide_banner', '-h', 'muxer=whip'], '09-whip-capability', timeout=10))
    phases.append(run([str(binary), '-hide_banner', '-h', 'encoder=h264_nvenc'], '10-nvenc-capability', timeout=10))
    require('WHIP' in (ROOT / '09-whip-capability.log').read_text() and 'h264_nvenc' in (ROOT / '10-nvenc-capability.log').read_text(), 'Both actual compiled capabilities are required')
    value = {'version': 1, 'profile': 'vlampie-v51-direct-whip-build', 'at': int(time.time() * 1000), 'binary': str(binary), 'binaryBytes': binary.stat().st_size, 'binarySha256': digest(binary), 'sourcesSha256': digest(ROOT / 'sources.json'), 'phases': phases, 'gpuEncodeTested': False, 'whipSessionTested': False, 'endToEnd30fpsClaimed': False, 'existingMediaChanged': False}
    save(ROOT / 'build.json', value)
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group()
    action.add_argument('--prepare-sources', action='store_true')
    action.add_argument('--compile', action='store_true')
    args = parser.parse_args()
    if args.prepare_sources or args.compile:
        require(os.getuid() != 0, 'Private source builds never run as root')
        os.sched_setaffinity(0, {max(os.sched_getaffinity(0))})
        os.nice(19)
    if args.prepare_sources:
        value = prepare()
    elif args.compile:
        value = compile_toolchain()
    else:
        value = {'root': str(ROOT), 'sources': SOURCES, 'sourceOnlyByDefault': True, 'gpuUsed': False, 'publisherStarted': False, 'systemPackagesChanged': False, 'singleCoreNice19': True, 'maximumPrivateBytes': MAX_BYTES}
    print(json.dumps(value, separators=(',', ':')))


if __name__ == '__main__':
    main()
