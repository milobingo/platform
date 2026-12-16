import ast
import hashlib
import importlib.util
import pathlib
import unittest
import copy

SOURCE = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-r2-host-observe.py'
spec = importlib.util.spec_from_file_location('r2_host_observer', SOURCE)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class HostObserve(unittest.TestCase):
    def test_exact_r2_fixed_expiry_readonly_remote_contract(self):
        source = hashlib.sha256(module.REMOTE.encode()).hexdigest()
        sample = {'version': 1, 'gameId': module.GAME, 'generation': 9, 'expiresAt': 1797448310363, 'host': 'dg-nxttrack-01', 'sourceSha256': source, 'observedAtMs': 100000, 'completedAtMs': 101000, 'periodSeconds': 10, 'servicesChanged': False, 'firewallChanged': False, 'systemClockChanged': False, 'docker': {'measured': True, 'containers': {name: {} for name in ['milo-media-staging-livekit-1', 'milo-media-staging-ingress-1', 'milo-media-staging-egress-1']}}}
        self.assertEqual(module.validate_sample(sample, source, 101000), sample)
        for key, value in [('gameId', 'foreign'), ('generation', 8), ('expiresAt', 1797448310364), ('host', 'other-host'), ('observedAtMs', 80000), ('periodSeconds', 5), ('servicesChanged', True), ('sourceSha256', 'f' * 64), ('docker', {'measured': True, 'containers': {'other-project': {}}})]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                module.validate_sample({**copy.deepcopy(sample), key: value}, source, 101000)

    def test_remote_only_reads_proc_and_exact_docker_stats_then_prints(self):
        ast.parse(module.REMOTE)
        for token in ['urlopen', 'requests.', 'nft', 'systemctl', 'docker restart', 'docker exec', 'chmod', 'write_text', 'write_bytes', 'engine-grant', 'settimeofday']:
            self.assertNotIn(token, module.REMOTE)
        self.assertIn("'/proc/stat'", module.REMOTE)
        self.assertIn("'/proc/meminfo'", module.REMOTE)
        self.assertIn("'/proc/net/dev'", module.REMOTE)
        self.assertIn("['sudo','-n','docker','stats','--no-stream'", module.REMOTE)
        self.assertIn('whole shared VPS', module.REMOTE)


if __name__ == '__main__':
    unittest.main()
