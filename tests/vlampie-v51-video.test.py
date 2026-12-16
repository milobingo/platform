import importlib.util
import pathlib
import queue
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]

def load(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

D = load('v51_diagnostic', 'scripts/vlampie-v51/video-native-diagnostic.py')
N = load('v51_nvenc', 'scripts/vlampie-v51/video-nvenc-capture.py')
T = load('v51_targets', 'unreal/DuindorpV22/runtime-v51/private_native_targets_v51.py')

class VideoV51(unittest.TestCase):
    def binding(self):
        return {'gameId': 'fake', 'engineId': 'engine', 'generation': 1, 'environment': 'staging', 'nativeBuildSha256': 'a' * 64}

    def frame(self):
        return {**self.binding(), 'role': 'programme', 'audio': False, 'width': 1280, 'height': 720, 'pixelFormat': 'BGRA8', 'sequence': 4, 'slot': 1, 'file': 'frame-1.bgra', 'capturedAt': 1000, 'writtenAt': 1010, 'expiresAt': 2000, 'captureId': 'capture', 'droppedFrames': 0}

    def test_new_runtime_allowlist_preserves_old_v5_targets_and_uses_actual_build(self):
        target = T.native_target_v51('/tmp/vlampie-v51-staging-plingo-20261216')
        self.assertEqual(target['nativeBuildSha256'], 'c4957c9d02215083c1f7ca646b38956313f1aee91f0306d4c461dda94c109340')
        self.assertEqual(target['gameId'], 'd4d434d0-1339-475c-b207-36c41fbbb735')
        for path in ['/tmp/vlampie-v5-vervolg-20261215', '/tmp/vlampie-v51-staging-plingo-20261216/../vlampie-v51-staging-plingo-20261216', '/tmp/other']:
            with self.subTest(path=path), self.assertRaises(ValueError):
                T.native_target_v51(path)

    def test_latest_slot_replaces_old_waiting_frame_without_queue_growth(self):
        q = queue.Queue(maxsize=1)
        self.assertEqual(N.offer_latest(q, 'a'), 0)
        self.assertEqual(N.offer_latest(q, 'b'), 1)
        self.assertEqual(N.offer_latest(q, 'c'), 1)
        self.assertEqual(q.qsize(), 1)
        self.assertEqual(q.get_nowait(), 'c')

    def test_encoder_source_checks_all_authority_and_clock_fields(self):
        f = self.frame()
        N.validate(f, self.binding(), 1100)
        for key, value in [('gameId', 'wrong'), ('engineId', 'wrong'), ('generation', 2), ('nativeBuildSha256', 'b' * 64), ('environment', 'production'), ('width', 640), ('audio', True), ('role', 'preview'), ('pixelFormat', 'RGBA8'), ('slot', 2), ('file', '../frame-1.bgra'), ('capturedAt', 1200), ('expiresAt', 1100)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                N.validate({**f, key: value}, self.binding(), 1100)
        with self.assertRaises(ValueError):
            N.validate(f, self.binding(), 1251)

    def test_preview_has_distinct_resolution_and_role(self):
        f = self.frame()
        D.validate_frame(f, self.binding(), 'a' * 64, 'programme', 1100)
        p = {**f, 'role': 'preview', 'width': 640, 'height': 360}
        D.validate_frame(p, self.binding(), 'a' * 64, 'preview', 1100)
        with self.assertRaises(ValueError):
            D.validate_frame(p, self.binding(), 'a' * 64, 'programme', 1100)

    def test_native_fps_counts_actual_unique_completed_frames(self):
        frames = []
        for seq, ms in [(1, 1000), (1, 1000), (2, 1033), (4, 1100)]:
            frames.append({**self.frame(), 'sequence': seq, 'capturedAt': ms})
        result = D.cadence(frames)
        self.assertEqual(result['observedFrames'], 3)
        self.assertEqual(result['observedCompletedFps'], 20)
        self.assertEqual(result['sourceSequenceDelta'], 3)
        self.assertFalse(result['receiverMeasurement'])
        self.assertEqual(result['intervalMs']['max'], 67)

    def test_native_capture_restart_and_counter_reversal_fail(self):
        a, b = self.frame(), {**self.frame(), 'sequence': 5, 'capturedAt': 1033}
        for changed in [{**b, 'captureId': 'new'}, {**b, 'sequence': 3}]:
            with self.assertRaises(ValueError):
                D.cadence([a, changed])

    def test_private_input_refuses_symlink_and_world_readable_files(self):
        with tempfile.TemporaryDirectory() as root:
            p = pathlib.Path(root) / 'frame'
            p.write_bytes(b'abc')
            p.chmod(0o600)
            self.assertEqual(N.read_private(p, 3), b'abc')
            with self.assertRaises(ValueError):
                N.read_private(p, 2)
            link = pathlib.Path(root) / 'link'
            link.symlink_to(p)
            with self.assertRaises(OSError):
                N.read_private(link, 3)
            p.chmod(0o644)
            with self.assertRaises(ValueError):
                N.read_private(p, 3)

if __name__ == '__main__':
    unittest.main()
