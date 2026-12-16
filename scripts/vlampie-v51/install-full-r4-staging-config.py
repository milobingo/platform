#!/usr/bin/python3 -I
"""One separate V5.1 full-show repetition; preserve all ten prior bundles."""
import copy
import fcntl
import hashlib
import importlib.machinery
import importlib.util
import json
import os
from pathlib import Path
import re
import signal
import socket
import stat
import sys
import time

sys.dont_write_bytecode = True
SITE = Path('/etc/dg-sites/milobingo-staging')
CONFIG = 'staging-vlampie-v51-full-r4-2026-12-16'
BASE = 'staging-vlampie-v5-2026-12-15'
IDS = ['staging-2026-11-11-v2', BASE, 'staging-vlampie-v5-broadcast-2026-12-15',
       'staging-vlampie-v5-broadcast-r2-2026-12-15', 'staging-vlampie-v5-broadcast-r3-2026-12-15',
       'staging-vlampie-v5-broadcast-r4-2026-12-15', 'staging-vlampie-v51-plingo-2026-12-16',
       'staging-vlampie-v51-full-2026-12-16', 'staging-vlampie-v51-full-r2-2026-12-16',
       'staging-vlampie-v51-full-r3-2026-12-16']
ORIGIN = 'https://milo-staging.dgwebservices.nl'
GAME = '6927c706-5b2c-4170-8499-9d9a90af449e'
MARKER = 'c8d8db91-117d-4ff4-89f0-7531a088f4e2'
FIRST_R2_GAME = 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'
FIRST_FULL_GAME = '25adab81-caf4-4f25-b6c0-2cc3a30ba93a'
FIRST_PLINGO_GAME = 'd4d434d0-1339-475c-b207-36c41fbbb735'
OWNER = '23258f80-b4b4-490b-84a3-81cf5ae0416e'
ORIGINAL_2D_GAME = 'a85974aa-534f-4598-9509-1de85e7e272f'
ORIGINAL_2D_OWNER = '38f50d52-b7be-4a95-b7b0-303523522c96'
PRIOR = [('e3a59cb6-f6f5-4a92-aad8-24561316915c', '0f2f2fa8-ca4c-4ab4-9603-7d35d907f201'),
    ('c71bcd73-bc2b-4e05-b98a-34fc8b844a40', '3b70dfde-5f99-4001-a3eb-9bc5b91137d6'),
    ('02704d1c-297c-473c-8765-0315e8a56f3d', 'c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5')]
ACCOUNTS = [OWNER, 'f9ac0e4b-4e4f-4b33-8ec9-1ff0a78f7394', '882b84ae-7025-4f2f-b1ec-5bed94c551c6']
HELPER = Path('/usr/local/libexec/dg-milo-deploy-helper')
HELPER_HASH = 'f42be21a9334b0a991296a8c3388101e4f85122a8a0a844bf42ca216d4c7078f'
PREDECESSOR_GAME = 'fe57ac30-6154-4f65-8c5a-59709715438b'
MANIFEST = Path('/var/lib/milobingo-v51-full-show-r4-20261216/fixture.json')
SOURCE_MANIFEST = Path('/var/lib/milobingo-v5-private-broadcast/fixture.json')
BACKUP = SITE / 'v51-full-r4-config-backup-20261216'
LIFETIME_MS = 14400000


def require(ok, message='Fixed private V5.1 complete-show configuration refused'):
    if not ok:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def trusted(path, directory=False):
    path = Path(path)
    require(path.is_absolute())
    for parent in [*reversed(path.parents), path]:
        info = parent.lstat()
        require(info.st_uid == 0 and not info.st_mode & 0o022 and not stat.S_ISLNK(info.st_mode))
    info = path.lstat()
    require(stat.S_ISDIR(info.st_mode) if directory else stat.S_ISREG(info.st_mode) and info.st_nlink == 1)
    return path


def unique(pairs):
    value = {}
    for key, item in pairs:
        require(key not in value, 'Duplicate private configuration key')
        value[key] = item
    return value


def private_json(path):
    path = trusted(path)
    require(not path.stat().st_mode & 0o077 and path.stat().st_size <= 262144)
    return json.loads(path.read_text(), object_pairs_hook=unique)


def module(path):
    loader = importlib.machinery.SourceFileLoader('v5_call_audio_' + str(os.getpid()), str(trusted(path)))
    spec = importlib.util.spec_from_loader(loader.name, loader)
    value = importlib.util.module_from_spec(spec)
    loader.exec_module(value)
    return value


