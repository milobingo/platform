import ast
import copy
import importlib.util
import pathlib
import unittest
from unittest import mock

ROOT=pathlib.Path(__file__).resolve().parents[1]

def module(name,path):
    s=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
M=module('resume_alias',ROOT/'scripts/vlampie-v51/video-r4-resume-artifact-alias.py')
H=module('base_alias',ROOT/'scripts/vlampie-v51/video-r4-repair-artifact-alias.py')
T=module('alias_test_fixtures',ROOT/'tests/vlampie-v51-r4-repair-artifact-alias.test.py')
AT=T.AT


def exit_receipt():
    return {'kernelExitObserved':True,'method':'pidfd-after-sigterm','observedAt':AT-10000,
        'identity':{'pid':258954,'startTicks':'257807112','cmdSha256':'bafadf3417615f19064fb3a176afcbd145bdf0ea5c2fba35d5d0447f59e0a685'}}


def checkpoint():
    return {**T.checkpoint(),'profile':M.PROFILE,'engineConnected':False,'engineLastSeen':AT-10000,
        'engineOfflineObserved':True,'knownStorageOrAliasRepairOnly':True,'processSignals':0}


class Resume(unittest.TestCase):
    def test_exact_complete_ten_second_lease_is_required_no_shortening(self):
        M.lease_expired(exit_receipt(),AT)
        with self.assertRaises(ValueError):M.lease_expired(exit_receipt(),AT-1)
        M.lease_expired(exit_receipt(),AT+1)

    def test_fake_exit_identity_method_or_future_time_is_never_accepted(self):
        for field,value in [('kernelExitObserved',False),('method','proc-absence'),('observedAt',AT+1)]:
            v=exit_receipt();v[field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):M.lease_expired(v,AT)
        for field,value in [('pid',272921),('startTicks','reused'),('cmdSha256','b'*64)]:
            v=exit_receipt();v['identity'][field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):M.lease_expired(v,AT)

    def test_typed_known_offline_checkpoint_retains_all_original_authority_and_freshness_guards(self):
        v=checkpoint();self.assertIs(M.validate_checkpoint(H,v,AT),v)
        for field,value in [('profile','generic-retry'),('engineConnected',True),('engineLastSeen',AT-9999),
                            ('engineOfflineObserved',False),('knownStorageOrAliasRepairOnly',False),('processSignals',True),
                            ('generation',12),('expiresAt',H.UNTIL+1),('paused',False),('voiceIdle',False),
                            ('released',True),('presentationId','new'),('programmeConnected',False)]:
            changed={**v,field:value}
            with self.subTest(field=field),self.assertRaises(ValueError):M.validate_checkpoint(H,changed,AT)
        with self.assertRaises(ValueError):M.validate_checkpoint(H,v,AT+5001)
        self.assertEqual(v['profile'],M.PROFILE)

    def test_same_base_first_packet_and_ack_guards_reject_replay_or_late_recovery(self):
        first=H.FirstRecovery(T.previous());p=T.packet();p['replayAudio']=True;first.observe(p,AT)
        self.assertIsNotNone(first.error);first.observe(T.packet(),AT+1);self.assertIs(first.packet['replayAudio'],True)
        with self.assertRaises(ValueError):H.validate_ack(T.ack(),T.packet(),H.UNTIL)

    def test_continuation_has_one_spawn_and_no_signal_or_sidecar_mutation_calls(self):
        source=(ROOT/'scripts/vlampie-v51/video-r4-resume-artifact-alias.py').read_text();tree=ast.parse(source)
        calls=[n.func for n in ast.walk(tree) if isinstance(n,ast.Call)]
        attrs=[n.attr for n in calls if isinstance(n,ast.Attribute)]
        self.assertEqual(attrs.count('Popen'),1)
        self.assertFalse(set(attrs)&{'kill','killpg','pidfd_open','pidfd_send_signal','signal_old_once','terminate'})
        self.assertNotIn('shell=True',source)
        self.assertIn("argv=[h.NODE,str(D/'adapter.mjs'),str(h.CONFIG)]",source)
        self.assertIn("'signalsSent':0",source)

    def test_expected_real_provenance_and_unchanged_base_are_byte_pinned(self):
        self.assertEqual(M.BASE_SHA,H.sha((ROOT/'scripts/vlampie-v51/video-r4-repair-artifact-alias.py').read_bytes()))
        self.assertEqual(M.PROOFS['old-kernel-exit.json'],'7f6b27a3ad0d2041bc39e1e16fa16143a373680e25d4e71bbe1f95bd4b6efc13')
        self.assertEqual(M.PROOFS['new-adapter.log'],'cce4fc6b120f9c78d2e2cb50a7fbb18bb515a2f0aa84add44816e338dcfed3b9')
        with mock.patch.object(M,'BASE',ROOT/'package.json'):
            with self.assertRaises(ValueError):M.load_base()


if __name__=='__main__':unittest.main()
