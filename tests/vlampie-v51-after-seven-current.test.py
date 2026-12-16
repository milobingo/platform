"""Pure admission and mocked pidfd tests. No real process receives a signal."""
import copy
import importlib.util
import pathlib
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts/vlampie-v51' / file)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


guard = load('after_seven_guard', 'video-r2-after-seven-current.py')
observer = load('after_seven_observer', 'video-r2-adapter-recovery-observe.py')


class AfterSeven(unittest.TestCase):
    def fixture(self):
        uid = lambda n: '00000000-0000-4000-8000-' + str(n).zfill(12)
        now = guard.EXPIRY - 3600000
        m = {'version': 1, 'gameId': guard.base.GAME, 'fixtureMarker': guard.base.MARKER, 'ownerId': guard.base.OWNER, 'origin': guard.base.ORIGIN, 'engineId': uid(1), 'generation': 9, 'expiresAt': guard.EXPIRY, 'nativeBuildSha256': guard.base.BUILD}
        p = {**m, 'marker': guard.base.MARKER, 'profile': 'vlampie-v51-r2-native-incident-checkpoint', 'at': now, 'paused': True, 'programmeSource': '2d', 'programmeOutputStatus': 'verified', 'pending': False, 'windowOpen': False, 'resultOpen': False, 'callActive': False, 'drawHold': None, 'officialResultsAcknowledged': 7, 'roundIndex': 2, 'goalIndex': 0, 'epoch': uid(2), 'nativeCaptureId': uid(3), 'drawnSha256': guard.canonical_sha([15]), 'resultsSha256': 'a' * 64, 'canonicalSha256': 'b' * 64, 'grantsSha256': 'c' * 64, 'simulated': False, 'producer': {'id': uid(4), 'instanceId': uid(5), 'generation': 9, 'until': now + 5000}, 'externalFrame': {'gameId': guard.base.GAME, 'source': '2d', 'decoded': True, 'simulated': False, 'capturedAt': now, 'sequence': 500}}
        return m, p, now

    def test_only_exact_actual_safe_scope_and_clear_holds_are_admitted(self):
        m, p, now = self.fixture()
        guard.validate_scope(p, m, now)
        for key, value in [('gameId', 'foreign'), ('at', now - 6000), ('generation', 8), ('programmeSource', '3d'), ('paused', False), ('officialResultsAcknowledged', 8), ('pending', True), ('drawHold', {}), ('canonicalSha256', '')]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                guard.validate_scope({**p, key: value}, m, now)

    def test_pidfd_exit_requires_kernel_readability_and_never_uses_pid_only_or_force_fallback(self):
        identity = {'identity': {'pid': 228293}, 'identitySha256': 'd' * 64}
        for readable in [False, True]:
            with mock.patch.object(guard, 'inspect', return_value=identity), mock.patch.object(guard.os, 'pidfd_open', return_value=91) as opened, mock.patch.object(guard.signal, 'pidfd_send_signal') as sent, mock.patch.object(guard.select, 'select', return_value=([91] if readable else [], [], [])), mock.patch.object(guard.os, 'close'):
                proof = guard.terminate('programme', pathlib.Path('/mock/private/checkpoint'), 'd' * 64, 5)
                opened.assert_called_once_with(228293)
                sent.assert_called_once_with(91, guard.signal.SIGTERM, None, 0)
                self.assertEqual(proof['processExited'], readable)
                self.assertEqual(proof['kernelExitConfirmed'], readable)
                self.assertFalse(proof['forced'])
        with mock.patch.object(guard, 'inspect', return_value=identity), mock.patch.object(guard.os, 'pidfd_open') as opened:
            with self.assertRaises(ValueError):
                guard.terminate('programme', pathlib.Path('/mock'), 'wrong')
            opened.assert_not_called()

    def test_exact_current_process_and_source_allowlist_is_frozen(self):
        self.assertEqual(guard.PROCESSES['adapter'][0], 232032)
        self.assertEqual(guard.PROCESSES['programme'][0], 232628)
        self.assertEqual(guard.PROCESSES['telemetry'][0], 232901)
        self.assertEqual(len(guard.PROCESSES), 3)
        self.assertEqual(str(guard.PROGRAMME), '/tmp/vlampie-v51-programme-full-r2-recovery2-20261216')
        self.assertIn(guard.PROGRAMME / 'run-v3.mjs', guard.PINNED)
        self.assertIn(guard.PROGRAMME / 'config-recovery.json', guard.PINNED)
        self.assertNotIn(guard.PROGRAMME / 'run.mjs', guard.PINNED)
        self.assertEqual(len(guard.PINNED), 8)
        with self.assertRaises(ValueError):
            guard.identity('unrelated-native-or-project')
        source = (ROOT / 'scripts/vlampie-v51/video-r2-after-seven-process.py').read_text()
        for token in ['os.kill(', 'SIGKILL', 'subprocess', 'requests.', 'urllib']:
            self.assertNotIn(token, source)

    def test_adapter_observer_requires_first_actual_non_replaying_same_capture_application(self):
        m, p, now = self.fixture()
        p.update(incident='adapter-restart', phase='recover', lossObservedAt=now - 1000, stopReceiptSha256='e' * 64)
        observer.checkpoint(p, m, now)
        common = {'gameId': m['gameId'], 'engineId': m['engineId'], 'generation': 9, 'environment': m['origin']}
        packet = {**common, 'recovery': True, 'replayAudio': False, 'reveal': None, 'commands': [{'recovered': True}], 'snapshot': {'epoch': p['epoch'], 'roundIndex': 2, 'goalIndex': 0, 'hold': 'pause', 'drawn': [15], 'version': {'game': 10, 'studio': 20}, 'audio': {'speaking': False, 'mouth': 0}}, 'programmeSource': '2d', 'expiresAt': now + 10000, 'issuedAt': now, 'sessionId': 'one-session', 'sequence': 400}
        receipt = {**common, 'status': 'applied', 'programmeSource': '2d', 'sessionId': 'one-session', 'sequence': 400, 'appliedVersion': {'game': 10, 'studio': 20}, 'capturedAt': now, 'captureId': p['nativeCaptureId'], 'drawn': [15], 'nativeBuildSha256': m['nativeBuildSha256'], 'localAudio': False, 'audioOwner': 'existing-output'}
        frame = {**common, 'captureId': p['nativeCaptureId'], 'nativeBuildSha256': m['nativeBuildSha256'], 'role': 'programme', 'epoch': p['epoch'], 'audio': False, 'width': 1280, 'height': 720, 'capturedAt': now, 'expiresAt': now + 10000, 'sequence': 100}
        proof = observer.applied(packet, receipt, frame, p, m, now)
        self.assertFalse(proof['programmeReceived'])
        self.assertFalse(proof['oldCueReplayed'])
        for change in [lambda a, b, c: a.update(recovery=False), lambda a, b, c: a.update(replayAudio=True), lambda a, b, c: a.update(reveal={'number': 75}), lambda a, b, c: a['commands'][0].update(recovered=False), lambda a, b, c: a['snapshot']['audio'].update(speaking=True), lambda a, b, c: a['snapshot'].update(drawn=[16]), lambda a, b, c: b.update(sequence=399), lambda a, b, c: b.update(captureId='foreign'), lambda a, b, c: c.update(capturedAt=now - 1000)]:
            a, b, c = copy.deepcopy((packet, receipt, frame))
            change(a, b, c)
            with self.assertRaises(ValueError):
                observer.applied(a, b, c, p, m, now)

    def test_observer_source_cannot_signal_or_launch_and_is_single_use(self):
        source = (ROOT / 'scripts/vlampie-v51/video-r2-adapter-recovery-observe.py').read_text()
        for token in ['pidfd_send_signal', 'subprocess', 'os.kill(', 'engine-grant', 'urllib', 'requests.']:
            self.assertNotIn(token, source)
        self.assertIn('O_EXCL', source)
        self.assertIn('75000', source)


if __name__ == '__main__':
    unittest.main()
