"""The complete show gets a separate four-hour scope, never an extension."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


prior_tests = load('v51_prior_tests', 'tests/test_vlampie_v51_staging_config.py')
first = prior_tests.installer
full = load('v51_full_config', 'scripts/vlampie-v51/install-full-staging-config.py')


def fixtures():
    base, source, manifest = prior_tests.fixtures()
    manifest.update(gameId=full.GAME, marker=full.MARKER)
    manifest['preservedGames'].append({'gameId': first.GAME, 'gameSha256': 'b' * 64})
    return base, source, manifest


class CompleteShowConfig(unittest.TestCase):
    def test_exact_new_target_preserves_every_original_bundle_and_seals_four_hours(self):
        self.assertEqual(full.IDS, first.IDS + [first.CONFIG])
        self.assertNotEqual(full.CONFIG, first.CONFIG)
        self.assertNotEqual(full.GAME, first.GAME)
        self.assertEqual(full.LIFETIME_MS, 4 * 3600000)
        values = fixtures()
        before = copy.deepcopy(values)
        result = full.replacement(*values, 1797420000000)
        scope = json.loads(result.pop('VLAMPIE_V5_BROADCAST_REHEARSAL'))
        self.assertEqual(result, values[0])
        self.assertEqual(values, before)
        self.assertEqual(scope['gameId'], full.GAME)
        self.assertEqual(scope['marker'], full.MARKER)
        self.assertEqual(scope['expiresAt'], 1797420000000 + 14400000)

    def test_first_or_incomplete_preservation_cannot_be_relabelled_as_full_show(self):
        for edit in [lambda m: m.update(gameId=first.GAME),
                     lambda m: m.update(marker=first.MARKER),
                     lambda m: m['preservedGames'].pop(),
                     lambda m: m['preservedGames'][-1].update(
                         gameId='ffffffff-0000-4000-8000-000000000001'),
                     lambda m: m['preservedGames'][0].update(gameId=full.GAME)]:
            base, source, manifest = fixtures()
            edit(manifest)
            with self.assertRaises(ValueError):
                full.replacement(base, source, manifest, 1797420000000)
        with self.assertRaises(ValueError):
            first.replacement(*fixtures(), 1797420000000)

    def test_existing_full_scope_cannot_be_renewed_or_accepted_after_expiry(self):
        base, source, manifest = fixtures()
        at = 1797420000000
        record = {'version': 1, 'configId': full.CONFIG, 'gameId': full.GAME,
                  'marker': full.MARKER, 'installedAt': at,
                  'expiresAt': at + full.LIFETIME_MS}
        actual = full.replacement(base, source, manifest, at)
        self.assertEqual(full.verify_existing(base, source, manifest, record,
                         actual, record['expiresAt'] - 1), actual)
        for now, changed in [(record['expiresAt'], record),
                             (at, {**record, 'expiresAt': record['expiresAt'] + 1})]:
            with self.assertRaises(ValueError):
                full.verify_existing(base, source, manifest, changed, actual, now)

    def test_failed_install_keeps_first_scope_byte_identical(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            original = b'first scope immutable expiry and original credentials\n'
            old = root / 'first-runtime.json'
            old.write_bytes(original)
            policy = root / 'policy.json'
            policy_bytes = full.encode({'allowedConfigIds': full.IDS})
            policy.write_bytes(policy_bytes)

            def reject_final_check(written):
                if written:
                    raise ValueError('Injected final validation failure')

            with self.assertRaises(ValueError):
                full.install_transaction(root / 'full', policy, {}, policy_bytes,
                    {'allowedConfigIds': full.IDS + [full.CONFIG]}, reject_final_check)
            self.assertEqual(old.read_bytes(), original)
            self.assertEqual(policy.read_bytes(), policy_bytes)
            self.assertFalse((root / 'full').exists())


if __name__ == '__main__':
    unittest.main()
