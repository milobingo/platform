#!/usr/bin/env python3
"""Prepare private offline A/B launchers. Never starts a process or a session."""
import argparse
import hashlib
import json
import os
import pathlib

BUILD = 'a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0'
LAUNCHER = '1276d2aa87b3fd93fa6337ebd720f17b465c29f1f009b4690364d36e099b33b7'
INDEX = '31c6b626749b2b2cfba114eac442af7df12157ab998bfb044280a485794063ed'
FAKE_GAME = '872ae65a-5e20-42f2-9ece-3dbe63e1101a'
BUNDLE = '/tmp/vlampie-v5-vervolg-20261215/project'
LOADER = '/tmp/vlampie-v5-vulkan-loader-20261215/deps/usr/lib/x86_64-linux-gnu'
TOOLS = '/tmp/vlampie-v5-vsm-ab-tools-20261215'
CVAR = '-ini:Engine:[SystemSettings]:r.Shadow.Virtual.NonNanite.IncludeInCoarsePages=0'
QUERY = 'r.Shadow.Virtual.NonNanite.IncludeInCoarsePages'


def make_launchers(source, fixture_bytes):
    if hashlib.sha256(source).hexdigest() != LAUNCHER or hashlib.sha256(fixture_bytes).hexdigest() != INDEX:
        raise ValueError('The verified launcher or offline fixture changed')
    fixture = json.loads(fixture_bytes)
    if fixture.get('isolatedFixture') is not True or fixture.get('officialServerResult') is not False or len(fixture['cases']) != 1 or any(c['request']['canonical']['gameId'] != FAKE_GAME or c['request']['canonical'].get('gameCode') != 'case' or c['request']['canonical'].get('durationSeconds') != 60 or c.get('geometry', {}).get('frameCount') != 2460 for c in fixture['cases']):
        raise ValueError('Only the derived82-second offline fake Case can be used')
    text = source.decode()
    marker = " -ResX=1280 -ResY=720 '-ExecCmds=t.MaxFPS 30' -stdout -FullStdOutLogOutput \\\n"
    if text.count(marker) != 1 or text.count('v5_extra=()\n') != 1:
        raise ValueError('The pinned launcher shape changed')
    phases = []
    for label, candidate in [('baseline1', False), ('no-coarse', True), ('baseline2', False)]:
        runtime = '/tmp/vlampie-v5-vsm-ab-' + label + '-20261215'
        fixed = 'set -- ' + BUNDLE + ' ' + runtime + ' ' + LOADER + ' --private-file-cache\n'
        content = text.replace('set -euo pipefail\n', 'set -euo pipefail\n' + fixed, 1)
        content = content.replace('v5_extra=()\n', 'python3 "$(dirname -- "$0")/seed-vsm-cache.py" "$v5_runtime" "$(dirname -- "$0")/ddc-seed"\nv5_extra=()\n', 1)
        if candidate:
            content = content.replace(marker, " '" + CVAR + "' \\\n" + marker, 1)
        # A bare console-variable name reads its actual resolved value. The
        # identical diagnostic query does not add another A/B setting.
        content = content.replace("'-ExecCmds=t.MaxFPS 30'", "'-ExecCmds=t.MaxFPS 30," + QUERY + "'", 1)
        phases.append({'label': label, 'runtime': runtime, 'candidate': candidate, 'source': content})
    return phases


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fixture-index', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    root = pathlib.Path(__file__).resolve().parents[3]
    phases = make_launchers((root / 'unreal/DuindorpV22/Start-Private-Rehearsal.sh').read_bytes(), pathlib.Path(args.fixture_index).read_bytes())
    output = pathlib.Path(args.output)
    if not output.is_absolute() or output.resolve() != output:
        raise ValueError('The private preparation path must be absolute and canonical')
    output.mkdir(mode=0o700)
    if output.is_symlink() or output.stat().st_uid != os.getuid() or output.stat().st_mode & 0o777 != 0o700:
        raise ValueError('A new owned private output directory is required')
    files = []
    for phase in phases:
        target = output / ('Launch-' + phase['label'] + '.sh')
        target.write_text(phase.pop('source'))
        target.chmod(0o700)
        phase['launcherSha256'] = hashlib.sha256(target.read_bytes()).hexdigest()
        files.append({'path': target.name, 'sha256': phase['launcherSha256']})
    for src, name in [('unreal/DuindorpV22/tests/seed-vsm-cache.py', 'seed-vsm-cache.py'), ('unreal/DuindorpV22/tests/run-isolated-vsm-phase.py', 'run-isolated-vsm-phase.py'), ('unreal/DuindorpV22/tests/prepare-isolated-vsm-geometry.mjs', 'prepare-isolated-vsm-geometry.mjs'), ('unreal/DuindorpV22/tests/native-protocol-rehearsal.py', 'native-protocol-rehearsal.py'), ('unreal/DuindorpV22/runtime-deps/dependency-manifest.json', 'runtime-deps/dependency-manifest.json')]:
        target = output / name
        target.parent.mkdir(mode=0o700, exist_ok=True)
        target.write_bytes((root / src).read_bytes())
        target.chmod(0o600)
        files.append({'path': name, 'sha256': hashlib.sha256(target.read_bytes()).hexdigest()})
    target = output / 'fixture-index.json'
    target.write_bytes(pathlib.Path(args.fixture_index).read_bytes())
    target.chmod(0o600)
    files.append({'path': target.name, 'sha256': INDEX})
    plan = {'version': 1, 'mode': 'offline-case-vsm-ab', 'gameId': FAKE_GAME, 'environment': 'staging', 'nativeBuildSha256': BUILD, 'originalLauncherSha256': LAUNCHER, 'fixtureIndexSha256': INDEX, 'geometrySeconds': 82, 'postEndWarningWindowMs': 10000, 'readOnlyConsoleQuery': QUERY, 'podToolsPath': TOOLS, 'phases': phases, 'files': files, 'sessionStarted': False, 'api': False, 'whip': False, 'localAudio': False, 'officialServerResult': False, 'programmeReceived': False, 'candidateVerified': False}
    target = output / 'plan.json'
    target.write_text(json.dumps(plan, indent=2) + '\n')
    target.chmod(0o600)
    print(json.dumps(plan))


if __name__ == '__main__':
    main()