def replacement(base, source, manifest, installed_at):
    require(type(installed_at) is int and 0 < installed_at <= 9007199254740991 - LIFETIME_MS)
    require(base.get('APP_URL') == ORIGIN and 'VLAMPIE_V5_BROADCAST_REHEARSAL' not in base)
    original = json.loads(base['VLAMPIE_V5_REHEARSAL'], object_pairs_hook=unique)
    require(type(original.get('version')) is int and type(original.get('enabled')) is bool)
    require(original == {'version': 1, 'enabled': True, 'environment': ORIGIN,
        'gameId': ORIGINAL_2D_GAME, 'ownerId': ORIGINAL_2D_OWNER, 'profile': 'duindorp-v22'})
    require(type(source.get('version')) is int and source['version'] == 1 and source.get('status') == 'ready'
        and source.get('mode') == 'private-broadcast' and source.get('origin') == ORIGIN
        and source.get('gameId') == PRIOR[0][0] and source.get('marker') == PRIOR[0][1])
    require(type(manifest.get('version')) is int and manifest['version'] == 1 and manifest.get('status') == 'ready'
        and manifest.get('mode') == 'private-broadcast' and manifest.get('origin') == ORIGIN
        and manifest.get('gameId') == GAME and manifest.get('marker') == MARKER)
    require(manifest.get('accounts') == source.get('accounts') and len(manifest['accounts']) == 3)
    require([a.get('id') for a in manifest['accounts']] == ACCOUNTS
        and [a.get('role') for a in manifest['accounts']] == ['regie', 'player', 'player']
        and [a.get('email') for a in manifest['accounts']] == [
            'vlampie-v5-' + role + '-e3a59cb6@example.invalid' for role in ['regie', 'gezin-a', 'gezin-b']])
    require(manifest.get('authFixtureGameId') == PRIOR[0][0])
    preserved = manifest.get('preservedGames')
    require(isinstance(preserved, list) and len(preserved) == 20)
    require(len({item.get('gameId') for item in preserved}) == 20)
    require(any(item.get('gameId') == FIRST_PLINGO_GAME for item in preserved))
    require(any(item.get('gameId') == FIRST_FULL_GAME for item in preserved))
    require(any(item.get('gameId') == FIRST_R2_GAME for item in preserved))
    require(any(item.get('gameId') == PREDECESSOR_GAME for item in preserved))
    closed = manifest.get('predecessorClosed')
    require(isinstance(closed, dict) and closed == {'gameId': PREDECESSOR_GAME,
        'checkedAt': closed.get('checkedAt'), 'programBroadcastStatus': 'stopped',
        'engineGrant': False, 'compositorGrant': False, 'programmeSource': '2d',
        'producerExpired': True})
    require(closed['engineGrant'] is False and closed['compositorGrant'] is False
        and closed['producerExpired'] is True)
    require(type(closed.get('checkedAt')) is int and closed['checkedAt'] <= manifest.get('createdAt', 0)
        and 0 <= installed_at - closed['checkedAt'] <= 300000)
    for item in preserved:
        require(isinstance(item, dict) and set(item) == {'gameId', 'gameSha256'}
            and isinstance(item['gameId'], str)
            and re.fullmatch('[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}', item['gameId'])
            and item['gameId'] != GAME
            and isinstance(item['gameSha256'], str)
            and re.fullmatch('[a-f0-9]{64}', item['gameSha256']))
    result = copy.deepcopy(base)
    result['VLAMPIE_V5_BROADCAST_REHEARSAL'] = json.dumps({'version': 1, 'enabled': True,
        'environment': ORIGIN, 'gameId': GAME, 'ownerId': OWNER, 'profile': 'duindorp-v22',
        'marker': MARKER, 'expiresAt': installed_at + LIFETIME_MS}, separators=(',', ':'))
    return result


def atomic(path, data):
    temporary = path.with_name(path.name + '.v51-full-r4-' + str(os.getpid()) + '.tmp')
    fd = os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
        fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    finally:
        temporary.unlink(missing_ok=True)


def encode(value):
    return (json.dumps(value, indent=2) + '\n').encode()


def verify_existing(base, source, manifest, record, actual, now):
    require(type(record.get('version')) is int and record['version'] == 1 and record.get('configId') == CONFIG
        and record.get('gameId') == GAME and record.get('marker') == MARKER)
    values = replacement(base, source, manifest, record['installedAt'])
    expiry = record['installedAt'] + LIFETIME_MS
    require(type(record.get('expiresAt')) is int and record['expiresAt'] == expiry
        and type(now) is int and 0 < record['installedAt'] <= now < expiry and actual == values)
    return values


def install_transaction(directory, policy_path, values, original_policy, new_policy, validate,
                        write=atomic, finalize=lambda: None):
    require(not directory.exists() and not directory.is_symlink())
    directory.mkdir(mode=0o700)
    try:
        write(directory / 'runtime.json', encode(values))
        validate(False)
        write(policy_path, encode(new_policy))
        validate(True)
        finalize()
    except BaseException:
        blocked = signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGTERM, signal.SIGINT, signal.SIGHUP})
        try:
            atomic(policy_path, original_policy)
            (directory / 'runtime.json').unlink(missing_ok=True)
            directory.rmdir()
        finally:
            signal.pthread_sigmask(signal.SIG_SETMASK, blocked)
        raise


