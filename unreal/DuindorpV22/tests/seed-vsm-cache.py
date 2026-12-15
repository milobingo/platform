#!/usr/bin/env python3
"""Copy an immutable private cache snapshot into a new offline-only runtime."""
import os
import pathlib
import shutil
import stat
import sys

allowed = {'/tmp/vlampie-v5-vsm-ab-' + name + '-20261215' for name in ['baseline1', 'no-coarse', 'baseline2']}
runtime, seed = map(pathlib.Path, sys.argv[1:])
if os.getuid() != 1000 or str(runtime) not in allowed or str(seed) != '/tmp/vlampie-v5-vsm-ab-tools-20261215/ddc-seed':
    raise ValueError('Only the fixed offline A/B cache can be seeded')
total = 0
for base in [runtime, seed]:
    info = base.lstat()
    if base.is_symlink() or not base.is_dir() or info.st_uid != 1000 or info.st_mode & 0o777 != 0o700 or base.resolve() != base:
        raise ValueError('Private cache ownership differs')
for path in seed.rglob('*'):
    info = path.lstat()
    if info.st_uid != 1000 or path.is_symlink() or (info.st_mode & 0o777) != (0o700 if path.is_dir() else 0o600) or (not path.is_dir() and (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1)):
        raise ValueError('A cache entry is not a private regular file or directory')
    total += info.st_size if path.is_file() else 0
if total > 512 * 1024 * 1024 or total == 0 or (runtime / 'ddc').exists():
    raise ValueError('Cache seed is empty, oversized, or already present')
shutil.copytree(seed, runtime / 'ddc')
print('Private offline cache snapshot copied; no engine or session started', flush=True)
