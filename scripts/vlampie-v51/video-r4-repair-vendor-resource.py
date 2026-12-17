#!/usr/bin/env python3
"""One exact adapter stop, then a separately fresh single start after its lease.

Default inspection is read-only. The installed adapter/helper/config stay byte
identical. No native/publisher restart, API, grant change or automatic retry.
"""
import argparse
import copy
import hashlib
import importlib.util
import json
import os
import pathlib
import subprocess
import threading
import time

D = pathlib.Path('/tmp/vlampie-v51-r4-artifact-alias-adapter-20261217')
R = pathlib.Path('/tmp/vlampie-v51-staging-full-show-r4-20261216')
BASE = D / 'repair-artifact-alias-paused.py'
BASE_SHA = 'f575a4a4ad0a3d4aef6045b1f25e508c757c4869af214f56e1270759be0f324b'
LEDGER = R / 'private/actual-eight-role-processes-after-artifact-alias.json'
LEDGER_SHA = '4f6ef0c3d41755a87429422c9a30665c10b911313785d82c27f48c70ab251187'
VENDOR = D / 'vendor/duindorp-v22-20261215/source-v22.json'
VENDOR_SHA = '8044c1aaf1933225cc7c7af385afd2e332e34f6a6b8622dab2b7efe9e7d6a8f9'
PROOF = D / 'vendor-resource-install-and-readonly-proof.json'
PROOF_SHA = '0668121a18253daa9a64e5f2c05e72d5a17a72f599ac60677e63307e773913b4'
WORK = R / 'private/artifact-alias-vendor-resource-repair-20261217'
GAMES = {'plingo', 'race', 'stack', 'wheel', 'case', 'pusher', 'midnight'}
OLD = {'pid': 273168, 'uid': 1000, 'startTicks': '258383036', 'cmdSha256': '927c8ffc998af019b7828feaa18e83911859095e60eb17712afbb09641cb1960'}
HISTORICAL = {'response-v5.json': '69ece5c39f7bcc03625b25849b01bf22d7bb9461d10ea5a80ffd4ee634800ee1', 'frame.json': 'efdbd156e8a969285c7983113e51e0e5a4b595e73dbf2001915748fec21507a5', 'platform-v5.json': 'df2faa7b7a47e61ac3ef7de9482f2e66019486f01cdf27dab81a0dd6306207a3'}


def require(value, message):
    if not value:
        raise ValueError(message)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def load_base():
    raw = BASE.read_bytes(); require(sha(raw) == BASE_SHA and BASE.resolve() == BASE, 'Reviewed neutral/process validator changed')
    spec = importlib.util.spec_from_file_location('r4_vendor_repair_base', BASE)
    h = importlib.util.module_from_spec(spec); exec(compile(raw, str(BASE), 'exec'), h.__dict__)
    h.private(BASE)
    return h


def validate_checkpoint(h, value, at, phase):
    require(value.get('profile') == 'vlampie-v51-r4-vendor-resource-' + phase + '-checkpoint', 'Exact resource-repair checkpoint required')
    h.validate_checkpoint({**value, 'profile': 'vlampie-v51-r4-artifact-alias-repair-checkpoint'}, at)
    if phase == 'stop':
        require(value.get('engineConnected') is True, 'Actually connected old adapter required before stop')
    else:
        require(value.get('engineConnected') is False and value.get('engineOfflineObserved') is True and type(value.get('engineLastSeen')) is int and 0 < value['engineLastSeen'] <= at - 10000 and value.get('knownStorageOrAliasRepairOnly') is True and type(value.get('processSignals')) is int and value['processSignals'] == 0, 'Actual known offline engine and expired unchanged lease required')
    return value


def expired_exit(exit_receipt, at):
    require(exit_receipt.get('kernelExitObserved') is True and exit_receipt.get('method') == 'pidfd-after-sigterm' and all(exit_receipt.get('identity', {}).get(k) == v for k, v in OLD.items()) and type(exit_receipt.get('observedAt')) is int and exit_receipt['observedAt'] + 10000 <= at, 'Actual current adapter kernel exit plus ten-second lease required')


def historical_capture(h, ack, frame, packet, archived_ack, exit_receipt, at):
    expired_exit(exit_receipt, at)
    require(ack == archived_ack and ack.get('capturedAt') <= exit_receipt['observedAt'] and packet.get('sessionId') == ack.get('sessionId') and packet.get('sequence') == ack.get('sequence') and packet.get('gameId') == frame.get('gameId') == ack.get('gameId') == h.GAME and packet.get('engineId') == frame.get('engineId') == ack.get('engineId') == h.ENGINE and packet.get('generation') == frame.get('generation') == ack.get('generation') == 15, 'Exact stopped-session historical binding required')
    require(type(packet.get('issuedAt')) is int and type(packet.get('expiresAt')) is int and 0 < packet['expiresAt'] - packet['issuedAt'] <= 10000 and packet['expiresAt'] == frame.get('expiresAt') <= at and ack['capturedAt'] <= frame.get('capturedAt', 0) <= packet['expiresAt'] <= h.UNTIL and frame.get('appliedVersion') == ack.get('appliedVersion'), 'Capture must be honestly frozen at the expired old packet, never relabelled fresh')


