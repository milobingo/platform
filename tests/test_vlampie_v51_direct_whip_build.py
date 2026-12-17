import importlib.util
import io
import os
import pathlib
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import patch

SOURCE = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-direct-whip-build.py'
spec = importlib.util.spec_from_file_location('direct_whip_build', SOURCE)
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


class DirectWhipBuildTests(unittest.TestCase):
    def test_default_is_source_only_and_cannot_take_a_stream_url(self):
        result = subprocess.run(['python3', '-B', str(SOURCE)], capture_output=True, text=True, check=True)
        self.assertIn('"publisherStarted":false', result.stdout)
        self.assertIn('"systemPackagesChanged":false', result.stdout)
        self.assertEqual(len(build.SOURCES), 5)
        rejected = subprocess.run(['python3', '-B', str(SOURCE), '--whip-url', 'https://example.invalid'], capture_output=True)
        self.assertNotEqual(rejected.returncode, 0)

    def test_source_pins_are_https_and_not_floating_branches(self):
        self.assertTrue(all(v.startswith('https://') for v in build.SOURCES.values()))
        self.assertIn(build.NV_COMMIT, build.SOURCES['nv-codec-headers.tar.gz'])
        self.assertEqual(len(build.OPUS_SHA), 64)
        self.assertEqual(build.FINGERPRINT, 'FCF986EA15E6E293A5644F10B4322F04D67658D8')
        self.assertEqual(str(build.ROOT), '/dev/shm/vlampie-v51-direct-whip-build-20261216')

    def test_build_environment_drops_provider_and_application_secrets(self):
        with patch.dict(os.environ, {'OPENAI_API_KEY': 'secret-test', 'DATABASE_URL': 'postgresql://secret-test', 'SUPABASE_SERVICE_ROLE_KEY': 'secret-test', 'HTTPS_PROXY': 'https://proxy.invalid'}, clear=True):
            value = build.environment()
        self.assertFalse(any(k in value for k in ['OPENAI_API_KEY', 'DATABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'HOME']))
        self.assertEqual(value['HTTPS_PROXY'], 'https://proxy.invalid')
        self.assertTrue(value['TMPDIR'].startswith(str(build.ROOT)))

    def test_intent_and_receipt_writes_cannot_replace_previous_evidence(self):
        with tempfile.TemporaryDirectory() as temporary:
            p = pathlib.Path(temporary) / 'receipt.json'
            build.save(p, {'attempt': 1})
            self.assertEqual(p.stat().st_mode & 0o777, 0o600)
            with self.assertRaises(FileExistsError):
                build.save(p, {'attempt': 2})
            self.assertEqual(p.read_bytes(), b'{"attempt":1}')

    def test_archive_path_traversal_is_rejected_before_outside_write(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = pathlib.Path(temporary)
            archive = root / 'bad.tar'
            target = root / 'source'
            target.mkdir()
            with tarfile.open(archive, 'w') as f:
                info = tarfile.TarInfo('../outside')
                info.size = 3
                f.addfile(info, io.BytesIO(b'bad'))
            with self.assertRaises(tarfile.FilterError):
                build.extract_source(archive, target)
            self.assertFalse((root / 'outside').exists())

    def test_archive_symlink_cannot_escape_private_source(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = pathlib.Path(temporary)
            archive = root / 'bad-link.tar'
            target = root / 'source'
            target.mkdir()
            with tarfile.open(archive, 'w') as f:
                info = tarfile.TarInfo('escape')
                info.type = tarfile.SYMTYPE
                info.linkname = '/tmp'
                f.addfile(info)
            with self.assertRaises(tarfile.FilterError):
                build.extract_source(archive, target)
            self.assertFalse((target / 'escape').exists())

    def test_normal_source_archive_extracts_without_owner_or_mode_escape(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = pathlib.Path(temporary)
            archive = root / 'good.tar'
            target = root / 'source'
            target.mkdir()
            with tarfile.open(archive, 'w') as f:
                info = tarfile.TarInfo('package/source.c')
                info.size = 5
                f.addfile(info, io.BytesIO(b'code;'))
            build.extract_source(archive, target)
            self.assertEqual((target / 'package/source.c').read_bytes(), b'code;')

    def test_actual_owned_overbudget_child_is_stopped_without_escalation(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = pathlib.Path(temporary)
            root.chmod(0o700)
            (root / 'tmp').mkdir()
            with patch.object(build, 'ROOT', root), patch.object(build, 'capacity'):
                with self.assertRaisesRegex(ValueError, 'normal SIGTERM only'):
                    build.run(['python3', '-c', "from pathlib import Path;import time;Path('own-output').write_bytes(b'x'*8192);time.sleep(30)"], 'bounded-test', cwd=root, timeout=5, byte_budget=4096)
            self.assertEqual((root / 'own-output').stat().st_size, 8192)


if __name__ == '__main__':
    unittest.main()
