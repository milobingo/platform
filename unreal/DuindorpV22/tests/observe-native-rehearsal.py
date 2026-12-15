#!/usr/bin/env python3
"""Read-only bounded observation of the one real private staging native binding."""
import argparse
import hashlib
import json
import os
import pathlib
import re
import signal
import stat
import time

RUNTIME = pathlib.Path('/tmp/vlampie-v5-staging-broadcast-20261215')
GAME = 'e3a59cb6-f6f5-4a92-aad8-24561316915c'
ORIGIN = 'https://milo-staging.dgwebservices.nl'
BUILD = 'a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0'
UUID = re.compile(r'^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')


def owned_directory(path):
    info = path.lstat()
    if path.is_symlink() or not path.is_dir() or info.st_uid != os.getuid() or info.st_mode & 0o777 != 0o700 or path.resolve() != path:
        raise ValueError('Private observer directory differs')


def read_owned(path, maximum=65536):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        before = os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or before.st_uid != os.getuid() or before.st_mode & 0o777 != 0o600 or before.st_nlink != 1 or before.st_size > maximum:
            raise ValueError('Private observer file differs')
        data = bytearray()
        while len(data) <= maximum:
            chunk = os.read(fd, min(1048576, maximum + 1 - len(data)))
            if not chunk:
                break
            data.extend(chunk)
        after = os.fstat(fd)
        if before.st_ino != after.st_ino or before.st_mtime_ns != after.st_mtime_ns or before.st_size != after.st_size or len(data) != before.st_size:
            raise ValueError('Private observer file changed')
        return bytes(data), before
    finally:
        os.close(fd)


