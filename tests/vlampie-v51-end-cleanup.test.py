"""Pure shutdown admission and mocked pidfd tests. Never stops a real process."""
import copy
import importlib.util
import pathlib
import unittest
from unittest import mock

PATH = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-r2-end-cleanup.py'
spec = importlib.util.spec_from_file_location('v51_r2_end_cleanup', PATH)
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)


class EndCleanup(unittest.TestCase):
    def checkpoint(self):
        now = guard.EXPIRY - 600000
        value = {'version': 1, 'profile': 'vlampie-v51-r2-normal-end-cleanup', 'gameId': guard.GAME, 'marker': guard.MARKER, 'ownerId': guard.OWNER, 'origin': 'https://milo-staging.dgwebservices.nl', 'generation': 9, 'expiresAt': guard.EXPIRY, 'at': now, 'normalApiOnly': True, 'scopeExtended': False, 'programmeSourceBeforeRevoke': '2d', 'programmeOutputBeforeRevoke': 'verified', 'broadcastEnded': True, 'engineGrantRevoked': True, 'compositorGrantRevoked': True, 'obsAccessRevoked': True, 'controlExpired': True, 'producerExpired': True, 'canonicalBeforeSha256': 'a' * 64, 'canonicalAfterSha256': 'a' * 64, 'preserved': {'status': 'running', 'paused': True, 'pending': False, 'resultHold': False, 'windowOpen': False, 'call': False, 'drawHold': False}, 'actions': [{'name': name, 'status': 200, 'at': now - 10000, 'responseAt': now - 9000} for name in ['broadcast-stop', 'revoke-engine', 'revoke-compositor', 'revoke-obs']]}
        return value, now

    def test_normal_shutdown_is_independent_of_seventh_result_checkpoint(self):
        value, now = self.checkpoint()
        guard.validate_checkpoint(value, now)
        final = {**value, 'preserved': {**value['preserved'], 'status': 'finished', 'paused': False}}
        guard.validate_checkpoint(final, now)
        self.assertNotIn('officialResultsAcknowledged', value)

    def test_missing_revoke_active_work_wrong_source_changed_state_or_expiry_refuses(self):
        value, now = self.checkpoint()
        changes = [('engineGrantRevoked', False), ('producerExpired', False), ('programmeSourceBeforeRevoke', '3d'), ('canonicalAfterSha256', 'b' * 64), ('generation', 8), ('scopeExtended', True), ('at', now - 30001)]
        for key, changed in changes:
            with self.subTest(key=key), self.assertRaises(ValueError):
                guard.validate_checkpoint({**value, key: changed}, now)
        for key in ['pending', 'resultHold', 'windowOpen', 'call', 'drawHold']:
            with self.subTest(key=key), self.assertRaises(ValueError):
                guard.validate_checkpoint({**value, 'preserved': {**value['preserved'], key: True}}, now)
        with self.assertRaises(ValueError):
            guard.validate_checkpoint(value, guard.EXPIRY)
        with self.assertRaises(ValueError):
            guard.validate_checkpoint({**value, 'actions': value['actions'][:3]}, now)

    def test_closed_media_requires_real_failed_recording_and_known_publisher_absence_without_claiming_recovery(self):
        value, _ = self.checkpoint()
        now = guard.EXPIRY - 600000
        value.update(profile='vlampie-v51-r2-closed-media-end-cleanup', at=now, programmeOutputBeforeRevoke='unavailable', mediaRecovered=False, outputVerifiedNow=False, historical2Donly=True,
            failedMedia={'receiver': {'rawSha256': '5fceebec000981d74d8510f4604645788d4cac59f0731c1ed2ac6822f4515dbb', 'bytes': 797142549, 'recordingId': 'c4795fb2-514d-46e6-9374-9a958226fe7c', 'flushedAt': 1797445090179, 'failed': True, 'containerFinalized': True, 'rawRehashConfirmed': True, 'browserClosed': True, 'receiverKernelExitConfirmed': True}, 'publisher': {'identity': {'pid': 232628, 'uid': 1000, 'startTicks': '255562331', 'cmdSha256': '914e543e95920d3e769a3f6d4d8483e000b5921c9ae048bd53ffd436b109ff97'}, 'kernelExitObserved': True, 'kernelExitMethod': 'proc-stat-enoent', 'observedAt': 1797445250529, 'reportedFailureAt': 1797444931057, 'diagnosticSha256': '17dd215eb10f1081721026e69d7e7d0e71b7b3f0f35dd479401216539539fa23'}},
            officialStateSeal={'drawnCount': 51, 'epoch': '727ead9a-a55b-4351-8960-dbb58e5394e9', 'drawCommitId': '6da151dc-8e50-48e2-a655-5a6458b03e66', 'lastNumber': 23, 'officialAudioStarted': True, 'officialAudioEnded': False})
        value['preserved']['partialOfficialAudio'] = True
        guard.validate_checkpoint(value, now)
        revalidated = copy.deepcopy(value)
        revalidated.update(at=1797446000000, originalCleanupAt=1797445416261, originalCleanupCheckpointSha256='8d341c83081617a45954acfb98d7f0bfddc86daf40caa5b66b84ecf9bf4e005c', revalidatedAt=1797446000000, revalidation={'method': 'same-existing-context-inert-readonly-tab', 'ordinaryGetRequests': 6, 'appBundleLoaded': False, 'producerBooted': False, 'scopeExtended': False, 'apiMutations': 0})
        revalidated['actions'] = [{'name': a['name'], 'status': 200, 'at': 1797445397486, 'responseAt': 1797445400677} for a in value['actions']]
        guard.validate_checkpoint(revalidated, revalidated['at'])
        for key, bad in [('originalCleanupAt', 1797445416262), ('originalCleanupCheckpointSha256', 'd' * 64), ('revalidatedAt', 1797445999999)]:
            with self.assertRaises(ValueError):
                guard.validate_checkpoint({**revalidated, key: bad}, revalidated['at'])
        replayed = copy.deepcopy(revalidated); replayed['revalidation']['apiMutations'] = 1
        with self.assertRaises(ValueError):
            guard.validate_checkpoint(replayed, revalidated['at'])
        variants = []
        for key in ['mediaRecovered', 'outputVerifiedNow']:
            changed = copy.deepcopy(value); changed[key] = True; variants.append(changed)
        for key, bad in [('rawSha256', 'b' * 64), ('bytes', 1), ('rawRehashConfirmed', False), ('browserClosed', False), ('receiverKernelExitConfirmed', False)]:
            changed = copy.deepcopy(value); changed['failedMedia']['receiver'][key] = bad; variants.append(changed)
        for key, bad in [('kernelExitMethod', 'pidfd'), ('kernelExitObserved', False), ('diagnosticSha256', 'c' * 64), ('observedAt', now + 1)]:
            changed = copy.deepcopy(value); changed['failedMedia']['publisher'][key] = bad; variants.append(changed)
        changed = copy.deepcopy(value); changed['failedMedia']['publisher']['identity']['pid'] += 1; variants.append(changed)
        changed = copy.deepcopy(value); changed['officialStateSeal']['officialAudioEnded'] = True; variants.append(changed)
        changed = copy.deepcopy(value); changed['preserved']['pending'] = True; variants.append(changed)
        for changed in variants:
            with self.assertRaises(ValueError):
                guard.validate_checkpoint(changed, now)

    def test_exact_scoped_process_vectors_reject_foreign_project_and_arbitrary_roles(self):
        args = [guard.NODE, str(guard.TOOLS / 'bridge/adapter.mjs'), str(guard.RUNTIME / 'private/adapter.json')]
        guard.validate_argv('adapter', args)
        for role, changed in [('adapter', [*args[:2], '/tmp/other-project/private/adapter.json']), ('owner', args), ('programme', [guard.NODE, '/tmp/other-project/launch-recovery-gpu-checked.mjs']), ('programme-jpeg', ['python3', '-B', '/tmp/other.py'])]:
            with self.subTest(role=role), self.assertRaises(ValueError):
                guard.validate_argv(role, changed)
        guard.validate_argv('programme', [guard.NODE, str(guard.PROGRAMMES[1] / 'launch-recovery-gpu-checked.mjs')])

    def test_exact_actual_recovery2_vectors_and_observer_are_admitted_without_globs(self):
        good = {'adapter': [guard.NODE, str(guard.DIAGNOSTIC_ADAPTER / 'adapter.mjs'), str(guard.RUNTIME / 'private/adapter.json')], 'programme': [guard.NODE, str(guard.CURRENT_PROGRAMME / 'launch-recovery-gpu-checked-v3.mjs')], 'telemetry': [guard.NODE, str(guard.TELEMETRY / 'telemetry-gen9.mjs'), str(guard.CURRENT_PROGRAMME / 'private/telemetry-config-recovery.json')], 'output-observer': [guard.NODE, str(guard.OUTPUT_OBSERVER / 'observer.mjs'), str(guard.OUTPUT_OBSERVER / 'private/config.json')]}
        for role, args in good.items():
            guard.validate_argv(role, args)
            for index in range(1, len(args)):
                changed = list(args)
                changed[index] = changed[index].replace('/tmp/', '/tmp/other/', 1)
                with self.subTest(role=role, index=index), self.assertRaises(ValueError):
                    guard.validate_argv(role, changed)
        for bad in ['launch-recovery-gpu-checked-v2.mjs', 'launch-recovery-gpu-checked.mjs']:
            with self.assertRaises(ValueError):
                guard.validate_argv('programme', [guard.NODE, str(guard.CURRENT_PROGRAMME / bad)])
        self.assertIn('output-observer', guard.REQUIRED_ROLES)

    def test_pidfd_batch_rechecks_before_signal_and_requires_kernel_exit(self):
        first = {'identitySha256': 'a' * 64, 'processes': [{'role': 'native', 'pid': 321, 'alreadyGone': False}, {'role': 'adapter', 'pid': 322, 'alreadyGone': True}]}
        for exited in [True, False]:
            with mock.patch.object(guard, 'inspect', return_value=copy.deepcopy(first)), mock.patch.object(guard.os, 'pidfd_open', return_value=71) as opened, mock.patch.object(guard.signal, 'pidfd_send_signal') as sent, mock.patch.object(guard.select, 'select', return_value=([71] if exited else [], [], [])), mock.patch.object(guard.os, 'close'), mock.patch.object(guard, 'verify_originals', return_value={'originalFilesUnchanged': 490}), mock.patch.object(guard.time, 'monotonic', side_effect=[0, 0, 0, 11] if not exited else [0, 0, 0]):
                value = guard.terminate(pathlib.Path('/mock/manifest'), 'x', pathlib.Path('/mock/checkpoint'), 'a' * 64)
                opened.assert_called_once_with(321)
                sent.assert_called_once_with(71, guard.signal.SIGTERM, None, 0)
                self.assertEqual(value['allSignalledProcessesExited'], exited)
                self.assertEqual(value['results'][0]['kernelExitConfirmed'], exited)
                self.assertFalse(value['results'][0]['forced'])
        with mock.patch.object(guard, 'inspect', side_effect=[first, {**first, 'identitySha256': 'b' * 64}]), mock.patch.object(guard.os, 'pidfd_open', return_value=71), mock.patch.object(guard.signal, 'pidfd_send_signal') as sent, mock.patch.object(guard.os, 'close'):
            with self.assertRaises(ValueError):
                guard.terminate(pathlib.Path('/mock'), 'x', pathlib.Path('/mock'), 'a' * 64)
            sent.assert_not_called()

    def test_fresh_inspection_hash_is_required_before_any_pidfd(self):
        with mock.patch.object(guard, 'inspect', return_value={'identitySha256': 'a' * 64}), mock.patch.object(guard.os, 'pidfd_open') as opened:
            with self.assertRaises(ValueError):
                guard.terminate(pathlib.Path('/mock'), 'x', pathlib.Path('/mock'), 'b' * 64)
            opened.assert_not_called()

    def test_source_has_no_network_restart_group_or_force_kill_route(self):
        source = PATH.read_text()
        for token in ['os.kill(', 'os.killpg(', 'SIGKILL', 'subprocess', 'urllib', 'requests.', 'shutil.rmtree']:
            self.assertNotIn(token, source)
        self.assertIn('verify_originals()', source)
        self.assertIn('os.pidfd_open', source)
        self.assertIn('signal.pidfd_send_signal', source)


if __name__ == '__main__':
    unittest.main()
