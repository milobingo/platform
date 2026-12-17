import contextlib
import hashlib
import importlib.util
import io
import json
import pathlib
import tempfile
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('vsm_measure', ROOT/'scripts/vlampie-v51/video-offline-vsm-measure.py')
M = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(M)


class Clock:
    def __init__(self):
        self.value = 0

    def monotonic(self):
        return self.value

    def time(self):
        return 1000+self.value

    def sleep(self, seconds):
        self.value += seconds


class Measure(unittest.TestCase):
    def test_exact_existing_sampler_function_is_used_and_changed_source_refused(self):
        actual, ns, sha = M.load_sampler()
        self.assertEqual(sha, '8e6376f23bd1bb37291d3a96708018380a7958257367f2497219af927448949d')
        self.assertTrue(callable(ns['observe']))
        self.assertIs(ns['cadence'], actual.cadence)
        with tempfile.TemporaryDirectory() as name:
            path = pathlib.Path(name)/'changed.py'
            path.write_bytes((ROOT/'scripts/vlampie-v51/video-native-diagnostic.py').read_bytes()+b'\n')
            with self.assertRaises(ValueError):
                M.load_sampler(path)

    def test_genuine_sampler_consumes_completed_fixture_metadata_without_renderer(self):
        actual, ns, _ = M.load_sampler()
        clock = Clock()
        with tempfile.TemporaryDirectory() as name:
            root = pathlib.Path(name)
            binding = {'gameId':'fixture','engineId':'fixture-engine','generation':1,'environment':'offline-vsm-only'}
            for folder in ['ipc','capture','preview-capture']:
                (root/folder).mkdir()
            actual.atomic(root/'ipc/response-v5.json', {'fixture':True})
            rows = io.StringIO()
            count = 0
            def packet():
                nonlocal count
                count += 1
                for role, folder, width, height in [('programme','capture',1280,720),('preview','preview-capture',640,360)]:
                    # Pure metadata fixture. No raw image, GPU or actual FPS claim.
                    actual.atomic(root/folder/'frame.json', {**binding,'role':role,'audio':False,
                        'nativeBuildSha256':'1'*64,'width':width,'height':height,'sequence':count,
                        'slot':count%3,'captureId':role+'-fixture','droppedFrames':0,
                        'capturedAt':int(clock.time()*1000),'writtenAt':int(clock.time()*1000),
                        'expiresAt':int(clock.time()*1000)+10000,'file':'absent-fixture.bgra'})
            # StringIO has no fsync descriptor; use an actual small private file.
            with (root/'rows.jsonl').open('x') as rows:
                ns.update(root=root,build='1'*64,binding=binding,proc=mock.Mock(poll=lambda:None),
                          time=clock,stop=False,expiry=10,next_packet=0,rows=rows,stages=[],packet=packet)
                result = ns['observe'](.04,'pure-fixture')
                self.assertGreater(len(result['programme']), 2)
                self.assertTrue(ns['stages'][0]['source']['programme']['measured'])
                self.assertTrue((root/'stage-pure-fixture.json').exists())

    def test_group_order_runs_all_real_scenarios_and_final_restore(self):
        measurement = object.__new__(M.Measurement)
        measurement.ns = {'stop':False}
        transitions, scenarios = [], []
        measurement.switch = lambda group:transitions.append(group)
        measurement.camera = lambda camera,label,seconds=6:scenarios.append((camera,label,seconds))
        measurement.grand = lambda move,duration:scenarios.append((move,duration))
        measurement.case = lambda template:scenarios.append(('case',template))
        measurement.run_groups({'fictitious':True})
        self.assertEqual(transitions,['baseline','rect-lights','baseline','static-studio','baseline','baseline'])
        self.assertEqual(sum(x[0]=='case' for x in scenarios),5)
        self.assertEqual(sum(x[0]=='grand-intro' and x[1]==45000 for x in scenarios),5)
        self.assertEqual(sum(x[1]=='board75-detail' for x in scenarios if len(x)==3),5)

    def test_scenario_error_preserves_first_failure_and_still_requests_restore(self):
        measurement = object.__new__(M.Measurement)
        measurement.ns = {'stop':True}
        measurement.root = pathlib.Path('/unused-pure-fixture')
        transitions, saved = [], []
        def switch(group):
            transitions.append(group)
            if len(transitions)==2:
                raise ValueError('restore-observation-failed')
        measurement.switch = switch
        measurement.camera = mock.Mock(side_effect=RuntimeError('first-scenario-failed'))
        measurement.atomic = lambda path,value:saved.append((path.name,value))
        with self.assertRaisesRegex(RuntimeError,'first-scenario-failed'):
            measurement.run_groups({})
        self.assertEqual(transitions,['baseline','baseline'])
        self.assertEqual(saved[0][1]['reason'],'first-scenario-failed')
        self.assertFalse(saved[1][1]['actualRestorationConfirmed'])
        self.assertTrue(measurement.ns['stop'])

    def test_packet_is_local_silent_no_reveal_and_same_control_is_not_overwritten_early(self):
        original, ns, sha = M.load_sampler()
        clock = Clock()
        with tempfile.TemporaryDirectory() as name:
            root = pathlib.Path(name);(root/'ipc').mkdir()
            binding = {'environment':'offline-vsm-only','offlineDiagnostic':'v51-shadow-isolation','noPlatformAuthority':True}
            m = M.Measurement(root,binding,'1'*64,None,(original,ns,sha),clock)
            try:
                m.packet(recovery=True)
                p = json.loads((root/'ipc/platform-v5.json').read_text())
                c = (root/'ipc/vsm-shadow-control-v51.json').read_bytes()
                self.assertFalse(p['replayAudio'])
                self.assertNotIn('reveal',p)
                self.assertFalse(p['snapshot']['audio']['speaking'])
                self.assertEqual(p['programmeSource'],'2d')
                clock.value = .25;m.packet()
                self.assertEqual((root/'ipc/vsm-shadow-control-v51.json').read_bytes(),c)
                clock.value = 1;m.packet()
                self.assertEqual(json.loads((root/'ipc/vsm-shadow-control-v51.json').read_text())['sequence'],2)
            finally:
                m.rows.close()

    def test_release_requires_all_four_hash_bound_actual_artifacts_and_exact_r4(self):
        with tempfile.TemporaryDirectory() as name:
            root = pathlib.Path(name);receipts=[]
            for role in ['show','receiver-finalization','normal-api-cleanup','pod-process-cleanup']:
                p=root/role;p.write_text(role)
                receipts.append({'role':role,'file':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
            value={'version':1,'profile':'vlampie-v51-r4-offline-vsm-release',
                'gameId':'6927c706-5b2c-4170-8499-9d9a90af449e','generation':15,'scopeExtended':False,
                'showInactive':True,'recordingClosed':True,'normalRevocationsComplete':True,
                'ownRuntimeProcessesExited':True,'receipts':receipts}
            M.validate_release(value)
            for change in [{'generation':12},{'recordingClosed':False},{'scopeExtended':True},{'receipts':receipts[:-1]}]:
                with self.subTest(change=change),self.assertRaises(ValueError):
                    M.validate_release({**value,**change})
            (root/'show').write_text('changed')
            with self.assertRaises(ValueError):
                M.validate_release(value)

    def test_default_cli_never_spawns_or_compiles(self):
        with mock.patch('sys.argv',['driver','--queue-factor','2u']),mock.patch.object(M.subprocess,'Popen',side_effect=AssertionError('must not spawn')):
            output=io.StringIO()
            with contextlib.redirect_stdout(output):M.main()
            value=json.loads(output.getvalue())
            self.assertTrue(value['executionDriverReady'])
            self.assertFalse(value['startsRenderer'])

    def test_candidate_all_sources_are_exact_except_two_explicit_generated_inputs(self):
        original=[{'path':'Source/DuindorpLive/file'+str(i)+'.cpp','sha256':'a'*64} for i in range(28)]
        original.append({'path':'Source/DuindorpLive/VlampiePlatformPreviewV51.inl','sha256':'b'*64})
        generated={'sourceFiles':[{'path':'VlampiePlatformPreviewV51.inl','sha256':'c'*64},
                                  {'path':'VlampieOfflineShadowIsolationV51.inl','sha256':'d'*64}]}
        sources=[*original[:-1],{'path':original[-1]['path'],'sha256':'c'*64},
                 {'path':'Source/DuindorpLive/VlampieOfflineShadowIsolationV51.inl','sha256':'d'*64}]
        M.validate_candidate_sources(sources,original,generated)
        for bad in [sources[:-1],sources[:-1]+[sources[0]],
                    [{**sources[0],'sha256':'e'*64}]+sources[1:],
                    sources[:-1]+[{'path':'Source/foreign.cpp','sha256':'d'*64}]]:
            with self.assertRaises(ValueError):
                M.validate_candidate_sources(bad,original,generated)


if __name__ == '__main__':
    unittest.main()
