"""Pure explicit failed-media admission; never signals or calls an API."""
import copy
import importlib.util
import json
import pathlib
import unittest
from unittest import mock

ROOT=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('r3_closed',ROOT/'scripts/vlampie-v51/video-r3-closed-media-end-cleanup.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class Closed(unittest.TestCase):
    def fixture(self):
        now=m.OBSERVED_AT+100000;scope={'version':1,'gameId':m.base.GAME,'marker':m.base.MARKER,'ownerId':m.base.OWNER,'origin':m.base.ORIGIN,'installedAt':now-1000000,'expiresAt':now-1000000+14400000,'generation':12,'clientId':'10000000-0000-4000-8000-000000000001','instanceId':'10000000-0000-4000-8000-000000000002'}
        meta={'version':1,'gameId':scope['gameId'],'fixtureMarker':scope['marker'],'ownerId':scope['ownerId'],'origin':scope['origin'],'generation':12,'expiresAt':scope['expiresAt'],'engineId':'10000000-0000-4000-8000-000000000003','nativeBuildSha256':m.base.BUILD}
        p={'version':1,'profile':m.PROFILE,**{k:scope[k]for k in ['gameId','marker','ownerId','origin','generation','expiresAt']},'at':now,'normalApiOnly':True,'scopeExtended':False,'programmeSourceBeforeRevoke':'2d','programmeOutputBeforeRevoke':'unavailable','mediaRecovered':False,'outputVerifiedNow':False,'historical2DOnly':True,'currentRecorderClaimed':False,'canonicalBeforeSha256':'a'*64,'canonicalAfterSha256':'a'*64,'receiverProofSha256':'b'*64,'receiverFinalizationSha256':'c'*64,'preserved':{'status':'running','paused':True,'pending':False,'resultHold':False,'windowOpen':False,'call':False,'drawHold':False},'officialStateSeal':copy.deepcopy(m.OFFICIAL),'history':{'hourPassed':False,'hourAcceptance':'failed-no-hour-credit','oldRawDeletion':False},'failedMedia':{'publisher':{'identity':copy.deepcopy(m.PUBLISHER),'kernelExitObserved':True,'kernelExitMethod':'proc-stat-enoent','observedAt':m.OBSERVED_AT,'reportedFailureAt':m.FAILURE_AT,'diagnosticSha256':m.DIAGNOSTIC_SHA,'terminalProofSha256':m.TERMINAL_SHA,'previousRoleManifestSha256':m.ROLES_SHA},'receiver':{'recordingId':m.RECORDING,'failed':True,'finalizationSha256':'c'*64,'reportSha256':'d'*64,'recordings':[{'recordingId':i,'file':'/dev/shm/vlampie-v51-full-receiver-r3-fixture/receiver-attempt2/received-programme-'+str(n)+'.webm','sha256':str(n+1)*64,'bytes':1000+n,'complete':True}for n,i in enumerate(['10000000-0000-4000-8000-000000000009',m.RECORDING])]}},'actions':[{'name':n,'status':200,'at':now-10000,'responseAt':now-9000}for n in ['broadcast-stop','revoke-engine','revoke-compositor','revoke-obs']]}
        p.update({k:True for k in ['broadcastEnded','engineGrantRevoked','compositorGrantRevoked','obsAccessRevoked','controlExpired','producerExpired','receiverFinalized','rawRehashConfirmed']});return p,scope,meta,now

    def test_explicit_closed_admission_and_frozen_original_mechanics(self):
        p,s,a,n=self.fixture();self.assertEqual(m.validate_checkpoint(p,s,a,n),p);self.assertEqual(m.base.digest((ROOT/'scripts/vlampie-v51/video-r3-end-cleanup.py').read_bytes()),m.BASE_SHA)
        self.assertEqual(m.base.validate_checkpoint,m.validate_checkpoint)

    def test_no_current_media_or_hour_success_can_be_invented(self):
        p,s,a,n=self.fixture()
        for k,bad in [('profile','vlampie-v51-r3-normal-end-cleanup'),('programmeOutputBeforeRevoke','verified'),('mediaRecovered',True),('outputVerifiedNow',True),('currentRecorderClaimed',True),('historical2DOnly',False),('receiverFinalized',False),('rawRehashConfirmed',False),('producerExpired',False)]:
            with self.subTest(k=k),self.assertRaises(ValueError):m.validate_checkpoint({**p,k:bad},s,a,n)
        for k,bad in [('hourPassed',True),('oldRawDeletion',True),('hourAcceptance','passed')]:
            with self.assertRaises(ValueError):m.validate_checkpoint({**p,'history':{**p['history'],k:bad}},s,a,n)

    def test_exact_publisher_identity_observation_and_failure_are_immutable(self):
        p,s,a,n=self.fixture()
        for k,bad in [('identity',{**m.PUBLISHER,'pid':123}),('kernelExitObserved',False),('kernelExitMethod','pidfd-after-sigterm'),('observedAt',m.OBSERVED_AT+1),('reportedFailureAt',m.OBSERVED_AT),('diagnosticSha256','f'*64),('terminalProofSha256','f'*64),('previousRoleManifestSha256','f'*64)]:
            changed=copy.deepcopy(p);changed['failedMedia']['publisher'][k]=bad
            with self.subTest(k=k),self.assertRaises(ValueError):m.validate_checkpoint(changed,s,a,n)

    def test_actual_two_raws_finalization_and_original_board_remain_required(self):
        p,s,a,n=self.fixture()
        for transform in [lambda x:x['failedMedia']['receiver'].update(recordingId='foreign'),lambda x:x['failedMedia']['receiver'].update(recordings=[]),lambda x:x['failedMedia']['receiver'].update(finalizationSha256='f'*64),lambda x:x['failedMedia']['receiver']['recordings'][0].update(complete=False),lambda x:x['failedMedia']['receiver']['recordings'][0].update(file='/tmp/foreign.webm'),lambda x:x['officialStateSeal'].update(results=1),lambda x:x['preserved'].update(pending=True),lambda x:x.update(canonicalAfterSha256='f'*64)]:
            changed=copy.deepcopy(p);transform(changed)
            with self.assertRaises(ValueError):m.validate_checkpoint(changed,s,a,n)

    def test_actual_scope_freshness_revocation_and_original_action_window(self):
        p,s,a,n=self.fixture()
        for changed in [{**p,'at':n-30001},{**p,'generation':9},{**p,'gameId':'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'},{**p,'expiresAt':p['expiresAt']+1},{**p,'scopeExtended':True}]:
            with self.assertRaises(ValueError):m.validate_checkpoint(changed,s,a,n)
        with self.assertRaises(ValueError):m.validate_checkpoint(p,s,a,s['expiresAt'])
        changed=copy.deepcopy(p);changed['actions'][0]['at']=n-180001
        with self.assertRaises(ValueError):m.validate_checkpoint(changed,s,a,n)

    def test_reseal_preserves_original_actions_and_requires_current_six_reads(self):
        p,s,a,n=self.fixture();raw=json.dumps(p).encode();v={**copy.deepcopy(p),'at':n+600000,'revalidatedAt':n+600000,'originalCleanupAt':n,'originalCleanupCheckpointSha256':m.base.digest(raw),'revalidation':{'method':'same-existing-context-inert-readonly-tab','ordinaryGetRequests':6,'appBundleLoaded':False,'producerBooted':False,'scopeExtended':False,'apiMutations':0}}
        m.validate_checkpoint(v,s,a,v['at'],p,raw)
        changed=copy.deepcopy(v);changed['actions'][0]['at']=v['at']-1
        with self.assertRaises(ValueError):m.validate_checkpoint(changed,s,a,v['at'],p,raw)
        changed=copy.deepcopy(v);changed['revalidation']['apiMutations']=1
        with self.assertRaises(ValueError):m.validate_checkpoint(changed,s,a,v['at'],p,raw)
        with self.assertRaises(ValueError):m.validate_checkpoint(v,s,a,v['at']+30001,p,raw)

    def test_current_kernel_recheck_never_signals_a_live_or_foreign_programme(self):
        row={'role':'programme',**m.PUBLISHER}
        with mock.patch.object(m,'_actual_identity',return_value={**row,'alreadyGone':True}):self.assertTrue(m.actual_identity(row)['alreadyGone'])
        with mock.patch.object(m,'_actual_identity',return_value={**row,'alreadyGone':False}),self.assertRaises(ValueError):m.actual_identity(row)
        with mock.patch.object(m,'_actual_identity',return_value={**row,'alreadyGone':True}),self.assertRaises(ValueError):m.actual_identity({**row,'pid':123})

if __name__=='__main__':unittest.main()
