#!/usr/bin/env python3
"""One explicitly authorised diagnostic-only adapter restoration; inspect by default.
No network calls, signals, credentials, game mutations or scope renewal here.
"""
import argparse
import hashlib
import json
import os
import pathlib
import subprocess
import time

DIRECTORY = pathlib.Path('/tmp/vlampie-v51-r2-adapter-exitdiag-20261216')
RUNTIME = pathlib.Path('/tmp/vlampie-v51-staging-full-show-r2-20261216')
NODE = pathlib.Path('/tmp/vlampie-v5-tools-20261215/node-v24.18.0-linux-x64/bin/node')
GAME = 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'
EPOCH = '727ead9a-a55b-4351-8960-dbb58e5394e9'
COMMIT = '21d38f3c-6acf-4ea1-a706-ff58e41404a7'
EXPIRY = 1797448310363
PINS = {
 DIRECTORY / 'adapter.mjs': '4a2a311e46d0f258f16c30970e6426b6065e156ab898adeabbf7fe30c7d9cfe4',
 RUNTIME / 'private/adapter.json': '8f77e54f05b123b19b333141f40519a721128caa1b5a00bb92f6871536a652e0',
 RUNTIME / 'private/adapter-journal.json': '856137cd2fd87cf928b39d689b11e8d24154578985b5d9a9b03d4e40d9bc34bb',
 RUNTIME / 'private/session-metadata.json': '0bfb9827fec322562d8fba4920c691a06f5b8025631ab94d56aa20d1075347df',
 RUNTIME / 'private/engine-grant.txt': '4b2a0ebb009783a372f75a64c85770df24c74b719dd350847d6b20552b08b2d5',
}
NODE_SHA = '41a74efb34cbde5c7632cdac0cf8bd1a14d0b8d73dc1e82755014d9a9ce70f5c'
PROCESSES = {
 'native': (227599, '254795632', '9aa87c95b32c4da9aef484709e031ce956bd3788608c7c9ba5e9e633e3580020'),
 'sidecar': (227576, '254795607', 'f47c374717e4e13c5080b661946d5add900dbe97834e7aaf884b202c55a2ceec'),
}


def require(value, message):
    if not value:
        raise ValueError(message)


def digest(value):
    return hashlib.sha256(value).hexdigest()


def private_bytes(path, maximum=1048576):
    require(not path.is_symlink() and path.is_file(), 'Private file missing or symlinked')
    info = path.stat()
    require(info.st_uid == 1000 and info.st_mode & 0o077 == 0 and info.st_size <= maximum, 'Private file owner/mode/size differs')
    return path.read_bytes()


def validate_checkpoint(proof, now):
    require(proof.get('version') == 1 and proof.get('gameId') == GAME and proof.get('marker') == 'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0' and proof.get('ownerId') == '23258f80-b4b4-490b-84a3-81cf5ae0416e', 'Exact issued private fixture required')
    require(proof.get('generation') == 9 and proof.get('expiresAt') == EXPIRY and now < EXPIRY - 15000, 'Existing unextended gen9 grant required')
    require(proof.get('clientId') == 'f403eafc-0653-449f-86bd-6971ca9d3046' and proof.get('instanceId') == '081e6977-6bbb-4497-abc4-8b98e430b3ef', 'Current explicit producer binding required')
    require(type(proof.get('producerUntil')) is int and now < proof['producerUntil'] <= EXPIRY, 'Current unexpired producer lease required')
    require(type(proof.get('controlUntil')) is int and now < proof['controlUntil'] <= EXPIRY, 'Current unexpired control lease required')
    require(type(proof.get('checkedAt')) is int and now - 5000 <= proof['checkedAt'] <= now + 500 and type(proof.get('publicationAt')) is int and now - 5000 <= proof['publicationAt'] <= now + 500, 'Fresh owner publication and private-store precheck required')
    require(proof.get('epoch') == EPOCH and proof.get('commitId') == COMMIT and proof.get('drawn') == [38] and proof.get('number') == 38 and proof.get('roundIndex') == 0 and proof.get('goalIndex') == 0, 'Exact retained official ball required')
    require(proof.get('paused') is True and proof.get('programmeSource') == '2d' and proof.get('pending') is False and proof.get('windowOpen') is False and proof.get('callActive') is False and proof.get('drawHold') is None and proof.get('resultCount') == 0, 'Paused2D without any conflicting work required')
    require(proof.get('privateStore') is True and proof.get('officialAudioStarted') is False and proof.get('readOnly') is True and proof.get('gameWrites') == proof.get('outputWrites') == 0, 'Real read-only precheck and untouched retained audio required')
    return proof


