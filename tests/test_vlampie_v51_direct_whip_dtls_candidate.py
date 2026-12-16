import contextlib
import importlib.util
import io
import pathlib
import unittest
from unittest.mock import patch

PATH = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-direct-whip-dtls-candidate.py'
SPEC = importlib.util.spec_from_file_location('direct_whip_codec', PATH)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class DtlsCandidateTests(unittest.TestCase):
    def test_exact_frozen_predecessors_remain_readable(self):
        static = MODULE.load_static()
        self.assertEqual(static.load_base().ROOT, static.ROOT)

    def test_only_one_explicit_dependency_flag_added(self):
        static = MODULE.load_static()
        prefix = pathlib.Path('/private/prefix')
        original = static.configure_argv(prefix)
        actual = MODULE.configure_argv(static, prefix)
        self.assertEqual(actual, original + ['--enable-ffnvcodec', '--enable-protocol=dtls'])
        self.assertEqual(actual.count('--pkg-config-flags=--static'), 1)

    def test_default_does_not_execute_compile(self):
        output = io.StringIO()
        with patch('sys.argv', [str(PATH)]), patch.object(MODULE, 'compile_candidate') as compile_mock:
            with contextlib.redirect_stdout(output):
                MODULE.main()
            compile_mock.assert_not_called()
        self.assertIn('"readOnly":true', output.getvalue())
        self.assertIn('"publisherStarted":false', output.getvalue())


if __name__ == '__main__':
    unittest.main()