def compact(value):
    return json.dumps(value, separators=(',', ':'), ensure_ascii=False).encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime', required=True)
    args = parser.parse_args()
    if pathlib.Path(args.runtime) != RUNTIME:
        raise ValueError('Only the protected staging rehearsal is observable')
    owned_directory(RUNTIME)
    owned_directory(RUNTIME / 'ipc')
    owned_directory(RUNTIME / 'capture')
    expected = json.loads(read_owned(RUNTIME / 'private/session-metadata.json')[0])
    if expected.get('gameId') != GAME or expected.get('origin') != ORIGIN or expected.get('nativeBuildSha256') != BUILD:
        raise ValueError('Observer configuration differs')
    expires = min(expected['expiresAt'], int(time.time() * 1000) + 7200000)
    destination = RUNTIME / 'native-observer'
    destination.mkdir(mode=0o700, exist_ok=True)
    owned_directory(destination)
    fd = os.open(destination / ('events-' + str(time.time_ns()) + '.jsonl'), os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    stopped = False
    def finish(_signal, _frame):
        nonlocal stopped
        stopped = True
    signal.signal(signal.SIGTERM, finish)
    signal.signal(signal.SIGINT, finish)
    last_key = None
    last_recorded = 0
    records = 0
    written_bytes = 0
    rejected = 0
    started = int(time.time() * 1000)
    print(json.dumps({'started': True, 'mode': 'read-only-native-observer', 'expiresAt': expires, 'nativeBuildSha256': BUILD, 'network': False, 'ipcWrites': False, 'tokens': False}), flush=True)
    while not stopped and int(time.time() * 1000) < expires:
        try:
            pbytes, _ = read_owned(RUNTIME / 'ipc/platform-v5.json')
            rbytes, rstat = read_owned(RUNTIME / 'ipc/response-v5.json')
            cbytes, _ = read_owned(RUNTIME / 'capture/frame.json')
            p, r, c = json.loads(pbytes), json.loads(rbytes), json.loads(cbytes)
            now = int(time.time() * 1000)
            if read_owned(RUNTIME / 'ipc/platform-v5.json')[0] != pbytes:
                raise ValueError('Projection changed')
            if not all(p.get(k) == r.get(k) == expected[k] for k in ['gameId', 'engineId', 'generation']) or p.get('environment') != ORIGIN or r.get('environment') != ORIGIN or r.get('nativeBuildSha256') != BUILD:
                raise ValueError('Observer binding differs')
            s = p['snapshot']
            if not UUID.fullmatch(s['epoch']) or p.get('sessionId') != r.get('sessionId') or p.get('sequence') != r.get('sequence') or s['version'] != r.get('appliedVersion') or r.get('status') != 'applied' or r.get('localAudio') is not False or r.get('programmeConfirmed') is not False or r.get('audioOwner') != 'existing-output' or p['expiresAt'] <= now or not 0 <= now - p['issuedAt'] <= 2000 or not 0 <= now - int(rstat.st_mtime * 1000) <= 2000:
                raise ValueError('Observer actor state differs')
            if not all(c.get(k) == r.get(k) for k in ['gameId', 'engineId', 'generation', 'nativeBuildSha256', 'captureId']) or c.get('epoch') != s['epoch'] or c.get('appliedVersion') != r['appliedVersion'] or c.get('environment') != ORIGIN or c.get('audio') is not False or c.get('width') != 1280 or c.get('height') != 720 or c.get('pixelFormat') not in ['BGRA8', 'RGBA8'] or not 0 <= now - c.get('capturedAt', 0) <= 250 or c.get('expiresAt', 0) <= now:
                raise ValueError('Observer GPU binding differs')
            rs = r.get('resultState', {})
            stage = 'hidden' if rs.get('loaded') and not rs.get('released') else 'end' if rs.get('loaded') and rs.get('frame') == rs.get('frameCount', 0) - 1 else 'playing' if rs.get('released') else 'empty'
            move = r.get('cameraMove', {})
            command_ids = tuple((item.get('id'), item.get('status')) for item in r.get('commands', []))
            key = (s['epoch'], p['sessionId'], r['captureId'], p['programmeSource'], s['hold'], rs.get('presentationId'), stage, rs.get('visible'), rs.get('released'), move.get('id'), move.get('status'), move.get('previewMoveId'), command_ids)
            if key != last_key or stage != 'empty' and now - last_recorded >= 1000:
                # The native capture is a separate factual signal, never an
                # assertion that WHIP, OBS or a viewer received that frame.
                capture = {k: c[k] for k in ['captureId', 'sequence', 'capturedAt', 'pixelFormat', 'width', 'height', 'gameId', 'engineId', 'generation', 'epoch', 'appliedVersion', 'nativeBuildSha256']}
                capture['metadataSha256'] = hashlib.sha256(cbytes).hexdigest()
                result = s.get('result')
                projection = {'sessionId': p['sessionId'], 'sequence': p['sequence'], 'issuedAt': p['issuedAt'], 'programmeSource': p['programmeSource'], 'recovery': p.get('recovery'), 'resultPresentation': p.get('resultPresentation'), 'snapshot': {k: s.get(k) for k in ['epoch', 'roundIndex', 'goalIndex', 'version', 'phase', 'hold', 'scene', 'camera', 'drawn', 'lastNumber', 'audio']}}
                projection['snapshot']['result'] = {k: result.get(k) for k in ['id', 'roundIndex', 'goalIndex', 'acknowledged', 'presenting']} if result else None
                event = {'version': 1, 'capturedAt': now, 'sourceModifiedAt': int(rstat.st_mtime * 1000), 'projectionIssuedAt': p['issuedAt'], 'epoch': s['epoch'], 'stage': stage, 'receiptFileSha256': hashlib.sha256(rbytes).hexdigest(), 'receipt': r, 'projection': projection, 'nativeCapture': capture, 'programmeReceived': False, 'network': False, 'ipcWrites': False}
                encoded = compact(event) + b'\n'
                if written_bytes + len(encoded) > 16 * 1024 * 1024:
                    stopped = True
                    continue
                os.write(fd, encoded)
                written_bytes += len(encoded)
                os.fsync(fd)
                records += 1
                last_key = key
                last_recorded = now
        except (OSError, ValueError, KeyError, TypeError):
            rejected += 1
        time.sleep(.1)
    os.close(fd)
    summary = {'version': 1, 'startedAt': started, 'endedAt': int(time.time() * 1000), 'records': records, 'bytes': written_bytes, 'maximumBytes': 16 * 1024 * 1024, 'rejectedPolls': rejected, 'network': False, 'ipcWrites': False, 'programmeReceived': False}
    output = destination / ('summary-' + str(time.time_ns()) + '.json')
    file = os.open(output, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    os.write(file, compact(summary))
    os.close(file)
    print(json.dumps(summary), flush=True)


if __name__ == '__main__':
    main()