def pins(h):
    for path, expected in {**{p: v for p, v in h.PINS.items() if p != str(h.OLD_MANIFEST)}, str(LEDGER): LEDGER_SHA, str(VENDOR): VENDOR_SHA, str(PROOF): PROOF_SHA}.items():
        require(sha(pathlib.Path(path).read_bytes()) == expected, 'Original scope/source/config/resource pin changed')
    require(len(h.private(VENDOR)) == 2380, 'Exact static VENDOR manifest required')
    proof = json.loads(h.private(PROOF))
    validate_resource_proof(proof)


def validate_resource_proof(proof):
    p = proof.get('probe', {})
    require(proof.get('probeExitCode') == 0 and p.get('verified') is True and set(p.get('games', [])) == GAMES and proof.get('runtimeAdapterSourceUnchanged') is True and proof.get('configUnchanged') is True and p.get('additionalHttpRequests') == 0 and p.get('adapterCreated') is False and p.get('steps') == 0 and proof.get('inertProbe', {}).get('cliMainExecuted') is False, 'Actual read-only geometry-source verification required')


def inspect(h, stopped=False):
    require(h.now() < h.UNTIL, 'Original scope expired'); pins(h)
    ledger = json.loads(h.private(LEDGER)); require(len(ledger['processes']) == 8, 'Genuine current eight-role ledger required')
    old = next(row for row in ledger['processes'] if row['role'] == 'adapter')
    require(all(old.get(k) == v for k, v in OLD.items()), 'Exact current adapter changed')
    for row in ledger['processes']:
        if row['role'] == 'adapter' and stopped:
            require(not pathlib.Path('/proc', str(row['pid'])).exists(), 'Stopped adapter must remain absent')
        else:
            h.matches(h.identity(row['pid']), row)
        for item in row['files']:
            require(sha(pathlib.Path(item['path']).read_bytes()) == item['sha256'], 'Other role or preserved source/config changed')
    ack = json.loads((h.I / 'response-v5.json').read_bytes()); frame = json.loads((R / 'capture/frame.json').read_bytes()); at = h.now()
    require(ack.get('status') == 'applied' and ack.get('captureId') == frame.get('captureId') == h.CAPTURE and frame.get('generation') == 15 and all(ack.get('resultState', {}).get(k) is False for k in ['loaded', 'visible', 'released']), 'Same native capture must remain hidden and unapplied')
    if stopped:
        packet = json.loads((h.I / 'platform-v5.json').read_bytes())
        for path in [h.I / 'response-v5.json', R / 'capture/frame.json', h.I / 'platform-v5.json']:
            require(sha(path.read_bytes()) == HISTORICAL[path.name], 'Actual known expired packet/ACK/frame bytes changed')
        historical_capture(h, ack, frame, packet, json.loads(h.private(WORK / 'last-observed-old-native-ack.json')), json.loads(h.private(WORK / 'old-kernel-exit.json')), at)
    else:
        require(h.fresh_timestamp(ack.get('capturedAt'), at, 5000) and h.fresh_timestamp(frame.get('capturedAt'), at, 1000), 'Current old native ACK/frame required')
    observation = json.loads(pathlib.Path('/tmp/vlampie-v51-programme-full-r4-20261216/run/latest-observation.json').read_bytes())
    require(observation.get('source') == '2d' and observation.get('width') == 1280 and observation.get('height') == 720 and h.fresh_timestamp(observation.get('at'), at, 5000) and observation.get('sourceState', {}).get('stopped') is False, 'Actual existing 720p programme must remain live')
    return ledger, old, ack


def checkpoint(h, path, expected, phase):
    raw = h.private(path); require(sha(raw) == expected, 'Actual fresh checkpoint bytes changed')
    return validate_checkpoint(h, json.loads(raw), h.now(), phase)


