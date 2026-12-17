import copy
import hashlib
import importlib.util
import json
import os
import pathlib
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('offline_vsm', ROOT / 'scripts/vlampie-v51/video-offline-vsm-isolation.py')
M = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(M)


class OfflineVsmIsolation(unittest.TestCase):
    def control(self):
        return {'version': 1, 'profile': 'local-offline-vsm-isolation', 'sequence': 1,
                'group': 'rect-lights', 'sessionId': 'own-offline-session',
                'nativeBuildSha256': '1' * 64, 'expiresAt': 15000}

    def validate(self, value, **kw):
        return M.validate_control(value, session='own-offline-session', build='1' * 64, now=10001, **kw)

    def test_derivation_is_exact_and_preserves_every_original_byte(self):
        original = (ROOT / M.PREVIEW).read_bytes()
        derived = M.derive_preview(original)
        self.assertEqual(M.inverse_preview(derived), original)
        self.assertNotEqual(hashlib.sha256(derived).hexdigest(), M.PREVIEW_SHA)
        self.assertEqual(derived.count(b'#include "VlampieOfflineShadowIsolationV51.inl"'), 1)
        with self.assertRaises(ValueError):
            M.derive_preview(original + b'\n')

    def test_context_refuses_integrated_private_other_runtime_and_legacy_groups(self):
        binding = M.plan()['binding']
        flags = M.plan()['requiredFlags']
        M.validate_context(binding, runtime=M.RUNTIMES['2u'], flags=flags)
        bad = [({'environment': 'https://milo-staging.dgwebservices.nl'}, {}),
               ({'noPlatformAuthority': False}, {}), ({'offlineDiagnostic': None}, {}),
               ({}, {'source': '3d'}), ({}, {'private_broadcast': {'version': 1}}),
               ({}, {'runtime': '/tmp/vlampie-v51-staging-full-show-r4-20261216'}),
               ({}, {'flags': flags + ['-VlampiePrivateBroadcastV5']}),
               ({}, {'flags': flags + ['-VlampieV51ShadowDiagnosticGroup=rect-lights']}),
               ({}, {'flags': ['-VlampieV51OfflineDiagnostic']})]
        for changes, options in bad:
            args = {'runtime': M.RUNTIMES['2u'], 'flags': flags, **options}
            with self.subTest(changes=changes, options=options), self.assertRaises(ValueError):
                M.validate_context({**binding, **changes}, **args)

    def test_control_rejects_foreign_expired_oversized_or_invalid_requests(self):
        value = self.control()
        self.assertEqual(self.validate(value), value)
        for change in [{'sessionId': 'another-session'}, {'nativeBuildSha256': '2' * 64},
                       {'profile': 'private-rehearsal'}, {'group': 'all-lights'},
                       {'group': 'spot-lights'}, {'sequence': True}, {'sequence': 0},
                       {'sequence': 1.5}, {'expiresAt': 10001}, {'expiresAt': 15002},
                       {'expiresAt': float('nan')}, {'version': True}, {'extra': 'not permitted'}]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.validate({**value, **change})

    def test_same_sequence_is_idempotent_but_cannot_extend_or_substitute(self):
        value = self.control()
        self.validate(value, previous=copy.deepcopy(value))
        for change in [{'expiresAt': 15001}, {'group': 'baseline'}, {'sequence': 1}]:
            previous = {**value, 'sequence': 2} if change == {'sequence': 1} else value
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.validate({**value, **change}, previous=previous)
        self.validate({**value, 'sequence': 2, 'group': 'baseline'}, previous=value)

    def test_source_package_is_exclusive_private_and_explicitly_uncompiled(self):
        with tempfile.TemporaryDirectory() as name:
            parent = pathlib.Path(name)
            os.chmod(parent, 0o700)
            target = parent / 'new-source'
            manifest = M.prepare_source(target)
            self.assertFalse(manifest['compiled'])
            self.assertTrue(manifest['executionDriverReady'])
            self.assertEqual(manifest['nativeRunsPerformed'], 0)
            for entry in manifest['sourceFiles']:
                p = target / entry['path']
                self.assertEqual(p.stat().st_mode & 0o777, 0o600)
                self.assertEqual(hashlib.sha256(p.read_bytes()).hexdigest(), entry['sha256'])
            original_hash = hashlib.sha256((target / 'source-manifest.json').read_bytes()).hexdigest()
            with self.assertRaises(ValueError):
                M.prepare_source(target)
            self.assertEqual(hashlib.sha256((target / 'source-manifest.json').read_bytes()).hexdigest(), original_hash)
            os.chmod(parent, 0o755)
            with self.assertRaises(ValueError):
                M.prepare_source(parent / 'nonprivate')

    def test_plan_separates_original_queue_from_quality_and_keeps_real_requirements(self):
        plan = M.plan()
        self.assertEqual([x['factor'] for x in plan['queueRuns']], ['2u', '32u'])
        self.assertEqual([x['queue32PluginEnabled'] for x in plan['queueRuns']], [False, True])
        for run in plan['queueRuns']:
            self.assertEqual(run['groups'], ['baseline', 'rect-lights', 'baseline', 'static-studio', 'baseline'])
        self.assertEqual([x['seconds'] for x in plan['scenariosPerGroup'] if x['name'].startswith('grand-')], [30, 45, 20])
        self.assertFalse(plan['warningSuppression'])
        self.assertFalse(plan['privateBroadcastAllowed'])
        self.assertFalse(plan['officialResultReplay'])
        self.assertTrue(all(plan['requiredRelease'].values()))


if __name__ == '__main__':
    unittest.main()
