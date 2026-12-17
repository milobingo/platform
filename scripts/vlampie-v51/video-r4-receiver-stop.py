#!/usr/bin/env python3
"""Inspect / normally stop exactly one future own R4 receive-only process.

No network, API, credentials, grant renewal, other process, group signal or
escalation. Report extraction reads bounded head/tail slices even when the
original observation report exceeds 32 MiB; RAW hashes are streamed.
"""
import argparse
import hashlib
import json
import os
import pathlib
import re
import select
import signal
import stat
import time
GAME = '6927c706-5b2c-4170-8499-9d9a90af449e'
MARKER = 'c8d8db91-117d-4ff4-89f0-7531a088f4e2'
OWNER = '23258f80-b4b4-490b-84a3-81cf5ae0416e'
ORIGIN = 'https://milo-staging.dgwebservices.nl'
UUID = re.compile(r'^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
SHA = re.compile(r'^[a-f0-9]{64}$')


def require(value, message):
    if not value:
        raise ValueError(message)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def private_file(path, maximum):
    require(path.is_absolute() and path.resolve() == path and not path.is_symlink(), 'Canonical own file required')
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    before = os.fstat(fd)
    try:
        require(stat.S_ISREG(before.st_mode) and before.st_uid == os.getuid() and before.st_nlink == 1 and not before.st_mode & 0o077 and before.st_size <= maximum, 'Private single-link bounded own file required')
    except Exception:
        os.close(fd)
        raise
    return fd, before


def small(path, maximum=262144):
    fd, before = private_file(path, maximum)
    try:
        raw = os.read(fd, maximum + 1)
        require(len(raw) == before.st_size, 'Private file changed')
        return json.loads(raw), digest(raw)
    finally:
        os.close(fd)


def stream_hash(path, maximum):
    fd, before = private_file(path, maximum)
    sha = hashlib.sha256()
    try:
        while chunk := os.read(fd, 1024 * 1024):
            sha.update(chunk)
        after = os.fstat(fd)
        require((before.st_ino, before.st_size, before.st_mtime_ns) == (after.st_ino, after.st_size, after.st_mtime_ns), 'Finalized file changed during rehash')
        os.fsync(fd)
        return {'sha256': sha.hexdigest(), 'bytes': before.st_size}
    finally:
        os.close(fd)


def source_hash(path):
    require(path.is_absolute() and path.resolve() == path and not path.is_symlink(), 'Canonical public receiver source required')
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        info = os.fstat(fd)
        require(stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid() and info.st_nlink == 1 and not info.st_mode & 0o022 and info.st_size <= 8 * 1024 * 1024, 'Source must be owned and not group/world writable')
        sha = hashlib.sha256()
        while chunk := os.read(fd, 1024 * 1024):
            sha.update(chunk)
        after = os.fstat(fd)
        require((info.st_ino, info.st_size, info.st_mtime_ns) == (after.st_ino, after.st_size, after.st_mtime_ns), 'Receiver source changed during hash')
        return sha.hexdigest()
    finally:
        os.close(fd)


def validate_scope(value, now):
    require(isinstance(value, dict) and all(value.get(k) == v for k, v in {'version': 1, 'gameId': GAME, 'marker': MARKER, 'ownerId': OWNER, 'origin': ORIGIN}.items()), 'Only the independently issued R4 fixture is supported')
    start, end = value.get('installedAt'), value.get('expiresAt')
    require(type(start) is int and type(end) is int and end == start + 14400000 and start <= now + 500 and now < end and type(value.get('generation')) is int and value['generation'] > 0 and all(UUID.fullmatch(value.get(k) or '') for k in ['clientId', 'instanceId']), 'Actual original four-hour installation/authority required')
    return value


def validate_receipt(value, scope, script, config):
    require(all(value.get(k) == scope[k] for k in ['gameId', 'marker', 'ownerId', 'origin', 'generation', 'expiresAt']) and value.get('version') == 1 and value.get('scopeExtended') is False and value.get('publication') is False, 'Original receive-only R4 launch receipt required')
    process = value.get('process', {})
    value = {**value, 'pid': process.get('pid'), 'uid': process.get('uid'), 'startTimeTicks': process.get('startTicks'), 'cmdlineSha256': process.get('cmdSha256'), 'rawWorkDirectory': value.get('workDirectory')}
    require(type(value.get('pid')) is int and value['pid'] > 1 and value.get('uid') == os.getuid() and str(value.get('startTimeTicks', '')).isdigit() and all(SHA.fullmatch(value.get(k) or '') for k in ['cmdlineSha256', 'scriptSha256', 'configSha256']), 'Actual owned PID/start/source/config/executable hashes required')
    require(script.name == 'rehearsal-r4-local-receiver.mjs' and script.resolve() == script and config.resolve() == config and script != config, 'Exact R4 receiver entry and separate config required')
    work = pathlib.Path(value.get('rawWorkDirectory', ''))
    require(work.is_absolute() and work.resolve() == work and str(work).startswith('/dev/shm/vlampie-v51-full-receiver-r4-') and re.fullmatch(r'receiver-attempt[1-9][0-9]*', work.name), 'Only the new R4 received recording directory is supported')
    require(value.get('scriptFile') == str(script) and value.get('configFile') == str(config), 'Actual launch paths must be recorded explicitly')
    return value


def inspect(scope_path, receipt_path, receipt_sha, script, config):
    scope, scope_sha = small(scope_path)
    validate_scope(scope, int(time.time() * 1000))
    receipt, actual_sha = small(receipt_path)
    require(SHA.fullmatch(receipt_sha or '') and actual_sha == receipt_sha, 'Independently recorded launch receipt hash differs')
    require(receipt.get('issuedScopeSha256') == scope_sha, 'Actual installed scope bytes changed')
    receipt = validate_receipt(receipt, scope, script, config)
    require(source_hash(script) == receipt['scriptSha256'] and stream_hash(config, 262144)['sha256'] == receipt['configSha256'], 'Actual receiver source/config/executable changed')
    c, _ = small(config)
    require(all(c.get(k) == scope[k] for k in ['gameId', 'marker', 'ownerId', 'origin', 'generation', 'expiresAt']) and c.get('workDirectory') == receipt['rawWorkDirectory'], 'Actual receiver config must match the installed scope')
    root = pathlib.Path('/proc') / str(receipt['pid'])
    require(root.stat().st_uid == os.getuid(), 'Receiver process is owned by someone else')
    fields = (root / 'stat').read_text().rsplit(') ', 1)[1].split()
    require(fields[0] not in ['Z', 'X'] and fields[19] == str(receipt['startTimeTicks']), 'Receiver PID ended or was reused')
    raw = (root / 'cmdline').read_bytes()
    executable = (root / 'exe').resolve()
    require(executable.name == 'node' and executable.is_file(), 'Actual receiver must use the recorded Node entry')
    require(digest(raw) == receipt['cmdlineSha256'] and raw.split(b'\0')[:-1] == [str(executable).encode(), str(script).encode(), str(config).encode()], 'Actual receiver argument vector or executable differs')
    result = {'version': 1, 'gameId': GAME, 'generation': scope['generation'], 'expiresAt': scope['expiresAt'], 'marker': MARKER, 'ownerId': OWNER, 'origin': ORIGIN, 'scopeSha256': scope_sha, 'scriptSha256': receipt['scriptSha256'], 'configSha256': receipt['configSha256'], 'receiptSha256': receipt_sha, 'identity': {k: receipt[k] for k in ['pid', 'uid', 'startTimeTicks', 'cmdlineSha256']}, 'rawWorkDirectory': receipt['rawWorkDirectory'], 'signal': 'SIGTERM', 'forced': False, 'otherProcessesSignalled': 0}
    result['identitySha256'] = digest(json.dumps(result, sort_keys=True, separators=(',', ':')).encode())
    return result


def report_tail(path):
    fd, info = private_file(path, 2 * 1024 * 1024 * 1024)
    try:
        head = os.read(fd, 65536)
        boundary = head.find(b',"recordings":')
        require(boundary >= 0, 'Expected source-pinned receiver report header required')
        header = json.loads(head[:boundary] + b'}')
        os.lseek(fd, max(0, info.st_size - 131072), os.SEEK_SET)
        tail = os.read(fd, 131072)
        boundary = tail.rfind(b',"finishedAt":')
        require(boundary >= 0, 'Final receiver cleanup fields are missing')
        final = json.loads(b'{' + tail[boundary + 1:])
        require(set(final) == {'finishedAt', 'cleanup'}, 'Ambiguous receiver final fields')
        return header, final
    finally:
        os.close(fd)


def finalization(work, identity, kernel_exit):
    require(kernel_exit is True, 'Kernel receiver exit required before reading final files')
    report = work / 'report.json'
    header, final = report_tail(report)
    require(header.get('pid') == identity['identity']['pid'] and header.get('gameId') == GAME and header.get('generation') == identity['generation'], 'Final report belongs to another receiver')
    cleanup = final.get('cleanup', {})
    require(cleanup.get('ownBrowserClosed') is True and cleanup.get('ownReceiverStopped') is True and cleanup.get('publisherTouched') is False and cleanup.get('providerCalls') == 0 and cleanup.get('appApiCalls') == 0, 'The receiver did not confirm its own bounded cleanup')
    progress, progress_sha = small(work / 'progress.json', 1024 * 1024)
    require(progress.get('pid') == header['pid'] and progress.get('gameId') == GAME and progress.get('generation') == identity['generation'], 'Final progress belongs to another receiver')
    active = progress.get('activeRecording', {})
    require(UUID.fullmatch(active.get('id') or '') and 1 <= len(progress.get('recordings', [])) <= 64, 'Actual finalized recording identity required')
    recordings = []
    for index, entry in enumerate(progress['recordings']):
        path = pathlib.Path(entry.get('file', ''))
        require(path.parent == work and path.name.startswith('received-programme-') and path.suffix == '.webm' and SHA.fullmatch(entry.get('sha256') or ''), 'Only exact received RAW files may be finalized')
        result = stream_hash(path, 6 * 1024 * 1024 * 1024)
        require(result['bytes'] > 0 and result == {'sha256': entry['sha256'], 'bytes': entry.get('bytes')}, 'Flushed received RAW bytes/hash differ')
        record_fd, _ = private_file(work / ('recording-' + str(index) + '.json'), 2 * 1024 * 1024 * 1024)
        try:
            record_head = os.read(record_fd, 65536)
        finally:
            os.close(record_fd)
        boundary = record_head.find(b',"frames":')
        require(boundary >= 0, 'Actual recording metadata header is missing')
        recording = json.loads(record_head[:boundary] + b'}')
        require(recording.get('version') == 1 and UUID.fullmatch(recording.get('id') or '') and recording.get('receiver') is True and recording.get('simulated') is False and recording.get('publication') is False and recording.get('bytes') == result['bytes'], 'Actual recording identity/size does not match finalized RAW')
        if str(path) == active.get('file'):
            require(recording['id'] == active['id'], 'Final recording ID changed')
        recordings.append({'file': str(path), **result, 'recordingId': recording['id'], 'complete': recording.get('complete') is True})
    require(sum(r['recordingId'] == active['id'] for r in recordings) == 1, 'The last actual recording is absent from finalized chapters')
    report_hash = stream_hash(report, 2 * 1024 * 1024 * 1024)
    return {**identity, 'profile': 'vlampie-v51-r4-receiver-finalization', 'at': int(time.time() * 1000), 'kernelExitObserved': True, 'kernelExitMethod': 'pidfd-after-sigterm', 'scopeExtended': False, 'launchReceiptSha256': identity['receiptSha256'], 'ownBrowserClosed': True, 'receiverStopped': True, 'kernelExitConfirmed': True, 'browserClosed': True, 'containerFinalized': True, 'rawRehashConfirmed': True, 'recordingId': active['id'], 'recordings': recordings, 'reportSha256': report_hash['sha256'], 'report': {**report_hash, 'status': header.get('status'), 'finishedAt': final['finishedAt'], 'cleanup': cleanup}, 'progressSha256': progress_sha, 'physicalHardwareTested': False}


def save_receipt(path, value):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'w') as stream:
        json.dump(value, stream, separators=(',', ':'))
        stream.flush()
        os.fsync(stream.fileno())
    directory = os.open(path.parent, os.O_RDONLY)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)


