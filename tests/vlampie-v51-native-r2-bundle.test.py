import importlib.util
import json
import pathlib
import tempfile
import unittest

SOURCE = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/prepare-native-r2-bundle.py'
spec = importlib.util.spec_from_file_location('r2_bundle', SOURCE)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class R2Bundle(unittest.TestCase):
    def metadata(self):
        return {**module.configurations()['session-metadata.template.json'], 'engineId': '10000000-0000-4000-8000-000000000001', 'generation': 8, 'expiresAt': 1000000}

    def test_templates_never_invent_a_pairing(self):
        configs = module.configurations()
        for name in ['session-metadata', 'adapter', 'sidecar']:
            value = configs[name + '.template.json']
            self.assertEqual(value['gameId'], module.GAME)
            self.assertIsNone(value['engineId'])
            self.assertIsNone(value['generation'])
        self.assertIsNone(configs['session-metadata.template.json']['expiresAt'])
        with self.assertRaises(ValueError):
            module.validate_issued(configs['session-metadata.template.json'], 1000)
        self.assertTrue(all('grantToken' not in value for value in configs.values()))

    def test_exact_fresh_separate_scope_only(self):
        self.assertEqual(module.validate_issued(self.metadata(), 1000)['generation'], 8)
        for key, value in [('gameId', '25adab81-caf4-4f25-b6c0-2cc3a30ba93a'), ('fixtureMarker', 'c5b67543-005d-42cc-9b80-1c0c36305683'), ('origin', 'https://milo.dgwebservices.nl'), ('generation', True), ('generation', None), ('expiresAt', 31000), ('expiresAt', 4 * 3600000 + 1001), ('engineId', None), ('nativeBuildSha256', '0' * 64)]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                module.validate_issued({**self.metadata(), key: value}, 1000)

    def test_new_bundle_is_self_verifying_and_cannot_overwrite(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = pathlib.Path(temporary) / 'new-r2-tools'
            manifest = module.prepare(root, build_bridge=False)
            self.assertEqual(manifest, module.verify_bundle(root))
            self.assertFalse(manifest['startsProcesses'])
            self.assertFalse(manifest['createsCredentials'])
            self.assertGreater(len(manifest['files']), 10)
            text = (root / 'Start-R2-Native.sh').read_text()
            self.assertIn(module.RUNTIME, text)
            self.assertIn('[[ $# == 0 ]]', text)
            with self.assertRaises(ValueError):
                module.prepare(root, build_bridge=False)
            (root / 'NOT-STARTED.json').write_text('{}')
            with self.assertRaises(ValueError):
                module.verify_bundle(root)

    def test_manifest_rejects_foreign_paths_and_extra_files(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = pathlib.Path(temporary) / 'tools'
            module.prepare(root, build_bridge=False)
            path = root / 'bundle-manifest.json'
            manifest = json.loads(path.read_text())
            manifest['files'][0]['path'] = '../outside'
            path.write_text(json.dumps(manifest))
            with self.assertRaises(ValueError):
                module.verify_bundle(root)

    def test_materialisation_has_no_process_or_secret_creation(self):
        text = SOURCE.read_text()
        section = text.split('def materialize(root):', 1)[1].split('def main():', 1)[0]
        self.assertNotIn('subprocess', section)
        self.assertNotIn("'engine-grant.txt'", section)
        self.assertIn("'adapter-journal.json'", section)
        self.assertIn("'native-local-token.txt'", section)
        self.assertIn("'grantRead': False", section)


if __name__ == '__main__':
    unittest.main()
