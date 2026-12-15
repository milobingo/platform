import copy
import importlib.util
import json
from pathlib import Path
import unittest

SOURCE = Path(__file__).resolve().parents[1] / 'scripts/vlampie-v5/install-plingo-repeat-staging-config.py'
spec = importlib.util.spec_from_file_location('repeat_config', SOURCE)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class RepetitionConfiguration(unittest.TestCase):
    def setUp(self):
        accounts = [{'id': identifier, 'role': 'regie' if index == 0 else 'player',
                     'email': 'vlampie-v5-' + ['regie', 'gezin-a', 'gezin-b'][index]
                     + '-e3a59cb6@example.invalid', 'password': 'synthetic-only'}
                    for index, identifier in enumerate(module.ACCOUNTS)]
        self.old = {'gameId': module.OLD_GAME, 'marker': module.OLD_MARKER, 'accounts': accounts}
        self.new = {'version': 1, 'origin': module.ORIGIN, 'gameId': module.GAME,
                    'marker': module.MARKER, 'accounts': copy.deepcopy(accounts),
                    'status': 'ready', 'mode': 'private-broadcast',
                    'authFixtureGameId': 'e3a59cb6-f6f5-4a92-aad8-24561316915c',
                    'reusedSource': {'version': 1, 'gameId': 'e3a59cb6-f6f5-4a92-aad8-24561316915c',
                                     'gameSha256': 'a'*64, 'booksSha256': 'b'*64},
                    'preservedGames': [
                        {'gameId': 'e3a59cb6-f6f5-4a92-aad8-24561316915c',
                         'marker': '0f2f2fa8-ca4c-4ab4-9603-7d35d907f201',
                         'gameSha256': 'a'*64, 'resultsSha256': 'c'*64, 'booksSha256': 'b'*64},
                        {'gameId': module.OLD_GAME, 'marker': module.OLD_MARKER,
                         'gameSha256': 'd'*64, 'resultsSha256': 'e'*64, 'booksSha256': 'f'*64}]}
        self.values = {'APP_URL': module.ORIGIN, 'DATABASE_URL': 'synthetic-never-printed',
                       'VLAMPIE_V5_REHEARSAL': 'preserve-original-2d-fixture',
                       'VLAMPIE_V5_BROADCAST_REHEARSAL': json.dumps({
                           'version': 1, 'enabled': True, 'environment': module.ORIGIN,
                           'gameId': module.OLD_GAME, 'ownerId': module.ACCOUNTS[0],
                           'marker': self.old['marker'], 'profile': 'duindorp-v22',
                           'expiresAt': 100000000})}

    def test_only_the_two_explicit_fixture_fields_change_and_expiry_never_extends(self):
        before = copy.deepcopy(self.values)
        value = module.replacement(self.values, self.old, self.new, 99999999)
        raw = json.loads(value.pop('VLAMPIE_V5_BROADCAST_REHEARSAL'))
        original = before.pop('VLAMPIE_V5_BROADCAST_REHEARSAL')
        self.assertEqual(value, before)
        self.assertEqual(raw['gameId'], module.GAME)
        self.assertEqual(raw['marker'], module.MARKER)
        self.assertEqual(raw['expiresAt'], json.loads(original)['expiresAt'])
        self.assertEqual(self.values['VLAMPIE_V5_BROADCAST_REHEARSAL'], original)

    def test_wrong_environment_account_marker_and_unready_fixture_are_refused(self):
        for field, value in [('gameId', module.OLD_GAME), ('marker', 'wrong'),
                             ('status', 'pending'), ('mode', 'normal'),
                             ('origin', 'https://milo.dgwebservices.nl')]:
            new = copy.deepcopy(self.new)
            new[field] = value
            with self.assertRaises(ValueError):
                module.replacement(self.values, self.old, new, 1)
        new = copy.deepcopy(self.new)
        new['accounts'][1]['id'] = 'another-account'
        with self.assertRaises(ValueError):
            module.replacement(self.values, self.old, new, 1)
        with self.assertRaises(ValueError):
            module.replacement({**self.values, 'APP_URL': 'https://milo.dgwebservices.nl'},
                               self.old, self.new, 1)

    def test_expired_or_foreign_previous_scope_is_not_reactivated(self):
        with self.assertRaises(ValueError):
            module.replacement(self.values, self.old, self.new, 100000000)
        values = copy.deepcopy(self.values)
        raw = json.loads(values['VLAMPIE_V5_BROADCAST_REHEARSAL'])
        raw['ownerId'] = 'someone-else'
        values['VLAMPIE_V5_BROADCAST_REHEARSAL'] = json.dumps(raw)
        with self.assertRaises(ValueError):
            module.replacement(values, self.old, self.new, 1)

    def test_both_previous_results_and_fixed_order_are_mandatory(self):
        for change in [lambda m: m.pop('preservedGames'),
                       lambda m: m['preservedGames'].reverse(),
                       lambda m: m['preservedGames'][1].update(gameId=module.GAME),
                       lambda m: m['preservedGames'][1].update(resultsSha256='not-a-hash'),
                       lambda m: m['preservedGames'][0].update(gameSha256='f'*64),
                       lambda m: m.update(authFixtureGameId=module.OLD_GAME)]:
            new = copy.deepcopy(self.new)
            change(new)
            with self.assertRaises(ValueError):
                module.replacement(self.values, self.old, new, 1)
        old = copy.deepcopy(self.old)
        old['marker'] = 'another-marker'
        with self.assertRaises(ValueError):
            module.replacement(self.values, old, self.new, 1)


if __name__ == '__main__':
    unittest.main()
