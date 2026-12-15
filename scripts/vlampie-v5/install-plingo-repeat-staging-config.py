#!/usr/bin/python3 -I
"""Seal one fixed Plingo repeat; preserve both completed test shows and bundles."""
import copy
import fcntl
import hashlib
import importlib.machinery
import importlib.util
import json
import os
from pathlib import Path
import re
import socket
import stat
import sys
import time

sys.dont_write_bytecode = True
SITE = Path('/etc/dg-sites/milobingo-staging')
OLD = 'staging-vlampie-v5-broadcast-r2-2026-12-15'
CONFIG = 'staging-vlampie-v5-broadcast-r3-2026-12-15'
IDS = ['staging-2026-11-11-v2', 'staging-vlampie-v5-2026-12-15',
       'staging-vlampie-v5-broadcast-2026-12-15', OLD]
ORIGIN = 'https://milo-staging.dgwebservices.nl'
OLD_GAME = 'c71bcd73-bc2b-4e05-b98a-34fc8b844a40'
OLD_MARKER = '3b70dfde-5f99-4001-a3eb-9bc5b91137d6'
GAME = '02704d1c-297c-473c-8765-0315e8a56f3d'
MARKER = 'c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5'
ACCOUNTS = ['23258f80-b4b4-490b-84a3-81cf5ae0416e',
            'f9ac0e4b-4e4f-4b33-8ec9-1ff0a78f7394',
            '882b84ae-7025-4f2f-b1ec-5bed94c551c6']
HELPER = Path('/usr/local/libexec/dg-milo-deploy-helper')
HELPER_HASH = '4ee049406a8014bb5fa7eb2fca5645635b128c32dec95741f4db6f7a214f747a'


def require(ok):
    if not ok:
        raise ValueError('Private staging fixture configuration refused')


def replacement(values, old_manifest, manifest, now):
    require(values.get('APP_URL') == ORIGIN and old_manifest.get('gameId') == OLD_GAME
            and old_manifest.get('marker') == OLD_MARKER)
    require(manifest.get('version') == 1 and manifest.get('origin') == ORIGIN
            and manifest.get('mode') == 'private-broadcast' and manifest.get('status') == 'ready'
            and manifest.get('gameId') == GAME and manifest.get('marker') == MARKER)
    require(manifest.get('accounts') == old_manifest.get('accounts'))
    source = manifest.get('reusedSource')
    preserved = manifest.get('preservedGames')
    require(manifest.get('authFixtureGameId') == 'e3a59cb6-f6f5-4a92-aad8-24561316915c'
            and isinstance(source, dict) and source.get('version') == 1
            and source.get('gameId') == manifest['authFixtureGameId']
            and isinstance(preserved, list) and len(preserved) == 2)
    for entry, identifier, marker in zip(preserved, [source['gameId'], OLD_GAME],
            ['0f2f2fa8-ca4c-4ab4-9603-7d35d907f201', OLD_MARKER]):
        require(isinstance(entry, dict) and set(entry) == {
            'gameId', 'marker', 'gameSha256', 'resultsSha256', 'booksSha256'})
        require(entry['gameId'] == identifier and entry['marker'] == marker
                and all(isinstance(entry[key], str) and re.fullmatch('[a-f0-9]{64}', entry[key])
                        for key in ['gameSha256', 'resultsSha256', 'booksSha256']))
    require(preserved[0]['gameSha256'] == source.get('gameSha256')
            and preserved[0]['booksSha256'] == source.get('booksSha256'))
    require([a.get('id') for a in manifest['accounts']] == ACCOUNTS)
    require([a.get('role') for a in manifest['accounts']] == ['regie', 'player', 'player'])
    require([a.get('email') for a in manifest['accounts']] == [
        'vlampie-v5-' + role + '-e3a59cb6@example.invalid'
        for role in ['regie', 'gezin-a', 'gezin-b']])
    raw = json.loads(values['VLAMPIE_V5_BROADCAST_REHEARSAL'])
    require(set(raw) == {'version', 'enabled', 'environment', 'gameId', 'ownerId',
                         'profile', 'marker', 'expiresAt'})
    require(raw['version'] == 1 and raw['enabled'] is True and raw['environment'] == ORIGIN
            and raw['gameId'] == OLD_GAME and raw['ownerId'] == ACCOUNTS[0]
            and raw['marker'] == old_manifest.get('marker') and raw['profile'] == 'duindorp-v22'
            and type(raw['expiresAt']) is int and raw['expiresAt'] > now)
    result = copy.deepcopy(values)
    raw.update(gameId=GAME, marker=MARKER, expiresAt=min(raw['expiresAt'], now + 28800000))
    result['VLAMPIE_V5_BROADCAST_REHEARSAL'] = json.dumps(raw, separators=(',', ':'))
    return result


