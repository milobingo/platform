"""Pure preparation checks; no editor, GPU, session or network is started."""
import hashlib
import importlib.util
import json
import os
import pathlib
import shutil
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('vsm_ab', ROOT / 'unreal/DuindorpV22/tests/prepare-vsm-ab.py')
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)
CACHE_SPEC = importlib.util.spec_from_file_location('vsm_cache', ROOT / 'unreal/DuindorpV22/tests/seed-vsm-cache.py')
CACHE = importlib.util.module_from_spec(CACHE_SPEC)
CACHE_SPEC.loader.exec_module(CACHE)


class PreparationTests(unittest.TestCase):
    def setUp(self):
        self.source = (ROOT / 'unreal/DuindorpV22/Start-Private-Rehearsal.sh').read_bytes()
        self.index = MODULE.INDEX

    def tearDown(self):
        MODULE.INDEX = self.index

    def fixture(self, **changed):
        value = {'isolatedFixture': True, 'officialServerResult': False, 'cases': [{'request': {'canonical': {'gameId': MODULE.FAKE_GAME, 'gameCode': 'case', 'durationSeconds': 60}}, 'geometry': {'frameCount': 2460}}], **changed}
        data = json.dumps(value).encode()
        # A synthetic local protocol vector, never an actual fixture or GPU run.
        MODULE.INDEX = hashlib.sha256(data).hexdigest()
        return data

    def test_only_one_process_cvar_differs_and_all_three_shells_parse(self):
        phases = MODULE.make_launchers(self.source, self.fixture())
        self.assertEqual([p['candidate'] for p in phases], [False, True, False])
        normalized = []
        with tempfile.TemporaryDirectory() as directory:
            for phase in phases:
                text = phase['source']
                self.assertIn(' -nosound ', text)
                self.assertNotIn('--private-broadcast\n', text)
                self.assertTrue(phase['runtime'].startswith('/tmp/vlampie-v5-vsm-ab-'))
                self.assertEqual(text.count(MODULE.CVAR), int(phase['candidate']))
                text = text.replace(phase['runtime'], '/ISOLATED-RUNTIME').replace(" '" + MODULE.CVAR + "' \\\n", '')
                normalized.append(text)
                path = pathlib.Path(directory) / (phase['label'] + '.sh')
                path.write_text(phase['source'])
                subprocess.run(['bash', '-n', str(path)], check=True)
        self.assertEqual(normalized[0], normalized[1])
        self.assertEqual(normalized[1], normalized[2])

    def test_changed_launcher_or_unpinned_fixture_is_rejected(self):
        fixture = self.fixture()
        with self.assertRaises(ValueError):
            MODULE.make_launchers(self.source + b'\n', fixture)
        with self.assertRaises(ValueError):
            MODULE.make_launchers(self.source, fixture + b' ')

    def test_real_or_official_binding_can_never_be_prepared(self):
        for value in [self.fixture(officialServerResult=True), self.fixture(isolatedFixture=False), self.fixture(cases=[{'request': {'canonical': {'gameId': '02704d1c-297c-473c-8765-0315e8a56f3d'}}}])]:
            MODULE.INDEX = hashlib.sha256(value).hexdigest()
            with self.assertRaises(ValueError):
                MODULE.make_launchers(self.source, value)

    def test_cache_manifest_proves_equal_bytes_and_detects_later_changes(self):
        with tempfile.TemporaryDirectory() as directory:
            source = pathlib.Path(directory) / 'seed'
            source.mkdir(mode=0o700)
            path = source / 'entry'
            path.write_bytes(b'local shader cache')
            path.chmod(0o600)
            copy = pathlib.Path(directory) / 'copy'
            shutil.copytree(source, copy)
            first = CACHE.cache_manifest(source, os.getuid())
            self.assertEqual(first, CACHE.cache_manifest(copy, os.getuid()))
            path.write_bytes(b'changed shader cache')
            self.assertNotEqual(first['treeSha256'], CACHE.cache_manifest(source, os.getuid())['treeSha256'])

    def test_private_permissions_do_not_make_a_symlink_a_valid_cache_entry(self):
        with tempfile.TemporaryDirectory() as directory:
            source = pathlib.Path(directory) / 'seed'
            source.mkdir(mode=0o700)
            path = source / 'entry'
            path.write_bytes(b'cache')
            path.chmod(0o600)
            (source / 'alias').symlink_to(path)
            with self.assertRaises(ValueError):
                CACHE.cache_manifest(source, os.getuid())


if __name__ == '__main__':
    unittest.main()