def terminate(scope_path, receipt_path, receipt_sha, script, config, approved):
    first = inspect(scope_path, receipt_path, receipt_sha, script, config)
    require(first['identitySha256'] == approved and hasattr(os, 'pidfd_open') and hasattr(signal, 'pidfd_send_signal'), 'Exact inspected approval and kernel PID-bound control required')
    fd = os.pidfd_open(first['identity']['pid'])
    try:
        require(inspect(scope_path, receipt_path, receipt_sha, script, config) == first, 'Receiver/scope identity changed before signal')
        work = pathlib.Path(first['rawWorkDirectory'])
        save_receipt(work / 'receiver-stop-intent.json', {**first, 'at': int(time.time() * 1000), 'signalRequested': 'SIGTERM', 'scopeExtended': False})
        signal.pidfd_send_signal(fd, signal.SIGTERM, None, 0)
        exited = bool(select.select([fd], [], [], 45)[0])
        save_receipt(work / 'receiver-kernel-exit.json', {**first, 'at': int(time.time() * 1000), 'kernelExitObserved': exited, 'kernelExitMethod': 'pidfd-after-sigterm', 'scopeExtended': False})
        require(exited, 'Own receiver did not exit within 45 seconds; no escalation is provided')
    finally:
        os.close(fd)
    value = finalization(pathlib.Path(first['rawWorkDirectory']), first, exited)
    destination = pathlib.Path(first['rawWorkDirectory']) / 'receiver-finalization.json'
    save_receipt(destination, value)
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--scope-file', required=True, type=pathlib.Path)
    parser.add_argument('--receipt-file', required=True, type=pathlib.Path)
    parser.add_argument('--receipt-sha256', required=True)
    parser.add_argument('--script', required=True, type=pathlib.Path)
    parser.add_argument('--config', required=True, type=pathlib.Path)
    parser.add_argument('--sigterm-own')
    args = parser.parse_args()
    values = (args.scope_file, args.receipt_file, args.receipt_sha256, args.script, args.config)
    print(json.dumps(terminate(*values, args.sigterm_own) if args.sigterm_own else {**inspect(*values), 'inspectionOnly': True, 'signalSent': False}))


if __name__ == '__main__':
    main()
