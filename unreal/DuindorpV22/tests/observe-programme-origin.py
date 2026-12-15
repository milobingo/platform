#!/usr/bin/env python3
"""Read-only completed native/JPEG observations for the protected R3 fixture.

No images are encoded, no IPC/API is written, and no programme receipt is
invented. Analyse the same source-UTC window as the external AV measurement,
after applying its separately measured clock offset.
"""
import argparse
import errno
import hashlib
import json
import os
import pathlib
import re
import stat
import time

from private_native_targets import BUILD, ORIGIN, native_target

R3_GAME = '02704d1c-297c-473c-8765-0315e8a56f3d'
UUID = re.compile(r'^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
SHA = re.compile(r'^[a-f0-9]{64}$')
PHASES = {'preparation', 'moving', 'paused', 'end-still', 'unclassified'}


class StaleFrame(ValueError):
    pass


def require(ok, message):
    if not ok:
        raise ValueError(message)


def validate_metadata(frame, config, now, jpeg=False, capture_id=None, epoch=None):
    require(config.get('gameId') == R3_GAME and config.get('origin') == ORIGIN and
            config.get('nativeBuildSha256') == BUILD and UUID.fullmatch(config.get('engineId', '')) is not None and
            type(config.get('generation')) is int and config['generation'] >= 1 and
            type(config.get('expiresAt')) is int, 'Not the real protected R3 binding')
    for key in ('version', 'generation', 'width', 'height', 'fps', 'slot', 'sequence', 'capturedAt', 'writtenAt', 'expiresAt', 'droppedFrames'):
        require(type(frame.get(key)) is int and frame[key] >= 0, 'Metadata integer field differs')
    require(frame['version'] == 1 and frame.get('gameId') == config['gameId'] and
            frame.get('engineId') == config['engineId'] and frame['generation'] == config['generation'] and
            frame.get('environment') == ORIGIN and frame.get('nativeBuildSha256') == BUILD,
            'Native/JPEG binding differs')
    require(frame.get('audio') is False and frame['width'] == 1280 and frame['height'] == 720 and frame['fps'] == 30 and
            frame.get('pixelFormat') in ('BGRA8', 'RGBA8') and frame['sequence'] > 0 and frame['slot'] == frame['sequence'] % 3,
            'Native/JPEG profile differs; configured fps is not a measurement')
    require(UUID.fullmatch(frame.get('captureId', '')) is not None and UUID.fullmatch(frame.get('epoch', '')) is not None and
            (capture_id is None or capture_id == frame['captureId']) and (epoch is None or epoch == frame['epoch']),
            'Capture process or epoch changed')
    version = frame.get('appliedVersion', {})
    require(set(version) == {'game', 'studio'} and all(type(v) is int and v >= 1 for v in version.values()), 'Invalid applied version')
    suffix = '.bgra' if frame['pixelFormat'] == 'BGRA8' else '.rgba'
    raw_name = 'frame-' + str(frame['slot']) + suffix
    require(frame.get('rawFile' if jpeg else 'file') == raw_name, 'Raw source slot differs')
    require(frame['capturedAt'] <= now and frame['capturedAt'] <= frame['writtenAt'] <= now + 50 and
            frame['expiresAt'] <= min(now + 10050, config['expiresAt']), 'Clock order or maximum bound lifetime differs')
    if jpeg:
        require(frame.get('file') == 'frame-' + str(frame['slot']) + '.jpg' and frame.get('encoding') == 'jpeg' and
                frame.get('mediaType') == 'image/jpeg' and type(frame.get('jpegQuality')) is int and
                frame['jpegQuality'] in (65, 75, 85) and type(frame.get('bytes')) is int and 4 <= frame['bytes'] <= 1024 * 1024 and
                type(frame.get('encodedAt')) is int and frame['capturedAt'] <= frame['encodedAt'] <= now + 50 and
                frame['encodedAt'] - frame['capturedAt'] <= 250 and SHA.fullmatch(frame.get('rawMetadataSha256', '')) is not None and
                type(frame.get('transportSequence')) is int and frame['transportSequence'] > 0 and
                type(frame.get('compressorDroppedFrames')) is int and frame['compressorDroppedFrames'] >= 0,
                'JPEG source provenance or encoding differs')
    if now - frame['capturedAt'] > 500 or now >= frame['expiresAt'] or now >= config['expiresAt']:
        raise StaleFrame('Do not count stale or expired completed metadata')
    return frame


def classify_state(projection, receipt, frame):
    snapshot = projection.get('snapshot', {})
    versions = (snapshot.get('version'), receipt.get('appliedVersion'), frame.get('appliedVersion'))
    if not (all(isinstance(version, dict) and set(version) == {'game', 'studio'} and
                all(type(value) is int and value >= 1 for value in version.values()) for version in versions) and
            UUID.fullmatch(projection.get('sessionId', '')) is not None and
            type(projection.get('sequence')) is int and projection['sequence'] >= 1 and
            type(receipt.get('sequence')) is int and receipt['sequence'] >= 1 and
            all(type(value.get('generation')) is int and value['generation'] >= 1 for value in (projection, receipt, frame)) and
            projection.get('sessionId') == receipt.get('sessionId') and projection.get('sequence') == receipt.get('sequence') and
            receipt.get('status') == 'applied' and receipt.get('captureId') == frame.get('captureId') and
            snapshot.get('epoch') == frame.get('epoch') and snapshot.get('version') == receipt.get('appliedVersion') == frame.get('appliedVersion') and
            all(receipt.get(k) == frame.get(k) == projection.get(k) for k in ('gameId', 'engineId', 'generation'))):
        return 'unclassified'
    if snapshot.get('hold') in ('pause', 'call', 'bingo-window', 'cancelled', 'ended'):
        return 'paused'
    result = receipt.get('resultState', {})
    if result.get('loaded') is True and result.get('released') is True and result.get('visible') is True:
        if type(result.get('frame')) is not int or type(result.get('frameCount')) is not int or result['frameCount'] < 1:
            return 'unclassified'
        if result['frame'] == result['frameCount'] - 1:
            return 'end-still'
        if 0 <= result['frame'] < result['frameCount'] - 1:
            return 'moving'
    return 'preparation'


def stream_summary(rows, start, end):
    unique = []
    prior = None
    for event in rows:
        frame = event['metadata']
        if prior is not None:
            old = prior['metadata']
            require(all(frame.get(key) == old.get(key) for key in ('captureId', 'epoch', 'gameId', 'engineId', 'generation', 'environment', 'nativeBuildSha256')) and
                    frame['sequence'] >= old['sequence'] and frame['capturedAt'] >= old['capturedAt'] and
                    frame['droppedFrames'] >= old['droppedFrames'], 'Stream restarted or went backwards')
            if event.get('kind') == 'jpeg':
                require(frame.get('compressorDroppedFrames', 0) >= old.get('compressorDroppedFrames', 0), 'JPEG compressor counter went backwards')
            if frame['sequence'] == old['sequence']:
                require(frame == old and event['metadataSha256'] == prior['metadataSha256'], 'Metadata alias at one source sequence')
                continue
            require(frame['capturedAt'] > old['capturedAt'], 'Distinct completed frames share a clock')
        unique.append(event)
        prior = event
    require(len(unique) >= 2, 'Fewer than two actual completed observations')
    first, last = unique[0]['metadata'], unique[-1]['metadata']
    span = (last['capturedAt'] - first['capturedAt']) / 1000
    segments = []
    for event in unique:
        if not segments or segments[-1]['phase'] != event['phase']:
            segments.append({'phase': event['phase'], 'firstCapturedAt': event['metadata']['capturedAt'],
                             'lastCapturedAt': event['metadata']['capturedAt'], 'uniqueCompletedObserved': 1})
        else:
            segments[-1]['lastCapturedAt'] = event['metadata']['capturedAt']
            segments[-1]['uniqueCompletedObserved'] += 1
    for segment in segments:
        seconds = (segment['lastCapturedAt'] - segment['firstCapturedAt']) / 1000
        segment['observedCompletedFpsLowerBound'] = (segment['uniqueCompletedObserved'] - 1) / seconds if seconds > 0 else None
    return {'uniqueCompletedObserved': len(unique), 'sourceSpanSeconds': span,
            'observedCompletedFpsLowerBound': (len(unique) - 1) / span,
            'exactWindowObservedFps': len(unique) / ((end - start) / 1000),
            'enqueuedSequenceFpsDiagnosticOnly': (last['sequence'] - first['sequence']) / span,
            'firstCapturedAt': first['capturedAt'], 'lastCapturedAt': last['capturedAt'],
            'startGapMs': first['capturedAt'] - start, 'endGapMs': end - last['capturedAt'],
            'windowCoveredWithin500ms': first['capturedAt'] - start <= 500 and end - last['capturedAt'] <= 500,
            'captureId': first['captureId'], 'epoch': first['epoch'], 'phaseSegments': segments}


def summarize_window(events, start, end):
    require(type(start) is int and type(end) is int and 60000 <= end - start <= 300000, 'Select an actual60..300second UTC window')
    streams = {kind: [event for event in events if event.get('kind') == kind and
               start <= event['metadata']['capturedAt'] <= end] for kind in ('native', 'jpeg')}
    for rows in streams.values():
        for event in rows:
            require(event.get('phase') in PHASES and SHA.fullmatch(event.get('metadataSha256', '')) is not None, 'Unverifiable observation row')
    native = stream_summary(streams['native'], start, end)
    jpeg = stream_summary(streams['jpeg'], start, end)
    require(native['captureId'] == jpeg['captureId'] and native['epoch'] == jpeg['epoch'], 'Mixed native/JPEG process or epoch')
    binding = ('gameId', 'engineId', 'generation', 'environment', 'nativeBuildSha256', 'width', 'height', 'fps', 'pixelFormat', 'audio')
    require(all(streams['native'][0]['metadata'].get(key) == streams['jpeg'][0]['metadata'].get(key) for key in binding), 'Mixed native/JPEG show binding')
    raw_hashes = {}
    for event in events:
        if event.get('kind') != 'native':
            continue
        frame = event['metadata']
        key = (frame['captureId'], frame['sequence'])
        require(key not in raw_hashes or raw_hashes[key] == event['metadataSha256'], 'Conflicting observed raw source hash')
        raw_hashes[key] = event['metadataSha256']
    joined = missing = 0
    seen = set()
    for event in streams['jpeg']:
        frame = event['metadata']
        key = (frame['captureId'], frame['sequence'])
        if key in seen:
            continue
        seen.add(key)
        reference = raw_hashes.get(key)
        if reference is None:
            missing += 1
        else:
            require(reference == frame['rawMetadataSha256'], 'JPEG source hash differs from the actually observed native metadata')
            joined += 1
    return {'version': 1, 'sourceUtcWindowStart': start, 'sourceUtcWindowEnd': end, 'windowSeconds': (end - start) / 1000,
            'native': native, 'jpeg': jpeg, 'jpegObservedRawHashJoins': joined, 'jpegRawMetadataNotObserved': missing,
            'externalClockOffsetMustBeMeasuredSeparately': True, 'programmeReceived': False, 'network': False, 'ipcWrites': False}


def directory(path):
    info = path.lstat()
    require(stat.S_ISDIR(info.st_mode) and not path.is_symlink() and info.st_uid == os.getuid() and
            info.st_mode & 0o777 == 0o700 and path.resolve() == path, 'Private owned canonical directory required')


def read_owned(path):
    directory(path.parent)
    def secure(info):
        require(stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid() and
                info.st_mode & 0o777 == 0o600 and info.st_nlink <= 1 and 0 < info.st_size <= 65536,
                'Unsafe private metadata file')
        if info.st_nlink == 0:
            raise OSError('Atomic metadata inode was unlinked during observation')
    before_path = path.lstat()
    secure(before_path)
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except OSError as error:
        if error.errno == errno.ELOOP:
            raise ValueError('Unsafe private metadata symlink') from error
        raise
    try:
        before = os.fstat(fd)
        secure(before)
        if (before.st_dev, before.st_ino) != (before_path.st_dev, before_path.st_ino):
            raise OSError('Atomic metadata was replaced before opening')
        raw = os.read(fd, 65537)
        after = os.fstat(fd)
        secure(after)
        after_path = path.lstat()
        secure(after_path)
        if ((before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns) !=
                (after.st_dev, after.st_ino, after.st_size, after.st_mtime_ns) or
                (before.st_dev, before.st_ino) != (after_path.st_dev, after_path.st_ino) or len(raw) != before.st_size):
            raise OSError('Atomic metadata changed during observation')
        return json.loads(raw), hashlib.sha256(raw).hexdigest()
    finally:
        os.close(fd)


def collect(runtime, seconds):
    target = native_target(runtime)
    require(os.getuid() == 1000 and target['gameId'] == R3_GAME and 60 <= seconds <= 300, 'Only the actual protected R3 observation is supported')
    for path in (runtime, runtime / 'private', runtime / 'capture', runtime / 'capture-jpeg', runtime / 'ipc'):
        directory(path)
    config, _ = read_owned(runtime / 'private/session-metadata.json')
    require(config.get('gameId') == R3_GAME and config.get('origin') == ORIGIN and config.get('nativeBuildSha256') == BUILD,
            'Wrong real R3 session metadata')
    output = runtime / 'programme-origin-observer'
    output.mkdir(mode=0o700, exist_ok=True)
    directory(output)
    path = output / ('events-' + str(time.time_ns()) + '.jsonl')
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    expires = min(int(time.time() * 1000) + seconds * 1000, config['expiresAt'])
    seen = {'native': 0, 'jpeg': 0}
    capture_id = epoch = None
    counts = {'native': 0, 'jpeg': 0, 'stale': 0, 'atomicReadRaces': 0}
    digest = hashlib.sha256()
    with os.fdopen(fd, 'w', buffering=1) as stream:
        while int(time.time() * 1000) < expires and stream.tell() < 32 * 1024 * 1024:
            try:
                projection, _ = read_owned(runtime / 'ipc/platform-v5.json')
                receipt, _ = read_owned(runtime / 'ipc/response-v5.json')
                for kind, directory_name in (('native', 'capture'), ('jpeg', 'capture-jpeg')):
                    frame, metadata_hash = read_owned(runtime / directory_name / 'frame.json')
                    now = int(time.time() * 1000)
                    validate_metadata(frame, config, now, kind == 'jpeg', capture_id, epoch)
                    if capture_id is None:
                        capture_id, epoch = frame['captureId'], frame['epoch']
                    require(frame['sequence'] >= seen[kind], 'Completed source sequence went backwards')
                    if frame['sequence'] == seen[kind]:
                        continue
                    seen[kind] = frame['sequence']
                    event = {'kind': kind, 'observedAt': now, 'metadata': frame, 'metadataSha256': metadata_hash,
                             'phase': classify_state(projection, receipt, frame)}
                    row = json.dumps(event, separators=(',', ':')) + '\n'
                    stream.write(row)
                    digest.update(row.encode())
                    counts[kind] += 1
            except StaleFrame:
                counts['stale'] += 1
            except (OSError, json.JSONDecodeError):
                counts['atomicReadRaces'] += 1
            time.sleep(.005)
    return {'completed': True, 'path': str(path), 'sha256': digest.hexdigest(), 'counts': counts,
            'captureId': capture_id, 'epoch': epoch, 'network': False, 'ipcWrites': False, 'programmeReceived': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime')
    parser.add_argument('--seconds', type=int, default=240)
    parser.add_argument('--analyse-events')
    parser.add_argument('--window-start-ms', type=int)
    parser.add_argument('--window-end-ms', type=int)
    args = parser.parse_args()
    if args.analyse_events:
        path = pathlib.Path(args.analyse_events)
        require(path.stat().st_size <= 32 * 1024 * 1024, 'Bounded source observations required')
        value = summarize_window([json.loads(line) for line in path.read_text().splitlines()], args.window_start_ms, args.window_end_ms)
    else:
        require(args.runtime is not None, 'Actual R3 runtime is required')
        value = collect(pathlib.Path(args.runtime), args.seconds)
    print(json.dumps(value), flush=True)


if __name__ == '__main__':
    main()
