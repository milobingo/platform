import importlib.util
import json
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('counter_separation', ROOT / 'scripts/vlampie-v51/video-counter-separation.py')
module = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(module)


def sample(seconds, decoded, callbacks, canvas):
    return {'at': 1800000000000 + seconds * 1000, 'source': '2d', 'videoTrackId': 'private-track',
            'sourceState': {'frames': canvas, 'tracks': [{'kind': 'video', 'framesEncoded': decoded,
                            'totalEncodeTime': decoded * .0028, 'qualityLimitationReason': 'none'}]},
            'sample': {'frames': callbacks, 'tracks': [{'kind': 'video', 'framesDecoded': decoded,
                       'framesDropped': 0, 'packetsLost': 0}],
                       'hlsPlaybackQuality': {'totalVideoFrames': decoded, 'droppedVideoFrames': 2}}}


class CounterSeparation(unittest.TestCase):
    def test_decoded_frames_are_not_callbacks_or_canvas(self):
        value = module.analyse({'samples': [sample(0, 0, 0, 0), sample(10, 300, 280, 303)]})
        counters = value['spans']['all']['counters']
        self.assertEqual(counters['receiver.framesDecoded']['perSecond'], 30)
        self.assertEqual(counters['frameCallbacks']['perSecond'], 28)
        self.assertEqual(counters['canvas']['perSecond'], 30.3)
        self.assertEqual(value['spans']['all']['decodedMinusFrameCallbacks'], 20)
        self.assertFalse(value['presentation30fpsQualified'])

    def test_first_five_and_rest_are_separate_real_windows(self):
        rows = [sample(s, s * 30, s * 28, s * 30) for s in [0, 299, 300, 600]]
        value = module.analyse({'samples': rows})['spans']
        self.assertEqual(value['firstFiveMinutes']['seconds'], 299)
        self.assertEqual(value['afterFiveMinutes']['seconds'], 300)
        self.assertLess(value['firstFiveMinutes']['lastAt'], value['afterFiveMinutes']['firstAt'])

    def test_missing_fields_do_not_become_zero_or_hardware_claims(self):
        value = module.analyse({'samples': [sample(0, 0, 0, 0), sample(10, 300, 280, 303)]})
        measured = value['spans']['all']
        self.assertEqual(measured['counters']['receiver.framesReceived']['availableSamples'], 0)
        self.assertNotIn('perSecond', measured['counters']['receiver.framesReceived'])
        self.assertEqual(measured['encoderImplementationReportedSamples'], 0)
        self.assertEqual(measured['powerEfficientEncoderReportedSamples'], 0)

    def test_no_private_strings_copied(self):
        secret = 'PRIVATE_PARTICIPANT_TOKEN_URL'
        rows = [sample(0, 0, 0, 0), sample(10, 300, 280, 303)]
        for row in rows:
            row['videoTrackId'] = secret
            row['privateName'] = secret
            row['sample']['tracks'].append({'kind': 'transport', 'remoteAddress': secret})
            row['sourceState']['tracks'][0].update(encoderImplementation=secret, qualityLimitationReason=secret)
        value = module.analyse({'samples': rows, 'credentials': secret})
        self.assertNotIn(secret, json.dumps(value))
        self.assertEqual(value['receiverVideoTrackIdentityCount'], 1)

    def test_reset_or_bad_chronology_is_explicit(self):
        rows = [sample(0, 400, 0, 0), sample(10, 50, 280, 303)]
        measured = module.analyse({'samples': rows})['spans']['all']['counters']['receiver.framesDecoded']
        self.assertEqual(measured['counterResets'], 1)
        self.assertIsNone(measured['perSecond'])
        rows[1]['at'] = rows[0]['at']
        with self.assertRaises(ValueError):
            module.analyse({'samples': rows})


if __name__ == '__main__':
    unittest.main()
