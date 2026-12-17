import importlib.util
import pathlib
import unittest
import copy

SOURCE = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-r2-recovery-observe.py'
spec = importlib.util.spec_from_file_location('r2_recovery_observer', SOURCE)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class RecoveryObserve(unittest.TestCase):
    def fixture(self):
        uid = lambda n: '00000000-0000-4000-8000-' + str(n).zfill(12)
        metadata = {'version': 1, 'gameId': module.base.GAME, 'fixtureMarker': module.base.MARKER, 'ownerId': module.base.OWNER, 'origin': module.base.ORIGIN, 'engineId': uid(1), 'generation': 9, 'expiresAt': 300000, 'nativeBuildSha256': module.base.BUILD}
        proof = {**metadata, 'profile': 'vlampie-v51-r2-eighth-native-fault', 'marker': module.base.MARKER, 'at': 100000, 'source': '2d', 'paused': True, 'resultAcknowledged': True, 'simulated': False, 'epoch': uid(2), 'resultId': uid(3), 'presentationId': uid(4), 'nativeCaptureId': uid(5), 'drawnSha256': module.base.digest(b'[15]'), 'firstSeven': [{}] * 7}
        common = {'gameId': module.base.GAME, 'engineId': uid(1), 'generation': 9, 'environment': module.base.ORIGIN}
        packet = {**common, 'recovery': True, 'replayAudio': False, 'reveal': None, 'commands': [{'id': uid(9), 'recovered': True}], 'snapshot': {'epoch': uid(2), 'hold': 'pause', 'drawn': [15], 'version': {'game': 4, 'studio': 8}}, 'programmeSource': '2d', 'expiresAt': 110000, 'issuedAt': 99900, 'sessionId': uid(6), 'sequence': 30}
        receipt = {**common, 'status': 'applied', 'programmeSource': '2d', 'sessionId': uid(6), 'sequence': 30, 'appliedVersion': {'game': 4, 'studio': 8}, 'captureId': uid(7), 'nativeBuildSha256': module.base.BUILD, 'localAudio': False, 'audioOwner': 'existing-output', 'resultState': {'released': False}, 'capturedAt': 99900}
        frame = {**common, 'captureId': uid(7), 'nativeBuildSha256': module.base.BUILD, 'role': 'programme', 'epoch': uid(2), 'audio': False, 'width': 1280, 'height': 720, 'capturedAt': 99900, 'expiresAt': 110000, 'sequence': 3}
        return metadata, proof, packet, receipt, frame

    def test_exact_fresh_paused_acknowledged_eighth_scope_only(self):
        metadata, proof, *_ = self.fixture()
        module.checkpoint(proof, metadata, 100000)
        for key, value in [('gameId', 'foreign'), ('generation', 8), ('source', '3d'), ('paused', False), ('resultAcknowledged', False), ('at', 94000), ('firstSeven', [])]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.checkpoint({**proof, key: value}, metadata, 100000)

    def test_matches_actual_new_capture_and_application_not_a_later_recovery_claim(self):
        metadata, proof, packet, receipt, frame = self.fixture()
        evidence = module.applied(packet, receipt, frame, proof, metadata, 100000)
        self.assertTrue(evidence['nativeRecovered'])
        self.assertFalse(evidence['programmeReceived'])
        for mutate in [lambda p, r, f: p.update(recovery=False), lambda p, r, f: p.update(replayAudio=True), lambda p, r, f: p.update(reveal={'number': 15}), lambda p, r, f: p['commands'][0].update(recovered=False), lambda p, r, f: p['snapshot'].update(hold=None), lambda p, r, f: p['snapshot'].update(drawn=[16]), lambda p, r, f: r.update(sequence=29), lambda p, r, f: r.update(captureId=proof['nativeCaptureId']), lambda p, r, f: r['resultState'].update(released=True), lambda p, r, f: f.update(capturedAt=99000), lambda p, r, f: f.update(epoch='foreign'), lambda p, r, f: r.update(localAudio=True)]:
            p, r, f = copy.deepcopy((packet, receipt, frame))
            mutate(p, r, f)
            with self.assertRaises(ValueError):
                module.applied(p, r, f, proof, metadata, 100000)

    def test_readonly_source_cannot_signal_or_launch_or_supply_credentials(self):
        source = SOURCE.read_text()
        for token in ['pidfd_send_signal', 'subprocess', 'os.kill(', 'engine-grant', 'urllib', 'requests.']:
            self.assertNotIn(token, source)
        self.assertIn("O_EXCL", source)
        self.assertIn('420000', source)


if __name__ == '__main__':
    unittest.main()
