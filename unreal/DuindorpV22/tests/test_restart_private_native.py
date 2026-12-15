import copy
import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location('restart_native', pathlib.Path(__file__).with_name('restart-private-native.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def fixture():
    expected = {'gameId': module.GAME, 'engineId': 'engine-test', 'generation': 1}
    result = {'gameCode': 'plingo', 'presentationId': 'presentation-test', 'resultId': 'result-test', 'geometrySha256': 'a' * 64, 'preparationHash': 'b' * 64, 'frame': 2459, 'frameCount': 2460, 'loaded': True, 'visible': True, 'released': True, 'localAudio': False}
    projection = {**expected, 'environment': 'https://milo-staging.dgwebservices.nl', 'sessionId': 'same-adapter-session', 'sequence': 4, 'programmeSource': '2d', 'reveal': None, 'replayAudio': False, 'issuedAt': 100000, 'expiresAt': 110000, 'snapshot': {'epoch': 'round-epoch', 'version': {'game': 10, 'studio': 5}, 'hold': 'pause', 'audio': {'speaking': False, 'mouth': 0}, 'drawn': [15, 70], 'lastNumber': 70, 'result': {'id': 'result-test', 'acknowledged': True, 'presenting': True}}}
    receipt = {**expected, 'nativeBuildSha256': module.BUILD, 'sessionId': 'same-adapter-session', 'sequence': 4, 'captureId': 'old-native-process', 'appliedVersion': {'game': 10, 'studio': 5}, 'programmeSource': '2d', 'status': 'applied', 'localAudio': False, 'programmeConfirmed': False, 'audioOwner': 'existing-output', 'commands': [], 'drawn': [15, 70], 'lastNumber': 70, 'resultState': result}
    capture = {**expected, 'nativeBuildSha256': module.BUILD, 'captureId': 'old-native-process', 'appliedVersion': {'game': 10, 'studio': 5}, 'epoch': 'round-epoch', 'expiresAt': 110000, 'capturedAt': 100050}
    return {'projection': projection, 'receipt': receipt, 'capture': capture}, expected


class RestartGuards(unittest.TestCase):
    def test_only_confirmed_silent_official_end_still_can_stop_own_native(self):
        value, expected = fixture()
        self.assertIs(module.guard(value, expected, 100100), value)
        changes = [
            lambda x: x['projection'].update(programmeSource='3d'),
            lambda x: x['projection']['snapshot'].update(hold='call'),
            lambda x: x['projection']['snapshot'].update(hold='window'),
            lambda x: x['projection'].update(reveal={'number': 24}),
            lambda x: x['receipt'].update(commands=[{'id': 'new'}]),
            lambda x: x['receipt'].update(localAudio=True),
            lambda x: x['projection']['snapshot']['audio'].update(mouth=.2),
            lambda x: x['receipt']['resultState'].update(frame=100),
            lambda x: x['projection']['snapshot']['result'].update(acknowledged=False),
            lambda x: x['capture'].update(capturedAt=99000),
            lambda x: x['receipt'].update(nativeBuildSha256='c' * 64),
            lambda x: x['capture'].update(epoch='other-round'),
            lambda x: x['receipt'].update(sequence=3),
        ]
        for change in changes:
            bad = copy.deepcopy(value)
            change(bad)
            with self.assertRaises((ValueError, KeyError)):
                module.guard(bad, expected, 100100)

    def test_restore_requires_same_result_round_adapter_and_board_but_new_native_process(self):
        before, _ = fixture()
        after = copy.deepcopy(before)
        after['receipt']['captureId'] = 'new-native-process'
        after['capture']['captureId'] = 'new-native-process'
        after['projection']['resultPresentation'] = {'mode': 'restore'}
        self.assertTrue(module.restored(before, after))
        for change in [lambda x: x['receipt'].update(captureId='old-native-process'), lambda x: x['receipt'].update(sessionId='new-adapter-session'), lambda x: x['receipt']['drawn'].append(24), lambda x: x['receipt']['resultState'].update(frame=0), lambda x: x['receipt']['resultState'].update(resultId='other-result'), lambda x: x['projection']['snapshot'].update(epoch='other-round'), lambda x: x['projection']['resultPresentation'].update(mode='start')]:
            bad = copy.deepcopy(after)
            change(bad)
            self.assertFalse(module.restored(before, bad))


if __name__ == '__main__':
    unittest.main()
