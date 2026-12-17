import copy
import importlib.util
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('postshow_cleanup', ROOT / 'scripts/vlampie-v51/video-postshow-native-cleanup.py')
module = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(module)


class PostshowCleanupScope(unittest.TestCase):
    def setUp(self):
        self.runtime = module.RUNTIMES['cold']
        self.argv = [module.ENGINE, module.PROJECT + '/DuindorpLive.uproject', '-game', '-VlampiePlatformV5',
                     '-VlampieV51Diagnostics', '-VlampieV51ShadowQueue', '-nosound',
                     '-VlampiePlatformDirectory=' + self.runtime + '/ipc',
                     '-VlampiePlatformCaptureDirectory=' + self.runtime + '/capture',
                     '-VlampiePlatformPreviewCaptureDirectory=' + self.runtime + '/preview-capture']
        self.intent = {'version': 1, 'pid': 321, 'argv': self.argv, 'nativeBuildSha256': module.BUILD,
                       'api': False, 'officialServerResult': False, 'localAudio': False}
        self.actual = {'actual_pid': 321, 'actual_uid': 1000, 'actual_start_ticks': 12345,
                       'actual_argv': self.argv, 'actual_exe': module.ENGINE}

    def test_exact_offline_child_identity_includes_startticks(self):
        one = module.owned_identity(self.intent, self.runtime, **self.actual)
        two = module.owned_identity(self.intent, self.runtime, **{**self.actual, 'actual_start_ticks': 12346})
        self.assertNotEqual(one['identitySha256'], two['identitySha256'])
        self.assertEqual(len(one['identitySha256']), 64)

    def test_live_staging_and_other_project_never_match(self):
        for runtime in ['/tmp/vlampie-v51-staging-full-show-20261216', '/tmp/vlampie-v51-staging-plingo-20261216']:
            with self.subTest(runtime=runtime), self.assertRaises(ValueError):
                module.owned_identity(self.intent, runtime, **self.actual)
        for field, value in [('actual_pid', 218852), ('actual_uid', 0), ('actual_start_ticks', 0),
                             ('actual_exe', '/other/UnrealEditor'), ('actual_argv', self.argv[:-1])]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                module.owned_identity(self.intent, self.runtime, **{**self.actual, field: value})

    def test_wrong_build_audio_api_and_ambiguous_runtime_refuse(self):
        for field, value in [('nativeBuildSha256', '0' * 64), ('api', True), ('officialServerResult', True), ('localAudio', True)]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                module.owned_identity({**self.intent, field: value}, self.runtime, **self.actual)
        for extra in [self.argv[-1], '-VlampiePlatformDirectory=/tmp/vlampie-v51-staging-full-show-20261216/ipc']:
            intent = copy.deepcopy(self.intent)
            intent['argv'].append(extra)
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                module.owned_identity(intent, self.runtime, **{**self.actual, 'actual_argv': intent['argv']})

    def test_start_ticks_parser_handles_spaces_and_parentheses_in_comm(self):
        raw = '321 (native name (studio)) ' + ' '.join(['S'] + ['0'] * 18 + ['12345'] + ['0'] * 8)
        self.assertEqual(module.process_start_ticks(raw), 12345)
        with self.assertRaises(ValueError):
            module.process_start_ticks('broken')

    def test_identity_change_after_pidfd_open_prevents_any_signal(self):
        identity = module.owned_identity(self.intent, self.runtime, **self.actual)
        signals, closed = [], []
        with self.assertRaises(ValueError):
            module.terminate_owned(identity, inspect_again=lambda runtime: {**identity, 'startTicks': 999},
                                   open_pidfd=lambda pid: 123, send_signal=lambda *args: signals.append(args),
                                   wait_exit=lambda fd: False, close_fd=closed.append)
        self.assertEqual(signals, [])
        self.assertEqual(closed, [123])

    def test_only_sigterm_to_the_pinned_pidfd_and_no_forcekill_on_timeout(self):
        identity = module.owned_identity(self.intent, self.runtime, **self.actual)
        events = []
        exited = module.terminate_owned(identity, inspect_again=lambda runtime: identity,
                                        open_pidfd=lambda pid: events.append(('open', pid)) or 123,
                                        send_signal=lambda fd, sig: events.append(('signal', fd, sig)),
                                        wait_exit=lambda fd: False,
                                        close_fd=lambda fd: events.append(('close', fd)))
        self.assertFalse(exited)
        self.assertEqual(events, [('open', 321), ('signal', 123, module.signal.SIGTERM), ('close', 123)])


if __name__ == '__main__':
    unittest.main()
