import importlib.util
import pathlib
import types
import unittest

PATH = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-full-resource-sample.py'
spec = importlib.util.spec_from_file_location('full_resource', PATH)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class FullResourceScope(unittest.TestCase):
    def setUp(self):
        self.now = 1800000000000
        self.metadata = {'version': 1, 'origin': module.ORIGIN, 'gameId': module.GAME,
                         'fixtureMarker': module.MARKER, 'nativeBuildSha256': module.BUILD,
                         'ownerId': '23258f80-b4b4-490b-84a3-81cf5ae0416e',
                         'engineId': '6f75efa3-484d-4d14-aad8-cbc088fbb7fc',
                         'generation': 6, 'expiresAt': self.now + 3600000}

    def test_exact_full_metadata_only(self):
        self.assertEqual(module.validate_metadata(self.metadata, self.now), self.metadata)
        for key in ['origin', 'gameId', 'fixtureMarker', 'nativeBuildSha256', 'ownerId']:
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.validate_metadata({**self.metadata, key: 'other'}, self.now)
        with self.assertRaises(ValueError):
            module.validate_metadata({**self.metadata, 'engineId': 'x' * 36}, self.now)

    def test_expiry_never_extends_or_reactivates(self):
        for expiry in [self.now, self.now - 1, self.now + 4 * 3600000 + 1]:
            with self.subTest(expiry=expiry), self.assertRaises(ValueError):
                module.validate_metadata({**self.metadata, 'expiresAt': expiry}, self.now)

    def test_second_fullshow_is_exactly_separate_and_cannot_reuse_old_marker_or_runtime(self):
        root = '/tmp/vlampie-v51-staging-full-show-r2-20261216'
        target = module.resource_target(root)
        self.assertEqual(target, {'gameId': 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6', 'marker': 'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0'})
        metadata = {**self.metadata, 'gameId': target['gameId'], 'fixtureMarker': target['marker'], 'generation': 1}
        self.assertEqual(module.validate_metadata(metadata, self.now, root), metadata)
        for value, runtime in [(metadata, module.ROOT), (self.metadata, root),
                               ({**metadata, 'fixtureMarker': module.MARKER}, root),
                               ({**metadata, 'expiresAt': self.now + 4 * 3600000 + 1}, root)]:
            with self.subTest(runtime=runtime), self.assertRaises(ValueError):
                module.validate_metadata(value, self.now, runtime)
        for runtime in ['/tmp/other', '/tmp/vlampie-v51-staging-full-show-r2-20261216/../vlampie-v51-staging-full-show-r2-20261216']:
            with self.subTest(runtime=runtime), self.assertRaises(ValueError):
                module.resource_target(runtime)

    def frame(self):
        return {key: self.metadata[key] for key in ['gameId', 'engineId', 'generation', 'nativeBuildSha256']} | {
            'environment': module.ORIGIN, 'role': 'programme', 'audio': False,
            'width': 1280, 'height': 720, 'sequence': 340, 'capturedAt': self.now - 100,
            'expiresAt': self.now + 500, 'captureId': 'new-source', 'epoch': 'round-1'}

    def test_actual_frame_sequence_and_staleness_remain_visible(self):
        frame = self.frame()
        fresh = module.frame_observation(frame, self.metadata, self.now)
        self.assertEqual(fresh['sourceSequence'], 340)
        self.assertTrue(fresh['sourceFresh'])
        old = module.frame_observation({**frame, 'capturedAt': self.now - 2000}, self.metadata, self.now)
        self.assertFalse(old['sourceFresh'])
        self.assertEqual(old['sourceAgeMs'], 2000)
        self.assertFalse(module.frame_observation({**frame, 'expiresAt': self.now}, self.metadata, self.now)['sourceFresh'])

    def test_other_sources_cannot_be_native_proof(self):
        for key, value in [('gameId', 'other'), ('engineId', 'other'), ('generation', 5),
                           ('nativeBuildSha256', 'old'), ('role', 'preview'), ('audio', True), ('width', 640)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.frame_observation({**self.frame(), key: value}, self.metadata, self.now)

    def test_pinned_pid_cannot_sample_the_other_runtime_or_ambiguous_ipc_binding(self):
        root = '/tmp/vlampie-v51-staging-full-show-r2-20261216'
        class File:
            def __init__(self, value):
                self.value = value
            def read_bytes(self):
                return self.value
            def read_text(self):
                return self.value.decode()
        class Process:
            argv = b'UnrealEditor\0-VlampiePlatformV5\0-VlampieV51ShadowQueue\0-VlampiePlatformDirectory=' + root.encode() + b'/ipc\0'
            def stat(self):
                return types.SimpleNamespace(st_uid=1000)
            def __truediv__(self, key):
                if key == 'cmdline':
                    return File(self.argv)
                if key == 'status':
                    return File(b'VmRSS:\t123 kB\n')
                fields = ['S'] + ['0'] * 25
                fields[11], fields[12], fields[19] = '20', '30', '12345'
                return File(('321 (Unreal Editor) ' + ' '.join(fields)).encode())
        process = Process()
        self.assertEqual(module.process_sample(process, 12345, root)[1], 123 * 1024)
        with self.assertRaises(ValueError):
            module.process_sample(process, 12345, module.ROOT)
        with self.assertRaises(ValueError):
            module.process_sample(process, 54321, root)
        process.argv += b'-VlampiePlatformDirectory=' + str(module.ROOT).encode() + b'/ipc\0'
        with self.assertRaises(ValueError):
            module.process_sample(process, 12345, root)


if __name__ == '__main__':
    unittest.main()
