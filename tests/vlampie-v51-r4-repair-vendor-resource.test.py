import copy
import importlib.util
import pathlib
import types
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('r4_vendor_repair', ROOT / 'scripts/vlampie-v51/video-r4-repair-vendor-resource.py')
M = importlib.util.module_from_spec(SPEC); SPEC.loader.exec_module(M)


class VendorRepair(unittest.TestCase):
    def test_exact_kernel_exit_and_full_ten_seconds_required_before_fresh_spawn(self):
        value = {'kernelExitObserved': True, 'method': 'pidfd-after-sigterm', 'identity': copy.deepcopy(M.OLD), 'observedAt': 1000}
        M.expired_exit(value, 11000)
        for at, change in [(10999, {}), (11000, {'kernelExitObserved': False}), (11000, {'method': 'proc-stat-enoent'}), (11000, {'observedAt': True}), (11000, {'identity': {**M.OLD, 'pid': 258954}})]:
            with self.assertRaises(ValueError): M.expired_exit({**value, **change}, at)

    def test_phase_specific_actual_checkpoints_keep_original_validation_and_no_retimestamp(self):
        seen = []
        def original(value, at):
            seen.append((copy.deepcopy(value), at))
            M.require(value['at'] <= at <= value['at'] + 5000 and value['paused'] is True, 'Actual original freshness/paused requirement')
        h = types.SimpleNamespace(validate_checkpoint=original)
        stop = {'profile': 'vlampie-v51-r4-vendor-resource-stop-checkpoint', 'at': 20000, 'paused': True, 'engineConnected': True}
        M.validate_checkpoint(h, stop, 24999, 'stop')
        self.assertEqual(seen[-1][0]['at'], 20000)
        self.assertEqual(seen[-1][0]['profile'], 'vlampie-v51-r4-artifact-alias-repair-checkpoint')
        spawn = {**stop, 'profile': 'vlampie-v51-r4-vendor-resource-spawn-checkpoint', 'engineConnected': False, 'engineLastSeen': 10000, 'engineOfflineObserved': True, 'knownStorageOrAliasRepairOnly': True, 'processSignals': 0}
        M.validate_checkpoint(h, spawn, 20000, 'spawn')
        for value, at, phase in [(stop, 25001, 'stop'), ({**stop, 'engineConnected': False}, 20000, 'stop'), ({**spawn, 'engineLastSeen': 10001}, 20000, 'spawn'), ({**spawn, 'processSignals': True}, 20000, 'spawn'), ({**spawn, 'paused': False}, 20000, 'spawn'), (stop, 20000, 'spawn')]:
            with self.assertRaises(ValueError): M.validate_checkpoint(h, value, at, phase)

    def test_copy_only_or_partial_game_catalogue_cannot_substitute_real_inert_verification(self):
        proof = {'probeExitCode': 0, 'probe': {'verified': True, 'games': sorted(M.GAMES), 'additionalHttpRequests': 0, 'adapterCreated': False, 'steps': 0}, 'runtimeAdapterSourceUnchanged': True, 'configUnchanged': True, 'inertProbe': {'cliMainExecuted': False}}
        M.validate_resource_proof(proof)
        for change in [{'probeExitCode': 1}, {'runtimeAdapterSourceUnchanged': False}, {'configUnchanged': False}, {'inertProbe': {'cliMainExecuted': True}}, {'probe': {**proof['probe'], 'games': ['plingo']}}, {'probe': {**proof['probe'], 'additionalHttpRequests': 1}}, {'probe': {**proof['probe'], 'adapterCreated': True}}]:
            with self.assertRaises(ValueError): M.validate_resource_proof({**proof, **change})

    def test_current_identity_and_immutable_source_resource_pins_are_explicit(self):
        self.assertEqual(M.OLD['pid'], 273168)
        self.assertEqual(M.LEDGER_SHA, '4f6ef0c3d41755a87429422c9a30665c10b911313785d82c27f48c70ab251187')
        self.assertEqual(M.VENDOR_SHA, '8044c1aaf1933225cc7c7af385afd2e332e34f6a6b8622dab2b7efe9e7d6a8f9')
        self.assertEqual(M.VENDOR, M.D / 'vendor/duindorp-v22-20261215/source-v22.json')
        self.assertFalse(M.WORK.exists())

    def test_expired_capture_is_explicit_historical_only_after_proven_stop_and_lease(self):
        h = types.SimpleNamespace(GAME='same-r4', ENGINE='same-engine', UNTIL=100000)
        ack = {'sessionId': 'old', 'sequence': 2, 'gameId': h.GAME, 'engineId': h.ENGINE, 'generation': 15, 'capturedAt': 1020, 'appliedVersion': {'game': 2}}
        frame = {**ack, 'capturedAt': 11000, 'expiresAt': 11000}
        packet = {**ack, 'issuedAt': 1000, 'expiresAt': 11000}
        stopped = {'kernelExitObserved': True, 'method': 'pidfd-after-sigterm', 'identity': copy.deepcopy(M.OLD), 'observedAt': 1100}
        M.historical_capture(h, ack, frame, packet, copy.deepcopy(ack), stopped, 12000)
        for changed in [{**frame, 'expiresAt': 11001}, {**frame, 'capturedAt': 11001}, {**frame, 'appliedVersion': {'game': 3}}, {**frame, 'generation': 9}]:
            with self.assertRaises(ValueError): M.historical_capture(h, ack, changed, packet, ack, stopped, 12000)
        with self.assertRaises(ValueError): M.historical_capture(h, ack, frame, packet, {**ack, 'sequence': 3}, stopped, 12000)
        with self.assertRaises(ValueError): M.historical_capture(h, ack, frame, packet, ack, stopped, 11099)


if __name__ == '__main__': unittest.main()
