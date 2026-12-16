import importlib.util
import pathlib
import unittest
from unittest import mock

SOURCE = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-r2-eighth-process-control.py'
spec = importlib.util.spec_from_file_location('eighth_process_guard', SOURCE)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class EighthGuard(unittest.TestCase):
    def fixture(self):
        uid = lambda n: '00000000-0000-4000-8000-' + str(n).zfill(12)
        metadata = {'version': 1, 'gameId': module.base.GAME, 'fixtureMarker': module.base.MARKER, 'ownerId': module.base.OWNER, 'origin': module.base.ORIGIN, 'engineId': uid(1), 'generation': 8, 'expiresAt': 300000, 'nativeBuildSha256': module.base.BUILD}
        proof = {**metadata, 'profile': 'vlampie-v51-r2-eighth-native-fault', 'marker': module.base.MARKER, 'at': 100000, 'source': '3d', 'programmeReceived': True, 'simulated': False, 'epoch': uid(2), 'resultId': uid(3), 'presentationId': uid(4), 'clockId': uid(5), 'nativeCaptureId': uid(6), 'nativeFrame': 600, 'nativeFrameCount': 2460, 'nativeSourceSequence': 700, 'positionMs': 20000, 'geometrySha256': 'a' * 64, 'drawnSha256': module.canonical_sha([15]), 'resultsSha256': 'b' * 64, 'officialResultSeal': 'c' * 64, 'firstSeven': [{'ordinal': i + 1, 'gameCode': code, 'resultId': uid(i + 10), 'recordingSha256': 'd' * 64, 'verifiedPrefixSha256': 'd' * 64, 'bytes': 100000 + i, 'verifiedAt': 99900} for i, code in enumerate(['plingo', 'race', 'stack', 'wheel', 'case', 'pusher', 'midnight'])]}
        common = {'gameId': module.base.GAME, 'engineId': uid(1), 'generation': 8, 'environment': module.base.ORIGIN, 'profile': 'duindorp-v22', 'sessionId': uid(7), 'sequence': 12}
        packet = {**common, 'expiresAt': 110000, 'programmeSource': '3d', 'snapshot': {'epoch': uid(2), 'roundIndex': 2, 'goalIndex': 1, 'hold': 'result', 'drawn': [15], 'result': {'acknowledged': False}, 'resultTimeline': {'playing': True, 'clockId': uid(5), 'resultId': uid(3), 'presentationId': uid(4), 'positionMs': 20100}}}
        receipt = {**common, 'status': 'applied', 'capturedAt': 99900, 'programmeSource': '3d', 'captureId': uid(6), 'drawn': [15], 'nativeBuildSha256': module.base.BUILD, 'localAudio': False, 'audioOwner': 'existing-output', 'resultState': {'loaded': True, 'released': True, 'finalFrameApplied': False, 'externalClockBound': True, 'externalClockFresh': True, 'resultId': uid(3), 'presentationId': uid(4), 'gameCode': 'plingo', 'geometrySha256': 'a' * 64, 'frameCount': 2460, 'frame': 603}}
        return metadata, proof, packet, receipt

    def test_only_fresh_exact_eighth_after_seven_rehashed_received_films(self):
        metadata, proof, _, _ = self.fixture()
        self.assertEqual(module.validate_checkpoint(proof, metadata, 100000)['nativeFrame'], 600)
        for key, value in [('gameId', 'foreign'), ('engineId', 'foreign'), ('generation', 9), ('source', '2d'), ('programmeReceived', False), ('simulated', True), ('at', 94000), ('nativeFrame', 599), ('nativeFrame', 2310), ('positionMs', 77000), ('firstSeven', proof['firstSeven'][:6])]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.validate_checkpoint({**proof, key: value}, metadata, 100000)
        proof['firstSeven'][0]['verifiedPrefixSha256'] = 'f' * 64
        with self.assertRaises(ValueError):
            module.validate_checkpoint(proof, metadata, 100000)

    def test_native_must_still_apply_same_unannounced_plingo_clock_capture_and_board(self):
        metadata, proof, packet, receipt = self.fixture()
        module.validate_native(packet, receipt, proof, metadata, 100000)
        for mutate in [lambda p, r: p['snapshot'].update(hold='pause'), lambda p, r: p['snapshot']['resultTimeline'].update(playing=False), lambda p, r: p['snapshot']['resultTimeline'].update(positionMs=82000), lambda p, r: p['snapshot']['result'].update(acknowledged=True), lambda p, r: r['resultState'].update(frame=2459), lambda p, r: r['resultState'].update(geometrySha256='f' * 64), lambda p, r: r.update(drawn=[16]), lambda p, r: r.update(capturedAt=98000), lambda p, r: r.update(localAudio=True)]:
            import copy
            p, r = copy.deepcopy(packet), copy.deepcopy(receipt)
            mutate(p, r)
            with self.assertRaises(ValueError):
                module.validate_native(p, r, proof, metadata, 100000)

    def test_pidfd_identity_change_prevents_any_signal(self):
        with mock.patch.object(module, 'inspect', side_effect=[{'identitySha256': 'a' * 64}, {'identitySha256': 'b' * 64}]), mock.patch.object(module.os, 'pidfd_open', return_value=42), mock.patch.object(module.os, 'close') as close, mock.patch.object(module.signal, 'pidfd_send_signal') as send:
            with self.assertRaises(ValueError):
                module.terminate(123, '100', pathlib.Path('/private/checkpoint'), 'a' * 64)
            send.assert_not_called()
            close.assert_called_once_with(42)

    def test_changed_argv_or_pid_lookup_failure_is_not_kernel_exit_evidence(self):
        value = {'identitySha256': 'a' * 64}
        with mock.patch.object(module, 'inspect', return_value=value), mock.patch.object(module.os, 'pidfd_open', return_value=42), mock.patch.object(module.os, 'close'), mock.patch.object(module.signal, 'pidfd_send_signal') as send, mock.patch.object(module.base, 'process_identity', side_effect=ValueError('exec changed argv')) as identity, mock.patch.object(module.select, 'select', return_value=([], [], [])), mock.patch.object(module.time, 'monotonic', side_effect=[100, 100, 100, 109]):
            proof = module.terminate(123, '100', pathlib.Path('/private/checkpoint'), 'a' * 64)
            self.assertFalse(proof['processExited'])
            self.assertFalse(proof['forced'])
            identity.assert_not_called()
            send.assert_called_once_with(42, module.signal.SIGTERM, None, 0)

    def test_exit_is_observed_and_only_one_pidfd_sigterm_is_permitted(self):
        value = {'identitySha256': 'a' * 64}
        with mock.patch.object(module, 'inspect', return_value=value), mock.patch.object(module.os, 'pidfd_open', return_value=42), mock.patch.object(module.os, 'close'), mock.patch.object(module.signal, 'pidfd_send_signal') as send, mock.patch.object(module.select, 'select', return_value=([42], [], [])):
            proof = module.terminate(123, '100', pathlib.Path('/private/checkpoint'), 'a' * 64)
            self.assertTrue(proof['actualFault'])
            self.assertTrue(proof['processExited'])
            self.assertFalse(proof['forced'])
            send.assert_called_once_with(42, module.signal.SIGTERM, None, 0)
        source = SOURCE.read_text()
        self.assertNotIn('SIGKILL', source)
        self.assertNotIn('os.kill(', source)
        self.assertNotIn('subprocess', source)


if __name__ == '__main__':
    unittest.main()