def main(argv):
    verify = argv == ['--verify-only']
    require(verify or len(argv) == 2 and argv[0] == '--apply' and re.fullmatch('[a-f0-9]{64}', argv[1]))
    require(os.geteuid() == 0 and socket.gethostname() == 'dg-nxttrack-01')
    locks = []
    try:
        for path in ['/run/lock/dg-build.lock', '/run/lock/milobingo-staging.deploy.lock']:
            fd = os.open(path, os.O_RDWR | os.O_NOFOLLOW)
            info = os.fstat(fd)
            require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1)
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BaseException:
                os.close(fd)
                raise
            locks.append(fd)
        require(digest(trusted(HELPER)) == HELPER_HASH)
        helper = module(HELPER)
        policy_path = SITE / 'protected-deploy.json'
        policy_bytes = trusted(policy_path).read_bytes()
        policy = private_json(policy_path)
        require(policy['allowedConfigIds'] == IDS + ([CONFIG] if verify else []))
        require(helper.read_policy() == policy)
        prior_hashes = {identifier: digest(trusted(SITE / 'configs' / identifier / 'runtime.json')) for identifier in IDS}
        base = private_json(SITE / 'configs' / BASE / 'runtime.json')
        source, manifest = private_json(SOURCE_MANIFEST), private_json(MANIFEST)
        source_hash, manifest_hash = digest(SOURCE_MANIFEST), digest(MANIFEST)
        current = os.readlink('/srv/sites/milobingo-staging/current')
        legacy = module(Path('/usr/local/libexec/dg-milobingo-deploy-helper'))
        directory = SITE / 'configs' / CONFIG
        if verify:
            record = private_json(BACKUP / 'installed.json')
            require(record.get('configId') == CONFIG and record.get('gameId') == GAME
                and record.get('marker') == MARKER and record.get('manifestSha256') == digest(MANIFEST)
                and record.get('priorHashes') == prior_hashes)
            values = verify_existing(base, source, manifest, record,
                private_json(directory / 'runtime.json'), int(time.time() * 1000))
            helper.read_bundle(CONFIG, '0' * 40, '1-1', legacy, policy)
        else:
            require(digest(policy_path) == argv[1])
            installed_at = int(time.time() * 1000)
            values = replacement(base, source, manifest, installed_at)
            helper.broadcast_rehearsal_configuration(values)
            new_policy = copy.deepcopy(policy)
            new_policy['allowedConfigIds'] = IDS + [CONFIG]
            BACKUP.mkdir(mode=0o700, exist_ok=False)
            atomic(BACKUP / 'protected-deploy.json', policy_bytes)
            record = {'version': 1, 'configId': CONFIG, 'gameId': GAME, 'marker': MARKER,
                'installedAt': installed_at, 'expiresAt': installed_at + LIFETIME_MS,
                'priorHashes': prior_hashes, 'manifestSha256': manifest_hash}
            def validate(policy_written):
                require(digest(HELPER) == HELPER_HASH and os.readlink('/srv/sites/milobingo-staging/current') == current
                    and all(digest(SITE / 'configs' / identifier / 'runtime.json') == value for identifier, value in prior_hashes.items())
                    and digest(SOURCE_MANIFEST) == source_hash and digest(MANIFEST) == manifest_hash)
                helper.read_bundle(CONFIG, '0' * 40, '1-1', legacy, new_policy)
                if policy_written:
                    require(helper.read_policy() == new_policy)
            install_transaction(directory, policy_path, values, policy_bytes, new_policy, validate,
                finalize=lambda: atomic(BACKUP / 'installed.json', encode(record)))
        require(all(digest(SITE / 'configs' / identifier / 'runtime.json') == value for identifier, value in prior_hashes.items())
            and digest(HELPER) == HELPER_HASH and os.readlink('/srv/sites/milobingo-staging/current') == current)
        print(json.dumps({'version': 1, 'verified': True, 'installed': not verify, 'configId': CONFIG,
            'gameId': GAME, 'expiresAt': record['expiresAt'], 'oldTenBundlesUnchanged': True,
            'original2DFixturePreserved': True, 'brokerCodeUnchanged': True, 'serviceRestarted': False,
            'nativeRuntimeIssued': False, 'productionChanged': False, 'credentialsPrinted': False}))
    finally:
        for fd in reversed(locks):
            os.close(fd)


if __name__ == '__main__':
    os.umask(0o077)
    def interrupted(_signum, _frame):
        raise InterruptedError('Private V5.1 third-full-show configuration interrupted')
    for signum in [signal.SIGTERM, signal.SIGINT, signal.SIGHUP]:
        signal.signal(signum, interrupted)
    try:
        main(sys.argv[1:])
    except BaseException:
        print('Private V5.1 third-full-show configuration not confirmed; inspect its private backup.', file=sys.stderr)
        raise SystemExit(1)
