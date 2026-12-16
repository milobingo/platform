import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location('adapter_restore', pathlib.Path(__file__).parents[1] / 'scripts/vlampie-v51/video-r2-adapter-diagnostic-restore.py')
subject = importlib.util.module_from_spec(spec)
spec.loader.exec_module(subject)


class RestoreScope(unittest.TestCase):
    def proof(self):
        return {'version': 1, 'gameId': subject.GAME, 'marker': 'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0', 'ownerId': '23258f80-b4b4-490b-84a3-81cf5ae0416e', 'generation': 9, 'expiresAt': subject.EXPIRY, 'clientId': 'f403eafc-0653-449f-86bd-6971ca9d3046', 'instanceId': '081e6977-6bbb-4497-abc4-8b98e430b3ef', 'checkedAt': subject.EXPIRY - 100000, 'publicationAt': subject.EXPIRY - 100000, 'producerUntil': subject.EXPIRY - 85000, 'controlUntil': subject.EXPIRY - 85000, 'epoch': subject.EPOCH, 'commitId': subject.COMMIT, 'drawn': [38], 'number': 38, 'roundIndex': 0, 'goalIndex': 0, 'paused': True, 'programmeSource': '2d', 'pending': False, 'windowOpen': False, 'callActive': False, 'drawHold': None, 'resultCount': 0, 'privateStore': True, 'officialAudioStarted': False, 'readOnly': True, 'gameWrites': 0, 'outputWrites': 0}

    def test_exact_checkpoint(self):
        proof = self.proof()
        self.assertIs(subject.validate_checkpoint(proof, proof['checkedAt']), proof)

    def test_stale_private_or_publication_proof(self):
        for field in ['checkedAt', 'publicationAt']:
            proof = self.proof()
            proof[field] -= 5001
            with self.assertRaises(ValueError):
                subject.validate_checkpoint(proof, subject.EXPIRY - 100000)

    def test_foreign_or_active_or_changed_ball_rejected(self):
        changes = {'controlUntil': subject.EXPIRY - 100000, 'producerUntil': subject.EXPIRY - 100000, 'generation': 10, 'expiresAt': subject.EXPIRY + 1, 'gameId': 'foreign', 'clientId': 'other', 'instanceId': 'other', 'drawn': [38, 1], 'number': 1, 'roundIndex': 1, 'goalIndex': 1, 'epoch': 'other', 'commitId': 'other', 'paused': False, 'programmeSource': '3d', 'pending': True, 'windowOpen': True, 'callActive': True, 'drawHold': 'call', 'resultCount': 1, 'privateStore': False, 'officialAudioStarted': True, 'readOnly': False, 'gameWrites': 1, 'outputWrites': 1}
        for key, value in changes.items():
            with self.subTest(key=key):
                proof = self.proof()
                proof[key] = value
                with self.assertRaises(ValueError):
                    subject.validate_checkpoint(proof, subject.EXPIRY - 100000)

    def test_expiry_never_extended(self):
        proof = self.proof()
        with self.assertRaises(ValueError):
            subject.validate_checkpoint(proof, subject.EXPIRY - 14999)


if __name__ == '__main__':
    unittest.main()
