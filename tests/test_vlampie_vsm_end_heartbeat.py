"""Pure end-still vectors: no editor, GPU, packet files or process is started."""
import copy
import importlib.util
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    'vsm_protocol_heartbeat',
    ROOT / 'unreal/DuindorpV22/tests/native-protocol-rehearsal.py')
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class FakeClock:
    def __init__(self):
        self.value = 100.0
        self.sleeps = []

    def monotonic(self):
        return self.value

    def sleep(self, seconds):
        if seconds < 0 or seconds > .25:
            raise AssertionError('Heartbeat sleep exceeded its bound')
        self.sleeps.append(seconds)
        self.value += seconds


class VerifiedEndHeartbeatTests(unittest.TestCase):
    def final(self, **changed):
        value = {'loaded': True, 'released': True, 'visible': True,
                 'localAudio': False, 'frameCount': 2460, 'frame': 2459,
                 'presentationId': '9a7616cd-0983-4f85-9105-639d1b986747',
                 'resultId': '5cef9562-9257-4f42-8e04-ef089f9f92b9',
                 'winnerId': '00000000-0000-4000-8000-000000000008',
                 'preparationHash': 'a' * 64, 'artifactSha256': 'b' * 64}
        return {**value, **changed}

    def run_heartbeat(self, expected, packet):
        clock = FakeClock()
        return MODULE.heartbeat_verified_end(
            packet, expected, clock=clock.monotonic, sleep=clock.sleep)

    def test_twelve_seconds_only_empty_packets_keep_original_cue_drawn_and_result(self):
        clock = FakeClock()
        expected = self.final()
        cue = {'mode': 'start', 'presentationId': expected['presentationId'],
               'resultId': expected['resultId'], 'cueId': 'original-cue'}
        snapshot = {'drawn': [29], 'result': {'id': expected['resultId']}}
        original = copy.deepcopy((expected, cue, snapshot))
        calls = []

        def packet(**kwargs):
            calls.append({'at': clock.value, **copy.deepcopy(kwargs)})
            clock.value += .01
            return {'status': 'applied', 'resultState': copy.deepcopy(expected),
                    'commands': [], 'localAudio': False, 'drawn': snapshot['drawn'],
                    'resultPresentation': copy.deepcopy(cue)}

        report = MODULE.heartbeat_verified_end(
            packet, expected, clock=clock.monotonic, sleep=clock.sleep)
        self.assertEqual((expected, cue, snapshot), original)
        self.assertEqual(report['requestedSeconds'], 12)
        self.assertAlmostEqual(report['observedSeconds'], 12)
        self.assertEqual(report['emptyHeartbeatCount'], len(calls))
        self.assertGreater(len(calls), 1)
        self.assertTrue(report['commandsEmpty'])
        self.assertFalse(report['localAudio'])
        self.assertFalse(report['officialServerResult'])
        self.assertFalse(report['programmeConfirmed'])
        self.assertEqual(report['unchangedResultState'], expected)
        self.assertGreaterEqual(report['lastVerifiedSeconds'], 10)
        for call in calls:
            self.assertEqual(set(call), {'at', 'commands', 'recovery', 'timeout_seconds'})
            self.assertEqual(call['commands'], [])
            self.assertIs(call['recovery'], False)
            self.assertGreater(call['timeout_seconds'], 0)
            self.assertLessEqual(call['timeout_seconds'], 8)
            self.assertLessEqual(call['timeout_seconds'], 112 - call['at'])
            self.assertLess(call['at'], 112)

    def test_timeout_shrinks_to_remaining_budget_and_no_packet_starts_after_end(self):
        clock = FakeClock()
        expected = self.final()
        timeouts = []

        def packet(**kwargs):
            timeouts.append(kwargs['timeout_seconds'])
            clock.value += kwargs['timeout_seconds']
            return {'resultState': expected, 'commands': [], 'localAudio': False}

        report = MODULE.heartbeat_verified_end(
            packet, expected, clock=clock.monotonic, sleep=clock.sleep)
        self.assertEqual(timeouts, [8, 3.75])
        self.assertAlmostEqual(report['observedSeconds'], 12)
        self.assertEqual(report['emptyHeartbeatCount'], 2)

    def test_sub_poll_tail_keeps_last_real_ack_without_a_new_ipc_intent(self):
        clock = FakeClock()
        expected = self.final()
        calls = []

        def packet(**kwargs):
            calls.append({'at': clock.value, **kwargs})
            elapsed = 8 if len(calls) == 1 else 3.49
            self.assertLessEqual(elapsed, kwargs['timeout_seconds'])
            clock.value += elapsed
            return {'resultState': copy.deepcopy(expected), 'commands': [], 'localAudio': False}

        report = MODULE.heartbeat_verified_end(
            packet, expected, clock=clock.monotonic, sleep=clock.sleep)
        self.assertEqual(len(calls), 2)
        self.assertAlmostEqual(report['observedSeconds'], 12)
        self.assertAlmostEqual(report['lastVerifiedSeconds'], 11.74)
        self.assertAlmostEqual(clock.sleeps[-1], .01)

    def test_short_budget_reads_real_ack_before_original_deadline(self):
        clock = FakeClock()
        started = clock.value
        receipt = {'sessionId': 'same-session', 'sequence': 416, 'status': 'applied'}
        reads, validated = [], []

        def read():
            reads.append(clock.value)
            return receipt if clock.value - started >= .005 else {}

        result = MODULE.wait_native_receipt(
            read, 'same-session', 416, validated.append, .012,
            clock=clock.monotonic, sleep=clock.sleep)
        self.assertEqual(result, receipt)
        self.assertEqual(validated, [receipt])
        self.assertEqual(len(reads), 2)
        self.assertAlmostEqual(clock.sleeps[0], .012)
        self.assertLessEqual(clock.value, started + .012)

    def test_ack_after_deadline_or_wrong_session_sequence_is_never_accepted(self):
        for patch in [{'lateRead': True}, {'sessionId': 'old'}, {'sequence': 415}]:
            clock = FakeClock()
            started = clock.value
            validated = []

            def read():
                if patch.get('lateRead'):
                    clock.value = started + .013
                return {'sessionId': patch.get('sessionId', 'same-session'),
                        'sequence': patch.get('sequence', 416), 'status': 'applied'}

            with self.subTest(patch=patch), self.assertRaisesRegex(RuntimeError, 'No real native receipt'):
                MODULE.wait_native_receipt(
                    read, 'same-session', 416, validated.append, .012,
                    clock=clock.monotonic, sleep=clock.sleep)
            self.assertEqual(validated, [])

    def test_actual_receipt_validation_error_is_not_retried(self):
        clock = FakeClock()
        reads = []

        def read():
            reads.append(True)
            return {'sessionId': 'same-session', 'sequence': 416, 'status': 'failed'}

        def validate(receipt):
            if receipt['status'] != 'applied':
                raise ValueError('Native rejected the exact packet')

        with self.assertRaisesRegex(ValueError, 'Native rejected'):
            MODULE.wait_native_receipt(read, 'same-session', 416, validate, .012,
                                       clock=clock.monotonic, sleep=clock.sleep)
        self.assertEqual(len(reads), 1)

    def test_nonfinal_or_unreleased_input_is_rejected_before_any_packet(self):
        for patch in [{'frame': 2458}, {'frame': 0}, {'frame': True},
                      {'frameCount': 0}, {'frameCount': True},
                      {'loaded': False}, {'released': False}, {'visible': False},
                      {'localAudio': True}, {'localAudio': 0}]:
            calls = []
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                self.run_heartbeat(self.final(**patch), lambda **kw: calls.append(kw))
            self.assertEqual(calls, [])

    def test_any_result_change_new_command_or_audio_stops_without_another_packet(self):
        expected = self.final()
        changes = [
            {'resultState': {**expected, 'frame': 0}},
            {'resultState': {**expected, 'resultId': 'another-result'}},
            {'resultState': {**expected, 'presentationId': 'another-presentation'}},
            {'resultState': {**expected, 'artifactSha256': 'c' * 64}},
            {'resultState': {**expected, 'released': False}},
            {'commands': [{'id': 'new-command'}]}, {'commands': None},
            {'localAudio': True}, {'localAudio': 0},
        ]
        for patch in changes:
            calls = []

            def packet(**kwargs):
                calls.append(kwargs)
                return {'resultState': copy.deepcopy(expected), 'commands': [],
                        'localAudio': False, **patch}

            with self.subTest(patch=patch), self.assertRaises(RuntimeError):
                self.run_heartbeat(expected, packet)
            self.assertEqual(len(calls), 1)

    def test_native_packet_failure_is_propagated_without_retry_or_recovery(self):
        calls = []

        def packet(**kwargs):
            calls.append(kwargs)
            raise RuntimeError('No real native receipt')

        with self.assertRaisesRegex(RuntimeError, 'No real native receipt'):
            self.run_heartbeat(self.final(), packet)
        self.assertEqual(len(calls), 1)
        self.assertIs(calls[0]['recovery'], False)
        self.assertEqual(calls[0]['commands'], [])

    def test_nonadvancing_clock_has_a_finite_packet_limit(self):
        expected = self.final()
        calls = []

        def packet(**kwargs):
            calls.append(kwargs)
            return {'resultState': expected, 'commands': [], 'localAudio': False}

        with self.assertRaisesRegex(RuntimeError, 'clock did not advance'):
            MODULE.heartbeat_verified_end(packet, expected, clock=lambda: 1,
                                          sleep=lambda _: None)
        self.assertEqual(len(calls), 257)


if __name__ == '__main__':
    unittest.main()
