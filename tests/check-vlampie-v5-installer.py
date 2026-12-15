"""No host changes: exercise setup failures with owned temporary files only."""
import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace

spec = importlib.util.spec_from_file_location('v5_installer', Path(__file__).parents[1] / 'scripts/vlampie-v5/install-staging-config.py')
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)

class Recovery(unittest.TestCase):
    def run_install(self, failure):
        installed_module = getattr(self, 'installer', installer)
        with tempfile.TemporaryDirectory(prefix='v5-installer-test-') as name:
            base = Path(name)
            review, backup, bundle = base/'review', base/'backup', base/'bundle'
            review.mkdir()
            paths = tuple(str(base/('installed-'+str(i))) for i in range(4))
            manifest = {'files': {}}
            for i, path in enumerate(paths):
                Path(path).write_bytes(('old-'+str(i)).encode())
                source = review/path.lstrip('/')
                source.parent.mkdir(parents=True, exist_ok=True)
                source.write_bytes(('new-'+str(i)).encode())
                manifest['files'][path] = {'mode': '0600'}
            old = {path: Path(path).read_bytes() for path in paths}
            original = installed_module.atomic
            def write(path, data, mode):
                if failure == 'install' and str(path) == paths[1] and data.startswith(b'new'):
                    raise OSError('simulated installation failure')
                return original(path, data, mode)
            def read_bundle(*args):
                if failure == 'bundle':
                    raise ValueError('simulated bundle validation failure')
            helper = SimpleNamespace(read_bundle=read_bundle)
            with patch.object(installed_module, 'module', return_value=object()), patch.object(installed_module, 'digest', return_value=installed_module.LEGACY_HASH), patch.object(installed_module.subprocess, 'run'), patch.object(installed_module, 'atomic', side_effect=write):
                invoke = lambda: installed_module.apply_reviewed(review, manifest, {'PRIVATE': 'test-only'}, helper, {}, base/'legacy', backup, bundle, paths)
                if failure:
                    with self.assertRaises((ValueError, OSError)):
                        invoke()
                    self.assertFalse(backup.exists())
                    self.assertFalse(bundle.exists())
                    self.assertEqual({path: Path(path).read_bytes() for path in paths}, old)
                    # No stale root directory blocks a normal retry.
                    failure = None
                    invoke()
                else:
                    invoke()
            self.assertTrue(backup.is_dir())
            self.assertTrue((bundle/'runtime.json').is_file())
            for i, path in enumerate(paths):
                self.assertEqual(Path(path).read_bytes(), ('new-'+str(i)).encode())
                self.assertEqual((backup/str(i)).read_bytes(), old[path])
    def test_bundle_failure_before_install_is_retryable(self):
        self.run_install('bundle')
    def test_partial_install_restores_and_is_retryable(self):
        self.run_install('install')
    def test_success_preserves_private_backup(self):
        self.run_install(None)

spec_broadcast = importlib.util.spec_from_file_location('v5_broadcast_installer', Path(__file__).parents[1] / 'scripts/vlampie-v5/install-staging-broadcast-config.py')
broadcast_installer = importlib.util.module_from_spec(spec_broadcast)
spec_broadcast.loader.exec_module(broadcast_installer)
class BroadcastRecovery(Recovery):
    installer = broadcast_installer

if __name__ == '__main__':
    unittest.main()
