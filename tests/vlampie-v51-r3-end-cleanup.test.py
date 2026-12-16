"""Pure future R3 shutdown admission. Mocked pidfds never signal a real process."""
import copy
import importlib.util
import json
import pathlib
import unittest
from unittest import mock

PATH = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-r3-end-cleanup.py'
spec = importlib.util.spec_from_file_location('r3_final_cleanup', PATH)
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)


class R3EndCleanup(unittest.TestCase):
    def fixture(self):
        now = 1800000000000
        scope = {'version': 1, 'gameId': guard.GAME, 'marker': guard.MARKER, 'ownerId': guard.OWNER, 'origin': guard.ORIGIN, 'generation': 17, 'installedAt': now - 100000, 'expiresAt': now - 100000 + 14400000, 'clientId': '10000000-0000-4000-8000-000000000001', 'instanceId': '10000000-0000-4000-8000-000000000002'}
        metadata = {'version': 1, 'gameId': guard.GAME, 'fixtureMarker': guard.MARKER, 'ownerId': guard.OWNER, 'origin': guard.ORIGIN, 'generation': scope['generation'], 'expiresAt': scope['expiresAt'], 'engineId': '10000000-0000-4000-8000-000000000003', 'nativeBuildSha256': guard.BUILD}
        value = {'version': 1, 'profile': 'vlampie-v51-r3-normal-end-cleanup', 'gameId': guard.GAME, 'marker': guard.MARKER, 'ownerId': guard.OWNER, 'origin': guard.ORIGIN, 'generation': scope['generation'], 'expiresAt': scope['expiresAt'], 'at': now, 'normalApiOnly': True, 'scopeExtended': False, 'programmeSourceBeforeRevoke': '2d', 'programmeOutputBeforeRevoke': 'verified', 'broadcastEnded': True, 'engineGrantRevoked': True, 'compositorGrantRevoked': True, 'obsAccessRevoked': True, 'controlExpired': True, 'producerExpired': True, 'receiverFinalized': True, 'rawRehashConfirmed': True, 'receiverProofSha256': 'b' * 64, 'receiverFinalizationSha256': 'c' * 64, 'canonicalBeforeSha256': 'a' * 64, 'canonicalAfterSha256': 'a' * 64, 'preserved': {'status': 'running', 'paused': True, 'pending': False, 'resultHold': False, 'windowOpen': False, 'call': False, 'drawHold': False}, 'actions': [{'name': n, 'status': 200, 'at': now - 10000, 'responseAt': now - 9000} for n in ['broadcast-stop', 'revoke-engine', 'revoke-compositor', 'revoke-obs']]}
        return scope, metadata, value, now

    def test_only_actual_new_r3_scope_and_complete_normal_finalization_admits(self):
        scope, metadata, value, now = self.fixture()
        guard.validate_checkpoint(value, scope, metadata, now)
        self.assertNotIn('officialResultsAcknowledged', value)
        for key, bad in [('gameId', 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'), ('generation', 9), ('expiresAt', scope['expiresAt'] + 1), ('profile', 'vlampie-v51-r2-normal-end-cleanup'), ('receiverFinalized', False), ('rawRehashConfirmed', False), ('receiverFinalizationSha256', None), ('producerExpired', False), ('programmeOutputBeforeRevoke', 'unavailable'), ('scopeExtended', True), ('at', now - 30001)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                guard.validate_checkpoint({**value, key: bad}, scope, metadata, now)
        for key in ['pending', 'resultHold', 'windowOpen', 'call', 'drawHold']:
            with self.subTest(key=key), self.assertRaises(ValueError):
                guard.validate_checkpoint({**value, 'preserved': {**value['preserved'], key: True}}, scope, metadata, now)
        for wrong_scope in [None, {**scope, 'generation': None}, {**scope, 'expiresAt': scope['expiresAt'] + 1}, {**scope, 'installedAt': now + 1000}, {**scope, 'ownerId': 'other'}]:
            with self.assertRaises(ValueError):
                guard.validate_checkpoint(value, wrong_scope, metadata, now)
        with self.assertRaises(ValueError):
            guard.validate_checkpoint(value, scope, metadata, scope['expiresAt'])

    def test_readonly_reseal_preserves_original_actions_and_never_renews_historical_timestamps(self):
        scope, metadata, original, now = self.fixture()
        original_raw = json.dumps(original).encode()
        value = {**copy.deepcopy(original), 'at': now + 600000, 'revalidatedAt': now + 600000, 'originalCleanupAt': original['at'], 'originalCleanupCheckpointSha256': guard.digest(original_raw), 'revalidation': {'method': 'same-existing-context-inert-readonly-tab', 'ordinaryGetRequests': 6, 'appBundleLoaded': False, 'producerBooted': False, 'scopeExtended': False, 'apiMutations': 0}}
        guard.validate_checkpoint(value, scope, metadata, value['at'], original, original_raw)
        for key, bad in [('originalCleanupAt', original['at'] + 1), ('originalCleanupCheckpointSha256', 'd' * 64), ('revalidatedAt', value['at'] - 1), ('canonicalAfterSha256', 'd' * 64)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                guard.validate_checkpoint({**value, key: bad}, scope, metadata, value['at'], original, original_raw)
        for key, bad in [('apiMutations', 1), ('appBundleLoaded', True), ('ordinaryGetRequests', 5), ('producerBooted', True)]:
            changed = copy.deepcopy(value); changed['revalidation'][key] = bad
            with self.assertRaises(ValueError):
                guard.validate_checkpoint(changed, scope, metadata, value['at'], original, original_raw)
        changed = copy.deepcopy(value); changed['actions'][0]['at'] = value['at'] - 1
        with self.assertRaises(ValueError):
            guard.validate_checkpoint(changed, scope, metadata, value['at'], original, original_raw)
        with self.assertRaises(ValueError):
            guard.validate_checkpoint(value, scope, metadata, value['at'] + 30001, original, original_raw)

    def test_exact_r3_role_paths_reject_other_projects_old_r2_and_unknown_wrappers(self):
        vectors = {'adapter': [guard.NODE, str(guard.TOOLS / 'bridge/adapter.mjs'), str(guard.RUNTIME / 'private/adapter.json')], 'programme': [guard.NODE, str(guard.PROGRAMME / 'run.mjs'), str(guard.PROGRAMME / 'private/config.json')], 'telemetry': [guard.NODE, str(guard.TELEMETRY / 'telemetry.mjs'), str(guard.TELEMETRY / 'private/config.json')]}
        for role, args in vectors.items():
            guard.validate_argv(role, args)
            for i in range(1, len(args)):
                changed = list(args); changed[i] = '/tmp/other/' + pathlib.Path(changed[i]).name
                with self.subTest(role=role, index=i), self.assertRaises(ValueError):
                    guard.validate_argv(role, changed)
        with self.assertRaises(ValueError):
            guard.validate_argv('adapter', [guard.NODE, '/tmp/vlampie-v51-r2-adapter-exitdiag-20261216/adapter.mjs', str(guard.RUNTIME / 'private/adapter.json')])
        for role in ['owner', 'ssh', 'browser', 'all']:
            with self.assertRaises(ValueError):
                guard.validate_argv(role, vectors['adapter'])
        self.assertEqual(guard.required_files({'role': 'programme', 'argv': vectors['programme']}), [(guard.PROGRAMME / 'run.mjs', False), (guard.PROGRAMME / 'private/config.json', True)])

    def test_finite_programme_and_telemetry_storage_publication_and_planned_recovery_configs_only(self):
        for role, owner, entry in [('programme', guard.PROGRAMME, 'run.mjs'), ('telemetry', guard.TELEMETRY, 'telemetry.mjs')]:
            for name in ['config.json', 'config-attempt2.json', 'config-after-storage-repair.json', 'config-after-publication-repair.json', 'config-after-planned-loss.json']:
                args = [guard.NODE, str(owner / entry), str(owner / 'private' / name)]
                guard.validate_argv(role, args)
                self.assertEqual(guard.required_files({'role': role, 'argv': args}), [(owner / entry, False), (owner / 'private' / name, True)])
            for config in [str(owner / 'private/config-attempt3.json'), str(owner / 'private/config-any.json'), str(owner / 'private/config-after-publication-repair2.json'), str((guard.TELEMETRY if role == 'programme' else guard.PROGRAMME) / 'private/config-after-publication-repair.json'), str(owner / 'private/../private/config-attempt2.json'), '/tmp/other-project/private/config-attempt2.json', str(guard.RUNTIME / 'private/config-after-planned-loss.json')]:
                with self.subTest(role=role, config=config), self.assertRaises(ValueError):
                    guard.validate_argv(role, [guard.NODE, str(owner / entry), config])
            for changed in [[guard.NODE, '/tmp/other-project/' + entry, str(owner / 'private/config-attempt2.json')], [guard.NODE, str(owner / entry), str(owner / 'private/config-attempt2.json'), '--unknown']]:
                with self.assertRaises(ValueError):
                    guard.validate_argv(role, changed)

    def test_only_exact_inflight_adapter_derivative_preserves_original_config(self):
        base = guard.helper('video-r3-process-control.py')
        source = '/tmp/vlampie-v51-r3-adapter-inflight-20261216/adapter.mjs'
        correct = [guard.NODE, source, str(guard.RUNTIME / 'private/adapter.json')]
        for validate in [guard.validate_argv, base.validate_argv]:
            validate('adapter', correct)
            validate('adapter', [guard.NODE, str(guard.TOOLS / 'bridge/adapter.mjs'), correct[2]])
            for changed in [[guard.NODE, source + '.other', correct[2]], [guard.NODE, source.replace('20261216', '20261217'), correct[2]], [guard.NODE, '/tmp/other-project/adapter.mjs', correct[2]], [guard.NODE, source, '/tmp/other-project/private/adapter.json'], [guard.NODE, source, str(guard.RUNTIME / 'private/adapter-attempt2.json')], correct + ['--extra']]:
                with self.subTest(changed=changed), self.assertRaises(ValueError):
                    validate('adapter', changed)
        self.assertEqual(guard.required_files({'role': 'adapter', 'argv': correct}), [(pathlib.Path(source), False), (guard.RUNTIME / 'private/adapter.json', True)])

    def test_native_lexical_alias_is_exact_owned_tmpfs_target_and_never_arbitrary_symlink(self):
        import os
        import tempfile
        native_guard = guard.helper('video-r3-process-control.py')
        with tempfile.TemporaryDirectory() as directory:
            base = pathlib.Path(directory)
            runtime, tmpfs = base / 'runtime', base / 'tmpfs'
            runtime.mkdir(mode=0o700); tmpfs.mkdir(mode=0o700)
            ipc = tmpfs / 'ipc'; ipc.mkdir(mode=0o700)
            alias = runtime / 'ipc'; alias.symlink_to(ipc)
            with mock.patch.object(native_guard, 'RUNTIME', runtime), mock.patch.object(native_guard, 'IPC', ipc):
                self.assertEqual(native_guard.validate_native_ipc_alias(owner=os.getuid()), str(alias))
                with self.assertRaises(ValueError):
                    native_guard.validate_native_ipc_alias(owner=os.getuid() + 1)
                ipc.chmod(0o755)
                with self.assertRaises(ValueError):
                    native_guard.validate_native_ipc_alias(owner=os.getuid())
                ipc.chmod(0o700); alias.unlink(); alias.symlink_to(tmpfs)
                with self.assertRaises(ValueError):
                    native_guard.validate_native_ipc_alias(owner=os.getuid())
                alias.unlink(); alias.mkdir(mode=0o700)
                with self.assertRaises(ValueError):
                    native_guard.validate_native_ipc_alias(owner=os.getuid())
        args = [guard.ENGINE, str(guard.PROJECT / 'DuindorpLive.uproject'), '-game', '-VlampiePlatformV5', '-VlampiePrivateBroadcastV5', '-VlampieV51Diagnostics', '-VlampieV51ShadowQueue', '-nosound', '-RenderOffScreen', '-ResX=1280', '-ResY=720', '-VlampiePlatformDirectory=' + str(guard.RUNTIME / 'ipc'), '-VlampiePlatformCaptureDirectory=' + str(guard.RUNTIME / 'capture'), '-VlampiePlatformPreviewCaptureDirectory=' + str(guard.RUNTIME / 'preview-capture'), '-abslog=' + str(guard.RUNTIME / 'native-vulkan.log')]
        with mock.patch.object(native_guard, 'validate_native_ipc_alias', return_value=str(guard.RUNTIME / 'ipc')) as validate:
            native_guard.validate_argv('native', args)
            validate.assert_called_once_with()
        for wrong in ['/tmp/other/ipc', '/tmp/vlampie-v51-staging-full-show-r2-20261216/ipc']:
            changed = [('-VlampiePlatformDirectory=' + wrong) if a.startswith('-VlampiePlatformDirectory=') else a for a in args]
            with self.assertRaises(ValueError):
                native_guard.validate_argv('native', changed)

    def test_manifest_factory_binds_every_source_config_and_rejects_reused_foreign_or_missing_roles(self):
        scope, metadata, _, _ = self.fixture()
        native = [guard.ENGINE, str(guard.PROJECT / 'DuindorpLive.uproject'), '-game', '-VlampiePlatformV5', '-VlampiePrivateBroadcastV5', '-VlampieV51Diagnostics', '-VlampieV51ShadowQueue', '-nosound', '-RenderOffScreen', '-ResX=1280', '-ResY=720', '-VlampiePlatformDirectory=/dev/shm/vlampie-v51-staging-full-show-r3-20261216/ipc', '-VlampiePlatformCaptureDirectory=' + str(guard.RUNTIME / 'capture'), '-VlampiePlatformPreviewCaptureDirectory=' + str(guard.RUNTIME / 'preview-capture'), '-abslog=' + str(guard.RUNTIME / 'native-vulkan.log')]
        vectors = {'native': native, 'adapter': [guard.NODE, str(guard.TOOLS / 'bridge/adapter.mjs'), str(guard.RUNTIME / 'private/adapter.json')], 'sidecar': [guard.NODE, str(guard.TOOLS / 'bridge/sidecar.mjs'), str(guard.RUNTIME / 'private/sidecar.json')], 'geometry': [guard.NODE, str(guard.TOOLS / 'bridge/geometry-worker.mjs'), str(guard.RUNTIME / 'private/geometry.json')], 'programme-jpeg': ['python3', '-B', str(guard.TOOLS / 'native/private-jpeg-capture-v51.py'), '--runtime', str(guard.RUNTIME)], 'preview-jpeg': ['python3', '-B', str(guard.TOOLS / 'native/private-preview-jpeg-v51.py'), '--runtime', str(guard.RUNTIME), '--fps', '8'], 'programme': [guard.NODE, str(guard.PROGRAMME / 'run.mjs'), str(guard.PROGRAMME / 'private/config.json')], 'telemetry': [guard.NODE, str(guard.TELEMETRY / 'telemetry.mjs'), str(guard.TELEMETRY / 'private/config.json')]}
        rows = []
        for index, (role, args) in enumerate(vectors.items()):
            executable = guard.ENGINE if role == 'native' else '/usr/bin/python3.12' if role.endswith('-jpeg') else guard.NODE
            row = {'role': role, 'pid': 321 + index, 'uid': 1000, 'startTicks': '77', 'argv': args, 'executable': executable, 'cmdSha256': guard.digest(('\0'.join(args) + '\0').encode())}
            rows.append(row)
        with mock.patch.object(guard, 'actual_identity', side_effect=lambda r:{**r, 'alreadyGone': False}), mock.patch.object(guard, 'file_bytes', return_value=b'actual bytes'), mock.patch.object(guard, 'digest', side_effect=lambda raw: guard.BUILD if raw == b'actual bytes' else __import__('hashlib').sha256(raw).hexdigest()):
            result = guard.capture_manifest(rows, scope, metadata, 'b' * 64, 'c' * 64)
        self.assertEqual(len(result['processes']), 8)
        guard.validate_manifest(result, scope, metadata, 'b' * 64, 'c' * 64)
        changes = []
        for key, bad in [('gameId', 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'), ('generation', 9), ('expiresAt', scope['expiresAt'] + 1), ('metadataSha256', 'd' * 64), ('processes', result['processes'][:-1])]:
            changes.append({**copy.deepcopy(result), key: bad})
        for key, bad in [('uid', 0), ('pid', result['processes'][1]['pid']), ('role', 'another-project'), ('executable', '/usr/bin/node'), ('cmdSha256', 'e' * 64)]:
            changed = copy.deepcopy(result); changed['processes'][0][key] = bad; changes.append(changed)
        changed = copy.deepcopy(result); changed['processes'][1]['files'][1]['path'] = '/tmp/other/config.json'; changes.append(changed)
        for changed in changes:
            with self.assertRaises(ValueError):
                guard.validate_manifest(changed, scope, metadata, 'b' * 64, 'c' * 64)

    def test_fake_or_reused_pid_identity_refuses_before_signal(self):
        row = {'pid': 321, 'uid': 1000, 'startTicks': '77', 'cmdSha256': 'a' * 64}
        class FakePath:
            def __truediv__(self, _): return self
            def stat(self): return type('S', (), {'st_uid': 2000})()
            def read_text(self): return '321 (native) S ' + '0 ' * 18 + '77 0'
        with mock.patch.object(guard.pathlib, 'Path', return_value=FakePath()), self.assertRaisesRegex(ValueError, 'PID reused or foreign UID'):
            guard.actual_identity(row)
        with mock.patch.object(guard, 'inspect', return_value={'identitySha256': 'a' * 64}), mock.patch.object(guard.os, 'pidfd_open') as opened:
            with self.assertRaises(ValueError):
                guard.terminate('a' * 64, 'b' * 64, 'c' * 64, 'd' * 64)
            opened.assert_not_called()

    def test_pidfd_only_signal_and_actual_kernel_exit_failure_are_separate(self):
        scope, metadata, _, _ = self.fixture()
        row = {'role': 'native', 'pid': 321, 'alreadyGone': False}
        first = {'identitySha256': 'a' * 64, 'checkpointSha256': guard.digest(b'checkpoint'), 'processes': [row, {'role': 'adapter', 'pid': 322, 'alreadyGone': True}]}
        for exited in [True, False]:
            with mock.patch.object(guard, 'inspect', return_value=copy.deepcopy(first)), mock.patch.object(guard.os, 'pidfd_open', return_value=71) as opened, mock.patch.object(guard.signal, 'pidfd_send_signal') as sent, mock.patch.object(guard.select, 'select', return_value=([71] if exited else [], [], [])), mock.patch.object(guard.os, 'close'), mock.patch.object(guard, 'read_binding', return_value=(scope, metadata)), mock.patch.object(guard, 'read_checkpoint', return_value=b'checkpoint'), mock.patch.object(guard, 'file_bytes', return_value=b'manifest'), mock.patch.object(guard, 'actual_identity', side_effect=lambda r:r), mock.patch.object(guard, 'verify_originals', return_value={'originalFilesUnchanged': 490}), mock.patch.object(guard.time, 'monotonic', side_effect=[0, 0, 0, 0, 0, 16] if not exited else [0, 0, 0, 0, 0]):
                result = guard.terminate(guard.digest(b'manifest'), 'b' * 64, 'c' * 64, 'a' * 64)
                opened.assert_called_once_with(321); sent.assert_called_once_with(71, guard.signal.SIGTERM, None, 0)
                self.assertEqual(result['allSignalledProcessesExited'], exited)
                self.assertEqual(result['results'][0]['kernelExitConfirmed'], exited)
                self.assertFalse(result['results'][0]['forced'])
        with mock.patch.object(guard, 'inspect', return_value=first), mock.patch.object(guard.os, 'pidfd_open', return_value=71), mock.patch.object(guard.os, 'close'), mock.patch.object(guard.signal, 'pidfd_send_signal') as sent, mock.patch.object(guard, 'read_binding', return_value=(scope, metadata)), mock.patch.object(guard, 'read_checkpoint', side_effect=ValueError('freshness lost')):
            with self.assertRaises(ValueError):
                guard.terminate('a' * 64, 'b' * 64, 'c' * 64, 'a' * 64)
            sent.assert_not_called()

    def test_no_network_force_restart_or_broad_signal_and_all490_before_after(self):
        source = PATH.read_text()
        for token in ['os.kill(', 'os.killpg(', 'SIGKILL', 'subprocess', 'urllib', 'requests.', 'shutil.rmtree']:
            self.assertNotIn(token, source)
        self.assertIn('preservation = verify_originals()', source)
        self.assertIn("'preservationAfter': verify_originals()", source)
        self.assertIn('checkpoint = read_checkpoint(scope, metadata)', source)
        self.assertIn('digest(read_checkpoint(scope, metadata))', source)
        self.assertIn('os.pidfd_open', source)


if __name__ == '__main__':
    unittest.main()
