"""Pure recovery admission/receipt tests; no real signal, fetch or process."""
import base64
import copy
import importlib.util
import json
import pathlib
import tempfile
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('r3_recover', ROOT / 'scripts/vlampie-v51/video-r3-recover-role.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)


class Recovery(unittest.TestCase):
    def fixture(self, role='adapter'):
        now = 1800000000000; expiry = now + 1000000
        scope = {'clientId': '10000000-0000-4000-8000-000000000001', 'instanceId': '10000000-0000-4000-8000-000000000002'}
        metadata = {'generation': 93, 'expiresAt': expiry, 'engineId': '10000000-0000-4000-8000-000000000003'}
        binding = dict(gameId=m.GAME, marker=m.MARKER, ownerId=m.OWNER, origin=m.ORIGIN, generation=93, expiresAt=expiry, **scope)
        row = dict(role=role, pid=123, startTicks='1234', cmdSha256='a'*64, executable=m.ENGINE if role == 'native' else m.NODE, _roleManifestSha256='b'*64)
        stop = dict(version=1, gameId=m.GAME, generation=93, expiresAt=expiry, phase='stop', actualFault=True, signalled=True, processExited=True, kernelExitConfirmed=True, forced=False, oldCueReplayed=False, scopeExtended=False, credentialsChanged=False, at=now-1000, identity={k:v for k,v in row.items() if not k.startswith('_')}, roleManifestSha256='b'*64)
        c = dict(gameId=m.GAME, generation=93, expiresAt=expiry, paused=True, programmeSource='2d', epoch='10000000-0000-4000-8000-000000000004', drawnSha256=m.canonical([1,2]), at=now, nativeCaptureId='10000000-0000-4000-8000-000000000005', officialResultsAcknowledged=7, roundIndex=2, goalIndex=0, phase='recover', pending=False, windowOpen=False, resultOpen=False, callActive=False, drawHold=None, simulated=False)
        c.update(marker=m.MARKER, ownerId=m.OWNER, origin=m.ORIGIN, engineId=metadata['engineId'], lossObservedAt=now-500)
        request = dict(version=1, profile='vlampie-v51-r3-safe-process-handover', phase='recover', credentialsIncluded=False, requestId='10000000-0000-4000-8000-000000000006', createdAt=now, deadlineAt=now+m.LIMITS[role], binding=binding, checkpoint=c)
        if role == 'native':
            request.update(profile='eighth-unreal-loss', resultId='20000000-0000-4000-8000-000000000001', presentationId='20000000-0000-4000-8000-000000000002')
            stop.update(resultId=request['resultId'], presentationId=request['presentationId'])
            c.update(source='2d', resultAcknowledged=True, resultId=request['resultId'], presentationId=request['presentationId'], officialResultSeal='c'*64)
        else:
            incident = 'adapter-restart' if role == 'adapter' else 'programme-loss'
            request['incident'] = stop['incident'] = c['incident'] = incident
            c['stopReceiptSha256'] = m.canonical(stop)
        return request, metadata, scope, stop, row, now

    def test_exact_three_roles_have_independent_original_deadlines(self):
        for role in m.LIMITS:
            r, meta, scope, stop, row, now = self.fixture(role)
            self.assertEqual(m.validate_request(r, meta, scope, stop, row, now), role)
            with self.assertRaises(ValueError): m.validate_request({**r, 'deadlineAt': r['deadlineAt']+1}, meta, scope, stop, row, now)
            with self.assertRaises(ValueError): m.validate_request(r, meta, scope, stop, row, r['deadlineAt'])

    def test_foreign_or_expired_authority_and_stale_checkpoint_never_admit(self):
        r, meta, scope, stop, row, now = self.fixture()
        for changed in [{'gameId':'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'}, {'generation':94}, {'expiresAt':meta['expiresAt']+1}, {'clientId':'other'}, {'origin':'https://milo.dgwebservices.nl'}]:
            with self.subTest(changed=changed), self.assertRaises(ValueError): m.validate_request({**r, 'binding':{**r['binding'], **changed}}, meta, scope, stop, row, now)
        for changed in [{'at':now-5001}, {'paused':False}, {'pending':True}, {'officialResultsAcknowledged':6}, {'programmeSource':'3d'}, {'stopReceiptSha256':'f'*64}]:
            with self.subTest(changed=changed), self.assertRaises(ValueError): m.validate_request({**r, 'checkpoint':{**r['checkpoint'], **changed}}, meta, scope, stop, row, now)

    def test_no_recovery_without_this_exact_actual_kernel_confirmed_stop(self):
        r, meta, scope, stop, row, now = self.fixture()
        for changed in [{'processExited':False}, {'kernelExitConfirmed':False}, {'scopeExtended':True}, {'forced':True}, {'roleManifestSha256':'f'*64}, {'identity':{**stop['identity'],'pid':124}}]:
            with self.subTest(changed=changed), self.assertRaises(ValueError): m.validate_request(r, meta, scope, {**stop, **changed}, row, now)

    def projection(self, role='adapter'):
        r, meta, _, _, _, now = self.fixture(role); c=r['checkpoint']
        p=dict(profile='duindorp-v22', gameId=m.GAME, engineId=meta['engineId'], generation=93, environment=m.ORIGIN, sessionId='new', sequence=5, recovery=True, reveal=None, replayAudio=False, programmeSource='2d', commands=[{'recovered':True}], snapshot=dict(epoch=c['epoch'], drawn=[1,2], hold='pause', audio={'owner':'existing-output','speaking':False,'mouth':0}, version={'game':8,'studio':7}))
        return p, c, meta, now

    def test_neutral_recovery_cannot_replay_audio_effects_result_or_mouth(self):
        for role in ['adapter','native']:
            p,c,meta,_=self.projection(role); m.neutral_packet(p,c,meta,role,'old')
            for delta in [{'recovery':False}, {'replayAudio':True}, {'reveal':{'number':7}}, {'commands':[{'recovered':False}]}, {'snapshot':{**p['snapshot'],'audio':{'owner':'existing-output','speaking':True,'mouth':1}}}, {'snapshot':{**p['snapshot'],'resultTimeline':{'playing':True}}}, {'resultPresentation':{'mode':'start'}}]:
                with self.subTest(role=role,delta=delta), self.assertRaises(ValueError): m.neutral_packet({**p,**delta},c,meta,role,'old')
        p,c,meta,_=self.projection('adapter')
        with self.assertRaises(ValueError): m.neutral_packet(p,c,meta,'adapter','new')

    def test_actual_matching_ack_new_native_capture_and_board_are_required(self):
        p,c,meta,now=self.projection('native')
        receipt=dict(status='applied',sessionId='new',sequence=5,gameId=m.GAME,engineId=meta['engineId'],generation=93,nativeBuildSha256=m.BUILD,localAudio=False,audioOwner='existing-output',capturedAt=now,drawn=[1,2],appliedVersion=p['snapshot']['version'],programmeSource='2d',programmeConfirmed=False,captureId='30000000-0000-4000-8000-000000000001',resultState={'released':False})
        frame=dict(gameId=m.GAME,generation=93,engineId=meta['engineId'],epoch=c['epoch'],captureId=receipt['captureId'],capturedAt=now)
        self.assertTrue(m.matching_native(p,receipt,frame,meta,c,'native',now)['allCommandsRecovered'])
        for delta in [{'sequence':6},{'capturedAt':now-1501},{'drawn':[1,2,3]},{'localAudio':True},{'resultState':{'released':True}},{'captureId':c['nativeCaptureId']},{'appliedVersion':{'game':9,'studio':7}}]:
            with self.subTest(delta=delta), self.assertRaises(ValueError): m.matching_native(p,{**receipt,**delta},frame,meta,c,'native',now)

    def test_subscribe_only_token_refresh_cannot_change_room_or_publish(self):
        now=1800000000000
        viewer=dict(url='wss://milo-staging.dgwebservices.nl',room='programme-'+m.GAME,publisherIdentity='programme-'+m.GAME,token='old')
        claims={'exp':now//1000+120,'video':{'room':viewer['room'],'roomJoin':True,'canSubscribe':True,'canPublish':False,'canPublishData':False}}
        def token(value): return 'header.'+base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')+'.signature'
        m.validate_viewer(viewer,{**viewer,'token':token(claims)},now,now+1000000)
        for delta in [{'exp':now//1000-1},{'exp':now//1000+181},{'video':{**claims['video'],'canPublish':True}},{'video':{**claims['video'],'room':'other'}}]:
            with self.subTest(delta=delta),self.assertRaises(ValueError): m.validate_viewer(viewer,{**viewer,'token':token({**claims,**delta})},now,now+1000000)
        with self.assertRaises(ValueError): m.validate_viewer(viewer,{**viewer,'room':'other','token':token(claims)},now,now+1000000)

    def test_private_input_refuses_symlink_wrong_permissions_uid_and_tamper(self):
        with tempfile.TemporaryDirectory() as root:
            file=pathlib.Path(root)/'private.json';file.write_text('{}');file.chmod(0o600)
            real_fstat=m.os.fstat
            def owned(fd):
                obj=real_fstat(fd); return type('Stat',(),{'st_mode':obj.st_mode,'st_uid':1000,'st_nlink':obj.st_nlink,'st_size':obj.st_size,'st_ino':obj.st_ino,'st_mtime_ns':obj.st_mtime_ns})()
            with mock.patch.object(m.os,'fstat',side_effect=owned):
                self.assertEqual(m.private_bytes(file),b'{}')
                file.chmod(0o700)
                with self.assertRaises(ValueError):m.private_bytes(file)
                self.assertEqual(m.owned_bytes(file,modes=(0o700,)),b'{}')
                alias=pathlib.Path(root)/'alias';alias.symlink_to(file)
                with self.assertRaises(ValueError):m.owned_bytes(alias,modes=(0o700,))

    def test_progress_never_labels_a_controller_or_bash_as_applied_native(self):
        r,*_=self.fixture('native')
        with tempfile.TemporaryDirectory() as root:
            directory=pathlib.Path(root)
            intent={'request':r};m.save(directory/'intent.json',intent)
            with mock.patch.object(m,'private_bytes',side_effect=lambda p:p.read_bytes()):
                value=m.progress(directory,intent,observationOnly=False,requestedRole='native',targetPendingExec=True,controllerIdentity={'pid':222,'uid':1000,'startTicks':'1','cmdSha256':'a'*64})
            self.assertIsNone(value['identity']);self.assertTrue(value['targetPendingExec']);self.assertFalse(value['receiptCreated']);self.assertFalse(value['spawnRepeated']);self.assertEqual(value['originalDeadlineAt'],r['deadlineAt'])
            self.assertTrue(value['targetLaunchPending']);self.assertIsNone(value['launchReceiptSha256']);self.assertEqual(value['beginIntentSha256'],m.digest((directory/'intent.json').read_bytes()))

    def test_programme_facts_require_actual_bound_telemetry_and_never_invent_audio(self):
        r,*tail=self.fixture('programme');now=tail[-1]
        observation={'at':now,'source':'2d','width':1280,'height':720,'sample':{'connected':True,'frames':50,'lastFrameAt':now},'sourceState':{'stopped':False,'connectionState':'connected','captureDiagnostic':{'guard':{'ready':True},'tracks':[{'kind':k,'readyState':'live'} for k in ['audio','video']]}}}
        telemetry={'gameId':m.GAME,'generation':93,'expiresAt':r['binding']['expiresAt'],'apiWrites':0,'providerRequests':0,'controlAvailable':False,'native':{'gameId':m.GAME,'generation':93,'at':now},'output':{'gameId':m.GAME,'generation':93,'at':now,'actualOutputStage':True}}
        cfg={'secret':'a'*64,'generation':93,'expiresAt':r['binding']['expiresAt']};identity={'role':'programme','pid':999,'startTicks':'5','cmdSha256':'b'*64}
        common=mock.Mock();response=mock.MagicMock();response.__enter__.return_value=response;response.status=200;response.headers={'Content-Length':'1000'}
        opener=mock.Mock();opener.open.return_value=response
        def private(file):
            if file.name=='latest-observation.json':value=observation
            elif file.name=='new-telemetry-created.json':value={'pid':1001}
            elif file.name=='sealed-compositor-journal.json':value={'sha256':'c'*64}
            else:value=cfg
            return json.dumps(value).encode()
        with tempfile.TemporaryDirectory() as root:
            directory=pathlib.Path(root);(directory/'new-telemetry-created.json').touch()
            r['createdAt']=now-1000
            for delta,accepted in [({},True),({'output':None},False),({'native':{**telemetry['native'],'at':now-1501}},False),({'generation':94},False)]:
                response.read.return_value=json.dumps({**telemetry,**delta}).encode()
                with mock.patch.object(m,'private_bytes',side_effect=private),mock.patch.object(m,'milliseconds',return_value=now),mock.patch.object(m,'actual_identity',return_value={'role':'telemetry','pid':1001,'argv':['node','telemetry','config']}),mock.patch.object(m.urllib.request,'build_opener',return_value=opener),mock.patch.object(m,'save'),mock.patch.object(m,'artifact',return_value={'file':'actual','sha256':'a'*64}):
                    result=m.programme_ready(directory,common,r,identity,['node','telemetry','config'],{})
                    self.assertEqual(result is not None,accepted)
                    if accepted:
                        self.assertEqual(result['generation'],93);self.assertTrue(result['telemetryReattached']);self.assertNotIn('testAudioRequested',result);self.assertNotIn('positiveAudioSamples',result)

    def test_stopped_native_archive_preserves_exact_old_log_and_receipts_without_overwrite(self):
        _,_,_,_,row,_=self.fixture('native');row['pid']=2147483647
        with tempfile.TemporaryDirectory() as root:
            runtime=pathlib.Path(root)/'runtime';ipc=pathlib.Path(root)/'ipc';target=pathlib.Path(root)/'recovery'
            (runtime/'capture').mkdir(parents=True);ipc.mkdir();target.mkdir()
            sources=[runtime/'native-vulkan.log',ipc/'platform-v5.json',ipc/'response-v5.json',runtime/'capture/frame.json']
            for i,path in enumerate(sources):path.write_bytes(('real-old-'+str(i)).encode())
            before={str(p):p.read_bytes() for p in sources}
            with mock.patch.object(m,'RUNTIME',runtime),mock.patch.object(m,'IPC',ipc),mock.patch.object(m,'private_bytes',side_effect=lambda p,maximum=1048576:p.read_bytes()):
                result=m.archive_stopped_native(target,row,'a'*64)
                self.assertEqual(len(result['files']),4);self.assertFalse(result['sourceRemoved'])
                for item in result['files']:
                    self.assertEqual(pathlib.Path(item['file']).read_bytes(),before[item['source']]);self.assertEqual(m.digest(before[item['source']]),item['sha256'])
                self.assertEqual({str(p):p.read_bytes() for p in sources},before)
                with self.assertRaises(FileExistsError):m.archive_stopped_native(target,row,'a'*64)

    def test_cli_is_staged_single_use_and_poll_has_no_spawn_path(self):
        source=(ROOT/'scripts/vlampie-v51/video-r3-recover-role.py').read_text()
        poll=source[source.index('    else:\n        require(UUID.fullmatch(args.poll'):]
        self.assertNotIn('Popen',poll);self.assertNotIn('pidfd_send_signal',poll)
        self.assertIn("require(not directory.exists(), 'A recovery request is single use",source)
        self.assertIn("--request-part', nargs='+'",source)
        self.assertNotIn('SIGKILL',source)


if __name__=='__main__':unittest.main()
