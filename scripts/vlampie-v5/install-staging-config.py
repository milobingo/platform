#!/usr/bin/python3 -I
"""Install the reviewed optional rehearsal gate, without restarting an app.

Run only through the existing authorized root SSH account, after rendering
infra/protected/render-deployer.py and reviewing the offline security tests.
No credentials are read from arguments or printed. Existing bundles are sealed.
"""
import fcntl
import hashlib
import importlib.machinery
import importlib.util
import json
import os
from pathlib import Path
import pwd
import socket
import stat
import subprocess
import sys

SITE = '/etc/dg-sites/milobingo-staging'
CONFIG = 'staging-vlampie-v5-2026-12-15'
OLD = 'staging-2026-11-11-v2'
LEGACY_HASH = 'ce93bfeffa573616394d1f28dc5dd101bc7e0ce076b7bf25b35a38827ed9aba8'
OLD_HELPER_HASH = '4afcc454f95efb00e44991b587fbccbf539dcc63385e741f4e9adce5fabaac48'
REVIEWED_HELPER_HASH = 'd6ce4b52d6bdd4a4835995311e6c0f9bc0d51d1d499260624551aeb717cd6e99'
REVIEWED_MANIFEST_HASH = 'b8027986f549e891cfe11273d352ea33bbb3aebf3d7408b7a11d956062d327b5'
PATHS = ('/usr/local/libexec/dg-milo-deploy-helper', '/usr/local/bin/dg-milo-deploy',
         '/etc/sudoers.d/milobingo-protected-deploy', SITE + '/protected-deploy.json')
def require(ok):
    if not ok:
        raise ValueError('Reviewed private staging installation refused')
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
def private_json(path):
    trusted(path)
    info = path.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1 and not info.st_mode & 0o077)
    return json.loads(path.read_text())
def module(path):
    trusted(path)
    loader = importlib.machinery.SourceFileLoader('v5_reviewed_helper_' + str(os.getpid()), str(path))
    spec = importlib.util.spec_from_loader(loader.name, loader)
    result = importlib.util.module_from_spec(spec)
    loader.exec_module(result)
    return result
def atomic(path, data, mode):
    temporary = path.with_name(path.name + '.v5-' + str(os.getpid()))
    fd = os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, mode)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
        directory_fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            os.fsync(directory_fd)
        finally:
            os.close(directory_fd)
    finally:
        temporary.unlink(missing_ok=True)
