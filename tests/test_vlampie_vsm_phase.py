"""Synthetic guards and owned temporary evidence files; no editor, GPU or API."""
import copy
import importlib.util
import json
import pathlib
import unittest
import tempfile
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('vsm_phase', ROOT / 'unreal/DuindorpV22/tests/run-isolated-vsm-phase.py')
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class OfflinePhasePureTests(unittest.TestCase):
    NOW = 1797364200000
    CAPTURE = '00000000-0000-4000-8000-000000000001'
    EPOCH = '00000000-0000-4000-8000-000000000002'
    OTHER = '00000000-0000-4000-8000-000000000003'

    def frame(self, **changed):
        value = {'version': 1, 'gameId': MODULE.GAME, 'engineId': MODULE.ENGINE,
                 'generation': 1, 'environment': 'staging', 'nativeBuildSha256': MODULE.BUILD,
                 'audio': False, 'width': 1280, 'height': 720, 'fps': 30,
                 'pixelFormat': 'BGRA8', 'sequence': 1, 'slot': 1, 'file': 'frame-1.bgra',
                 'capturedAt': self.NOW - 50, 'writtenAt': self.NOW - 25,
                 'expiresAt': self.NOW + 1000, 'droppedFrames': 0,
                 'captureId': self.CAPTURE, 'epoch': self.EPOCH,
                 'appliedVersion': {'game': 1, 'studio': 1}}
        value.update(changed)
        return value

    def validate(self, frame, **options):
        return MODULE.validate_frame('/tmp/vlampie-v5-vsm-ab-baseline1-20261215', frame, self.NOW, **options)

    def test_exact_three_offline_runtimes_and_both_real_byte_formats(self):
        for phase in MODULE.PHASES:
            runtime = '/tmp/vlampie-v5-vsm-ab-' + phase + '-20261215'
            for pixel, suffix in [('BGRA8', 'bgra'), ('RGBA8', 'rgba')]:
                frame = self.frame(pixelFormat=pixel, file='frame-1.' + suffix)
                self.assertIs(MODULE.validate_frame(runtime, frame, self.NOW, self.CAPTURE, self.EPOCH), frame)
        for runtime in ['/tmp/vlampie-v5-staging-broadcast-20261215-r2',
                        '/tmp/vlampie-v5-staging-broadcast-20261215-r3',
                        '/tmp/vlampie-v5-vsm-ab-baseline1-20261215/..',
                        '/tmp/vlampie-v5-vsm-ab-unknown-20261215']:
            with self.subTest(runtime=runtime), self.assertRaises(ValueError):
                MODULE.validate_frame(runtime, self.frame(), self.NOW)

    def test_real_show_generation_engine_origin_and_module_are_never_accepted(self):
        for patch in [{'gameId': 'c71bcd73-bc2b-4e05-b98a-34fc8b844a40'},
                      {'gameId': '02704d1c-297c-473c-8765-0315e8a56f3d'},
                      {'engineId': self.OTHER}, {'generation': 2}, {'environment': 'production'},
                      {'nativeBuildSha256': '0' * 64}, {'version': 2}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.validate(self.frame(**patch))

    def test_strict_audio_video_dimensions_format_and_ring_slot(self):
        for patch in [{'audio': True}, {'audio': 0}, {'width': 1920}, {'height': 1080},
                      {'fps': 60}, {'pixelFormat': 'FloatRGBA'}, {'slot': 2},
                      {'file': '../frame-1.bgra'}, {'file': 'frame-1.rgba'},
                      {'sequence': 0}, {'sequence': True}, {'slot': True}, {'slot': 1.0},
                      {'version': True}, {'generation': True}, {'version': 1.0}, {'generation': 1.0},
                      {'width': 1280.0}, {'height': 720.0}, {'fps': 30.0}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.validate(self.frame(**patch))

    def test_only_completed_fresh_limited_frames_with_bound_capture_and_epoch(self):
        self.assertIsNotNone(self.validate(self.frame(capturedAt=self.NOW - 500), capture_id=self.CAPTURE, epoch=self.EPOCH))
        for patch in [{'capturedAt': self.NOW - 501}, {'capturedAt': self.NOW + 1},
                      {'writtenAt': self.NOW - 100}, {'writtenAt': self.NOW + 51},
                      {'expiresAt': self.NOW}, {'expiresAt': self.NOW + 10051},
                      {'capturedAt': True}, {'droppedFrames': -1},
                      {'captureId': ''}, {'epoch': 'unbound'},
                      {'appliedVersion': {'game': 1, 'studio': 0}},
                      {'appliedVersion': {'game': True, 'studio': 1}},
                      {'appliedVersion': {'game': 1, 'studio': 1, 'extra': 1}}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.validate(self.frame(**patch))
        with self.assertRaises(ValueError):
            self.validate(self.frame(), capture_id=self.OTHER)
        with self.assertRaises(ValueError):
            self.validate(self.frame(), epoch=self.OTHER)

    def test_observed_completed_lower_bound_never_infers_missing_queued_frames(self):
        frames = [self.frame(sequence=i * 10 + 1, capturedAt=self.NOW + i * 1000,
                             writtenAt=self.NOW + i * 1000 + 1, droppedFrames=i)
                  for i in range(3)]
        report = MODULE.capture_summary(frames)
        self.assertEqual(report['measurementSeconds'], 2)
        self.assertEqual(report['uniqueCompletedFramesObserved'], 3)
        self.assertEqual(report['observedCompletedFpsLowerBound'], 1)
        self.assertEqual(report['enqueuedSequenceFpsDiagnosticOnly'], 10)
        self.assertEqual(report['droppedFramesDelta'], 2)
        self.assertFalse(report['programmeReceived'])

    def test_identical_repeated_reads_do_not_count_another_completed_frame(self):
        first = self.frame()
        last = self.frame(sequence=2, capturedAt=first['capturedAt'] + 40,
                          writtenAt=first['writtenAt'] + 40)
        report = MODULE.capture_summary([first, copy.deepcopy(first), last, copy.deepcopy(last)])
        self.assertEqual(report['uniqueCompletedFramesObserved'], 2)
        self.assertEqual(report['observedCompletedFpsLowerBound'], 25)
        with self.assertRaises(ValueError):
            MODULE.capture_summary([first, copy.deepcopy(first)])
        with self.assertRaises(ValueError):
            MODULE.capture_summary([first])

    def test_summary_rejects_counter_rollback_metadata_alias_and_cross_process_or_epoch(self):
        first = self.frame(sequence=10, capturedAt=self.NOW, writtenAt=self.NOW, droppedFrames=2)
        last = self.frame(sequence=11, capturedAt=self.NOW + 40, writtenAt=self.NOW + 40, droppedFrames=3)
        for patch in [{'sequence': 9}, {'capturedAt': self.NOW - 1}, {'capturedAt': self.NOW},
                      {'droppedFrames': 1}, {'captureId': self.OTHER}, {'epoch': self.OTHER},
                      {'sequence': 10, 'capturedAt': self.NOW}]:
            changed = {**last, **patch}
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                MODULE.capture_summary([first, changed])

    def test_only_old_or_expired_otherwise_valid_frames_are_temporarily_not_ready(self):
        self.assertTrue(issubclass(MODULE.FrameNotReady, ValueError))
        # A cold renderer may have completed an old frame before it can produce
        # the next fresh one. Its age is not permission to count it as a sample.
        for frame in [self.frame(capturedAt=self.NOW - 2073, writtenAt=self.NOW - 2000),
                      self.frame(expiresAt=self.NOW - 1),
                      self.frame(capturedAt=self.NOW - 501, writtenAt=self.NOW - 400)]:
            with self.subTest(frame=frame), self.assertRaises(MODULE.FrameNotReady):
                self.validate(frame, capture_id=self.CAPTURE, epoch=self.EPOCH)
        self.assertIsNotNone(self.validate(self.frame(), capture_id=self.CAPTURE, epoch=self.EPOCH))

    def test_stale_frames_never_hide_identity_profile_version_or_clock_corruption(self):
        old = self.frame(capturedAt=self.NOW - 2073, writtenAt=self.NOW - 2000)
        for patch in [{'gameId': self.OTHER}, {'engineId': self.OTHER}, {'generation': 2},
                      {'captureId': self.OTHER}, {'epoch': self.OTHER}, {'audio': True},
                      {'width': 1920}, {'version': True},
                      {'appliedVersion': {'game': 0, 'studio': 1}},
                      {'appliedVersion': {'game': True, 'studio': 1}}]:
            with self.subTest(patch=patch):
                with self.assertRaises(ValueError) as failure:
                    self.validate({**old, **patch}, capture_id=self.CAPTURE, epoch=self.EPOCH)
                self.assertNotIsInstance(failure.exception, MODULE.FrameNotReady)
        for patch in [{'capturedAt': self.NOW + 1},
                      {'capturedAt': self.NOW + 1, 'writtenAt': self.NOW + 1},
                      {'writtenAt': self.NOW - 100},
                      {'writtenAt': self.NOW + 51}, {'expiresAt': self.NOW + 10051}]:
            with self.subTest(clock=patch):
                with self.assertRaises(ValueError) as failure:
                    self.validate(self.frame(**patch))
                self.assertNotIsInstance(failure.exception, MODULE.FrameNotReady)

    def test_completed_image_snapshot_failure_is_released_once_and_does_not_mask_receipts(self):
        for error in [FileNotFoundError('raw slot moved'), json.JSONDecodeError('metadata changed', '{', 1)]:
            job, images, races, receipt_checks = {'future': None}, [], [], []

            class FailedImage:
                calls = 0

                def done(self):
                    return True

                def result(self):
                    self.calls += 1
                    self_test.assertIsNone(job['future'])
                    raise error

            self_test = self
            future = FailedImage()
            job['future'] = future
            # This is the actual collector used before the observer's receipt
            # read. A failed completed image must not abort that read or be
            # revisited on the next poll.
            for _ in range(2):
                MODULE.collect_image_future(job, images, races, self.NOW)
                receipt_checks.append('native receipt/end window reached')
            self.assertEqual(future.calls, 1)
            self.assertEqual(len(receipt_checks), 2)
            self.assertEqual(images, [])
            self.assertEqual(races, [{'observedAt': self.NOW, 'kind': type(error).__name__,
                                     'imageCounted': False, 'programmeReceived': False}])

    def test_image_future_pending_success_and_changed_snapshot_are_distinct(self):
        from concurrent.futures import Future
        job, images, races = {'future': Future()}, [], []
        future = job['future']
        MODULE.collect_image_future(job, images, races, self.NOW)
        self.assertIs(job['future'], future)
        self.assertEqual((images, races), ([], []))
        item = {'path': 'frame-1.jpg', 'sequence': 1}
        future.set_result(item)
        MODULE.collect_image_future(job, images, races, self.NOW)
        self.assertIsNone(job['future'])
        self.assertEqual(images, [item])
        self.assertEqual(races, [])
        changed = Future()
        changed.set_result(None)
        job['future'] = changed
        MODULE.collect_image_future(job, images, races, self.NOW)
        self.assertIsNone(job['future'])
        self.assertEqual(images, [item])
        self.assertEqual(races[0]['kind'], 'SnapshotChanged')

    def test_unexpected_image_failures_remain_fatal_with_job_already_released(self):
        from concurrent.futures import Future
        for error in [PermissionError('not owned'), ValueError('raw size differs'),
                      RuntimeError('image decode failed')]:
            future = Future()
            future.set_exception(error)
            job, images, races = {'future': future}, [], []
            with self.subTest(error=type(error).__name__), self.assertRaises(type(error)):
                MODULE.collect_image_future(job, images, races, self.NOW)
            self.assertIsNone(job['future'])
            self.assertEqual((images, races), ([], []))


    def test_resolved_cvar_value_and_origin_are_parsed_before_any_500_character_clip(self):
        query = 'r.Shadow.Virtual.NonNanite.IncludeInCoarsePages'
        long_line = 'x' * 856 + query + ' = "0"      LastSetBy: SystemSettingsIni'
        # Reproduce the actual old failure: a full-line match existed, but its
        # 500-character diagnostic prefix did not contain the match at all.
        self.assertNotIn(query, long_line[:500])
        event, = MODULE.cvar_query_events([long_line])
        self.assertEqual(event['value'], 0)
        self.assertEqual(event['lastSetBy'], 'SystemSettingsIni')
        self.assertEqual(event['matchOffset'], 856)
        self.assertEqual(event['lineLength'], len(long_line))
        self.assertEqual(event['lineSha256'], MODULE.sha(long_line.encode()))
        self.assertEqual(event['diagnosticPrefix'], long_line[:500])
        constructor, = MODULE.cvar_query_events([query + ' = "1" LastSetBy: Constructor'])
        self.assertEqual((constructor['value'], constructor['lastSetBy']), (1, 'Constructor'))

    def test_a_launcher_argument_is_diagnostic_and_never_resolved_process_cvar_proof(self):
        query = 'r.Shadow.Virtual.NonNanite.IncludeInCoarsePages'
        for line in ['x' * 856 + '-ini:Engine:[SystemSettings]:' + query + '=0 -ResX=1280',
                     query + ' = "2" LastSetBy: SystemSettingsIni',
                     query + ' = "10" LastSetBy: SystemSettingsIni',
                     query + ' = "01" LastSetBy: SystemSettingsIni',
                     'LastSetBy: Constructor ' + query + '=1',
                     query + '=1 extra text LastSetBy: Constructor']:
            with self.subTest(line=line):
                self.assertEqual(MODULE.cvar_query_events([line]), [])

    def test_last_resolved_cvar_query_wins_in_both_value_orders(self):
        query = 'r.Shadow.Virtual.NonNanite.IncludeInCoarsePages'
        for previous, final in [(1, 0), (0, 1)]:
            lines = [query + ' = "' + str(previous) + '" LastSetBy: Constructor',
                     'x' * 856 + query + ' = "' + str(final) + '" LastSetBy: SystemSettingsIni',
                     '-ini:Engine:[SystemSettings]:' + query + '=' + str(previous)]
            events = MODULE.cvar_query_events(lines)
            self.assertEqual([event['value'] for event in events], [previous, final])
            self.assertIs(MODULE.confirmed_cvar_query(events, final), events[-1])
            self.assertEqual(events[-1]['lastSetBy'], 'SystemSettingsIni')
            # A formerly correct setting cannot hide a later opposite resolved
            # value; irrelevant launcher arguments cannot change the verdict.
            with self.assertRaises(ValueError):
                MODULE.confirmed_cvar_query(events, previous)
        with self.assertRaises(ValueError):
            MODULE.confirmed_cvar_query([], 0)

    def test_measurements_are_fsynced_before_late_log_failure_and_can_never_be_overwritten(self):
        measurements = {'samples': [self.frame()], 'resources': [], 'images': [],
                        'resultTransitions': [], 'reconstructed': False}
        with tempfile.TemporaryDirectory() as directory:
            runtime = pathlib.Path(directory)
            with mock.patch.object(MODULE.os, 'fsync', wraps=MODULE.os.fsync) as sync:
                receipt = MODULE.persist_measurements(runtime, measurements)
                self.assertGreaterEqual(sync.call_count, 2, 'file and directory must both be durable')
            self.assertTrue(receipt['fsynced'])
            self.assertFalse(receipt['reconstructed'])
            self.assertEqual(receipt['observedSamples'], 1)
            path = runtime / receipt['path']
            original = path.read_bytes()
            self.assertEqual(receipt['sha256'], MODULE.sha(original))
            self.assertEqual(json.loads(original), measurements)
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            # A later parser exception does not remove/replace the already
            # preserved actual measurements. It is not a successful phase.
            with self.assertRaises(RuntimeError):
                raise RuntimeError('synthetic late log interpretation failure')
            self.assertEqual(path.read_bytes(), original)
            with self.assertRaises(FileExistsError):
                MODULE.persist_measurements(runtime, {'samples': []})
            self.assertEqual(path.read_bytes(), original)
            with mock.patch.object(MODULE.os, 'fsync', side_effect=OSError('synthetic fsync failure')):
                with self.assertRaises(OSError):
                    MODULE.save(runtime / 'must-fail.json', measurements)


if __name__ == '__main__':
    unittest.main()
