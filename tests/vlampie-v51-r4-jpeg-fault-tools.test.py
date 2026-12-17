"""No process access or signals: finite actual JPEG argv derivative regressions."""
import importlib.util
import pathlib
import tempfile
import unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
def load(path):
    spec = importlib.util.spec_from_file_location('r4_jpeg_' + path.stem, path)
    result = importlib.util.module_from_spec(spec); spec.loader.exec_module(result); return result
builder = load(ROOT / 'scripts/vlampie-v51/prepare-r4-jpeg-fault-tools.py')
class JpegGuard(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.addCleanup(self.temp.cleanup)
        self.directory = pathlib.Path(self.temp.name) / 'new'
        self.receipt = builder.build(self.directory)
        self.end = load(self.directory / 'diagnostics/video-r4-end-cleanup.py')
    def args(self, role, *tail):
        name = 'private-jpeg-capture-v51.py' if role == 'programme-jpeg' else 'private-preview-jpeg-v51.py'
        return ['python3', '-B', str(self.end.TOOLS / 'native' / name), '--runtime', str(self.end.RUNTIME), *tail]
    def test_exact_two_actual_vectors_and_original_defaults_remain(self):
        self.end.validate_argv('programme-jpeg', self.args('programme-jpeg', '--quality', '85', '--fps', '30'))
        self.end.validate_argv('preview-jpeg', self.args('preview-jpeg', '--quality', '75', '--fps', '4'))
        self.end.validate_argv('programme-jpeg', self.args('programme-jpeg'))
        self.end.validate_argv('preview-jpeg', self.args('preview-jpeg', '--fps', '8'))
    def test_no_other_quality_rate_extra_argument_or_crossrole(self):
        for role, tail in [('programme-jpeg', ['--quality','75','--fps','30']), ('programme-jpeg', ['--quality','85','--fps','29']), ('preview-jpeg', ['--quality','75','--fps','5']), ('preview-jpeg', ['--quality','85','--fps','4']), ('preview-jpeg', ['--fps','4','--quality','75']), ('preview-jpeg', ['--quality','75','--fps','4','--debug'])]:
            with self.subTest(role=role, tail=tail), self.assertRaises(ValueError): self.end.validate_argv(role, self.args(role, *tail))
        with self.assertRaises(ValueError): self.end.validate_argv('preview-jpeg', self.args('programme-jpeg','--quality','85','--fps','30'))
    def test_old_r3_path_wrong_executable_and_unknown_role_are_rejected(self):
        args = self.args('preview-jpeg','--quality','75','--fps','4')
        for changed in [[*args[:4], '/tmp/vlampie-v51-staging-full-show-r3-20261216', *args[5:]], ['/usr/bin/python3', *args[1:]], [*args[:2],'/tmp/foreign.py',*args[3:]]]:
            with self.assertRaises(ValueError): self.end.validate_argv('preview-jpeg', changed)
        with self.assertRaises(ValueError): self.end.validate_argv('foreign', args)
    def test_inverse_only_exact_insertion_and_hash_pin_changed(self):
        end = (ROOT / 'scripts/vlampie-v51/video-r4-end-cleanup.py').read_bytes(); common = (ROOT / 'scripts/vlampie-v51/video-r4-fault-common.py').read_bytes()
        changed, pinned = builder.derive(end, common)
        self.assertEqual(changed.replace(builder.INSERT.encode(), b''), end)
        self.assertEqual(pinned.replace(builder.sha(changed).encode(), builder.END_SHA.encode()), common)
        with self.assertRaises(ValueError): builder.derive(end + b'\n', common)
        self.assertEqual(load(self.directory/'diagnostics/video-r4-fault-common.py').PINS['video-r4-end-cleanup.py'], builder.sha(changed))
    def test_never_overwrites_existing_directory_or_changes_originals(self):
        with self.assertRaises(ValueError): builder.build(self.directory)
        self.assertEqual(builder.sha((ROOT / 'scripts/vlampie-v51/video-r4-end-cleanup.py').read_bytes()), builder.END_SHA)
if __name__ == '__main__': unittest.main()
