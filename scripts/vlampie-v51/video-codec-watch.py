#!/usr/bin/env python3
"""Wait for the local fictitious Case82, then compare actual NVENC/JPEG input.

No network, programme, provider or game API. Both receive the same existing
silent raw source concurrently. No official result is replayed.
"""
import argparse
import json
import os
import pathlib
import subprocess
import time


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime', required=True)
    args = parser.parse_args()
    root = pathlib.Path(args.runtime)
    if os.getuid() != 1000 or root.resolve() != root or not root.name.startswith('vlampie-v51-video-') or root.parent != pathlib.Path('/tmp'):
        raise ValueError('Only a private offline native diagnostic is supported')
    tools = pathlib.Path(__file__).parent
    deadline = time.monotonic() + 900
    while time.monotonic() < deadline:
        try:
            native = json.loads((root / 'ipc/response-v5.json').read_text())
            frame = json.loads((root / 'capture/frame.json').read_text())
            result = native.get('resultState', {})
            if result.get('gameCode') == 'case' and result.get('loaded') and result.get('released') and result.get('visible') and 0 <= result.get('frame', -1) < 60 and int(time.time() * 1000) - frame['capturedAt'] < 250:
                break
        except (FileNotFoundError, json.JSONDecodeError, KeyError):
            pass
        time.sleep(.02)
    else:
        raise RuntimeError('No fresh beginning of the offline Case82 before the bound')
    os.umask(0o077)
    expected = {key: frame[key] for key in ['gameId', 'engineId', 'generation', 'environment', 'nativeBuildSha256']}
    path = root / 'codec-expected.json'
    with path.open('x') as out:
        json.dump(expected, out)
    processes = []
    for kind, script in [('nvenc', 'video-nvenc-capture.py'), ('jpeg', 'video-jpeg-candidate.py')]:
        log = (root / ('codec-' + kind + '.log')).open('xb')
        command = ['python3', str(tools / script), '--capture', str(root / 'capture'), '--expected', str(path), '--output', str(root / ('codec-' + kind)), '--seconds', '83']
        child = subprocess.Popen(command, stdout=log, stderr=subprocess.STDOUT)
        processes.append((kind, child, log))
    results = {}
    for kind, child, log in processes:
        try:
            results[kind] = {'exitCode': child.wait(timeout=110)}
        except subprocess.TimeoutExpired:
            child.terminate()
            results[kind] = {'exitCode': child.wait(timeout=15), 'exceededBound': True}
        finally:
            log.close()
    with (root / 'codec-comparison-receipt.json').open('x') as out:
        json.dump({'version': 1, 'sourceCaptureId': frame['captureId'], 'beganAtNativeFrame': result['frame'], 'nativeBuildSha256': expected['nativeBuildSha256'], 'results': results, 'sameConcurrentSource': True, 'audio': False, 'network': False, 'receiverMeasured': False}, out, indent=2)


if __name__ == '__main__':
    main()
