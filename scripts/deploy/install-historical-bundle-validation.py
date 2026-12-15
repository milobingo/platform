#!/usr/bin/python3 -I
"""One fixed staging broker update; never deploy, restart or edit a bundle."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import signal
import socket
import stat
import subprocess
import sys
import time

sys.dont_write_bytecode = True
ROOT = Path('/etc/dg-sites/milobingo-staging')
PAYLOAD = Path('/opt/milobingo-protected-history-f42be21a/payload')
BACKUP = ROOT / 'historical-integrity-f42be21a-backup'
POLICY = ROOT / 'protected-deploy.json'
POLICY_HASH = 'c3d5acdc959dffb02399898e340a7c48731821b6e4d0a54851e5da2136379988'
CONFIG_IDS = ('staging-2026-11-11-v2', 'staging-vlampie-v5-2026-12-15',
    'staging-vlampie-v5-broadcast-2026-12-15',
    'staging-vlampie-v5-broadcast-r2-2026-12-15',
    'staging-vlampie-v5-broadcast-r3-2026-12-15')
ACCOUNTS = {'run-mil-stg': {'uid': 1001, 'gid': 1002},
    'build-mil-stg': {'uid': 990, 'gid': 983}, 'app-mil-stg': {'uid': 996, 'gid': 987}}
# path, old SHA, reviewed new SHA, unchanged final mode. No other write target.
FILES = (
    ('/usr/local/libexec/dg-milo-deploy-helper',
     '4ee049406a8014bb5fa7eb2fca5645635b128c32dec95741f4db6f7a214f747a',
     'f42be21a9334b0a991296a8c3388101e4f85122a8a0a844bf42ca216d4c7078f', 0o755),
    ('/usr/local/bin/dg-milo-deploy',
     '8bd8fe1f99bad0e9f08f54db0c3f986eb9e37e8e4c538d3d93efe574169bd9ae',
     '85d07634085d5582fafefe1c1bfba2db9c481250298844876d84492b6bbf471f', 0o755),
    ('/etc/sudoers.d/milobingo-protected-deploy',
     'ea87ebc57d4c42402b24acb3ccf8c424bbdf762297b900b7d520578ac43ef2f3',
     '890e2455d6d2545d4b46b9c359e14f99af2d124050c85a5e5c1cb90f46d80fa6', 0o440))
DEPENDENCIES = {
    '/usr/local/libexec/dg-milobingo-deploy-helper': 'ce93bfeffa573616394d1f28dc5dd101bc7e0ce076b7bf25b35a38827ed9aba8',
    '/usr/local/libexec/milo-protected-release-gate.mjs': '537ed06a96d51c06ae25b99f4d0a62e67b3b117f49c3c3eed8ccfc7bcfccaf2e',
    '/usr/local/libexec/milo-protected-extract-source.py': 'f3c014830bd6134cbbd2561a79163267509a270cab42f916f55a9b5373532e72',
    '/usr/local/libexec/milo-protected-lock-guardian.py': '5d5bbdc90bbb9ab6ea57514bcfd313de7f478323a6e36cd85a1f403730077c36'}


def require(ok, message='Fixed historical-bundle updater refused'):
    if not ok:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def trusted(path, directory=False):
    path = Path(path)
    require(path.is_absolute())
    for item in [*reversed(path.parents), path]:
        info = item.lstat()
        require(info.st_uid == 0 and not info.st_mode & 0o022 and not stat.S_ISLNK(info.st_mode))
    info = path.lstat()
    require(stat.S_ISDIR(info.st_mode) if directory else
        stat.S_ISREG(info.st_mode) and info.st_nlink == 1)
    return path


def atomic(path, data, mode):
    temporary = path.with_name('.' + path.name + '.history-f42-' + str(os.getpid()))
    fd = os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, mode)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(data)
            stream.flush()
            os.fchmod(stream.fileno(), mode)
            os.fsync(stream.fileno())
        os.replace(temporary, path)
        directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        temporary.unlink(missing_ok=True)


def transaction(changes, validate, write=atomic):
    """All three bytesets roll back on every ordinary failure, under caller locks."""
    originals = [(path, path.read_bytes(), stat.S_IMODE(path.stat().st_mode))
        for path, _data, _mode in changes]
    try:
        for path, data, mode in changes:
            write(path, data, mode)
        validate()
    except BaseException:
        # Also restores a write that failed after its rename. Never touches
        # policy, configurations, releases or the running service.
        blocked = signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGTERM, signal.SIGINT, signal.SIGHUP})
        try:
            for path, data, mode in reversed(originals):
                atomic(path, data, mode)
        finally:
            signal.pthread_sigmask(signal.SIG_SETMASK, blocked)
        raise


def idle():
    for proc in Path('/proc').iterdir():
        if not proc.name.isdigit():
            continue
        try:
            uid = proc.stat().st_uid
            comm = (proc / 'comm').read_text().strip()
        except (FileNotFoundError, ProcessLookupError):
            continue
        require(uid != 990, 'The isolated staging builder is active')
        require(uid != 1001 or comm in {'runsvc.sh', 'MainThread', 'Runner.Listener'},
            'The staging runner is not idle')


def preserved_state():
    policy_path = trusted(POLICY)
    require(stat.S_IMODE(policy_path.stat().st_mode) == 0o600)
    policy_bytes = policy_path.read_bytes()
    require(digest(policy_bytes) == POLICY_HASH, 'The existing policy changed')
    policy = json.loads(policy_bytes)
    require(policy['allowedConfigIds'] == list(CONFIG_IDS) and policy['accounts'] == ACCOUNTS)
    pins = {str(POLICY): digest(policy_bytes)}
    for path, expected in DEPENDENCIES.items():
        pins[path] = digest(trusted(path).read_bytes())
        require(pins[path] == expected, 'An installed dependency changed')
    for config_id in CONFIG_IDS:
        path = trusted(ROOT / 'configs' / config_id / 'runtime.json')
        require(stat.S_IMODE(path.stat().st_mode) == 0o600)
        pins[str(path)] = digest(path.read_bytes())
    current = Path('/srv/sites/milobingo-staging/current')
    require(current.is_symlink() and current.lstat().st_uid == 0)
    return {'pins': pins, 'current': os.readlink(current)}


def installed_state():
    hashes = []
    for name, old, new, mode in FILES:
        path = trusted(name)
        require(stat.S_IMODE(path.stat().st_mode) == mode)
        value = digest(path.read_bytes())
        require(value in {old, new}, 'An update target has unreviewed bytes')
        hashes.append(value)
    if hashes == [item[1] for item in FILES]:
        return 'original'
    if hashes == [item[2] for item in FILES]:
        return 'updated'
    raise ValueError('Partial historical-bundle installation requires explicit review')


def check_sudoers(path):
    subprocess.run(['/usr/sbin/visudo', '-c', '-f', str(path)], check=True,
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        timeout=10, env={'PATH': '/usr/sbin:/usr/bin:/sbin:/bin', 'LANG': 'C.UTF-8'})


def main(argv):
    require(argv in [['--verify-only'], ['--apply'], ['--rollback']])
    require(os.geteuid() == 0 and socket.gethostname() == 'dg-nxttrack-01')
    lock_fds = []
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
            lock_fds.append(fd)
        idle()
        before = preserved_state()
        state = installed_state()
        if argv == ['--verify-only']:
            print(json.dumps({'version': 1, 'state': state, 'changed': False, 'policyUnchanged': True}))
            return
        require(state == ('original' if argv == ['--apply'] else 'updated'))
        changes = []
        if argv == ['--apply']:
            trusted(PAYLOAD, directory=True)
            require(stat.S_IMODE(PAYLOAD.stat().st_mode) == 0o700
                and stat.S_IMODE(PAYLOAD.parent.stat().st_mode) == 0o700)
            for name, _old, new, mode in FILES:
                path = trusted(PAYLOAD / name.lstrip('/'))
                data = path.read_bytes()
                require(digest(data) == new and not path.stat().st_mode & 0o077)
                if name.endswith('deploy-helper') or name.endswith('dg-milo-deploy'):
                    compile(data, name, 'exec')
                changes.append((Path(name), data, mode))
            check_sudoers(PAYLOAD / FILES[2][0].lstrip('/'))
            BACKUP.mkdir(mode=0o700, exist_ok=False)
            for index, (name, old, _new, _mode) in enumerate(FILES):
                data = Path(name).read_bytes()
                require(digest(data) == old)
                atomic(BACKUP / str(index), data, 0o600)
            atomic(BACKUP / 'preserved.json', (json.dumps(before) + '\n').encode(), 0o600)
        else:
            trusted(BACKUP, directory=True)
            require(stat.S_IMODE(BACKUP.stat().st_mode) == 0o700)
            require(json.loads(trusted(BACKUP / 'preserved.json').read_text()) == before)
            for index, (name, old, _new, mode) in enumerate(FILES):
                path = trusted(BACKUP / str(index))
                require(stat.S_IMODE(path.stat().st_mode) == 0o600)
                data = path.read_bytes()
                require(digest(data) == old)
                changes.append((Path(name), data, mode))
        def verify():
            require(preserved_state() == before, 'Protected unrelated state changed')
            require(installed_state() == ('updated' if argv == ['--apply'] else 'original'))
            check_sudoers(FILES[2][0])
        transaction(changes, verify)
        result = {'version': 1, 'at': int(time.time() * 1000), 'operation': argv[0],
            'state': installed_state(), 'policyUnchanged': True, 'configurationsUnchanged': True,
            'currentUnchanged': before['current'], 'serviceRestarted': False,
            'helperSha256': digest(Path(FILES[0][0]).read_bytes()), 'backup': str(BACKUP)}
        print(json.dumps(result))
    finally:
        for fd in reversed(lock_fds):
            os.close(fd)


if __name__ == '__main__':
    os.umask(0o077)
    def interrupted(_signum, _frame):
        raise InterruptedError('Historical-bundle update interrupted')
    for signum in [signal.SIGTERM, signal.SIGINT, signal.SIGHUP]:
        signal.signal(signum, interrupted)
    try:
        main(sys.argv[1:])
    except Exception:
        print('Fixed historical-bundle update refused; no provider values logged.', file=sys.stderr)
        raise SystemExit(1)
