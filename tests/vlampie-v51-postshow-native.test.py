import copy
import hashlib
import importlib.util
import json
import pathlib
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('postshow_native', ROOT / 'scripts/vlampie-v51/video-postshow-native-preflight.py')
module = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(module)


class PostshowNativeScope(unittest.TestCase):
    def setUp(self):
        self.config = json.loads((ROOT / 'scripts/vlampie-v51/video-postshow-native-config.json').read_text())

    def test_exact_pins_and_fresh_offline_profiles(self):
        self.assertEqual(module.validate_config(self.config), self.config)
        for key in module.PINS:
            config = copy.deepcopy(self.config)
            config['pins'][key] = 'changed'
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.validate_config(config)

    def test_no_production_or_first_recording_runtime(self):
        for key, value in [('project', '/workspace/Vlampie/DuindorpLiveV22/project'),
                           ('engine', '/other/Engine'), ('diagnostic', '/tmp/other.py')]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.validate_config({**self.config, key: value})
        for runtime in ['/tmp/vlampie-v51-staging-full-show-20261216',
                        '/tmp/vlampie-v51-staging-plingo-20261216']:
            changed = copy.deepcopy(self.config)
            changed['runs']['cold']['runtime'] = runtime
            with self.subTest(runtime=runtime), self.assertRaises(ValueError):
                module.validate_config(changed)

    def test_cold_then_exact_warm_cache_without_audio_or_shadow_shortcuts(self):
        cold = module.command(self.config, 'cold')
        warm = module.command(self.config, 'warm')
        self.assertIn('--cold', cold)
        self.assertNotIn('--cache-seed', cold)
        self.assertNotIn('--cold', warm)
        self.assertEqual(warm[warm.index('--cache-seed') + 1], self.config['runs']['cold']['runtime'] + '/ddc')
        for key in ['noActiveOwnRenderer', 'neverStopOtherProcesses', 'freshRuntimeOnly', 'fullShowMustBeReleasedFirst']:
            config = copy.deepcopy(self.config)
            config['safety'][key] = False
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.validate_config(config)
        changed = copy.deepcopy(self.config)
        changed['runs']['cold']['flags'].extend(['--shadow-group', 'rect-lights'])
        with self.assertRaises(ValueError):
            module.validate_config(changed)

    def test_pinned_input_tampering_and_symlink_are_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            path = pathlib.Path(folder) / 'file'
            path.write_bytes(b'original')
            digest = hashlib.sha256(b'original').hexdigest()
            module.pinned(path, digest)
            path.write_bytes(b'changed')
            with self.assertRaises(ValueError):
                module.pinned(path, digest)
            alias = pathlib.Path(folder) / 'alias'
            alias.symlink_to(path)
            with self.assertRaises(ValueError):
                module.pinned(alias, hashlib.sha256(b'changed').hexdigest())

    def test_only_the_new_exact_cold_cache_is_added_to_diagnostic(self):
        source = (ROOT / 'scripts/vlampie-v51/video-native-diagnostic.py').read_bytes()
        self.assertEqual(hashlib.sha256(source).hexdigest(), module.DIAGNOSTIC_SHA)
        self.assertIn((self.config['runs']['cold']['runtime'] + '/ddc').encode(), source)


if __name__ == '__main__':
    unittest.main()