def trusted(path, directory=False):
    path = Path(path)
    require(path.is_absolute())
    for parent in [*reversed(path.parents), path]:
        info = parent.lstat()
        require(info.st_uid == 0 and not info.st_mode & 0o022 and not stat.S_ISLNK(info.st_mode))
    info = path.lstat()
    require(stat.S_ISDIR(info.st_mode) if directory else
            stat.S_ISREG(info.st_mode) and info.st_nlink == 1)
    return path


def private_json(path):
    trusted(path)
    require(not path.stat().st_mode & 0o077 and path.stat().st_size <= 262144)
    return json.loads(path.read_text())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_module(path):
    trusted(path)
    loader = importlib.machinery.SourceFileLoader('v5_repetition_' + str(os.getpid()), str(path))
    spec = importlib.util.spec_from_loader(loader.name, loader)
    result = importlib.util.module_from_spec(spec)
    loader.exec_module(result)
    return result


def atomic(path, value):
    temp = path.with_name(path.name + '.' + str(os.getpid()) + '.tmp')
    fd = os.open(temp, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    try:
        with os.fdopen(fd, 'w') as stream:
            json.dump(value, stream, indent=2)
            stream.write('\n')
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, path)
        fd = os.open(path.parent, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    finally:
        temp.unlink(missing_ok=True)


def main():
    require(sys.argv[1:] in [[], ['--verify-only']])
    verify = bool(sys.argv[1:])
    require(os.getuid() == 0 and socket.gethostname() == 'dg-nxttrack-01')
    require(digest(trusted(HELPER)) == HELPER_HASH)
    helper = load_module(HELPER)
    policy_path = SITE / 'protected-deploy.json'
    policy = private_json(policy_path)
    require(policy['allowedConfigIds'] == IDS + ([CONFIG] if verify else []))
    require(helper.read_policy() == policy)
    old_path = SITE / 'configs' / OLD / 'runtime.json'
    old_hash = digest(old_path)
    prior_hashes = {identifier: digest(trusted(SITE / 'configs' / identifier / 'runtime.json'))
                    for identifier in IDS}
    old_values = private_json(old_path)
    old_manifest = private_json(Path('/var/lib/milobingo-v5-private-broadcast-r2/fixture.json'))
    manifest = private_json(Path('/var/lib/milobingo-v5-private-broadcast-r3/fixture.json'))
    values = replacement(old_values, old_manifest, manifest, int(time.time() * 1000))
    helper.broadcast_rehearsal_configuration(values)
    legacy = load_module(Path('/usr/local/libexec/dg-milobingo-deploy-helper'))
    new_policy = copy.deepcopy(policy)
    new_policy['allowedConfigIds'] = IDS + [CONFIG]
    directory = SITE / 'configs' / CONFIG
    if verify:
        actual = private_json(directory / 'runtime.json')
        require(actual == values)
        helper.read_bundle(CONFIG, '0' * 40, '1-1', legacy, policy)
    else:
        locks = []
        for name in ['/run/lock/dg-build.lock', '/run/lock/milobingo-staging.deploy.lock']:
            fd = os.open(name, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            locks.append(fd)
        require(private_json(policy_path) == policy and digest(old_path) == old_hash
                and digest(HELPER) == HELPER_HASH)
        backup = SITE / 'v5-plingo-repeat-config-backup-20261215'
        backup.mkdir(mode=0o700)
        atomic(backup / 'protected-deploy.json', policy)
        directory.mkdir(mode=0o700)
        try:
            atomic(directory / 'runtime.json', values)
            helper.read_bundle(CONFIG, '0' * 40, '1-1', legacy, new_policy)
            atomic(policy_path, new_policy)
            require(helper.read_policy() == new_policy)
        except BaseException:
            atomic(policy_path, policy)
            (directory / 'runtime.json').unlink(missing_ok=True)
            directory.rmdir()
            raise
    require(digest(old_path) == old_hash and digest(HELPER) == HELPER_HASH
            and all(digest(SITE / 'configs' / identifier / 'runtime.json') == value
                    for identifier, value in prior_hashes.items()))
    print(json.dumps({'verified': True, 'installed': not verify, 'site': 'milobingo-staging',
        'configId': CONFIG, 'gameId': GAME, 'previousBundleUnchanged': True, 'allPreviousBundlesUnchanged': True,
        'brokerCodeUnchanged': True, 'providerSettingsUnchanged': True,
        'serviceRestarted': False, 'productionChanged': False, 'credentialsPrinted': False}))


if __name__ == '__main__':
    try:
        main()
    except BaseException:
        print('Private repetition configuration not confirmed; inspect the owned backup.', file=sys.stderr)
        sys.exit(1)
