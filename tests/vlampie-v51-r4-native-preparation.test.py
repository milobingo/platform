"""Pure future R4 native guards. No runtime, scope, process or media is started."""
import copy
import hashlib
import importlib.util
import json
import os
import pathlib
import tempfile
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]

def load(relative):
    p = ROOT / relative
    spec = importlib.util.spec_from_file_location(p.stem.replace('-', '_'), p)
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    return m

bundle = load('scripts/vlampie-v51/prepare-native-r4-bundle.py')
process = load('scripts/vlampie-v51/video-r4-process-control.py')
end = load('scripts/vlampie-v51/video-r4-end-cleanup.py')

class FutureR4(unittest.TestCase):
    def fixture(self):
        now = 1800000000000
        scope = {'version': 1, 'gameId': bundle.GAME, 'marker': bundle.MARKER, 'ownerId': bundle.OWNER, 'origin': bundle.ORIGIN, 'installedAt': now-10000, 'expiresAt': now-10000+14400000, 'generation': 21, 'clientId': '10000000-0000-4000-8000-000000000001', 'instanceId': '10000000-0000-4000-8000-000000000002'}
        meta = {'version': 1, 'gameId': bundle.GAME, 'fixtureMarker': bundle.MARKER, 'ownerId': bundle.OWNER, 'origin': bundle.ORIGIN, 'nativeBuildSha256': bundle.BUILD, 'engineId': '10000000-0000-4000-8000-000000000003', 'generation': scope['generation'], 'expiresAt': scope['expiresAt']}
        return now, scope, meta

    def test_only_future_original_four_hour_adoption_validates(self):
        now, scope, meta = self.fixture()
        self.assertEqual(bundle.validate_issued(meta, now, scope), meta)
        for field, value in [('gameId', 'fe57ac30-6154-4f65-8c5a-59709715438b'), ('generation', 12), ('expiresAt', scope['expiresAt']+1), ('engineId', None), ('ownerId', 'foreign')]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                bundle.validate_issued({**meta, field: value}, now, scope)
        for invalid in [None, {**scope, 'installedAt': scope['installedAt']+1}, {**scope, 'marker': 'foreign'}]:
            with self.assertRaises(ValueError): bundle.validate_issued(meta, now, invalid)
        with self.assertRaises(ValueError): bundle.validate_issued(meta, scope['expiresAt'], scope)

    def test_templates_never_invent_authority_and_use_separate_port_and_paths(self):
        configs = bundle.configurations()
        self.assertIsNone(configs['adapter.template.json']['generation'])
        self.assertIsNone(configs['adapter.template.json']['expiresAt'])
        self.assertIsNone(configs['adapter.template.json']['engineId'])
        self.assertEqual(configs['sidecar.template.json']['port'], 18069)
        self.assertEqual(configs['adapter.template.json']['sidecarUrl'], 'http://127.0.0.1:18069/bridge')
        self.assertEqual(configs['adapter.template.json']['nativeDirectory'], '/dev/shm/vlampie-v51-staging-full-show-r4-20261216/ipc')
        self.assertEqual(configs['geometry.template.json']['nativeDirectory'], configs['adapter.template.json']['nativeDirectory'])

    def test_original_r3_sources_remain_byte_identical(self):
        derivation = json.loads((ROOT/'scripts/vlampie-v51/r4-native-python-source-derivation.json').read_text())
        self.assertFalse(derivation['scopeIssued'])
        for row in derivation['files']:
            self.assertEqual(hashlib.sha256((ROOT/row['source']).read_bytes()).hexdigest(), row['sourceSha256'])
        self.assertEqual(len(derivation['files']), 16)

    def test_only_ordinary_new_adapter_not_any_historical_repair_source(self):
        args = [process.NODE, str(process.TOOLS/'bridge/adapter.mjs'), str(process.RUNTIME/'private/adapter.json')]
        process.validate_argv('adapter', args)
        for source in ['/tmp/vlampie-v51-r3-adapter-inflight-20261216/adapter.mjs', '/tmp/vlampie-v51-r4-adapter-inflight-20261216/adapter.mjs', '/tmp/foreign/adapter.mjs']:
            with self.assertRaises(ValueError): process.validate_argv('adapter', [args[0],source,args[2]])

    def test_only_exact_initial_or_planned_loss_programme_configs(self):
        for role, owner, entry in [('programme', end.PROGRAMME, 'run.mjs'), ('telemetry', end.TELEMETRY, 'telemetry.mjs')]:
            for name in ['config.json','config-after-planned-loss.json']:
                end.validate_argv(role,[end.NODE,str(owner/entry),str(owner/'private'/name)])
            for name in ['config-attempt2.json','config-after-storage-repair.json','config-after-publication-repair.json','config-any.json']:
                with self.assertRaises(ValueError): end.validate_argv(role,[end.NODE,str(owner/entry),str(owner/'private'/name)])
        with self.assertRaises(ValueError): end.validate_argv('owner',[end.NODE,'/tmp/owner.mjs','/tmp/config.json'])

    def test_lexical_alias_must_resolve_to_exact_owned_private_tmpfs(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d);runtime=p/'runtime';root=p/'shm';ipc=root/'ipc'
            runtime.mkdir(mode=0o700);root.mkdir(mode=0o700);ipc.mkdir(mode=0o700);alias=runtime/'ipc';alias.symlink_to(ipc)
            with mock.patch.object(process,'RUNTIME',runtime),mock.patch.object(process,'IPC',ipc):
                self.assertEqual(process.validate_native_ipc_alias(owner=os.getuid()),str(alias))
                ipc.chmod(0o755)
                with self.assertRaises(ValueError):process.validate_native_ipc_alias(owner=os.getuid())
                ipc.chmod(0o700);alias.unlink();alias.symlink_to(root)
                with self.assertRaises(ValueError):process.validate_native_ipc_alias(owner=os.getuid())

    def test_native_target_companion_cannot_admit_r3(self):
        module=load('unreal/DuindorpV22/runtime-v51-full-r4/private_native_targets_v51.py')
        self.assertEqual(module.native_target_v51(bundle.RUNTIME)['gameId'],bundle.GAME)
        for path in ['/tmp/vlampie-v51-staging-full-show-r3-20261216','/tmp/other']:
            with self.assertRaises(ValueError):module.native_target_v51(path)

if __name__ == '__main__': unittest.main()
