"""Pure source derivation only; no recovery module is imported or executed."""
import importlib.util
import pathlib
import stat
import tempfile
import unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('r4_jpeg_recovery_builder', ROOT / 'scripts/vlampie-v51/prepare-r4-jpeg-recovery.py')
builder = importlib.util.module_from_spec(spec); spec.loader.exec_module(builder)
class RecoveryDerivative(unittest.TestCase):
    def test_exact_inverse_preserves_all_admission_alias_sequence_and_deadline_code(self):
        original = builder.SOURCE.read_bytes(); changed = builder.derive(original)
        self.assertEqual(changed.replace(builder.NEW, builder.OLD), original)
        self.assertEqual(original, builder.SOURCE.read_bytes())
        self.assertEqual(changed.count(builder.NEW), 1)
    def test_modified_source_or_foreign_root_is_not_accepted(self):
        original = builder.SOURCE.read_bytes()
        for raw in [original + b'\n', original.replace(b'450000', b'450001'), original.replace(builder.OLD, b"FAULT = pathlib.Path('/tmp/other')"), original.replace(b'RUNTIME =', b'OTHER =')]:
            with self.assertRaises(ValueError): builder.derive(raw)
    def test_private_new_files_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as name:
            out = pathlib.Path(name) / 'new'; receipt = builder.build(out)
            self.assertEqual(stat.S_IMODE(out.stat().st_mode), 0o700)
            self.assertEqual(stat.S_IMODE((out / 'recover-role-r4.py').stat().st_mode), 0o600)
            self.assertEqual(receipt['derivedSha256'], builder.sha((out / 'recover-role-r4.py').read_bytes()))
            self.assertFalse(receipt['modulesImported']); self.assertEqual(receipt['processesStarted'], 0); self.assertEqual(receipt['signalsSent'], 0)
            with self.assertRaises(ValueError): builder.build(out)
    def test_nonprivate_parent_and_relative_output_are_rejected(self):
        with tempfile.TemporaryDirectory() as name:
            parent = pathlib.Path(name); parent.chmod(0o755)
            with self.assertRaises(ValueError): builder.build(parent / 'new')
        with self.assertRaises(ValueError): builder.build(pathlib.Path('relative-new'))
if __name__ == '__main__': unittest.main()
