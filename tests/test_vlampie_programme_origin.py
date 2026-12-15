"""Schema and temporary metadata-file tests; no GPU, process, API or media."""
import copy
import hashlib
import importlib.util
import json
import pathlib
import os
import sys
import tempfile
import types
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
TOOLS = ROOT / 'unreal/DuindorpV22/tests'
sys.path.insert(0, str(TOOLS))
try:
    SPEC = importlib.util.spec_from_file_location('programme_origin', TOOLS / 'observe-programme-origin.py')
    MODULE = importlib.util.module_from_spec(SPEC)
    SPEC.loader.exec_module(MODULE)
finally:
    sys.path.pop(0)


class ProgrammeOriginPureTests(unittest.TestCase):
    NOW = 1797364200000
    ENGINE = '00000000-0000-4000-8000-000000000001'
    CAPTURE = '00000000-0000-4000-8000-000000000002'
    EPOCH = '00000000-0000-4000-8000-000000000003'
    SESSION = '00000000-0000-4000-8000-000000000004'
    OTHER = '00000000-0000-4000-8000-000000000005'

    def config(self, **patch):
        return {'gameId': MODULE.R3_GAME, 'origin': MODULE.ORIGIN, 'engineId': self.ENGINE,
                'generation': 3, 'nativeBuildSha256': MODULE.BUILD,
                'expiresAt': self.NOW + 100000, **patch}

    def frame(self, **patch):
        return {'version': 1, 'gameId': MODULE.R3_GAME, 'environment': MODULE.ORIGIN,
                'engineId': self.ENGINE, 'generation': 3, 'nativeBuildSha256': MODULE.BUILD,
                'audio': False, 'width': 1280, 'height': 720, 'fps': 30,
                'pixelFormat': 'BGRA8', 'sequence': 1, 'slot': 1, 'file': 'frame-1.bgra',
                'capturedAt': self.NOW - 50, 'writtenAt': self.NOW - 20,
                'expiresAt': self.NOW + 1000, 'droppedFrames': 0,
                'captureId': self.CAPTURE, 'epoch': self.EPOCH,
                'appliedVersion': {'game': 1, 'studio': 1}, **patch}

    def jpeg(self, **patch):
        return self.frame(**{'file': 'frame-1.jpg', 'rawFile': 'frame-1.bgra', 'encoding': 'jpeg',
                             'mediaType': 'image/jpeg', 'jpegQuality': 65, 'bytes': 10000,
                             'encodedAt': self.NOW - 10, 'rawMetadataSha256': 'a' * 64,
                             'transportSequence': 1, 'compressorDroppedFrames': 0, **patch})

    def validate(self, frame, jpeg=False, **patch):
        return MODULE.validate_metadata(frame, self.config(), self.NOW, jpeg=jpeg, **patch)

    def test_exact_r3_native_binding_and_both_byte_formats(self):
        for pixel, suffix in [('BGRA8', 'bgra'), ('RGBA8', 'rgba')]:
            frame = self.frame(pixelFormat=pixel, file='frame-1.' + suffix)
            self.assertIs(self.validate(frame, capture_id=self.CAPTURE, epoch=self.EPOCH), frame)
        for field in ['gameId', 'engineId', 'environment', 'nativeBuildSha256']:
            value = self.OTHER if field.endswith('Id') else 'wrong'
            with self.subTest(field=field), self.assertRaises(ValueError):
                self.validate(self.frame(**{field: value}))
        for patch in [{'gameId': 'c71bcd73-bc2b-4e05-b98a-34fc8b844a40'},
                      {'origin': 'https://milo.dgwebservices.nl'}, {'generation': True},
                      {'nativeBuildSha256': '0' * 64}]:
            with self.subTest(config=patch), self.assertRaises(ValueError):
                MODULE.validate_metadata(self.frame(), self.config(**patch), self.NOW)
        for patch in [{'capture_id': self.OTHER}, {'epoch': self.OTHER}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.validate(self.frame(), **patch)

    def test_integer_aliases_and_wrong_video_or_slot_are_rejected(self):
        for field in ['version', 'generation', 'width', 'height', 'fps', 'slot', 'sequence',
                      'capturedAt', 'writtenAt', 'expiresAt', 'droppedFrames']:
            for value in [True, float(self.frame()[field])]:
                with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                    self.validate(self.frame(**{field: value}))
        for patch in [{'audio': 0}, {'audio': True}, {'width': 1920}, {'height': 1080},
                      {'fps': 60}, {'pixelFormat': 'FloatRGBA'}, {'slot': 2},
                      {'file': '../frame-1.bgra'}, {'sequence': 0},
                      {'appliedVersion': {'game': True, 'studio': 1}},
                      {'appliedVersion': {'game': 1, 'studio': 1.0}},
                      {'appliedVersion': {'game': 1, 'studio': 0}},
                      {'appliedVersion': {'game': 1, 'studio': 1, 'extra': 1}}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.validate(self.frame(**patch))

    def test_freshness_and_lifetime_are_not_extended_for_any_source(self):
        self.assertIsNotNone(self.validate(self.frame(capturedAt=self.NOW - 500)))
        for patch in [{'capturedAt': self.NOW - 501}, {'expiresAt': self.NOW}]:
            with self.subTest(patch=patch), self.assertRaises(MODULE.StaleFrame):
                self.validate(self.frame(**patch))
        for patch in [{'capturedAt': self.NOW + 1}, {'writtenAt': self.NOW + 51},
                      {'writtenAt': self.NOW - 51}, {'expiresAt': self.NOW + 10051}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError) as failure:
                self.validate(self.frame(**patch))
            self.assertNotIsInstance(failure.exception, MODULE.StaleFrame)
        with self.assertRaises(ValueError):
            MODULE.validate_metadata(self.frame(), self.config(expiresAt=self.NOW + 999), self.NOW)

    def test_jpeg_requires_exact_bounded_source_provenance(self):
        for quality in [65, 75, 85]:
            frame = self.jpeg(jpegQuality=quality)
            self.assertIs(self.validate(frame, jpeg=True), frame)
        for patch in [{'file': 'frame-2.jpg'}, {'rawFile': 'frame-1.rgba'},
                      {'encoding': 'png'}, {'mediaType': 'video/jpeg'},
                      {'jpegQuality': 64}, {'jpegQuality': 65.0},
                      {'bytes': 3}, {'bytes': 1024 * 1024 + 1}, {'bytes': True},
                      {'encodedAt': self.NOW + 51}, {'encodedAt': self.NOW - 51},
                      {'rawMetadataSha256': 'not-a-hash'}, {'transportSequence': True},
                      {'transportSequence': 0}, {'compressorDroppedFrames': -1}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.validate({**self.jpeg(), **patch}, jpeg=True)
        slow = {**self.jpeg(), 'capturedAt': self.NOW - 300,
                'writtenAt': self.NOW - 290, 'encodedAt': self.NOW - 49}
        with self.assertRaises(ValueError):
            self.validate(slow, jpeg=True)

    def projection_and_receipt(self):
        frame = self.frame()
        binding = {key: frame[key] for key in ['gameId', 'engineId', 'generation']}
        projection = {**binding, 'sessionId': self.SESSION, 'sequence': 7,
                      'snapshot': {'epoch': self.EPOCH, 'version': {'game': 1, 'studio': 1}, 'hold': None}}
        receipt = {**binding, 'sessionId': self.SESSION, 'sequence': 7, 'status': 'applied',
                   'captureId': self.CAPTURE, 'appliedVersion': {'game': 1, 'studio': 1},
                   'resultState': {'loaded': True, 'released': True, 'visible': True,
                                   'frame': 100, 'frameCount': 2460}}
        return projection, receipt, frame

    def test_classification_separates_moving_pause_end_and_preparation(self):
        projection, receipt, frame = self.projection_and_receipt()
        self.assertEqual(MODULE.classify_state(projection, receipt, frame), 'moving')
        receipt['resultState']['frame'] = 2459
        self.assertEqual(MODULE.classify_state(projection, receipt, frame), 'end-still')
        projection['snapshot']['hold'] = 'pause'
        self.assertEqual(MODULE.classify_state(projection, receipt, frame), 'paused')
        projection['snapshot']['hold'] = None
        receipt['resultState']['released'] = False
        self.assertEqual(MODULE.classify_state(projection, receipt, frame), 'preparation')
        receipt['resultState'].update(released=True, frame=True)
        self.assertEqual(MODULE.classify_state(projection, receipt, frame), 'unclassified')

    def test_unmatched_projection_receipt_or_capture_never_claims_movement(self):
        for patch in [{'sessionId': self.OTHER}, {'sequence': 8}, {'status': 'failed'},
                      {'captureId': self.OTHER}, {'gameId': self.OTHER},
                      {'engineId': self.OTHER}, {'generation': 2},
                      {'appliedVersion': {'game': 2, 'studio': 1}}]:
            projection, receipt, frame = self.projection_and_receipt()
            with self.subTest(patch=patch):
                self.assertEqual(MODULE.classify_state(projection, {**receipt, **patch}, frame), 'unclassified')
        projection, receipt, frame = self.projection_and_receipt()
        projection['snapshot']['epoch'] = self.OTHER
        self.assertEqual(MODULE.classify_state(projection, receipt, frame), 'unclassified')

    def test_projection_receipt_version_aliases_cannot_classify_a_real_frame(self):
        for side in ['projection', 'receipt']:
            for value in [True, 1.0]:
                projection, receipt, frame = self.projection_and_receipt()
                if side == 'projection':
                    projection['snapshot']['version']['game'] = value
                else:
                    receipt['appliedVersion']['game'] = value
                with self.subTest(side=side, value=value):
                    self.assertEqual(MODULE.classify_state(projection, receipt, frame), 'unclassified')

    def events(self):
        events = []
        for index, phase in enumerate(['moving', 'paused', 'moving', 'end-still']):
            sequence = 1 + index * 100
            captured = self.NOW + index * 20000
            frame = self.frame(sequence=sequence, slot=sequence % 3,
                               capturedAt=captured, writtenAt=captured + 1)
            frame['file'] = 'frame-' + str(frame['slot']) + '.bgra'
            digest = hashlib.sha256(json.dumps(frame, sort_keys=True).encode()).hexdigest()
            events.append({'kind': 'native', 'observedAt': captured + 5,
                           'metadata': frame, 'metadataSha256': digest, 'phase': phase})
            jpeg = {**frame, 'file': 'frame-' + str(frame['slot']) + '.jpg',
                    'rawFile': frame['file'], 'rawMetadataSha256': digest}
            events.append({'kind': 'jpeg', 'observedAt': captured + 10,
                           'metadata': jpeg, 'metadataSha256': 'b' * 64, 'phase': phase})
        return events

    def summary(self, events=None):
        return MODULE.summarize_window(self.events() if events is None else events,
                                       self.NOW, self.NOW + 60000)

    def test_exact_same_window_counts_real_observations_not_missing_sequences(self):
        events = self.events()
        events.insert(1, copy.deepcopy(events[0]))
        report = self.summary(events)
        for kind in ['native', 'jpeg']:
            stream = report[kind]
            self.assertEqual(stream['uniqueCompletedObserved'], 4)
            self.assertAlmostEqual(stream['observedCompletedFpsLowerBound'], 3 / 60)
            self.assertAlmostEqual(stream['exactWindowObservedFps'], 4 / 60)
            self.assertEqual(stream['enqueuedSequenceFpsDiagnosticOnly'], 5)
            self.assertEqual([x['phase'] for x in stream['phaseSegments']],
                             ['moving', 'paused', 'moving', 'end-still'])
            self.assertTrue(stream['windowCoveredWithin500ms'])
        self.assertEqual(report['jpegObservedRawHashJoins'], 4)
        self.assertEqual(report['jpegRawMetadataNotObserved'], 0)
        self.assertFalse(report['programmeReceived'])
        self.assertFalse(report['network'])
        self.assertFalse(report['ipcWrites'])

    def test_jpeg_source_hash_must_match_an_actually_observed_native_header(self):
        events = self.events()
        events[1]['metadata']['rawMetadataSha256'] = 'c' * 64
        with self.assertRaises(ValueError):
            self.summary(events)
        events = self.events()
        events[1]['metadata']['sequence'] = 2
        report = self.summary(events)
        self.assertEqual(report['jpegObservedRawHashJoins'], 3)
        self.assertEqual(report['jpegRawMetadataNotObserved'], 1)

    def test_repeated_jpeg_observation_does_not_create_an_extra_provenance_join(self):
        events = self.events()
        events.insert(2, copy.deepcopy(events[1]))
        report = self.summary(events)
        self.assertEqual(report['jpeg']['uniqueCompletedObserved'], 4)
        self.assertEqual(report['jpegObservedRawHashJoins'], 4)
        self.assertEqual(report['jpegRawMetadataNotObserved'], 0)

    def test_native_and_jpeg_must_describe_the_same_show_machine_and_profile(self):
        for field, value in [('gameId', self.OTHER), ('engineId', self.OTHER),
                             ('generation', 4), ('environment', 'production'),
                             ('nativeBuildSha256', 'c' * 64), ('width', 1920)]:
            events = self.events()
            for event in events:
                if event['kind'] == 'jpeg':
                    event['metadata'][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                self.summary(events)

    def test_window_alias_restart_and_bad_phase_are_rejected(self):
        for start, end in [(self.NOW, self.NOW + 59999), (self.NOW, self.NOW + 300001),
                           (float(self.NOW), self.NOW + 60000), (True, self.NOW + 60000)]:
            with self.subTest(window=(start, end)), self.assertRaises(ValueError):
                MODULE.summarize_window(self.events(), start, end)
        for patch in [{'sequence': 0}, {'captureId': self.OTHER}, {'epoch': self.OTHER},
                      {'capturedAt': self.NOW}]:
            events = self.events()
            events[2]['metadata'].update(patch)
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.summary(events)
        for patch in [{'phase': 'invented'}, {'metadataSha256': 'unverified'}]:
            events = self.events()
            events[0].update(patch)
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.summary(events)
        events = self.events()
        alias = copy.deepcopy(events[0])
        alias['metadata']['droppedFrames'] = 1
        events.insert(1, alias)
        with self.assertRaises(ValueError):
            self.summary(events)

    def test_completed_source_drop_counter_cannot_restart_inside_the_same_capture(self):
        for kind in ['native', 'jpeg']:
            events = self.events()
            rows = [event for event in events if event['kind'] == kind]
            rows[0]['metadata']['droppedFrames'] = 2
            rows[1]['metadata']['droppedFrames'] = 1
            with self.subTest(kind=kind), self.assertRaises(ValueError):
                self.summary(events)

    def private_metadata(self, directory, name='frame.json', value=b'{"sequence":1}\n'):
        path = pathlib.Path(directory) / name
        path.write_bytes(value)
        path.chmod(0o600)
        return path

    def test_owned_fd_reader_hashes_exact_complete_bytes(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = self.private_metadata(temporary, value=b'{\n  "sequence": 1\n}\n')
            parsed, digest = MODULE.read_owned(path)
            self.assertEqual(parsed, {'sequence': 1})
            self.assertEqual(digest, hashlib.sha256(path.read_bytes()).hexdigest())

    def test_atomic_replace_after_open_is_uncounted_and_new_file_can_be_read(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = self.private_metadata(temporary)
            replacement = self.private_metadata(temporary, 'replacement.json', b'{"sequence":2}\n')
            saved_read = os.read

            def replace_during_read(fd, maximum):
                os.replace(replacement, path)
                return saved_read(fd, maximum)

            with mock.patch.object(MODULE.os, 'read', side_effect=replace_during_read):
                with self.assertRaises(OSError):
                    MODULE.read_owned(path)
            self.assertEqual(MODULE.read_owned(path)[0], {'sequence': 2})

    def test_enoent_and_replace_before_open_are_uncounted_read_races(self):
        with tempfile.TemporaryDirectory() as temporary:
            missing = pathlib.Path(temporary) / 'missing.json'
            with self.assertRaises(FileNotFoundError):
                MODULE.read_owned(missing)
            path = self.private_metadata(temporary)
            replacement = self.private_metadata(temporary, 'replacement.json', b'{"sequence":2}\n')
            saved_open = os.open

            def replace_before_open(filename, flags, *args):
                os.replace(replacement, path)
                return saved_open(filename, flags, *args)

            with mock.patch.object(MODULE.os, 'open', side_effect=replace_before_open):
                with self.assertRaises(OSError):
                    MODULE.read_owned(path)

    def test_unsafe_permissions_symlinks_hardlinks_and_nonregular_are_fatal(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = self.private_metadata(temporary)
            path.chmod(0o644)
            with self.assertRaises(ValueError):
                MODULE.read_owned(path)
            path.chmod(0o600)
            link = pathlib.Path(temporary) / 'symlink.json'
            link.symlink_to(path)
            with self.assertRaises(ValueError):
                MODULE.read_owned(link)
            hardlink = pathlib.Path(temporary) / 'hardlink.json'
            os.link(path, hardlink)
            with self.assertRaises(ValueError):
                MODULE.read_owned(path)
            hardlink.unlink()
            directory = pathlib.Path(temporary) / 'directory.json'
            directory.mkdir(mode=0o700)
            with self.assertRaises(ValueError):
                MODULE.read_owned(directory)
            foreign = types.SimpleNamespace(st_mode=path.stat().st_mode, st_uid=os.getuid() + 1,
                                            st_nlink=1, st_size=path.stat().st_size)
            with mock.patch.object(MODULE.os, 'fstat', return_value=foreign):
                with self.assertRaises(ValueError):
                    MODULE.read_owned(path)

    def test_symlink_race_at_open_is_fatal_instead_of_a_skipped_replace(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = self.private_metadata(temporary)
            saved_open = os.open

            def symlink_at_open(filename, flags, *args):
                target = self.private_metadata(temporary, 'target.json')
                path.unlink()
                path.symlink_to(target)
                return saved_open(filename, flags, *args)

            with mock.patch.object(MODULE.os, 'open', side_effect=symlink_at_open):
                with self.assertRaises(ValueError):
                    MODULE.read_owned(path)


if __name__ == '__main__':
    unittest.main()
