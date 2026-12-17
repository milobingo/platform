"""Local owned file fixtures and mocked pidfds. Never stops a real receiver."""
import copy
import hashlib
import importlib.util
import json
import os
import pathlib
import tempfile
import unittest
from unittest import mock
P = pathlib.Path(__file__).resolve().parents[1] / 'scripts/vlampie-v51/video-r3-receiver-stop.py'
spec = importlib.util.spec_from_file_location('r3_receiver_stop', P)
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)


def put(path, value):
    path.write_text(json.dumps(value, separators=(',', ':')))
    path.chmod(0o600)


class StopReceiver(unittest.TestCase):
    def scope(self):
        now = 1800000000000
        return {'version': 1, 'gameId': g.GAME, 'marker': g.MARKER, 'ownerId': g.OWNER, 'origin': g.ORIGIN, 'generation': 17, 'installedAt': now - 1000, 'expiresAt': now - 1000 + 14400000, 'clientId': '10000000-0000-4000-8000-000000000001', 'instanceId': '10000000-0000-4000-8000-000000000002'}, now

    def test_only_future_original_r3_scope_and_exact_launch_identity_are_accepted(self):
        scope, now = self.scope()
        g.validate_scope(scope, now)
        for change in [{'gameId': 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'}, {'expiresAt': scope['expiresAt'] + 1}, {'generation': None}, {'clientId': None}, {'installedAt': now + 1000}]:
            with self.assertRaises(ValueError):
                g.validate_scope({**scope, **change}, now)
        script = pathlib.Path('/tmp/rehearsal-r3-local-receiver.mjs'); config = pathlib.Path('/tmp/receiver-config.json')
        receipt = {'version': 1, 'gameId': g.GAME, 'marker': g.MARKER, 'ownerId': g.OWNER, 'origin': g.ORIGIN, 'generation': 17, 'expiresAt': scope['expiresAt'], 'scopeExtended': False, 'publication': False, 'process': {'pid': 321, 'uid': os.getuid(), 'startTicks': '123', 'cmdSha256': 'a' * 64}, 'scriptFile': str(script), 'configFile': str(config), 'scriptSha256': 'b' * 64, 'configSha256': 'c' * 64, 'workDirectory': '/dev/shm/vlampie-v51-full-receiver-r3-LOCAL/receiver-attempt1'}
        g.validate_receipt(receipt, scope, script, config)
        for field, bad in [('scopeExtended', True), ('publication', True), ('scriptFile', '/tmp/other.mjs'), ('workDirectory', '/dev/shm/vlampie-v51-full-receiver-r2-LOCAL/receiver-attempt1')]:
            with self.assertRaises(ValueError):
                g.validate_receipt({**receipt, field: bad}, scope, script, config)
        changed = copy.deepcopy(receipt); changed['process']['uid'] += 1
        with self.assertRaises(ValueError):
            g.validate_receipt(changed, scope, script, config)

    def fixture(self, root, big=False):
        rid = '10000000-0000-4000-8000-000000000003'; raw = root / 'received-programme-123.webm'; raw.write_bytes(b'LOCAL synthetic received RAW'); raw.chmod(0o600)
        sha = hashlib.sha256(raw.read_bytes()).hexdigest()
        recording = {'version': 1, 'id': rid, 'complete': True, 'receiver': True, 'simulated': False, 'publication': False, 'bytes': raw.stat().st_size, 'frames': [], 'audio': []}; put(root / 'recording-0.json', recording)
        put(root / 'progress.json', {'pid': 321, 'gameId': g.GAME, 'generation': 17, 'activeRecording': {'id': rid, 'file': str(raw)}, 'recordings': [{'file': str(raw), 'sha256': sha, 'bytes': raw.stat().st_size}]})
        report = root / 'report.json'
        with report.open('wb') as f:
            f.write(json.dumps({'version': 1, 'pid': 321, 'gameId': g.GAME, 'generation': 17, 'status': 'mislukt'}, separators=(',', ':')).encode()[:-1] + b',"recordings":[],"samples":"')
            for _ in range(34 if big else 1):
                f.write(b'x' * (1024 * 1024 if big else 16))
            f.write(b'","finishedAt":1800000000000,"cleanup":{"ownBrowserClosed":true,"ownReceiverStopped":true,"publisherTouched":false,"providerCalls":0,"appApiCalls":0}}')
        report.chmod(0o600)
        identity = {'identity': {'pid': 321}, 'gameId': g.GAME, 'generation': 17, 'receiptSha256': 'a' * 64, 'scriptSha256': 'b' * 64, 'configSha256': 'c' * 64}
        return raw, report, identity

    def test_large_report_normalizes_actual_cleanup_and_stream_rehash_without_claiming_rehearsal_success(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory); _, report, identity = self.fixture(root, big=True)
            self.assertGreater(report.stat().st_size, 32 * 1024 * 1024)
            result = g.finalization(root, identity, True)
            self.assertTrue(result['rawRehashConfirmed'])
            self.assertTrue(result['ownBrowserClosed'])
            self.assertEqual(result['kernelExitMethod'], 'pidfd-after-sigterm')
            self.assertEqual(result['report']['status'], 'mislukt')
            self.assertNotIn('passed', result)
            self.assertEqual(result['recordingId'], result['recordings'][0]['recordingId'])
            self.assertEqual(result['reportSha256'], hashlib.sha256(report.read_bytes()).hexdigest())

    def test_missing_kernel_exit_wrong_raw_hash_changed_identity_and_missing_browser_cleanup_fail(self):
        for mode in ['exit', 'hash', 'recording', 'browser']:
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as directory:
                root = pathlib.Path(directory); raw, report, identity = self.fixture(root)
                if mode == 'hash': raw.write_bytes(b'changed actual bytes')
                if mode == 'recording':
                    d=json.loads((root / 'recording-0.json').read_text());d['id']='10000000-0000-4000-8000-000000000004';put(root / 'recording-0.json',d)
                if mode == 'browser': report.write_bytes(report.read_bytes().replace(b'"ownBrowserClosed":true', b'"ownBrowserClosed":false'))
                with self.assertRaises(ValueError):
                    g.finalization(root, identity, mode != 'exit')

    def test_public_repo_source_mode_is_valid_but_writable_or_symlink_source_is_refused(self):
        with tempfile.TemporaryDirectory() as directory:
            source = pathlib.Path(directory) / 'rehearsal-r3-local-receiver.mjs'
            source.write_text('// LOCAL public source fixture'); source.chmod(0o644)
            self.assertEqual(g.source_hash(source), hashlib.sha256(source.read_bytes()).hexdigest())
            source.chmod(0o666)
            with self.assertRaises(ValueError):
                g.source_hash(source)
            source.chmod(0o644); link = source.with_suffix('.link'); link.symlink_to(source)
            with self.assertRaises(ValueError):
                g.source_hash(link)

    def test_pidfd_stop_rechecks_exact_identity_no_escalation_or_foreign_signal(self):
        first = {'identitySha256': 'a' * 64, 'identity': {'pid': 321}, 'rawWorkDirectory': '/tmp/LOCAL-never-opened'}
        with mock.patch.object(g, 'inspect', side_effect=[first, {**first, 'identitySha256': 'b' * 64}]), mock.patch.object(g.os, 'pidfd_open', return_value=71), mock.patch.object(g.signal, 'pidfd_send_signal') as sent, mock.patch.object(g.os, 'close'):
            with self.assertRaises(ValueError): g.terminate(None,None,None,None,None,'a'*64)
            sent.assert_not_called()
        with mock.patch.object(g, 'inspect', return_value=first), mock.patch.object(g.os, 'pidfd_open', return_value=71), mock.patch.object(g.signal, 'pidfd_send_signal') as sent, mock.patch.object(g.select, 'select', return_value=([],[],[])), mock.patch.object(g.os, 'close'), mock.patch.object(g, 'finalization') as finalized, mock.patch.object(g, 'save_receipt'):
            with self.assertRaises(ValueError): g.terminate(None,None,None,None,None,'a'*64)
            sent.assert_called_once_with(71,g.signal.SIGTERM,None,0)
            finalized.assert_not_called()
        source=P.read_text()
        for forbidden in ['os.kill(', 'os.killpg(', 'SIGKILL', 'subprocess', 'urllib', 'requests.']:
            self.assertNotIn(forbidden,source)


if __name__ == '__main__':
    unittest.main()
