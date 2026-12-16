"""R4 incident admission tests. All pidfds/signals below are mocked."""
import copy
import importlib.util
import json
import pathlib
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]


def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts/vlampie-v51' / name)
    result = importlib.util.module_from_spec(spec); spec.loader.exec_module(result); return result


seven, eighth = load('video-r4-after-seven-process.py'), load('video-r4-eighth-process-control.py')
common, base = seven.common, seven.base


class R4Faults(unittest.TestCase):
    def fixture(self):
        now = 1800000000000
        scope = {'version': 1, 'gameId': base.GAME, 'marker': base.MARKER, 'ownerId': base.OWNER, 'origin': base.ORIGIN, 'generation': 93, 'installedAt': now - 100000, 'expiresAt': now - 100000 + 14400000, 'clientId': '10000000-0000-4000-8000-000000000001', 'instanceId': '10000000-0000-4000-8000-000000000002'}
        metadata = {'version': 1, 'gameId': base.GAME, 'fixtureMarker': base.MARKER, 'ownerId': base.OWNER, 'origin': base.ORIGIN, 'generation': scope['generation'], 'expiresAt': scope['expiresAt'], 'engineId': '10000000-0000-4000-8000-000000000003', 'nativeBuildSha256': base.BUILD}
        proof = {'version': 1, 'profile': 'vlampie-v51-r4-native-incident-checkpoint', 'gameId': base.GAME, 'marker': base.MARKER, 'ownerId': base.OWNER, 'origin': base.ORIGIN, 'generation': 93, 'engineId': metadata['engineId'], 'expiresAt': scope['expiresAt'], 'at': now, 'paused': True, 'programmeSource': '2d', 'programmeOutputStatus': 'verified', 'pending': False, 'windowOpen': False, 'resultOpen': False, 'callActive': False, 'drawHold': None, 'officialResultsAcknowledged': 7, 'roundIndex': 2, 'goalIndex': 0, 'epoch': '10000000-0000-4000-8000-000000000004', 'drawnSha256': 'a' * 64, 'resultsSha256': 'b' * 64, 'canonicalSha256': 'c' * 64, 'grantsSha256': 'd' * 64, 'nativeCaptureId': '10000000-0000-4000-8000-000000000005', 'producer': {'id': scope['clientId'], 'instanceId': scope['instanceId'], 'generation': 93, 'until': now + 15000}, 'externalFrame': {'gameId': base.GAME, 'source': '2d', 'decoded': True, 'simulated': False, 'capturedAt': now, 'sequence': 500}, 'simulated': False}
        return scope, metadata, proof, now

    def eighth(self):
        scope, metadata, proof, now = self.fixture()
        value = {k: v for k, v in proof.items() if k in ['version', 'gameId', 'marker', 'origin', 'ownerId', 'engineId', 'generation', 'expiresAt', 'at', 'epoch', 'drawnSha256', 'resultsSha256', 'simulated']}
        value.update(profile='vlampie-v51-r4-eighth-native-fault', source='3d', programmeReceived=True, resultId='20000000-0000-4000-8000-000000000001', presentationId='20000000-0000-4000-8000-000000000002', clockId='20000000-0000-4000-8000-000000000003', nativeCaptureId=proof['nativeCaptureId'], nativeBuildSha256=base.BUILD, geometrySha256='e' * 64, officialResultSeal='f' * 64, nativeFrameCount=2460, nativeFrame=600, positionMs=20000, nativeSourceSequence=900)
        value['firstSeven'] = [{'ordinal': i + 1, 'gameCode': code, 'resultId': '30000000-0000-4000-8000-' + str(i + 1).zfill(12), 'recordingSha256': 'a' * 64, 'verifiedPrefixSha256': 'a' * 64, 'bytes': 100000, 'verifiedAt': now} for i, code in enumerate(['plingo', 'race', 'stack', 'wheel', 'case', 'pusher', 'midnight'])]
        return scope, metadata, value, now

    def test_actual_scope_not_a_compiled_generation_or_deadline(self):
        scope, metadata, value, now = self.fixture()
        seven.validate_scope(value, metadata, scope, now)
        for bad in [None, {**scope, 'generation': 12}, {**scope, 'gameId': 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'}, {**scope, 'expiresAt': scope['expiresAt'] + 1}, {**scope, 'installedAt': now + 501}]:
            with self.subTest(scope=bad), self.assertRaises(ValueError): seven.validate_scope(value, metadata, bad, now)
        with self.assertRaises(ValueError): seven.validate_scope(value, metadata, scope, scope['expiresAt'])

    def test_after_seven_requires_real_paused_clear_fresh_two_dimensional_checkpoint(self):
        scope, metadata, value, now = self.fixture()
        for key, bad in [('paused', False), ('programmeSource', '3d'), ('programmeOutputStatus', 'disconnected'), ('officialResultsAcknowledged', 6), ('roundIndex', 1), ('goalIndex', 1), ('pending', True), ('resultOpen', True), ('callActive', True), ('drawHold', {}), ('at', now - 5001), ('nativeCaptureId', None), ('canonicalSha256', None)]:
            with self.subTest(key=key), self.assertRaises(ValueError): seven.validate_scope({**value, key: bad}, metadata, scope, now)
        for delta in [{'decoded': False}, {'source': '3d'}, {'capturedAt': now - 1501}, {'simulated': True}]:
            with self.assertRaises(ValueError): seven.validate_scope({**value, 'externalFrame': {**value['externalFrame'], **delta}}, metadata, scope, now)
        for key in ['id', 'instanceId']:
            with self.assertRaises(ValueError): seven.validate_scope({**value, 'producer': {**value['producer'], key: '90000000-0000-4000-8000-000000000001'}}, metadata, scope, now)

    def test_eighth_requires_actual_partial_plingo_and_seven_rehashed_original_films(self):
        scope, metadata, value, now = self.eighth(); eighth.validate_checkpoint(value, metadata, scope, now)
        for key, bad in [('profile', 'vlampie-v51-r2-eighth-native-fault'), ('source', '2d'), ('programmeReceived', False), ('nativeFrame', 599), ('nativeFrame', 2310), ('positionMs', 77000), ('nativeFrameCount', 2459), ('nativeBuildSha256', 'a' * 64), ('at', now - 5001), ('firstSeven', value['firstSeven'][:6])]:
            with self.subTest(key=key), self.assertRaises(ValueError): eighth.validate_checkpoint({**value, key: bad}, metadata, scope, now)
        for key, bad in [('recordingSha256', 'b' * 64), ('verifiedAt', now - 300001), ('gameCode', 'another'), ('resultId', value['resultId'])]:
            changed = copy.deepcopy(value); changed['firstSeven'][0][key] = bad
            with self.assertRaises(ValueError): eighth.validate_checkpoint(changed, metadata, scope, now)

    def test_eighth_applied_native_is_same_clock_capture_board_and_unannounced_server_result(self):
        scope, metadata, c, now = self.eighth(); drawn = [1, 2, 3]; c['drawnSha256'] = eighth.canonical_sha(drawn)
        shared = {'gameId': base.GAME, 'engineId': metadata['engineId'], 'generation': 93, 'environment': base.ORIGIN, 'profile': 'duindorp-v22', 'sessionId': 'same', 'sequence': 5, 'programmeSource': '3d'}
        timeline = {'playing': True, 'clockId': c['clockId'], 'resultId': c['resultId'], 'presentationId': c['presentationId'], 'positionMs': c['positionMs']}
        packet = {**shared, 'expiresAt': now + 1000, 'snapshot': {'epoch': c['epoch'], 'roundIndex': 2, 'goalIndex': 1, 'hold': None, 'resultTimeline': timeline, 'result': {'acknowledged': False}, 'drawn': drawn}}
        receipt = {**shared, 'status': 'applied', 'capturedAt': now, 'resultState': {'loaded': True, 'released': True, 'finalFrameApplied': False, 'externalClockBound': True, 'externalClockFresh': True, 'resultId': c['resultId'], 'presentationId': c['presentationId'], 'gameCode': 'plingo', 'geometrySha256': c['geometrySha256'], 'frameCount': 2460, 'frame': 601}, 'captureId': c['nativeCaptureId'], 'drawn': drawn, 'nativeBuildSha256': base.BUILD, 'localAudio': False, 'audioOwner': 'existing-output'}
        eighth.validate_native(packet, receipt, c, metadata, now)
        for key, bad in [('sequence', 6), ('captureId', 'other'), ('capturedAt', now - 1501), ('localAudio', True), ('audioOwner', 'native')]:
            with self.subTest(key=key), self.assertRaises(ValueError): eighth.validate_native(packet, {**receipt, key: bad}, c, metadata, now)
        for key, bad in [('released', False), ('finalFrameApplied', True), ('frame', 2460), ('geometrySha256', 'a' * 64)]:
            with self.subTest(key=key), self.assertRaises(ValueError): eighth.validate_native(packet, {**receipt, 'resultState': {**receipt['resultState'], key: bad}}, c, metadata, now)

    def test_source_pins_and_role_scope_refuse_before_process_access(self):
        with mock.patch.object(common.end, 'validate_manifest') as validate:
            with self.assertRaises(ValueError): common.validate_role_manifest({}, {}, {}, 'a' * 64, 'b' * 64, 'telemetry')
            validate.assert_not_called()
        for role, args in [('adapter', [base.NODE, '/tmp/other/adapter.mjs', str(base.RUNTIME / 'private/adapter.json')]), ('programme', [base.NODE, '/tmp/other/run.mjs', '/tmp/other/config.json'])]:
            with self.assertRaises(ValueError): common.end.validate_argv(role, args)
        with self.assertRaises(ValueError): common.verify_bundle('not-a-sha')

    def test_pid_reuse_or_changed_inspection_never_sends_a_signal(self):
        a = {'identitySha256': 'a' * 64, 'identity': {'pid': 321, 'startTicks': '77'}}
        with mock.patch.object(common.os, 'pidfd_open', return_value=42), mock.patch.object(common.os, 'close'), mock.patch.object(common.signal, 'pidfd_send_signal') as send:
            read = mock.Mock(side_effect=[a, {**a, 'identity': {'pid': 321, 'startTicks': '78'}}])
            with self.assertRaises(ValueError): common.terminate(read, 'a' * 64, 5)
            send.assert_not_called()
        with mock.patch.object(common.os, 'pidfd_open') as pidfd:
            with self.assertRaises(ValueError): common.terminate(lambda: a, 'wrong', 5)
            pidfd.assert_not_called()

    def test_only_actual_pidfd_exit_becomes_exit_evidence_and_never_escalates(self):
        value = {'identitySha256': 'a' * 64, 'identity': {'pid': 321}}
        for ready, expected in [([42], True), ([], False)]:
            with mock.patch.object(common.os, 'pidfd_open', return_value=42), mock.patch.object(common.os, 'close'), mock.patch.object(common.signal, 'pidfd_send_signal') as send, mock.patch.object(common.select, 'select', return_value=(ready, [], [])):
                result = common.terminate(lambda: value, 'a' * 64, 5)
                self.assertEqual(result['processExited'], expected); self.assertEqual(result['kernelExitConfirmed'], expected)
                self.assertFalse(result['forced']); send.assert_called_once_with(42, common.signal.SIGTERM, None, 0)
        for wait in [-1, 6, True]:
            with self.assertRaises(ValueError): common.terminate(lambda: value, 'a' * 64, wait)


if __name__ == '__main__': unittest.main()
