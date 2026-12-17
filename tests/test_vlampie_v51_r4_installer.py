import copy
import importlib.util
import json
from pathlib import Path
import unittest

SOURCE = Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/install-full-r4-staging-config.py'
spec = importlib.util.spec_from_file_location('r4_installer_source_only', SOURCE)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class R4Installer(unittest.TestCase):
    def fixture(self):
        now = 1800000000000
        accounts = [dict(id=i, role=r, email='vlampie-v5-' + name + '-e3a59cb6@example.invalid')
                    for i, r, name in zip(m.ACCOUNTS, ['regie', 'player', 'player'], ['regie', 'gezin-a', 'gezin-b'])]
        source = dict(version=1, status='ready', mode='private-broadcast', origin=m.ORIGIN,
                      gameId=m.PRIOR[0][0], marker=m.PRIOR[0][1], accounts=accounts)
        base = dict(APP_URL=m.ORIGIN, UNRELATED='preserved', VLAMPIE_V5_REHEARSAL=json.dumps(dict(
            version=1, enabled=True, environment=m.ORIGIN, gameId=m.ORIGINAL_2D_GAME,
            ownerId=m.ORIGINAL_2D_OWNER, profile='duindorp-v22')))
        ids = [m.FIRST_PLINGO_GAME, m.FIRST_FULL_GAME, m.FIRST_R2_GAME, m.PREDECESSOR_GAME] + [
            f'{i:08x}-1111-4111-8111-111111111111' for i in range(16)]
        manifest = dict(version=1, status='ready', mode='private-broadcast', origin=m.ORIGIN,
                        gameId=m.GAME, marker=m.MARKER, accounts=accounts, authFixtureGameId=m.PRIOR[0][0],
                        createdAt=now - 1000, preservedGames=[dict(gameId=i, gameSha256='a'*64) for i in ids],
                        predecessorClosed=dict(gameId=m.PREDECESSOR_GAME, checkedAt=now-2000,
                                               programBroadcastStatus='stopped', engineGrant=False,
                                               compositorGrant=False, programmeSource='2d', producerExpired=True))
        return base, source, manifest, now

    def test_new_independent_four_hours_preserves_every_other_value(self):
        base, source, manifest, now = self.fixture()
        originals = copy.deepcopy((base, source, manifest))
        result = m.replacement(base, source, manifest, now)
        self.assertEqual((base, source, manifest), originals)
        scope = json.loads(result.pop('VLAMPIE_V5_BROADCAST_REHEARSAL'))
        self.assertEqual(result, base)
        self.assertEqual(scope['gameId'], m.GAME)
        self.assertEqual(scope['expiresAt'], now + 14400000)
        self.assertEqual(len(m.IDS), 10)
        self.assertNotIn(m.CONFIG, m.IDS)

    def test_live_old_show_old_count_or_guessed_identity_cannot_issue(self):
        mutations = [lambda x: x['preservedGames'].pop(),
                     lambda x: x['preservedGames'].__setitem__(3, dict(gameId='eeeeeeee-1111-4111-8111-111111111111', gameSha256='a'*64)),
                     lambda x: x.__setitem__('gameId', m.PREDECESSOR_GAME),
                     lambda x: x['predecessorClosed'].__setitem__('engineGrant', True),
                     lambda x: x['predecessorClosed'].__setitem__('compositorGrant', 0),
                     lambda x: x['predecessorClosed'].__setitem__('producerExpired', False),
                     lambda x: x['predecessorClosed'].__setitem__('checkedAt', 1800000000000-300001),
                     lambda x: x['accounts'][0].__setitem__('role', 'admin')]
        for mutate in mutations:
            base, source, manifest, now = self.fixture()
            manifest = copy.deepcopy(manifest)
            mutate(manifest)
            with self.subTest(mutate=mutate), self.assertRaises((ValueError, TypeError)):
                m.replacement(base, source, manifest, now)

    def test_verify_keeps_original_deadline_and_denies_renewal(self):
        base, source, manifest, now = self.fixture()
        actual = m.replacement(base, source, manifest, now)
        record = dict(version=1, configId=m.CONFIG, gameId=m.GAME, marker=m.MARKER,
                      installedAt=now, expiresAt=now+14400000)
        self.assertEqual(m.verify_existing(base, source, manifest, record, actual, now+60000), actual)
        for changed in [dict(record, expiresAt=record['expiresAt']+1), dict(record, installedAt=now+1)]:
            with self.assertRaises(ValueError):
                m.verify_existing(base, source, manifest, changed, actual, now+60000)


if __name__ == '__main__':
    unittest.main()
