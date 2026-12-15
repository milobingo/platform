#!/usr/bin/env python3
"""Copy an immutable private cache snapshot into a new offline-only runtime."""
import os
import hashlib
import json
import pathlib
import shutil
import stat
import sys

def cache_manifest(base, owner=1000):
    info = base.lstat()
    if base.is_symlink() or not base.is_dir() or info.st_uid != owner or info.st_mode & 0o777 != 0o700 or base.resolve() != base:
        raise ValueError('Private cache ownership differs')
    total, files = 0, []
    for path in sorted(base.rglob('*')):
        info = path.lstat()
        if info.st_uid != owner or path.is_symlink() or (info.st_mode & 0o777) != (0o700 if path.is_dir() else 0o600) or (not path.is_dir() and (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1)):
            raise ValueError('A cache entry is not a private regular file or directory')
        if path.is_file():
            total += info.st_size
            if total > 512 * 1024 * 1024:
                raise ValueError('Cache seed exceeds its bound')
            files.append({'path': path.relative_to(base).as_posix(), 'bytes': info.st_size, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})
    if total == 0:
        raise ValueError('The cache seed is empty')
    return {'version': 1, 'bytes': total, 'files': files, 'treeSha256': hashlib.sha256(json.dumps(files, separators=(',', ':')).encode()).hexdigest()}


def main():
    allowed = {'/tmp/vlampie-v5-vsm-ab-' + name + '-20261215' for name in ['baseline1', 'no-coarse', 'baseline2']}
    runtime, seed = map(pathlib.Path, sys.argv[1:])
    if os.getuid() != 1000 or str(runtime) not in allowed or str(seed) != '/tmp/vlampie-v5-vsm-ab-tools-20261215/ddc-seed':
        raise ValueError('Only the fixed offline A/B cache can be seeded')
    info = runtime.lstat()
    if runtime.is_symlink() or not runtime.is_dir() or info.st_uid != 1000 or info.st_mode & 0o777 != 0o700 or runtime.resolve() != runtime or (runtime / 'ddc').exists():
        raise ValueError('The offline runtime is not new and private')
    before = cache_manifest(seed)
    shutil.copytree(seed, runtime / 'ddc')
    after, copied = cache_manifest(seed), cache_manifest(runtime / 'ddc')
    if before != after or before != copied:
        raise ValueError('The private cache source or copy changed; no engine may start')
    value = {'version': 1, 'source': before, 'sourceAfterSha256': after['treeSha256'], 'copySha256': copied['treeSha256'], 'equal': True, 'sessionStarted': False, 'network': False}
    fd = os.open(runtime / 'vsm-cache-proof.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'w') as stream:
        json.dump(value, stream, separators=(',', ':'))
        stream.flush()
        os.fsync(stream.fileno())
    print(json.dumps({key: value[key] for key in ['version', 'equal', 'sourceAfterSha256', 'copySha256', 'sessionStarted', 'network']}), flush=True)


if __name__ == '__main__':
    main()
