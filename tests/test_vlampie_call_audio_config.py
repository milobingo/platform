#!/usr/bin/python3
"""R4 source/expiry/rollback checks; no VPS, database, network or credentials."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('r4_config',
    ROOT / 'scripts/vlampie-v5/install-call-audio-staging-config.py')
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


def fixtures():
    base = {'APP_URL': installer.ORIGIN, 'DATABASE_URL': 'fixture-not-a-connection',
        'OPENAI_API_KEY': 'fixture-not-a-key', 'VLAMPIE_V5_REHEARSAL': json.dumps({
            'version': 1, 'enabled': True, 'environment': installer.ORIGIN,
            'gameId': installer.ORIGINAL_2D_GAME, 'ownerId': installer.ORIGINAL_2D_OWNER,
            'profile': 'duindorp-v22'})}
    accounts = [{'id': identifier, 'role': role, 'email': 'vlampie-v5-' + name + '-e3a59cb6@example.invalid',
        'password': 'fictitious-' + '0' * 40} for identifier, role, name in zip(installer.ACCOUNTS,
            ['regie', 'player', 'player'], ['regie', 'gezin-a', 'gezin-b'])]
    source = {'version': 1, 'status': 'ready', 'mode': 'private-broadcast', 'origin': installer.ORIGIN,
        'gameId': installer.PRIOR[0][0], 'marker': installer.PRIOR[0][1], 'accounts': accounts}
    preserved = [{'gameId': game, 'marker': marker, 'gameSha256': 'a' * 64,
        'resultsSha256': 'b' * 64, 'booksSha256': 'c' * 64} for game, marker in installer.PRIOR]
    manifest = {'version': 1, 'status': 'ready', 'mode': 'private-broadcast', 'origin': installer.ORIGIN,
        'gameId': installer.GAME, 'marker': installer.MARKER, 'accounts': copy.deepcopy(accounts),
        'authFixtureGameId': source['gameId'], 'preservedGames': preserved,
        'reusedSource': {'version': 1, 'gameId': source['gameId'], 'gameSha256': 'a' * 64, 'booksSha256': 'c' * 64}}
    return base, source, manifest


class CallAudioConfig(unittest.TestCase):
    def test_only_new_fixture_gets_two_hours_from_actual_apply_time(self):
        base, source, manifest = fixtures()
        before = copy.deepcopy([base, source, manifest])
        result = installer.replacement(base, source, manifest, 1797376000000)
        broadcast = json.loads(result.pop('VLAMPIE_V5_BROADCAST_REHEARSAL'))
        self.assertEqual(result, base)
        self.assertEqual([base, source, manifest], before)
        self.assertEqual(broadcast['gameId'], installer.GAME)
        self.assertEqual(broadcast['ownerId'], installer.OWNER)
        self.assertEqual(broadcast['expiresAt'], 1797376000000 + 7200000)
        self.assertEqual(json.loads(result['VLAMPIE_V5_REHEARSAL'])['gameId'], installer.ORIGINAL_2D_GAME)
        self.assertEqual(set(broadcast), {'version', 'enabled', 'environment', 'gameId', 'ownerId',
            'profile', 'marker', 'expiresAt'})

    def test_wrong_origin_fixture_owner_source_and_prior_result_scope_are_refused(self):
        changes = [lambda b, s, m: b.update(APP_URL='https://production.example'),
            lambda b, s, m: b.update(VLAMPIE_V5_BROADCAST_REHEARSAL='{}'),
            lambda b, s, m: m.update(gameId=installer.PRIOR[2][0]),
            lambda b, s, m: m.update(marker=installer.PRIOR[2][1]),
            lambda b, s, m: m.update(status='prepared'),
            lambda b, s, m: m.update(version=True),
            lambda b, s, m: s.update(version=True),
            lambda b, s, m: m['accounts'][0].update(id=installer.ORIGINAL_2D_OWNER),
            lambda b, s, m: m['accounts'][1].update(email='real@example.com'),
            lambda b, s, m: m['preservedGames'].pop(),
            lambda b, s, m: m['preservedGames'][2].update(gameId=installer.GAME),
            lambda b, s, m: m['preservedGames'][0].update(gameSha256='d' * 64),
            lambda b, s, m: m['reusedSource'].update(gameId=installer.PRIOR[2][0])]
        for change in changes:
            values = fixtures()
            change(*values)
            with self.subTest(change=changes.index(change)), self.assertRaises((ValueError, KeyError)):
                installer.replacement(*values, 1797376000000)
        for timestamp in [True, 1.0, 0, -1, 9007199254740991]:
            with self.subTest(timestamp=timestamp), self.assertRaises(ValueError):
                installer.replacement(*fixtures(), timestamp)

    def test_verify_uses_immutable_install_time_and_never_renews_a_scope(self):
        base, source, manifest = fixtures()
        at = 1797376000000
        record = {'version': 1, 'configId': installer.CONFIG, 'gameId': installer.GAME,
            'marker': installer.MARKER, 'installedAt': at, 'expiresAt': at + installer.LIFETIME_MS}
        actual = installer.replacement(base, source, manifest, at)
        for now in [at, at + 1000, record['expiresAt'] - 1]:
            self.assertEqual(installer.verify_existing(base, source, manifest, record, actual, now), actual)
        with self.assertRaises(ValueError):
            installer.verify_existing(base, source, manifest, record, actual, record['expiresAt'])
        with self.assertRaises(ValueError):
            installer.verify_existing(base, source, manifest, {**record, 'expiresAt': record['expiresAt'] + 1}, actual, at)
        with self.assertRaises(ValueError):
            installer.verify_existing(base, source, manifest, {**record, 'version': True}, actual, at)
        with self.assertRaises(ValueError):
            installer.verify_existing(base, source, manifest, record, actual, at - 1)

    def test_real_private_file_failures_restore_exact_policy_and_remove_only_new_config(self):
        for failure in ['runtime-write', 'policy-write', 'runtime-check', 'policy-check', 'receipt-write']:
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as name:
                root = Path(name)
                old_bundle = root / 'old-runtime.json'
                old_bundle.write_bytes(b'old byte-exact private bundle\n')
                policy = root / 'policy.json'
                old = b'{"allowedConfigIds": ["old"]}\n'
                policy.write_bytes(old)
                directory = root / 'new-r4'
                def write(path, data):
                    installer.atomic(path, data)
                    if failure == ('policy-write' if path == policy else 'runtime-write'):
                        raise OSError('injected write failure')
                def validate(written):
                    if failure == ('policy-check' if written else 'runtime-check'):
                        raise ValueError('injected validation failure')
                def finalize():
                    if failure == 'receipt-write':
                        raise OSError('injected receipt failure')
                with self.assertRaises((OSError, ValueError)):
                    installer.install_transaction(directory, policy, {'fixture': True}, old,
                        {'allowedConfigIds': ['old', installer.CONFIG]}, validate, write=write, finalize=finalize)
                self.assertEqual(policy.read_bytes(), old)
                self.assertFalse(directory.exists())
                self.assertEqual(old_bundle.read_bytes(), b'old byte-exact private bundle\n')
                self.assertEqual(sorted(p.name for p in root.iterdir()), ['old-runtime.json', 'policy.json'])

    def test_success_only_appends_one_id_and_an_existing_target_cannot_be_overwritten(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            policy = root / 'policy.json'
            old_policy = {'allowedConfigIds': ['old'], 'accounts': {'fixture': 1}}
            old = installer.encode(old_policy)
            policy.write_bytes(old)
            new_policy = copy.deepcopy(old_policy)
            new_policy['allowedConfigIds'].append(installer.CONFIG)
            seen = []
            installer.install_transaction(root / 'new', policy, {'fixture': True}, old,
                new_policy, seen.append)
            self.assertEqual(seen, [False, True])
            self.assertEqual(json.loads(policy.read_text()), new_policy)
            self.assertEqual(json.loads((root / 'new/runtime.json').read_text()), {'fixture': True})
            with self.assertRaises(ValueError):
                installer.install_transaction(root / 'new', policy, {}, old, new_policy, seen.append)


if __name__ == '__main__':
    unittest.main()