def apply_reviewed(root, manifest, values, helper, policy, legacy, backup, directory, paths=PATHS):
    originals = {}
    for name in paths:
        path = Path(name)
        require(path.is_file() and not path.is_symlink())
        originals[name] = (path.read_bytes(), path.stat().st_mode & 0o777)
    installed, backup_created, directory_created = [], False, False
    try:
        backup.mkdir(mode=0o700)
        backup_created = True
        for index, name in enumerate(paths):
            fd = os.open(backup / str(index), os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
            with os.fdopen(fd, 'wb') as stream:
                stream.write(originals[name][0])
                stream.flush()
                os.fsync(stream.fileno())
        directory.mkdir(mode=0o700)
        directory_created = True
        atomic(directory / 'runtime.json', (json.dumps(values, indent=2) + '\n').encode(), 0o600)
        helper.read_bundle(CONFIG, '0' * 40, '1-1', module(legacy), policy)
        for name in paths:
            entry = manifest['files'][name]
            atomic(Path(name), (root / name.lstrip('/')).read_bytes(), int(entry['mode'], 8))
            installed.append(name)
        require(digest(legacy) == LEGACY_HASH)
        subprocess.run(['/usr/sbin/visudo', '-c', '-f', paths[2]], check=True, stdout=subprocess.DEVNULL)
    except BaseException:
        # If restoration itself fails, preserve the private backup for recovery.
        for name in reversed(installed):
            atomic(Path(name), *originals[name])
        if directory_created:
            (directory / 'runtime.json').unlink(missing_ok=True)
            directory.rmdir()
        if backup_created:
            for index in range(len(paths)):
                (backup / str(index)).unlink(missing_ok=True)
            backup.rmdir()
        raise
def main():
    verify_only = len(sys.argv) == 3 and sys.argv[2] == '--verify-only'
    require(os.getuid() == 0 and socket.gethostname() == 'dg-nxttrack-01' and (len(sys.argv) == 2 or verify_only))
    root = Path(sys.argv[1])
    require(str(root) == SITE + '/v5-review-20261215')
    trusted(root, directory=True)
    require(not root.stat().st_mode & 0o077)
    manifest = private_json(root / 'manifest.json')
    require(digest(root / 'manifest.json') == REVIEWED_MANIFEST_HASH)
    require(manifest['site'] == 'milobingo-staging' and manifest['policyComplete'] is True and manifest['installed'] is False)
    for path, entry in manifest['files'].items():
        source = root / path.lstrip('/')
        trusted(source)
        require(digest(source) == entry['sha256'])
    require(digest(root / PATHS[0].lstrip('/')) == REVIEWED_HELPER_HASH)
    legacy = Path('/usr/local/libexec/dg-milobingo-deploy-helper')
    require(digest(legacy) == LEGACY_HASH and digest(PATHS[0]) == (REVIEWED_HELPER_HASH if verify_only else OLD_HELPER_HASH))
    current = private_json(Path(SITE) / 'protected-deploy.json')
    policy = json.loads((root / PATHS[-1].lstrip('/')).read_text())
    require(current['allowedConfigIds'] == ([OLD, CONFIG] if verify_only else [OLD]) and policy['allowedConfigIds'] == [OLD, CONFIG])
    for name, identity in policy['accounts'].items():
        user = pwd.getpwnam(name)
        require(identity == {'uid': user.pw_uid, 'gid': user.pw_gid})
    fixture = private_json(Path('/var/lib/milobingo-v5-rehearsal/fixture.json'))
    require(fixture['status'] in ['prepared', 'ready'] and len(fixture['accounts']) == 3)
    rehearsal = {'version': 1, 'enabled': True, 'environment': 'https://milo-staging.dgwebservices.nl',
                 'gameId': fixture['gameId'], 'ownerId': fixture['accounts'][0]['id'], 'profile': 'duindorp-v22'}
    helper = module(root / PATHS[0].lstrip('/'))
    values = private_json(Path(SITE) / 'configs' / OLD / 'runtime.json')
    require('VLAMPIE_V5_REHEARSAL' not in values)
    values['VLAMPIE_V5_REHEARSAL'] = json.dumps(rehearsal, separators=(',', ':'))
    helper.rehearsal_configuration(values)
    if verify_only:
        for name in PATHS:
            trusted(Path(name))
            require(digest(name) == manifest['files'][name]['sha256'])
        helper.read_bundle(CONFIG, '0' * 40, '1-1', module(legacy), current)
        print(json.dumps({'verified': True, 'site': 'milobingo-staging', 'configId': CONFIG,
            'legacyHelperUnchanged': True, 'serviceRestarted': False, 'productionChanged': False,
            'reviewRootOnly': True, 'reviewManifestPinned': True, 'credentialsPrinted': False}))
        return
    subprocess.run(['/usr/sbin/visudo', '-c', '-f', str(root / PATHS[2].lstrip('/'))], check=True, stdout=subprocess.DEVNULL)
    locks = []
    for lock in ['/run/lock/dg-build.lock', '/run/lock/milobingo-staging.deploy.lock']:
        fd = os.open(lock, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        locks.append(fd)
    for name in PATHS:
        trusted(Path(name))
    backup = Path(SITE) / 'v5-broker-backup-20261215'
    directory = Path(SITE) / 'configs' / CONFIG
    apply_reviewed(root, manifest, values, helper, policy, legacy, backup, directory)
    print(json.dumps({'installed': True, 'site': 'milobingo-staging', 'configId': CONFIG,
        'legacyHelperUnchanged': True, 'serviceRestarted': False, 'productionChanged': False,
        'fixtureGameId': rehearsal['gameId'], 'credentialsPrinted': False}))
if __name__ == '__main__':
    try:
        main()
    except BaseException:
        print('V5 staging installation not confirmed; inspect protected backup and locks. No credentials printed.', file=sys.stderr)
        sys.exit(1)
