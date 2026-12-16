"""Local source fixtures only. No actual R3 grant, runtime, renderer or signal."""
import copy
import hashlib
import importlib.util
import pathlib
import tempfile
import unittest
from unittest import mock

REPO = pathlib.Path(__file__).resolve().parents[1]

def module(relative, name):
    spec = importlib.util.spec_from_file_location(name, REPO / relative)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value

prepare = module('scripts/vlampie-v51/prepare-native-r3-bundle.py', 'r3_prepare')
scope_guard = module('unreal/DuindorpV22/runtime-v51-full-r3/private_issued_scope_v51_r3.py', 'r3_scope')
process = module('scripts/vlampie-v51/video-r3-process-control.py', 'r3_process')
resource = module('scripts/vlampie-v51/video-r3-resource-sample.py', 'r3_resources')

class R3Preparation(unittest.TestCase):
    def binding(self):
        now = 1800000000000
        scope = {'version': 1, 'gameId': prepare.GAME, 'marker': prepare.MARKER, 'ownerId': prepare.OWNER, 'origin': prepare.ORIGIN, 'installedAt': now - 1000, 'expiresAt': now - 1000 + 14400000, 'generation': 17, 'clientId': '10000000-0000-4000-8000-000000000001', 'instanceId': '10000000-0000-4000-8000-000000000002'}
        metadata = {'version': 1, 'gameId': prepare.GAME, 'fixtureMarker': prepare.MARKER, 'ownerId': prepare.OWNER, 'origin': prepare.ORIGIN, 'nativeBuildSha256': prepare.BUILD, 'engineId': '10000000-0000-4000-8000-000000000003', 'generation': scope['generation'], 'expiresAt': scope['expiresAt']}
        return scope, metadata, now

    def test_only_future_actual_installation_and_adoption_pairing_materializes(self):
        scope, metadata, now = self.binding()
        for validate in [lambda m, n, s: prepare.validate_issued(m, n, s), lambda m, n, s: resource.validate_metadata(m, n, scope=s), process.validate_metadata]:
            self.assertEqual(validate(metadata, now, scope), metadata)
            with self.assertRaises(ValueError):
                validate(metadata, now, None)
            for key, bad in [('gameId', 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'), ('generation', 9), ('expiresAt', scope['expiresAt'] + 1), ('ownerId', 'other'), ('engineId', None), ('nativeBuildSha256', '0' * 64)]:
                with self.subTest(key=key), self.assertRaises(ValueError):
                    validate({**metadata, key: bad}, now, scope)
        for change in [{'expiresAt': scope['expiresAt'] + 1}, {'installedAt': now + 1000, 'expiresAt': now + 14401000}, {'clientId': None}, {'marker': 'other'}, {'generation': None}]:
            with self.assertRaises(ValueError):
                scope_guard.validate_r3_issued_scope({**scope, **change}, metadata, now)
        with self.assertRaises(ValueError):
            scope_guard.validate_r3_issued_scope(scope, metadata, scope['expiresAt'] - 30000)

    def test_unissued_templates_have_no_invented_authority_or_previous_scope(self):
        configs = prepare.configurations()
        for name in ['adapter', 'sidecar', 'session-metadata']:
            self.assertIsNone(configs[name + '.template.json']['engineId'])
            self.assertIsNone(configs[name + '.template.json']['generation'])
        self.assertIsNone(configs['adapter.template.json']['expiresAt'])
        self.assertEqual(configs['adapter.template.json']['nativeDirectory'], '/dev/shm/vlampie-v51-staging-full-show-r3-20261216/ipc')
        self.assertEqual(configs['adapter.template.json']['resultArtifactDirectory'], '/dev/shm/vlampie-v51-staging-full-show-r3-20261216/ipc/results')
        self.assertEqual(configs['adapter.template.json']['sidecarUrl'], 'http://127.0.0.1:18068/bridge')
        self.assertEqual(configs['adapter.template.json']['ownerId'], prepare.OWNER)
        self.assertEqual(configs['adapter.template.json']['fixtureMarker'], prepare.MARKER)
        self.assertNotIn('ab6f0711', str(configs))
        _, metadata, _ = self.binding()
        issued = prepare.configurations(metadata)
        self.assertEqual(issued['adapter.template.json']['expiresAt'], metadata['expiresAt'])

    def test_new_bundle_is_exclusive_verified_and_tamper_evident_without_starting_or_reading_grants(self):
        with tempfile.TemporaryDirectory() as parent:
            root = pathlib.Path(parent) / 'new-r3-tools'
            manifest = prepare.prepare(root, build_bridge=False)
            self.assertGreater(len(manifest['files']), 20)
            self.assertFalse(manifest['startsProcesses'])
            self.assertFalse(manifest['createsCredentials'])
            self.assertEqual(prepare.verify_bundle(root), manifest)
            self.assertIn('native/private_issued_scope_v51_r3.py', [r['path'] for r in manifest['files']])
            self.assertIn('diagnostics/video-r3-process-control.py', [r['path'] for r in manifest['files']])
            with self.assertRaises(ValueError):
                prepare.prepare(root, build_bridge=False)
            (root / 'templates/sidecar.template.json').write_text('{}')
            with self.assertRaises(ValueError):
                prepare.verify_bundle(root)

    def test_original_r2_native_files_remain_exactly_preserved(self):
        expected = {'Start-Private-Broadcast-V51-Full.sh': '209f87e58e95967cf8e25b37dab0782d7f18871ccedbe5db0d814d2b04c0d07f', 'private-jpeg-capture-v51.py': 'bc66a5d7e89c232c1b65848477dcb88a629d7d8acb20c76ead42853bee931e74', 'private-native-targets.json': '831b5688a3150a50555e27c209cb77a22dcb211051558a57d0379edc520c5aa2', 'private-preview-jpeg-v51.py': '52623c55c6264bd1ce7d36402f07d684b4dc86f3675f5fe08fcb901a234bb18d', 'private_native_targets_v51.py': 'f6e4a54340aab2dc7f62352b6618f7df7e162ddd4135d88662054a66b37190d0'}
        for name, sha in expected.items():
            self.assertEqual(hashlib.sha256((REPO / 'unreal/DuindorpV22/runtime-v51-full' / name).read_bytes()).hexdigest(), sha)

    def test_r3_companion_rejects_wrong_workspace_or_old_r2_ipc_and_resource_guard_remains_exact(self):
        import json
        native = REPO / 'unreal/DuindorpV22/runtime-v51-full-r3'
        for bad in ['/workspace/Codex-V51-R3-20261216/ipc', '/tmp/vlampie-v51-staging-full-show-r2-20261216/ipc']:
            with tempfile.TemporaryDirectory() as directory:
                root = pathlib.Path(directory)
                (root / 'private_native_targets_v51.py').write_bytes((native / 'private_native_targets_v51.py').read_bytes())
                value = json.loads((native / 'private-native-targets.json').read_bytes()); value['targets'][0]['nativeDirectory'] = bad
                (root / 'private-native-targets.json').write_text(json.dumps(value))
                spec = importlib.util.spec_from_file_location('r3_bad_ipc', root / 'private_native_targets_v51.py')
                target = importlib.util.module_from_spec(spec)
                with self.assertRaises(ValueError):
                    spec.loader.exec_module(target)
        self.assertIn("b'/dev/shm/vlampie-v51-staging-full-show-r3-20261216/ipc'", (REPO / 'scripts/vlampie-v51/video-r3-resource-sample.py').read_text())
        self.assertIn('Insufficient memory headroom', (native / 'Start-Private-Broadcast-V51-Full.sh').read_text())

    def test_frozen_b5_capture_sibling_contract_and_r3_launcher_lexical_alias(self):
        import os
        import subprocess
        shell = (REPO / 'unreal/DuindorpV22/runtime-v51-full-r3/Start-Private-Broadcast-V51-Full.sh').read_text()
        # Execute the actual future launcher's alias block on isolated files.
        start = shell.index("alias=root/'ipc'")
        finish = shell.index('m=json.loads(p.read_text());now=', start)
        block = shell[start:finish]
        with tempfile.TemporaryDirectory() as parent:
            root = pathlib.Path(parent) / 'runtime'; root.mkdir(mode=0o700)
            ipc_parent = pathlib.Path(parent) / 'shm'; ipc_parent.mkdir(mode=0o700)
            ipc = ipc_parent / 'ipc'; ipc.mkdir(mode=0o700)
            real_lstat = pathlib.Path.lstat
            def owned_lstat(path):
                value = real_lstat(path)
                return type('Owned', (), {'st_uid': 1000, 'st_mode': value.st_mode})()
            with mock.patch.object(pathlib.Path, 'lstat', owned_lstat):
                exec(block, {'root': root, 'ipc': ipc, 'os': os})
                exec(block, {'root': root, 'ipc': ipc, 'os': os})
                self.assertEqual(os.readlink(root / 'ipc'), str(ipc))
                (root / 'ipc').unlink(); (root / 'ipc').symlink_to(ipc_parent)
                with self.assertRaises(ValueError):
                    exec(block, {'root': root, 'ipc': ipc, 'os': os})
            capture = root / 'capture'
            # This is the unchanged B5 C++ path calculation that failed on R3.
            self.assertEqual((root / 'ipc').parent / 'capture', capture)
            self.assertNotEqual(ipc.parent / 'capture', capture)
        result = subprocess.run(['bash', '-n', str(REPO / 'unreal/DuindorpV22/runtime-v51-full-r3/Start-Private-Broadcast-V51-Full.sh')], capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr.decode())
        self.assertIn('"-VlampiePlatformDirectory=$v51_runtime/ipc"', shell)

    def test_process_guard_has_no_unissued_manifest_or_foreign_process_fallback(self):
        self.assertIsNone(process.MANIFEST)
        process.validate_argv('adapter', [process.NODE, str(process.TOOLS / 'bridge/adapter.mjs'), str(process.RUNTIME / 'private/adapter.json')])
        for args in [[process.NODE, '/tmp/vlampie-v51-native-r2-tools-v2-20261216/bridge/adapter.mjs', str(process.RUNTIME / 'private/adapter.json')], [process.NODE, str(process.TOOLS / 'bridge/adapter.mjs'), '/tmp/other.json']]:
            with self.assertRaises(ValueError):
                process.validate_argv('adapter', args)
        source = (REPO / 'scripts/vlampie-v51/video-r3-process-control.py').read_text()
        for forbidden in ['os.kill(', 'os.killpg(', 'SIGKILL', 'subprocess', 'urllib', 'requests.']:
            self.assertNotIn(forbidden, source)
        self.assertIn('signal.pidfd_send_signal', source)
        self.assertIn('kernelExitConfirmed', source)
        self.assertIn('--tools-manifest-sha256', source)
        first = {'identitySha256': 'a' * 64}
        for exited in [True, False]:
            with mock.patch.object(process, 'inspect', return_value=copy.deepcopy(first)), mock.patch.object(process.os, 'pidfd_open', return_value=71), mock.patch.object(process.signal, 'pidfd_send_signal') as sent, mock.patch.object(process.select, 'select', return_value=([71] if exited else [], [], [])), mock.patch.object(process.os, 'close'):
                value = process.terminate(321, 'native', pathlib.Path('/mock'), '1', 'a' * 64, 10)
                self.assertEqual(value['kernelExitConfirmed'], exited)
                sent.assert_called_once_with(71, process.signal.SIGTERM, None, 0)

if __name__ == '__main__':
    unittest.main()
