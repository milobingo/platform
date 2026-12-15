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
PATHS = ('/usr/local/libexec/dg-milo-deploy-helper', '/usr/local/bin/dg-milo-deploy',
         '/etc/sudoers.d/milobingo-protected-deploy', SITE + '/protected-deploy.json')
def require(ok):
    if not ok:
        raise ValueError('Reviewed private staging installation refused')
def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def private_json(path):
    info = path.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1 and not info.st_mode & 0o077)
    return json.loads(path.read_text())
def module(path):
    loader = importlib.machinery.SourceFileLoader('v5_reviewed_helper_' + str(os.getpid()), str(path))
    spec = importlib.util.spec_from_loader(loader.name, loader)
    result = importlib.util.module_from_spec(spec)
    loader.exec_module(result)
    return result
def atomic(path, data, mode):
    temporary = path.with_name(path.name + '.v5-' + str(os.getpid()))
    fd = os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, mode)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, path)
def main():
    require(os.getuid() == 0 and socket.gethostname() == 'dg-nxttrack-01' and len(sys.argv) == 2)
    root = Path(sys.argv[1]).resolve()
    require(str(root) == '/tmp/vlampie-v5-protected-review-20261215')
    manifest = json.loads((root / 'manifest.json').read_text())
    require(manifest['site'] == 'milobingo-staging' and manifest['policyComplete'] is True and manifest['installed'] is False)
    for path, entry in manifest['files'].items():
        source = root / path.lstrip('/')
        require(source.is_file() and not source.is_symlink() and digest(source) == entry['sha256'])
    legacy = Path('/usr/local/libexec/dg-milobingo-deploy-helper')
    require(digest(legacy) == LEGACY_HASH and digest(PATHS[0]) == OLD_HELPER_HASH)
    current = private_json(Path(SITE) / 'protected-deploy.json')
    policy = json.loads((root / PATHS[-1].lstrip('/')).read_text())
    require(current['allowedConfigIds'] == [OLD] and policy['allowedConfigIds'] == [OLD, CONFIG])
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
    subprocess.run(['/usr/sbin/visudo', '-c', '-f', str(root / PATHS[2].lstrip('/'))], check=True, stdout=subprocess.DEVNULL)
    locks = []
    for lock in ['/run/lock/dg-build.lock', '/run/lock/milobingo-staging.deploy.lock']:
        fd = os.open(lock, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        locks.append(fd)
    backup = Path(SITE) / 'v5-broker-backup-20261215'
    backup.mkdir(mode=0o700)
    originals = {}
    for index, name in enumerate(PATHS):
        path = Path(name)
        require(path.is_file() and not path.is_symlink() and path.stat().st_uid == 0)
        originals[name] = (path.read_bytes(), path.stat().st_mode & 0o777)
        fd = os.open(backup / str(index), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, 'wb') as stream:
            stream.write(originals[name][0])
    directory = Path(SITE) / 'configs' / CONFIG
    directory.mkdir(mode=0o700)
    atomic(directory / 'runtime.json', (json.dumps(values, indent=2) + '\n').encode(), 0o600)
    # Validate the new bundle against the unchanged legacy infrastructure parser.
    helper.read_bundle(CONFIG, '0' * 40, '1-1', module(legacy), policy)
    installed = []
    try:
        for name in PATHS:
            entry = manifest['files'][name]
            atomic(Path(name), (root / name.lstrip('/')).read_bytes(), int(entry['mode'], 8))
            installed.append(name)
        require(digest(legacy) == LEGACY_HASH)
        subprocess.run(['/usr/sbin/visudo', '-c', '-f', PATHS[2]], check=True, stdout=subprocess.DEVNULL)
    except BaseException:
        for name in reversed(installed):
            atomic(Path(name), *originals[name])
        raise
    print(json.dumps({'installed': True, 'site': 'milobingo-staging', 'configId': CONFIG,
        'legacyHelperUnchanged': True, 'serviceRestarted': False, 'productionChanged': False,
        'fixtureGameId': rehearsal['gameId'], 'credentialsPrinted': False}))
if __name__ == '__main__':
    try:
        main()
    except BaseException:
        print('V5 staging installation not confirmed; inspect protected backup and locks. No credentials printed.', file=sys.stderr)
        sys.exit(1)
