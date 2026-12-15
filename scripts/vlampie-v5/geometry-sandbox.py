#!/usr/bin/env python3
"""Linux-only resource/network boundary for the pinned, geometry-only Node exporter.

No shell, provider, inherited environment or standalone Python showrunner is used.
The seccomp filter survives execve and blocks all socket creation/operations.
"""
import ctypes
import errno
import os
import platform
import resource
import sys


def main():
    if len(sys.argv) != 4 or platform.system() != 'Linux':
        raise ValueError('Use the private Linux geometry worker.')
    node, source, output = sys.argv[1:]
    if any(not os.path.isabs(p) or os.path.realpath(p) != p for p in (node, source, output)):
        raise ValueError('Geometry sandbox requires canonical absolute paths.')
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_CPU, (100, 105))
    resource.setrlimit(resource.RLIMIT_FSIZE, (268435456, 268435456))
    resource.setrlimit(resource.RLIMIT_NOFILE, (64, 64))
    # V8 reserves a large virtual address cage. The bounded old-space flag below,
    # a 2 GiB data/RSS-allocation ceiling and the wall timeout bound this process.
    resource.setrlimit(resource.RLIMIT_DATA, (2147483648, 2147483648))
    arch = platform.machine()
    if arch == 'x86_64':
        audit_arch = 0xc000003e
        denied = [41, 42, 43, 44, 45, 46, 47, 49, 50, 51, 52, 53, 54, 55, 288, 299, 307]
    elif arch == 'aarch64':
        audit_arch = 0xc00000b7
        denied = list(range(198, 213)) + [242, 243, 269]
    else:
        raise ValueError('The geometry sandbox has no reviewed syscall table for this CPU.')

    class Filter(ctypes.Structure):
        _fields_ = [('code', ctypes.c_ushort), ('jt', ctypes.c_ubyte), ('jf', ctypes.c_ubyte), ('k', ctypes.c_uint)]

    class Program(ctypes.Structure):
        _fields_ = [('len', ctypes.c_ushort), ('filter', ctypes.POINTER(Filter))]

    # Kill foreign ABI calls; x32 syscall numbers cannot bypass the deny list.
    rules = [(0x20, 0, 0, 4), (0x15, 1, 0, audit_arch), (0x06, 0, 0, 0x80000000),
             (0x20, 0, 0, 0), (0x35, 0, 1, 0x40000000), (0x06, 0, 0, 0x80000000)]
    for call in denied:
        rules.extend([(0x15, 0, 1, call), (0x06, 0, 0, 0x00050000 | errno.EPERM)])
    rules.append((0x06, 0, 0, 0x7fff0000))
    filters = (Filter * len(rules))(*(Filter(*r) for r in rules))
    program = Program(len(rules), filters)
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.prctl(38, 1, 0, 0, 0) != 0 or libc.prctl(22, 2, ctypes.byref(program), 0, 0) != 0:
        raise OSError(ctypes.get_errno(), 'Geometry network isolation could not be installed.')
    args = [node, '--max-old-space-size=512', '--permission', '--allow-fs-read=' + source,
            '--allow-fs-write=' + output, source + '/show/export-v5.cjs', output + '/geometry']
    os.execve(node, args, {})


if __name__ == '__main__':
    try:
        main()
    except Exception:
        sys.stderr.write('Private geometry isolation failed; no artifact was published.\n')
        sys.exit(1)
