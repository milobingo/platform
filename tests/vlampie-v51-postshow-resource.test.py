import importlib.util
import pathlib
import unittest

SOURCE = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-postshow-resource-sample.py'
spec = importlib.util.spec_from_file_location('postshow_resources', SOURCE)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class Resources(unittest.TestCase):
    def fixture(self):
        root = pathlib.Path(module.PREFIX + 'cold-grand-case82-20261216')
        args = ['/private/UnrealEditor', module.PROJECT, '-VlampiePlatformV5', '-VlampiePlatformDirectory=' + str(root / 'ipc'), '-nosound']
        return root, {'pid': 123, 'nativeBuildSha256': module.BUILD, 'argv': args}, args

    def test_exact_owned_identified_native_scope(self):
        root, intent, args = self.fixture()
        module.validate_scope(root, intent, 123, '100', 1000, args, '100')
        for pid, uid, ticks in [(124, 1000, '100'), (123, 0, '100'), (123, 1000, '101')]:
            with self.assertRaises(ValueError):
                module.validate_scope(root, intent, pid, '100', uid, args, ticks)

    def test_other_runtimes_changed_build_and_standalone_process_fail(self):
        root, intent, args = self.fixture()
        with self.assertRaises(ValueError):
            module.validate_scope(pathlib.Path('/tmp/vlampie-v51-staging-full-show-r2-20261216'), intent, 123, '100', 1000, args, '100')
        with self.assertRaises(ValueError):
            module.validate_scope(root, {**intent, 'nativeBuildSha256': '0' * 64}, 123, '100', 1000, args, '100')
        with self.assertRaises(ValueError):
            module.validate_scope(root, intent, 123, '100', 1000, args[:-1], '100')

    def test_sampler_cannot_signal_or_start_renderer(self):
        source = SOURCE.read_text()
        self.assertNotIn('Popen', source)
        self.assertNotIn('os.kill', source)
        self.assertNotIn('pidfd_send_signal', source)
        self.assertIn("'captureNotReady': frame is None", source)
        self.assertIn("'gpuCountersScope': 'whole-shared-gpu'", source)


if __name__ == '__main__':
    unittest.main()
