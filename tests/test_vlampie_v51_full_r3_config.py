"""A new four-hour scope, without renewing any prior fixture. Offline only."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


prior = load('prior_full_tests', 'tests/test_vlampie_v51_full_r2_config.py')
current = load('full_r2_config', 'scripts/vlampie-v51/install-full-r3-staging-config.py')


def fixtures():
    base, source, manifest = prior.fixtures()
    manifest.update(gameId=current.GAME, marker=current.MARKER)
    manifest['preservedGames'].append({'gameId': prior.current.GAME, 'gameSha256': 'c' * 64})
    return base, source, manifest


class SeparateFullShowConfig(unittest.TestCase):
    def test_exact_new_target_preserves_all_nine_prior_bundles_and_gets_its_own_time(self):
        self.assertEqual(current.IDS, prior.current.IDS + [prior.current.CONFIG])
        self.assertNotEqual(current.GAME, prior.current.GAME)
        self.assertNotEqual(current.MARKER, prior.current.MARKER)
        self.assertNotEqual(current.CONFIG, prior.current.CONFIG)
        self.assertEqual(current.LIFETIME_MS, 4 * 3600000)
        values = fixtures()
        before = copy.deepcopy(values)
        new = current.replacement(*values, 1797440000000)
        scope = json.loads(new.pop('VLAMPIE_V5_BROADCAST_REHEARSAL'))
        self.assertEqual(scope['expiresAt'], 1797440000000 + 14400000)
        self.assertEqual(scope['gameId'], current.GAME)
        self.assertEqual(scope['marker'], current.MARKER)
        self.assertEqual(new, values[0])
        self.assertEqual(values, before)

    def test_missing_first_full_snapshot_wrong_scope_or_relabelled_result_is_refused(self):
        for edit in [lambda m: m.update(gameId=prior.current.GAME),
                     lambda m: m.update(marker=prior.current.MARKER),
                     lambda m: m['preservedGames'].pop(),
                     lambda m: m['preservedGames'][-1].update(gameId=current.GAME),
                     lambda m: m['preservedGames'][-1].update(gameId='ffffffff-0000-4000-8000-000000000001')]:
            values = fixtures()
            edit(values[2])
            with self.assertRaises(ValueError):
                current.replacement(*values, 1797440000000)

    def test_existing_new_scope_is_never_renewed_and_expired_scope_stays_closed(self):
        values = fixtures()
        at = 1797440000000
        record = {'version': 1, 'configId': current.CONFIG, 'gameId': current.GAME,
                  'marker': current.MARKER, 'installedAt': at, 'expiresAt': at + current.LIFETIME_MS}
        actual = current.replacement(*values, at)
        self.assertEqual(current.verify_existing(*values, record, actual, record['expiresAt'] - 1), actual)
        for now, delta in [(record['expiresAt'], {}), (at, {'expiresAt': record['expiresAt'] + 1}),
                           (at, {'gameId': prior.current.GAME}), (at - 1, {})]:
            with self.assertRaises(ValueError):
                current.verify_existing(*values, {**record, **delta}, actual, now)

    def test_failed_install_keeps_prior_scope_exact_and_cannot_overwrite_existing_new_scope(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            old = root / 'first-full.json'
            old_bytes = b'first full immutable expiry and existing secrets\n'
            old.write_bytes(old_bytes)
            policy = root / 'policy.json'
            policy_bytes = current.encode({'allowedConfigIds': current.IDS})
            policy.write_bytes(policy_bytes)

            def reject(written):
                if written:
                    raise ValueError('injected final check')

            with self.assertRaises(ValueError):
                current.install_transaction(root / 'r3', policy, {}, policy_bytes,
                                            {'allowedConfigIds': current.IDS + [current.CONFIG]}, reject)
            self.assertEqual(old.read_bytes(), old_bytes)
            self.assertEqual(policy.read_bytes(), policy_bytes)
            self.assertFalse((root / 'r3').exists())
            (root / 'r3').mkdir()
            with self.assertRaises(ValueError):
                current.install_transaction(root / 'r3', policy, {}, policy_bytes, {}, lambda _: None)


if __name__ == '__main__':
    unittest.main()
