import copy
import importlib.util
import pathlib
import tempfile
import unittest
from unittest import mock

ROOT=pathlib.Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location('repair_alias',ROOT/'scripts/vlampie-v51/video-r4-repair-artifact-alias.py')
M=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(M)
AT=M.UNTIL-100000


def checkpoint():
    return {'version':1,'profile':'vlampie-v51-r4-artifact-alias-repair-checkpoint','gameId':M.GAME,
        'generation':15,'expiresAt':M.UNTIL,'at':AT,'source':'2d','paused':False,'resultId':M.RESULT,
        'presentationId':M.OLD_PREP,'released':False,'nativeStatus':'failed','appliedAt':None,
        'presenting':False,'voiceIdle':True,'noPendingBall':True,'programmeConnected':True,
        'fullRunnerInactive':True,'canonicalSha256':'a'*64}


def packet():
    return {'profile':'duindorp-v22','gameId':M.GAME,'engineId':M.ENGINE,'generation':15,
        'environment':'https://milo-staging.dgwebservices.nl','sessionId':'new-session','sequence':500,
        'issuedAt':AT,'expiresAt':AT+10000,'recovery':True,'reveal':None,'replayAudio':False,
        'programmeSource':'2d','commands':[{'id':'already-journalled','recovered':True}],
        'snapshot':{'epoch':M.EPOCH,'hold':'result','scene':'checking','drawn':[1,53],'lastNumber':53,'version':{'game':123,'studio':4},
                    'audio':{'owner':'existing-output','speaking':False,'mouth':0}}}


def previous():return {'sessionId':'old-session','drawn':[1,53],'lastNumber':53}


def ack():
    p=packet()
    return {'status':'applied','captureId':M.CAPTURE,'gameId':M.GAME,'engineId':M.ENGINE,'generation':15,
        'sessionId':p['sessionId'],'sequence':p['sequence'],'nativeBuildSha256':M.BUILD,
        'appliedVersion':p['snapshot']['version'],'drawn':[1,53],'lastNumber':53,'localAudio':False,
        'audioOwner':'existing-output','programmeSource':'2d','programmeConfirmed':False,'capturedAt':AT,
        'resultState':{'loaded':False,'visible':False,'released':False}}


