import importlib.util
import pathlib
import unittest
from unittest import mock

SOURCE = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-r2-process-control.py'
spec = importlib.util.spec_from_file_location('r2_control', SOURCE)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class R2ProcessControl(unittest.TestCase):
    def metadata(self):
        return {'version': 1, 'gameId': module.GAME, 'fixtureMarker': module.MARKER, 'ownerId': module.OWNER, 'origin': module.ORIGIN, 'engineId': '10000000-0000-4000-8000-000000000001', 'generation': 8, 'expiresAt': 200000, 'nativeBuildSha256': module.BUILD}

    def proof(self):
        return {'version': 1, 'profile': 'vlampie-v51-r2-native-incident-checkpoint', 'gameId': module.GAME, 'marker': module.MARKER, 'origin': module.ORIGIN, 'engineId': self.metadata()['engineId'], 'generation': 8, 'expiresAt': 200000, 'at': 100000, 'simulated': False, 'paused': True, 'programmeSource': '2d', 'programmeOutputStatus': 'verified', 'pending': False, 'windowOpen': False, 'resultOpen': False, 'callActive': False, 'drawHold': None, 'officialResultsAcknowledged': 7, 'roundIndex': 2, 'goalIndex': 0, 'epoch': '20000000-0000-4000-8000-000000000001', 'drawnSha256': 'a' * 64, 'resultsSha256': 'b' * 64, 'producer': {'id': '30000000-0000-4000-8000-000000000001', 'instanceId': '30000000-0000-4000-8000-000000000002', 'generation': 8, 'until': 130000}, 'externalFrame': {'gameId': module.GAME, 'source': '2d', 'decoded': True, 'simulated': False, 'capturedAt': 99900, 'sequence': 123}}

    def test_only_exact_actual_unexpired_pairing(self):
        self.assertEqual(module.validate_metadata(self.metadata(), 100000)['generation'], 8)
        for key, value in [('gameId', '25adab81-caf4-4f25-b6c0-2cc3a30ba93a'), ('generation', True), ('generation', None), ('expiresAt', 115000), ('fixtureMarker', 'foreign'), ('nativeBuildSha256', '0' * 64)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.validate_metadata({**self.metadata(), key: value}, 100000)

    def test_all_live_game_holds_and_wrong_checkpoint_fail_closed(self):
        self.assertEqual(module.validate_checkpoint(self.proof(), self.metadata(), 100000)['officialResultsAcknowledged'], 7)
        for key, value in [('paused', False), ('programmeSource', '3d'), ('programmeOutputStatus', 'stale'), ('pending', True), ('windowOpen', True), ('resultOpen', True), ('callActive', True), ('drawHold', {'reason': 'call'}), ('officialResultsAcknowledged', 6), ('roundIndex', 1), ('goalIndex', 1), ('generation', 6), ('simulated', True), ('at', 94000)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.validate_checkpoint({**self.proof(), key: value}, self.metadata(), 100000)

    def test_independent_received_2d_frame_and_current_producer_are_required(self):
        for key, value in [('source', '3d'), ('decoded', False), ('simulated', True), ('capturedAt', 98000), ('gameId', 'foreign')]:
            proof = self.proof(); proof['externalFrame'][key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.validate_checkpoint(proof, self.metadata(), 100000)
        proof = self.proof(); proof['producer']['generation'] = 6
        with self.assertRaises(ValueError):
            module.validate_checkpoint(proof, self.metadata(), 100000)

    def test_argv_cannot_select_old_adapter_or_other_process(self):
        args = [module.NODE, str(module.TOOLS / 'bridge/adapter.mjs'), str(module.RUNTIME / 'private/adapter.json')]
        module.validate_argv('adapter', args)
        for bad in [args + ['--force'], [module.NODE, '/tmp/vlampie-v51-native-20261216/bridge-B4/adapter.mjs', args[2]], [module.NODE, '/tmp/vlampie-v51-native-r2-tools-20261216/bridge/adapter.mjs', args[2]], ['/usr/bin/python3', args[1], args[2]]]:
            with self.assertRaises(ValueError):
                module.validate_argv('adapter', bad)

    def test_actual_adapter_config_is_bound_to_the_same_runtime_and_pairing(self):
        value = {key: self.metadata()[key] for key in ['gameId', 'engineId', 'generation']}
        value.update({'environment': module.ORIGIN, 'nativeDirectory': str(module.RUNTIME / 'ipc'), 'sidecarUrl': 'http://127.0.0.1:18058/bridge', 'journalFile': str(module.RUNTIME / 'private/adapter-journal.json'), 'localTokenFile': str(module.RUNTIME / 'private/native-local-token.txt')})
        self.assertTrue(module.validate_adapter_binding(value, self.metadata()))
        for key, changed in [('generation', 6), ('gameId', 'foreign'), ('nativeDirectory', '/tmp/other/ipc'), ('sidecarUrl', 'http://127.0.0.1:17958/bridge')]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.validate_adapter_binding({**value, key: changed}, self.metadata())

    def test_native_argv_has_no_foreign_runtime_or_standalone_commands(self):
        args = [module.ENGINE, str(module.PROJECT / 'DuindorpLive.uproject'), '-game', '-VlampiePlatformV5', '-VlampiePrivateBroadcastV5', '-VlampieV51Diagnostics', '-VlampieV51ShadowQueue', '-nosound', '-RenderOffScreen', '-ResX=1280', '-ResY=720']
        args += [prefix + str(module.RUNTIME / tail) for prefix, tail in [('-VlampiePlatformDirectory=', 'ipc'), ('-VlampiePlatformCaptureDirectory=', 'capture'), ('-VlampiePlatformPreviewCaptureDirectory=', 'preview-capture'), ('-abslog=', 'native-vulkan.log')]]
        module.validate_argv('native', args)
        for bad in [args + ['-ExecCmds=DrawNumber'], [arg.replace('full-show-r2-', 'full-show-') for arg in args], [arg for arg in args if arg != '-nosound']]:
            with self.assertRaises(ValueError):
                module.validate_argv('native', bad)

    def test_identity_change_after_pidfd_open_never_signals(self):
        first = {'identitySha256': 'a' * 64}; second = {'identitySha256': 'b' * 64}
        with mock.patch.object(module, 'inspect', side_effect=[first, second]), mock.patch.object(module.os, 'pidfd_open', return_value=42), mock.patch.object(module.os, 'close') as close, mock.patch.object(module.signal, 'pidfd_send_signal') as send:
            with self.assertRaises(ValueError):
                module.terminate(123, 'native', pathlib.Path('/private/checkpoint'), '100', 'a' * 64, 0)
            send.assert_not_called(); close.assert_called_once_with(42)

    def test_native_must_actually_match_paused_canonical_board_and_2d(self):
        proof = self.proof(); proof['drawnSha256'] = module.digest(b'[15]')
        base = {'gameId': module.GAME, 'engineId': self.metadata()['engineId'], 'generation': 8, 'environment': module.ORIGIN, 'profile': 'duindorp-v22', 'sessionId': 'native-session', 'sequence': 12}
        packet = {**base, 'expiresAt': 110000, 'programmeSource': '2d', 'snapshot': {'epoch': proof['epoch'], 'roundIndex': 2, 'goalIndex': 0, 'hold': 'pause', 'drawn': [15]}}
        receipt = {**base, 'status': 'applied', 'capturedAt': 99900, 'programmeSource': '2d', 'drawn': [15], 'localAudio': False, 'audioOwner': 'existing-output', 'nativeBuildSha256': module.BUILD}
        self.assertTrue(module.validate_native_checkpoint(packet, receipt, proof, self.metadata(), 100000))
        for key, value in [('drawn', [16]), ('capturedAt', 98000), ('programmeSource', '3d'), ('generation', 6), ('localAudio', True), ('sequence', 11)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.validate_native_checkpoint(packet, {**receipt, key: value}, proof, self.metadata(), 100000)

    def test_explicit_sigterm_uses_pidfd_once_without_escalation_or_restart(self):
        identity = {'identitySha256': 'a' * 64}
        with mock.patch.object(module, 'inspect', return_value=identity), mock.patch.object(module.os, 'pidfd_open', return_value=42), mock.patch.object(module.os, 'close'), mock.patch.object(module.signal, 'pidfd_send_signal') as send:
            result = module.terminate(123, 'adapter', pathlib.Path('/private/checkpoint'), '100', 'a' * 64, 0)
            send.assert_called_once_with(42, module.signal.SIGTERM, None, 0)
            self.assertTrue(result['signalled']); self.assertFalse(result['processExited']); self.assertFalse(result['forced'])
        text = SOURCE.read_text()
        self.assertNotIn('SIGKILL', text)
        self.assertNotIn('os.kill(', text)
        self.assertNotIn('subprocess', text)


if __name__ == '__main__':
    unittest.main()