def stop(h, path, expected):
    value = checkpoint(h, path, expected, 'stop'); _, old, ack = inspect(h)
    require(not WORK.exists(), 'This stop is single use, including uncertain failure')
    WORK.mkdir(mode=0o700); h.sync_directory(WORK.parent)
    h.save(WORK / 'stop-intent.json', {'at': h.now(), 'checkpointSha256': expected, 'canonicalSha256': value['canonicalSha256'], 'oldIdentity': h.identity(old['pid']), 'previousManifestSha256': LEDGER_SHA, 'resourceProofSha256': PROOF_SHA, 'plannedFault': False})
    h.signal_old_once(old, {**value, 'profile': 'vlampie-v51-r4-artifact-alias-repair-checkpoint'})
    result = {'identity': {k: old[k] for k in ['pid', 'uid', 'startTicks', 'cmdSha256', 'executable']}, 'observedAt': h.now(), 'method': 'pidfd-after-sigterm', 'kernelExitObserved': True}
    h.save(WORK / 'old-kernel-exit.json', result)
    current = json.loads((h.I / 'response-v5.json').read_bytes()); require(current.get('sessionId') == ack.get('sessionId'), 'Old ACK session changed unexpectedly')
    h.save(WORK / 'last-observed-old-native-ack.json', current)
    journal = R / 'private/adapter-journal.json'; raw = h.private(journal)
    h.save_raw(WORK / 'old-adapter-journal.json', raw)
    h.save(WORK / 'sealed-journal.json', {'sha256': sha(raw), 'bytes': len(raw), 'edited': False})
    return {**result, 'signalsSent': 1, 'processesStarted': 0, 'spawnRequiresNewFreshCheckpoint': True}