class Repair(unittest.TestCase):
    def test_checkpoint_exact_same_failed_unrevealed_result_and_original_scope(self):
        self.assertIs(M.validate_checkpoint(checkpoint(),AT+4999)['paused'],False)
        for field,value in [('gameId','fe57ac30-6154-4f65-8c5a-59709715438b'),('generation',12),('expiresAt',M.UNTIL+1),
                            ('resultId','other'),('presentationId','new-id'),('released',True),('paused',True),('paused',1),
                            ('presenting',True),('appliedAt',AT),('nativeStatus','applied'),('voiceIdle',False),
                            ('fullRunnerInactive',False),('canonicalSha256','z'*64)]:
            c=checkpoint();c[field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):M.validate_checkpoint(c,AT)
        for at in [AT-1,AT+5001,M.UNTIL]:
            with self.assertRaises(ValueError):M.validate_checkpoint(checkpoint(),at)

    def test_first_changed_session_rejection_cannot_be_replaced_by_later_neutral_packet(self):
        first=M.FirstRecovery(previous());bad=packet();bad['recovery']=False
        first.observe(bad,AT)
        self.assertIsNotNone(first.error)
        first.observe(packet(),AT+1)
        self.assertIs(first.packet['recovery'],False)
        self.assertIsNotNone(first.error)
        accepted=M.FirstRecovery(previous());old=packet();old['sessionId']='old-session'
        self.assertIsNone(accepted.observe(old,AT))
        accepted.observe(packet(),AT);self.assertIsNone(accepted.error)

    def test_neutral_recovery_disallows_reveal_audio_result_command_and_board_replay(self):
        M.validate_neutral(packet(),previous(),AT)
        changes=[{'reveal':{'number':53}},{'replayAudio':True},{'resultPresentation':{'mode':'restore'}},
                 {'commands':[{'recovered':False}]},{'gameId':'foreign'},{'engineId':'foreign'},
                 {'issuedAt':AT+501},{'expiresAt':AT},{'expiresAt':M.UNTIL+1}]
        for change in changes:
            with self.subTest(change=change),self.assertRaises(ValueError):M.validate_neutral({**packet(),**change},previous(),AT)
        for field,value in [('audio',{'owner':'existing-output','speaking':True,'mouth':.1}),
                            ('result',{'id':M.RESULT}),('drawn',[1,53,70]),('hold',None),('scene','spin'),('epoch','foreign')]:
            p=packet();p['snapshot'][field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):M.validate_neutral(p,previous(),AT)

    def test_ack_requires_same_capture_actual_sequence_version_board_and_no_loaded_result(self):
        M.validate_ack(ack(),packet(),AT)
        for field,value in [('captureId','new-capture'),('sessionId','old-session'),('sequence',499),
                            ('appliedVersion',{'game':124,'studio':4}),('nativeBuildSha256','b'*64),
                            ('drawn',[53]),('localAudio',True),('programmeConfirmed',True),('capturedAt',AT+501)]:
            a=ack();a[field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):M.validate_ack(a,packet(),AT)
        for field in ['loaded','visible','released']:
            a=ack();a['resultState'][field]=True
            with self.assertRaises(ValueError):M.validate_ack(a,packet(),AT)

    def test_stale_checkpoint_never_opens_pidfd_or_sends_signal(self):
        with mock.patch.object(M,'now',return_value=AT+5001),mock.patch.object(M.os,'pidfd_open') as pidfd, \
             mock.patch.object(M.signal,'pidfd_send_signal') as send:
            with self.assertRaises(ValueError):M.signal_old_once({'pid':258954},checkpoint())
            pidfd.assert_not_called();send.assert_not_called()

    def test_signal_is_exactly_sigterm_with_pidfd_identity_recheck_no_escalation(self):
        row={'pid':258954,'uid':1000,'startTicks':'257807112','cmdSha256':'a'*64,'executable':M.NODE}
        with mock.patch.object(M,'now',return_value=AT),mock.patch.object(M.os,'pidfd_open',return_value=17) as opened, \
             mock.patch.object(M,'identity',return_value=copy.deepcopy(row)),mock.patch.object(M.os,'close') as closed, \
             mock.patch.object(M.signal,'pidfd_send_signal') as send,mock.patch.object(M.select,'poll') as poll:
            poll.return_value.poll.return_value=[]
            with self.assertRaises(ValueError):M.signal_old_once(row,checkpoint())
            opened.assert_called_once_with(258954,0);send.assert_called_once_with(17,M.signal.SIGTERM,None,0)
            poll.return_value.poll.assert_called_once_with(8000);closed.assert_called_once_with(17)

    def test_identity_change_never_signals_and_private_intents_are_wx_fsynced(self):
        row={'pid':258954,'uid':1000,'startTicks':'257807112','cmdSha256':'a'*64,'executable':M.NODE}
        with mock.patch.object(M,'now',return_value=AT),mock.patch.object(M.os,'pidfd_open',return_value=17), \
             mock.patch.object(M,'identity',return_value={**row,'startTicks':'new'}),mock.patch.object(M.os,'close'), \
             mock.patch.object(M.signal,'pidfd_send_signal') as send:
            with self.assertRaises(ValueError):M.signal_old_once(row,checkpoint())
            send.assert_not_called()
        with tempfile.TemporaryDirectory() as name:
            path=pathlib.Path(name)/'intent.json'
            with mock.patch.object(M.os,'fsync',wraps=M.os.fsync) as sync:
                M.save(path,{'once':True});self.assertEqual(sync.call_count,2)
                self.assertEqual(path.stat().st_mode&0o777,0o600)
                with self.assertRaises(FileExistsError):M.save(path,{'once':False})

    def test_launch_source_change_or_expiry_cannot_reach_popen(self):
        with mock.patch.object(M,'now',return_value=AT),mock.patch.object(M,'private',return_value=b'changed'), \
             mock.patch.object(M.subprocess,'Popen') as spawn:
            with self.assertRaises(ValueError):M.launch_sources()
            spawn.assert_not_called()
        with mock.patch.object(M,'now',return_value=M.UNTIL),mock.patch.object(M,'private') as read:
            with self.assertRaises(ValueError):M.launch_sources()
            read.assert_not_called()


if __name__=='__main__':unittest.main()
