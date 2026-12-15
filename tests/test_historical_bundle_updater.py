#!/usr/bin/python3
"""Private temporary files only; never sudo, install or access a real bundle."""
import importlib.util
import json
import os
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('history_update',
    ROOT / 'scripts/deploy/install-historical-bundle-validation.py')
updater = importlib.util.module_from_spec(spec)
spec.loader.exec_module(updater)


class HistoricalBundleUpdater(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.changes = []
        self.originals = []
        for i, mode in enumerate([0o755, 0o755, 0o440]):
            path = self.root / str(i)
            data = ('original-' + str(i)).encode()
            path.write_bytes(data)
            path.chmod(mode)
            self.originals.append((path, data, mode))
            self.changes.append((path, ('reviewed-' + str(i)).encode(), mode))

    def assert_original(self):
        for path, data, mode in self.originals:
            self.assertEqual(path.read_bytes(), data)
            self.assertEqual(stat.S_IMODE(path.stat().st_mode), mode)
        self.assertEqual(sorted(p.name for p in self.root.iterdir()), ['0', '1', '2'])

    def test_success_and_explicit_rollback_preserve_exact_bytes_and_modes(self):
        validations = []
        updater.transaction(self.changes, lambda: validations.append(True))
        for path, data, mode in self.changes:
            self.assertEqual(path.read_bytes(), data)
            self.assertEqual(stat.S_IMODE(path.stat().st_mode), mode)
        self.assertEqual(validations, [True])
        updater.transaction(self.originals, lambda: None)
        self.assert_original()

    def test_every_failure_after_a_real_rename_restores_all_three_originals(self):
        for failure_at in range(3):
            with self.subTest(failure_at=failure_at):
                count = [0]
                def failing_write(path, data, mode):
                    updater.atomic(path, data, mode)
                    value = count[0]
                    count[0] += 1
                    if value == failure_at:
                        raise OSError('injected failure after rename')
                with self.assertRaisesRegex(OSError, 'after rename'):
                    updater.transaction(self.changes, lambda: self.fail('unexpected validation'),
                        write=failing_write)
                self.assert_original()

    def test_validation_failure_or_signal_restores_files_without_partial_permission_change(self):
        for failure in [ValueError('bad sudoers'), InterruptedError('signal'), SystemExit(1)]:
            def refuse():
                raise failure
            with self.subTest(failure=type(failure).__name__), self.assertRaises(type(failure)):
                updater.transaction(self.changes, refuse)
            self.assert_original()

    def test_reviewed_render_has_exact_fixed_three_payloads_and_no_provider_values(self):
        import hashlib
        helper = (ROOT / 'infra/protected/deploy-helper.py').read_bytes()
        helper_hash = hashlib.sha256(helper).hexdigest()
        entry = (ROOT / 'infra/protected/deploy-entry.py').read_text().replace('__HELPER_SHA256__', helper_hash).encode()
        sudoers = (f'run-mil-stg ALL=(root) NOPASSWD:NOSETENV: sha256:{helper_hash} '
            '/usr/local/libexec/dg-milo-deploy-helper '
            '^deploy [a-f0-9]{40} [1-9][0-9]*-[1-9][0-9]* [A-Za-z0-9][A-Za-z0-9_.-]*$\n').encode()
        for item, data in zip(updater.FILES, [helper, entry, sudoers]):
            self.assertEqual(hashlib.sha256(data).hexdigest(), item[2])
        self.assertEqual([x[0] for x in updater.FILES], [
            '/usr/local/libexec/dg-milo-deploy-helper', '/usr/local/bin/dg-milo-deploy',
            '/etc/sudoers.d/milobingo-protected-deploy'])
        self.assertEqual(len(updater.CONFIG_IDS), 5)
        self.assertNotIn('DATABASE_URL', json.dumps(updater.ACCOUNTS))

    def test_partial_or_foreign_installed_state_is_refused_without_writes(self):
        fixtures = [(str(path), updater.digest(data), updater.digest(new[1]), mode)
            for (path, data, mode), new in zip(self.originals, self.changes)]
        with patch.object(updater, 'FILES', fixtures), \
                patch.object(updater, 'trusted', side_effect=Path):
            self.assertEqual(updater.installed_state(), 'original')
            self.changes[0][0].write_bytes(self.changes[0][1])
            with self.assertRaisesRegex(ValueError, 'Partial'):
                updater.installed_state()
            for path, data, mode in self.changes:
                updater.atomic(path, data, mode)
            self.assertEqual(updater.installed_state(), 'updated')
            self.changes[1][0].write_bytes(b'unreviewed')
            with self.assertRaisesRegex(ValueError, 'unreviewed'):
                updater.installed_state()

    def test_foreign_update_arguments_or_wrong_host_fail_before_writes(self):
        for argv in [[], ['--apply', '/arbitrary'], ['--force'], ['--rollback', '--apply']]:
            with self.subTest(argv=argv), self.assertRaises(ValueError), \
                    patch.object(updater, 'atomic', side_effect=AssertionError('unexpected write')):
                updater.main(argv)
        with patch.object(updater.os, 'geteuid', return_value=0), \
                patch.object(updater.socket, 'gethostname', return_value='other-vps'), \
                patch.object(updater, 'atomic', side_effect=AssertionError('unexpected write')), \
                self.assertRaises(ValueError):
            updater.main(['--apply'])
        self.assert_original()


if __name__ == '__main__':
    unittest.main()
