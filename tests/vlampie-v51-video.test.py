import importlib.util
import hashlib
import json
import pathlib
import queue
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parents[1]

def load(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

D = load('v51_diagnostic', 'scripts/vlampie-v51/video-native-diagnostic.py')
N = load('v51_nvenc', 'scripts/vlampie-v51/video-nvenc-capture.py')
T = load('v51_targets', 'unreal/DuindorpV22/runtime-v51/private_native_targets_v51.py')
F = load('v51_full_targets', 'unreal/DuindorpV22/runtime-v51-full/private_native_targets_v51.py')
C = load('v51_nanite', 'scripts/vlampie-v51/video-nanite-candidate.py')
S = load('v51_shadow', 'scripts/vlampie-v51/video-shadow-queue-candidate.py')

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

    def test_full_show_has_separate_actual_binary_and_content_binding(self):
        target = F.native_target_v51('/tmp/vlampie-v51-staging-full-show-20261216')
        self.assertEqual(target['nativeBuildSha256'], '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6')
        self.assertEqual(target['gameId'], '25adab81-caf4-4f25-b6c0-2cc3a30ba93a')
        self.assertEqual(F.ASSETS, '71b2cd54b8a38c27d9bd6574fe7186a7917d2b8d8975664c7afd98831bebefc0')
        self.assertEqual(F.PLUGIN, '7e5fa0e603e86656dab4034a26cf4371b145c509f274712a6e56c5df28a58a5b')
        self.assertEqual(F.SHADERS, 'd0f10a9f534701af162978a29248c2137633383806672245b88dc23f6794b3b8')
        second = F.native_target_v51('/tmp/vlampie-v51-staging-full-show-r2-20261216')
        self.assertEqual(second['gameId'], 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6')
        self.assertEqual(second['marker'], 'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0')
        self.assertEqual(second['nativeBuildSha256'], target['nativeBuildSha256'])
        self.assertEqual(target['marker'], 'c5b67543-005d-42cc-9b80-1c0c36305683')
        for path in ['/tmp/vlampie-v51-staging-plingo-20261216', '/tmp/vlampie-v5-vervolg-20261215', '/tmp/vlampie-v51-staging-full-show-20261216/../vlampie-v51-staging-full-show-20261216']:
            with self.subTest(path=path), self.assertRaises(ValueError):
                F.native_target_v51(path)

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

    def test_nanite_commandlet_refuses_original_project_before_asset_work(self):
        fake = types.SimpleNamespace(Paths=types.SimpleNamespace(convert_relative_path_to_full=lambda p: p, project_dir=lambda: '/workspace/Vlampie/DuindorpLiveV22/project'))
        with patch.dict(sys.modules, {'unreal': fake}), self.assertRaisesRegex(ValueError, 'separately copied'):
            C.main()

    def test_shader_candidate_changes_only_bounded_queue_size_and_preserves_warning(self):
        original = b'// test fixture\n' + S.ORIGINAL + b'\nStatsBufferInterlockedEnableFlags(OVERFLOW);\nWARNING_STAYS;\n'
        with patch.object(S, 'ENGINE_SHADER_SHA256', hashlib.sha256(original).hexdigest()):
            changed = S.transform(original, 32)
            self.assertEqual(changed.replace(b'* 32U)', b'* 2U)'), original)
            self.assertIn(b'OVERFLOW', changed)
            self.assertIn(b'WARNING_STAYS', changed)
            for factor in [0, 2, 1024]:
                with self.subTest(factor=factor), self.assertRaises(ValueError):
                    S.transform(original, factor)

    def test_shader_candidate_refuses_different_engine_bytes_or_ambiguous_definition(self):
        for raw in [S.ORIGINAL, S.ORIGINAL + b'\n' + S.ORIGINAL]:
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                S.transform(raw, 32)

    def test_nanite_candidate_refuses_balls_and_engine_assets_before_mutation(self):
        with tempfile.TemporaryDirectory() as root:
            candidate = pathlib.Path(root) / 'project'
            candidate.mkdir()
            fake = types.SimpleNamespace(Paths=types.SimpleNamespace(convert_relative_path_to_full=lambda p: p, project_dir=lambda: str(candidate)))
            for asset in ['/Engine/BasicShapes/Sphere.Sphere', '/Game/DuindorpLive/Balls/SM_Ball_01.SM_Ball_01']:
                request = {'version': 1, 'originalProjectModified': False, 'shadowCastingChanged': False, 'casterGroup': 'static-studio', 'assets': [asset]}
                (candidate.parent / 'candidate-request.json').write_text(json.dumps(request))
                with self.subTest(asset=asset), patch.object(C, 'CANDIDATE', candidate), patch.dict(sys.modules, {'unreal': fake}), self.assertRaisesRegex(ValueError, 'bounded studio'):
                    C.main()

    def test_nanite_candidate_refuses_unexpected_asset_bytes_before_material_creation(self):
        with tempfile.TemporaryDirectory() as root:
            candidate = pathlib.Path(root) / 'project'
            asset = candidate / 'Content/DuindorpLive/Meshes/SM_Test.uasset'
            asset.parent.mkdir(parents=True)
            asset.write_bytes(b'changed source')
            request = {'version': 1, 'originalProjectModified': False, 'shadowCastingChanged': False, 'casterGroup': 'static-studio', 'assets': ['/Game/DuindorpLive/Meshes/SM_Test.SM_Test'], 'sourceContentSha256': {'Content/DuindorpLive/Meshes/SM_Test.uasset': '0' * 64}}
            (candidate.parent / 'candidate-request.json').write_text(json.dumps(request))
            fake = types.SimpleNamespace(Paths=types.SimpleNamespace(convert_relative_path_to_full=lambda p: p, project_dir=lambda: str(candidate)))
            with patch.object(C, 'CANDIDATE', candidate), patch.dict(sys.modules, {'unreal': fake}), self.assertRaisesRegex(ValueError, 'differs before conversion'):
                C.main()

if __name__ == '__main__':
    unittest.main()