def process_identity(pid):
    root = pathlib.Path('/proc') / str(pid)
    require(root.stat().st_uid == 1000, 'Process belongs to another user')
    raw = (root / 'cmdline').read_bytes()
    stat = (root / 'stat').read_text().split(') ', 1)[1].split()
    require(stat[0] not in ['Z', 'X'], 'Process already exited')
    return {'pid': pid, 'uid': 1000, 'startTicks': stat[19], 'cmdSha256': digest(raw), 'executable': str((root / 'exe').resolve())}


def inspect(checkpoint_sha):
    require(os.getuid() == 1000, 'Run only as existing studio user')
    checkpoint = DIRECTORY / 'root-checkpoint.json'
    raw = private_bytes(checkpoint)
    require(digest(raw) == checkpoint_sha, 'Use only the actual fresh root checkpoint SHA')
    proof = validate_checkpoint(json.loads(raw), int(time.time() * 1000))
    for path, sha in PINS.items():
        require(digest(private_bytes(path)) == sha, 'Preserved adapter/config/journal/binding changed')
    require(digest(NODE.read_bytes()) == NODE_SHA, 'Node executable changed')
    config = json.loads(private_bytes(RUNTIME / 'private/adapter.json'))
    require(config.get('pollMs') == 250 and config.get('gameId') == GAME and config.get('generation') == 9 and config.get('engineId') == '2753fe86-2f79-486c-9c9c-27622348528f', 'Actual unchanged adapter configuration required')
    for role, (pid, ticks, command) in PROCESSES.items():
        identity = process_identity(pid)
        require(identity['startTicks'] == ticks and identity['cmdSha256'] == command, 'Existing native/sidecar changed')
    for pid in [228058, 228293, 231043]:
        require(not (pathlib.Path('/proc') / str(pid)).exists(), 'Old adapter/media process must already be absent')
    for proc in pathlib.Path('/proc').iterdir():
        if proc.name.isdigit():
            try:
                cmd = (proc / 'cmdline').read_bytes().split(b'\0')
                require(str(RUNTIME / 'private/adapter.json').encode() not in cmd, 'Another adapter already uses the original binding')
            except (FileNotFoundError, ProcessLookupError, PermissionError):
                pass
    return {'version': 1, 'profile': 'vlampie-v51-r2-adapter-exitdiag-restore', 'at': int(time.time() * 1000), 'gameId': GAME, 'generation': 9, 'expiresAt': EXPIRY, 'checkpointSha256': checkpoint_sha, 'configSha256': PINS[RUNTIME / 'private/adapter.json'], 'adapterSha256': PINS[DIRECTORY / 'adapter.mjs'], 'originalRuntimeAdapterSha256': 'b000580096a9ca38d55475b3138a10b94d2c839a5863ce31a08d5a370b0323d6', 'nativeUnchanged': True, 'mediaUnchanged': True, 'scopeExtended': False, 'retryPolicyChanged': False, 'pollMs': 250, 'signalsSent': False, 'started': False}


def start_once(checkpoint_sha):
    value = inspect(checkpoint_sha)
    require(not (DIRECTORY / 'launch-process.json').exists(), 'A previous launch is never retried automatically')
    out = os.open(DIRECTORY / 'stdout.log', os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    err = os.open(DIRECTORY / 'stderr.log', os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    try:
        inspect(checkpoint_sha)
        process = subprocess.Popen([str(NODE), str(DIRECTORY / 'adapter.mjs'), str(RUNTIME / 'private/adapter.json')], cwd=DIRECTORY, stdin=subprocess.DEVNULL, stdout=out, stderr=err, start_new_session=True, env={'HOME': '/home/ubuntu', 'TMPDIR': '/tmp', 'PATH': '/usr/bin:/bin'})
        value.update({'started': True, 'at': int(time.time() * 1000), 'identity': process_identity(process.pid)})
        fd = os.open(DIRECTORY / 'launch-process.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, 'w') as stream:
            json.dump(value, stream, separators=(',', ':'))
            stream.flush()
            os.fsync(stream.fileno())
    finally:
        os.close(out)
        os.close(err)
    return value


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--checkpoint-sha', required=True)
    parser.add_argument('--start-once', action='store_true')
    args = parser.parse_args()
    print(json.dumps(start_once(args.checkpoint_sha) if args.start_once else inspect(args.checkpoint_sha), separators=(',', ':')))