def spawn(h, path, expected):
    value = checkpoint(h, path, expected, 'spawn')
    exit_receipt = json.loads(h.private(WORK / 'old-kernel-exit.json')); expired_exit(exit_receipt, h.now())
    intent = json.loads(h.private(WORK / 'stop-intent.json')); require(value['canonicalSha256'] == intent['canonicalSha256'], 'Official state changed after actual stop')
    ledger, _, _ = inspect(h, stopped=True)
    prior = json.loads(h.private(WORK / 'last-observed-old-native-ack.json'))
    sealed = json.loads(h.private(WORK / 'sealed-journal.json'))
    require(sha(h.private(R / 'private/adapter-journal.json')) == sealed['sha256'] == sha(h.private(WORK / 'old-adapter-journal.json')), 'Durable journal changed; never edit or replay it')
    h.save(WORK / 'spawn-intent.json', {'at': h.now(), 'checkpointSha256': expected, 'oldKernelExitObservedAt': exit_receipt['observedAt'], 'localLeaseMsUnchanged': 10000, 'journalSha256': sealed['sha256'], 'automaticSecondLaunch': False})
    first = h.FirstRecovery(prior); matched = []; errors = []; watching = True
    def watch():
        while watching and h.now() < h.UNTIL and not errors and not matched:
            try:
                packet = json.loads((h.I / 'platform-v5.json').read_bytes())
                if first.packet is None and packet.get('sessionId') != prior['sessionId']:
                    h.save(WORK / 'first-session-packet.json', packet); first.observe(packet, h.now())
                    if first.error: errors.append(first.error); break
                if first.packet:
                    ack = json.loads((h.I / 'response-v5.json').read_bytes())
                    if ack.get('sessionId') == first.packet['sessionId'] and ack.get('sequence') == first.packet['sequence']:
                        h.validate_ack(ack, first.packet, h.now()); require(ack.get('resultProtocolVersion') == 1 and set(ack.get('supportedResultGames', [])) == GAMES, 'Actual same native decoder must retain all seven games')
                        h.save(WORK / 'first-neutral-ack.json', ack); matched.append(ack)
            except (OSError, json.JSONDecodeError): pass
            except (ValueError, KeyError, TypeError) as error: errors.append(error)
            time.sleep(.005)
    thread = threading.Thread(target=watch, daemon=True); thread.start()
    try:
        pins(h); h.launch_sources(); expired_exit(exit_receipt, h.now()); validate_checkpoint(h, value, h.now(), 'spawn')
        log = os.open(WORK / 'new-adapter.log', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        try:
            target = subprocess.Popen([h.NODE, str(D / 'adapter.mjs'), str(h.CONFIG)], stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, start_new_session=True, env={**os.environ, 'HOME': '/home/ubuntu', 'TMPDIR': '/tmp'})
        finally: os.close(log)
        h.save(WORK / 'new-start.json', {'at': h.now(), 'pid': target.pid, 'journalSha256BeforeStart': sealed['sha256'], 'scopeExtended': False})
        deadline = min(h.now() + 90000, h.UNTIL)
        while h.now() < deadline and target.poll() is None and not matched and not errors: time.sleep(.02)
        require(not errors and matched and target.poll() is None and h.now() < h.UNTIL, 'First actual neutral ACK missing/rejected; no automatic second start')
        frame_ready = False; capture_deadline = min(h.now() + 2000, deadline)
        while h.now() < capture_deadline:
            frame = json.loads((R / 'capture/frame.json').read_bytes())
            if frame.get('captureId') == h.CAPTURE and frame.get('appliedVersion') == matched[0]['appliedVersion'] and h.fresh_timestamp(frame.get('capturedAt'), h.now(), 1000): frame_ready = True; break
            time.sleep(.02)
        require(frame_ready, 'Actual same-capture fresh frame did not resume after the new neutral ACK')
        actual = h.identity(target.pid); argv = [h.NODE, str(D / 'adapter.mjs'), str(h.CONFIG)]
        require(actual['uid'] == 1000 and actual['executable'] == h.NODE and (pathlib.Path('/proc', str(target.pid)) / 'cmdline').read_bytes() == ('\0'.join(argv) + '\0').encode(), 'New actual adapter identity/argv changed')
        row = {'role': 'adapter', **actual, 'argv': argv, 'files': []}
        for file, private in [(D / 'adapter.mjs', False), (D / 'native-artifact-alias-r4.mjs', False), (h.CONFIG, True), (VENDOR, False)]:
            raw = h.private(file); row['files'].append({'path': str(file), 'private': private, 'bytes': len(raw), 'sha256': sha(raw)})
        pins(h)
        for old in ledger['processes']:
            if old['role'] != 'adapter': h.matches(h.identity(old['pid']), old)
        ledger = copy.deepcopy(ledger); ledger['processes'] = [row if old['role'] == 'adapter' else old for old in ledger['processes']]; ledger['at'] = h.now()
        ledger_file = R / 'private/actual-eight-role-processes-after-vendor-resource.json'; ledger_sha = h.save(ledger_file, ledger)
        result = {'version': 1, 'profile': 'vlampie-v51-r4-known-vendor-resource-repair', 'at': h.now(), 'identity': actual, 'newManifestFile': str(ledger_file), 'newManifestSha256': ledger_sha, 'previousManifestSha256': LEDGER_SHA, 'vendorSha256': VENDOR_SHA, 'readOnlyGeometryVerificationSha256': PROOF_SHA, 'neutralPacketSha256': sha(h.private(WORK / 'first-session-packet.json')), 'neutralAckSha256': sha(h.private(WORK / 'first-neutral-ack.json')), 'captureIdUnchanged': True, 'preSpawnCaptureWasExpiredHistoricalEvidence': True, 'freshCaptureResumedAfterNeutralAck': True, 'freshCaptureAt': frame['capturedAt'], 'observedAcknowledgementGapMs': matched[0]['capturedAt'] - prior['capturedAt'], 'gapIsSampledAcknowledgementDifference': True, 'nativeDecoderGames': sorted(GAMES), 'serverCapabilityAdvertisementClaimed': False, 'freshOwnerCapabilityReadBeforeOfficialRecoveryRequired': True, 'nativeRestarted': False, 'publisherRestarted': False, 'plannedFault': False, 'scopeExtended': False, 'configChanged': False, 'journalEdited': False, 'historicalCueReplayed': False}
        h.save(WORK / 'completed.json', result); return result
    finally:
        watching = False; thread.join(timeout=1)


def main():
    p = argparse.ArgumentParser(description=__doc__); g = p.add_mutually_exclusive_group()
    g.add_argument('--stop-once', action='store_true'); g.add_argument('--spawn-once', action='store_true'); g.add_argument('--inspect-stopped', action='store_true')
    p.add_argument('--checkpoint', type=pathlib.Path); p.add_argument('--checkpoint-sha256'); p.add_argument('--self-sha256', required=True); a = p.parse_args()
    require(sha(pathlib.Path(__file__).read_bytes()) == a.self_sha256, 'Controller source changed')
    if os.getuid() == 0: os.setgroups([]); os.setgid(1000); os.setuid(1000)
    require(os.getuid() == 1000, 'Exact studio UID required'); os.umask(0o077); h = load_base()
    if a.stop_once or a.spawn_once:
        require(a.checkpoint is not None and h.HASH.fullmatch(a.checkpoint_sha256 or ''), 'Actual fresh authenticated checkpoint/SHA required')
        try: result = stop(h, a.checkpoint, a.checkpoint_sha256) if a.stop_once else spawn(h, a.checkpoint, a.checkpoint_sha256)
        except BaseException as error:
            if WORK.exists(): h.save(WORK / ('failure-' + str(h.now()) + '.json'), {'at': h.now(), 'type': type(error).__name__, 'reason': str(error), 'automaticSecondLaunch': False})
            raise
    else:
        _, old, ack = inspect(h, a.inspect_stopped); result = {'inspectionOnly': True, 'signalsSent': 0, 'processesStarted': 0, 'oldIdentity': old, 'nativeCaptureId': ack['captureId']}
    print(json.dumps(result))


if __name__ == '__main__': main()
