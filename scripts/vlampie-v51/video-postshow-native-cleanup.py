#!/usr/bin/env python3
"""Inspect or SIGTERM one exact postshow child. No name/group/force killing.

Default inspection is read only. It never accepts a live staging runtime.
Termination additionally requires the inspected identity hash and a Linux pidfd.
This tool has not been run against the active staging renderer.
"""
import argparse
import hashlib
import json
import os
import pathlib
import select
import signal

PROJECT = '/tmp/vlampie-v51-native-20261216/project'
ENGINE = '/workspace/Vlampie/apps/UE_5.9.0-preview-2/Engine/Binaries/Linux/UnrealEditor'
BUILD = '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6'
RUNTIMES = {key: '/tmp/vlampie-v51-video-B5-original-A-queue32-' + key + '-grand-case82-20261216' for key in ['cold', 'warm']}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def process_start_ticks(raw):
    # Field22, after the parenthesised comm (which itself can contain spaces).
    tail = raw[raw.rfind(')') + 2:].split()
    require(len(tail) > 19 and tail[19].isdigit(), 'Missing stable process start ticks')
    return int(tail[19])


def owned_identity(intent, runtime, *, actual_pid, actual_uid, actual_start_ticks, actual_argv, actual_exe):
    require(runtime in RUNTIMES.values(), 'Only exact isolated cold/warm postshow runtimes are permitted')
    require(intent.get('version') == 1 and intent.get('nativeBuildSha256') == BUILD and intent.get('api') is False and intent.get('officialServerResult') is False and intent.get('localAudio') is False, 'Not the preserved offline B5 diagnostic intent')
    require(type(intent.get('pid')) is int and intent['pid'] > 1 and intent['pid'] == actual_pid and actual_uid == 1000 and type(actual_start_ticks) is int and actual_start_ticks > 0, 'Wrong child identity or owner')
    argv = intent.get('argv')
    require(isinstance(argv, list) and all(isinstance(item, str) and '\0' not in item for item in argv) and argv == actual_argv and actual_exe == ENGINE, 'The actual command or executable differs')
    require(argv[:2] == [ENGINE, PROJECT + '/DuindorpLive.uproject'], 'Wrong isolated native project')
    for value in ['-game', '-VlampiePlatformV5', '-VlampieV51Diagnostics', '-VlampieV51ShadowQueue', '-nosound',
                  '-VlampiePlatformDirectory=' + runtime + '/ipc',
                  '-VlampiePlatformCaptureDirectory=' + runtime + '/capture',
                  '-VlampiePlatformPreviewCaptureDirectory=' + runtime + '/preview-capture']:
        require(argv.count(value) == 1, 'Required exact offline flag is missing or duplicated')
    for prefix in ['-VlampiePlatformDirectory=', '-VlampiePlatformCaptureDirectory=', '-VlampiePlatformPreviewCaptureDirectory=']:
        require(sum(arg.startswith(prefix) for arg in argv) == 1, 'Ambiguous native runtime binding')
    value = {'version': 1, 'runtime': runtime, 'pid': actual_pid, 'uid': actual_uid, 'startTicks': actual_start_ticks,
             'nativeBuildSha256': BUILD, 'commandSha256': hashlib.sha256(json.dumps(argv, separators=(',', ':')).encode()).hexdigest()}
    value['identitySha256'] = hashlib.sha256(json.dumps(value, separators=(',', ':')).encode()).hexdigest()
    return value


def inspect(runtime):
    require(os.getuid() == 1000, 'Run only as the studio user')
    root = pathlib.Path(runtime)
    require(root.resolve() == root and not root.is_symlink() and root.is_dir() and root.stat().st_uid == 1000 and root.stat().st_mode & 0o077 == 0, 'Private canonical postshow runtime required')
    intent_path = root / 'intent.json'
    stat = intent_path.stat()
    require(not intent_path.is_symlink() and stat.st_uid == 1000 and stat.st_mode & 0o077 == 0 and stat.st_nlink == 1 and stat.st_size < 65536, 'Private own diagnostic intent required')
    intent = json.loads(intent_path.read_text())
    require(type(intent.get('pid')) is int and intent['pid'] > 1, 'Invalid own diagnostic child')
    proc = pathlib.Path('/proc') / str(intent['pid'])
    before = process_start_ticks((proc / 'stat').read_text())
    argv = (proc / 'cmdline').read_bytes().rstrip(b'\0').decode().split('\0')
    identity = owned_identity(intent, runtime, actual_pid=intent['pid'], actual_uid=proc.stat().st_uid,
                              actual_start_ticks=before, actual_argv=argv, actual_exe=os.readlink(proc / 'exe'))
    require(process_start_ticks((proc / 'stat').read_text()) == before, 'Process identity changed during inspection')
    return identity


def terminate_owned(identity, *, inspect_again=inspect, open_pidfd=None, send_signal=None, wait_exit=None, close_fd=None):
    if open_pidfd is None or send_signal is None:
        require(hasattr(os, 'pidfd_open') and hasattr(signal, 'pidfd_send_signal'), 'A PID-stable Linux pidfd is required; no PID-only fallback')
    open_pidfd = open_pidfd or (lambda pid: os.pidfd_open(pid, 0))
    send_signal = send_signal or signal.pidfd_send_signal
    wait_exit = wait_exit or (lambda fd: bool(select.select([fd], [], [], 45)[0]))
    close_fd = close_fd or os.close
    fd = open_pidfd(identity['pid'])
    try:
        require(inspect_again(identity['runtime']) == identity, 'Process changed before signalling')
        send_signal(fd, signal.SIGTERM)
        return bool(wait_exit(fd))
    finally:
        close_fd(fd)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--profile', required=True, choices=['cold', 'warm'])
    parser.add_argument('--sigterm-own', metavar='INSPECTED_IDENTITY_SHA256')
    args = parser.parse_args()
    runtime = RUNTIMES[args.profile]
    identity = inspect(runtime)
    if args.sigterm_own is None:
        print(json.dumps({**identity, 'inspectionOnly': True, 'signalSent': False, 'forceKill': False}))
        return
    require(args.sigterm_own == identity['identitySha256'], 'Inspect again: the exact PID/startticks/command hash is required')
    exited = terminate_owned(identity)
    print(json.dumps({**identity, 'inspectionOnly': False, 'signalSent': 'SIGTERM', 'exited': exited,
                      'forceKill': False, 'openRecovery': None if exited else 'The own diagnostic did not exit within45s; preserved, no further signal sent.'}))


if __name__ == '__main__':
    main()
