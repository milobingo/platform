import importlib.util
import pathlib
import tempfile
import unittest
from unittest.mock import patch

PATH = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-direct-whip-static-candidate.py'
SPEC = importlib.util.spec_from_file_location('direct_whip_static', PATH)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class StaticCandidateTests(unittest.TestCase):
    def test_base_builder_is_exact_frozen_source(self):
        self.assertEqual(MODULE.load_base().ROOT, MODULE.ROOT)

    def test_static_dependency_flag_and_private_prefix(self):
        argv = MODULE.configure_argv(pathlib.Path('/private/prefix'))
        self.assertEqual(argv.count('--pkg-config-flags=--static'), 1)
        self.assertIn('--enable-nvenc', argv)
        self.assertIn('--enable-muxer=whip,mp4,matroska,null,framemd5', argv)
        self.assertIn('--extra-ldflags=-L/private/prefix/lib', argv)
        self.assertFalse(any('http:' in a or 'https:' in a for a in argv))
        self.assertNotIn('-r', argv)

    def test_refuses_a_different_signed_source_receipt(self):
        base = MODULE.load_base()
        with tempfile.TemporaryDirectory() as temporary, patch.object(MODULE, 'ROOT', pathlib.Path(temporary)):
            (pathlib.Path(temporary) / 'sources.json').write_text('{}')
            with self.assertRaisesRegex(ValueError, 'same verified signed source receipt'):
                MODULE.require_known_failure(base)

    def test_default_does_not_execute_compile(self):
        import contextlib
        import io
        output = io.StringIO()
        with patch('sys.argv', [str(PATH)]), patch.object(MODULE, 'compile_candidate') as compile_mock:
            with contextlib.redirect_stdout(output):
                MODULE.main()
            compile_mock.assert_not_called()
        self.assertIn('"readOnly":true', output.getvalue())
        self.assertIn('"publisherStarted":false', output.getvalue())


if __name__ == '__main__':
    unittest.main()
