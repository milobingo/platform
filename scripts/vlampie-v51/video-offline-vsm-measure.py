#!/usr/bin/env python3
"""Post-release local VSM isolation driver. Default validates source only.

Actual execution requires a separate compiled candidate, a hash-bound real
R4-release receipt, UID1000, no live own renderer and a fresh fixed runtime.
No network, platform API, provider, audio or official result is used.
"""
import argparse
import ast
import copy
import hashlib
import importlib.util
import io
import json
import os
import pathlib
import signal
import subprocess
import textwrap
import time
import uuid

HERE = pathlib.Path(__file__).resolve().parent
SAMPLER_SHA = '1ed2fd93dbb17426901e04491c8b5bf6f31b80098611b7555d9444656444652c'
PROJECT = pathlib.Path('/tmp/vlampie-v51-vsm-isolation-20261217/project')
B5 = pathlib.Path('/tmp/vlampie-v51-native-20261216/project')
CACHE = pathlib.Path('/tmp/vlampie-v51-video-B5-original-A-queue32-warm-grand-case82-20261216/ddc')
ENGINE = pathlib.Path('/workspace/Vlampie/apps/UE_5.9.0-preview-2')
LOADER = '/tmp/vlampie-v5-vulkan-loader-20261215/deps/usr/lib/x86_64-linux-gnu'
CASE = pathlib.Path('/tmp/vlampie-v5-vsm-ab-baseline1-20261215/ipc/private-result-v5.json')
CASE_SHA = 'ab98957d8983cc0d866dd58d9b8cdf7af0632b1f1eba7f33865cb06a34387875'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def load_sampler(path=HERE / 'video-native-diagnostic.py'):
    """Use the genuine unchanged completed-frame observer, not a mock sampler."""
    require(digest(path) == SAMPLER_SHA, 'The completed-frame sampler changed')
    source = path.read_text()
    tree = ast.parse(source)
    main = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'main')
    observe = next(n for n in main.body if isinstance(n, ast.FunctionDef) and n.name == 'observe')
    segment = textwrap.dedent(ast.get_source_segment(source, observe))
    actual = module('original_v51_diagnostic', path)
    namespace = dict(vars(actual))
    exec(compile(segment, str(path) + ':unchanged-observe', 'exec'), namespace)
    return actual, namespace, hashlib.sha256(segment.encode()).hexdigest()


def validate_release(value):
    require(value.get('version') == 1 and value.get('profile') == 'vlampie-v51-r4-offline-vsm-release' and
            value.get('gameId') == '6927c706-5b2c-4170-8499-9d9a90af449e' and
            value.get('generation') == 15 and value.get('scopeExtended') is False,
            'Exact historical R4 release required')
    require(all(value.get(k) is True for k in ['showInactive', 'recordingClosed',
                'normalRevocationsComplete', 'ownRuntimeProcessesExited']), 'R4 is not fully released')
    receipts = value.get('receipts')
    require(type(receipts) is list and {x.get('role') for x in receipts} ==
            {'show', 'receiver-finalization', 'normal-api-cleanup', 'pod-process-cleanup'} and len(receipts) == 4,
            'Four genuine release artifacts required')
    for row in receipts:
        path = pathlib.Path(row['file'])
        require(path.is_absolute() and path.resolve() == path and path.is_file() and
                not path.is_symlink() and digest(path) == row['sha256'], 'Release artifact bytes differ')
    return value


def validate_candidate_sources(sources, original_sources, prepared):
    original = {x['path']:x['sha256'] for x in original_sources}
    preview = next(p for p in original if p.endswith('/VlampiePlatformPreviewV51.inl'))
    include = str(pathlib.PurePosixPath(preview).parent/'VlampieOfflineShadowIsolationV51.inl')
    generated = {x['path']:x['sha256'] for x in prepared['sourceFiles']}
    expected = {**original,preview:generated['VlampiePlatformPreviewV51.inl'],
                include:generated['VlampieOfflineShadowIsolationV51.inl']}
    require(len(original) == 29 and len(sources) == 30 and
            len({x['path'] for x in sources}) == 30 and
            {x['path']:x['sha256'] for x in sources} == expected,
            'Candidate changed a different original source or omitted/duplicated a source')
    return expected


def verify_candidate(candidate_receipt, prepared, prepared_sha):
    require(candidate_receipt.get('compiled') is True and
            candidate_receipt.get('profile') == 'local-offline-vsm-build' and
            candidate_receipt.get('project') == str(PROJECT), 'Separate actual candidate build required')
    binary = PROJECT / 'Binaries/Linux/libUnrealEditor-DuindorpLive.so'
    build = digest(binary)
    require(build == candidate_receipt['binary']['sha256'] and
            build != '08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6',
            'Candidate is not a separately compiled module')
    require(prepared.get('sourceOnly') is True and prepared.get('compiled') is False and
            prepared.get('nativeRunsPerformed') == 0 and
            candidate_receipt.get('preparedSourceManifestSha256') == prepared_sha,
            'Prepared source provenance differs')
    sources = candidate_receipt.get('sources')
    require(type(sources) is list and len(sources) == 30 and
            any(x['path'].endswith('/VlampieOfflineShadowIsolationV51.inl') for x in sources),
            'All 29 original source paths plus the offline include are required')
    old = json.loads((B5/'Platform-V5-Build-Receipt.json').read_text())
    validate_candidate_sources(sources,old['source'],prepared)
    for row in sources:
        relative = pathlib.PurePosixPath(row['path'])
        require(relative.parts[0] == 'Source' and '..' not in relative.parts and
                not relative.is_absolute() and digest(PROJECT / relative) == row['sha256'],
                'Candidate source bytes differ')
    assets = json.loads((B5/'Platform-V51-Render-Assets.json').read_text())
    require({p.relative_to(PROJECT).as_posix() for p in (PROJECT/'Content').rglob('*') if p.is_file()} ==
            {x['path'] for x in assets['files']}, 'Candidate Content inventory differs')
    for row in assets['files']:
        require(digest(PROJECT/row['path']) == row['sha256'], 'Candidate A-Content differs')
    for receipt_name, list_name in [('Platform-V51-ShadowQueue-Build.json','source'),
                                    ('Platform-V51-ShadowQueue.json','files')]:
        value = json.loads((B5/receipt_name).read_text())
        for row in value[list_name]:
            path = row['path'] if list_name == 'source' else value['directory']+'/'+row['path']
            require(digest(PROJECT/path) == row['sha256'], 'Candidate queue inputs differ')
    require(digest(PROJECT/'Plugins/VlampieV51ShadowQueue/Binaries/Linux/libUnrealEditor-VlampieV51ShadowQueue.so') ==
            '7e5fa0e603e86656dab4034a26cf4371b145c509f274712a6e56c5df28a58a5b', 'Candidate queue plugin differs')
    return build


class Measurement:
    def __init__(self, root, binding, build, proc, sampler, clock=time):
        self.root, self.binding, self.build, self.proc = root, binding, build, proc
        self.clock = clock
        self.original, self.ns, self.observer_sha = sampler
        self.sequence = self.control_sequence = 0
        self.group = 'baseline'
        self.control_at = 0
        self.phase = 'startup'
        self.session = str(uuid.uuid4())
        self.epoch = str(uuid.uuid4())
        self.started = clock.monotonic()
        self.active_move = self.result_cue = None
        self.flags_sha = None
        self.png_bytes = 0
        self.snapshot = {'version': {'game': 1, 'studio': 1}, 'roundIndex': 0, 'round': 1,
                         'goalIndex': 0, 'goal': 1, 'epoch': self.epoch, 'drawn': [],
                         'lastNumber': None, 'commitId': None, 'scene': 'standby', 'hold': None,
                         'camera': 'wide', 'preview': 'host', 'previewMove': None,
                         'cameraMove': None, 'audio': {'speaking': False, 'mouth': 0}, 'result': None}
        self.rows = (root / 'capture-samples.jsonl').open('x')
        self.ns.update(root=root, build=build, binding=binding, proc=proc, stop=False,
                       expiry=self.started + 2100, next_packet=0, rows=self.rows,
                       stages=[], packet=self.packet)

    def atomic(self, path, value):
        self.original.atomic(path, value)

    def packet(self, commands=None, recovery=False):
        now = int(self.clock.time() * 1000)
        self.sequence += 1
        self.snapshot['version']['studio'] = self.sequence
        if self.active_move:
            elapsed = min(self.active_move['durationMs'], round((self.clock.monotonic()-self.active_move['started'])*1000))
            self.snapshot['cameraMove'] = {k: v for k, v in self.active_move.items() if k != 'started'}
            self.snapshot['cameraMove'].update(positionMs=elapsed,
                status='finished' if elapsed == self.active_move['durationMs'] else 'running')
        self.atomic(self.root / 'ipc/platform-v5.json', {**self.binding, 'brandId': 'vlampie',
                    'sessionId': self.session, 'sequence': self.sequence, 'issuedAt': now,
                    'expiresAt': now+10000, 'recovery': recovery, 'replayAudio': False,
                    'programmeSource': '2d', 'snapshot': copy.deepcopy(self.snapshot),
                    'commands': commands or [], **({'resultPresentation': self.result_cue} if self.result_cue else {})})
        if self.clock.monotonic() >= self.control_at:
            self.control_sequence += 1
            self.atomic(self.root / 'ipc/vsm-shadow-control-v51.json', {'version': 1,
                        'profile': 'local-offline-vsm-isolation', 'sequence': self.control_sequence,
                        'group': self.group, 'sessionId': self.session,
                        'nativeBuildSha256': self.build, 'expiresAt': now+4000})
            self.control_at = self.clock.monotonic()+1
        self.ns['next_packet'] = self.clock.monotonic()+.25

    def receipt(self):
        return json.loads((self.root / 'ipc/response-v5.json').read_text())

    def observe(self, seconds, stage):
        name = self.phase + '-' + stage
        log = self.root/'native-vulkan.log'
        before = log.read_bytes() if log.exists() else b''
        result = self.ns['observe'](seconds, name)
        actual = self.ns['stages'][-1]
        require(actual['durationSeconds'] >= seconds-.05 and not self.ns['stop'], 'Truncated measurement')
        require(all(actual['source'][role].get('measured') is True for role in ['programme', 'preview']),
                'No actual completed frames for this stage')
        self.atomic(self.root / ('receipt-' + name + '.json'), self.receipt())
        after = log.read_bytes() if log.exists() else b''
        warning = b'Non-Nanite Marking Job Queue overflow'
        self.atomic(self.root/('warnings-'+name+'.json'), {'fromBytes':len(before),
                    'toBytes':len(after),'overflowCountDelta':after.count(warning)-before.count(warning),
                    'completeUnfilteredLogRetained':True})
        return result

    def capture_pair(self, label):
        # Same completed-metadata/raw consistency check as the genuine sampler.
        from PIL import Image
        for role, folder in [('programme','capture'),('preview','preview-capture')]:
            metadata = self.root/folder/'frame.json'
            before = metadata.read_bytes()
            frame = json.loads(before)
            self.original.validate_frame(frame,self.binding,self.build,role,int(self.clock.time()*1000))
            raw = (self.root/folder/frame['file']).read_bytes()
            require(before == metadata.read_bytes() and len(raw) == frame['width']*frame['height']*4,
                    'Paired image source changed during read')
            name = self.phase+'-'+label+'-'+role
            path = self.root/(name+'.png')
            require(not path.exists(), 'Preserve paired still')
            image = Image.frombytes('RGBA',(frame['width'],frame['height']),raw,'raw',
                                    'BGRA' if frame['pixelFormat']=='BGRA8' else 'RGBA').convert('RGB')
            encoded = io.BytesIO();image.save(encoded,'PNG');raw_png = encoded.getvalue()
            require(self.png_bytes+len(raw_png) <= 256*1024*1024, 'Bounded paired-image budget exhausted')
            with path.open('xb') as stream:
                stream.write(raw_png);stream.flush();os.fsync(stream.fileno())
            self.png_bytes += len(raw_png)
            self.atomic(self.root/(name+'.json'),{'frame':frame,'sha256':digest(path),
                        'nativeReceipt':self.receipt(),'sourcePixelsNotInterpolated':True})

    def switch(self, group):
        self.group, self.control_at = group, 0
        self.snapshot.update(scene='standby', result=None, cameraMove=None, previewMove=None, camera='wide')
        self.result_cue = self.active_move = None
        self.packet()
        self.observe(3, 'group-admission')
        value = json.loads((self.root / 'ipc/vsm-shadow-response-v51.json').read_text())
        now = int(self.clock.time()*1000)
        require(value.get('status') == 'applied' and value.get('group') == group and
                value.get('sessionId') == self.session and value.get('nativeBuildSha256') == self.build and
                0 <= now-value.get('at', 0) <= 1500, 'Native did not apply this exact local group')
        if self.flags_sha is None:
            require(group == 'baseline', 'Start with baseline')
            self.flags_sha = value['originalFlagsSha256']
        require(value['originalFlagsSha256'] == self.flags_sha, 'Original component flags changed')
        if group == 'baseline':
            require(value['currentFlagsSha256'] == self.flags_sha and not value['changedComponents'],
                    'Restored baseline flags differ')
        else:
            require(value['currentFlagsSha256'] != self.flags_sha and value['changedComponents'],
                    'The requested group changed no real component')
        self.atomic(self.root / ('group-' + self.phase + '.json'), value)

    def command(self, kind, payload):
        return {'id': str(uuid.uuid4()), 'type': kind, 'payload': payload, 'recovered': False}

    def camera(self, camera, label, seconds=6):
        self.snapshot['camera'] = camera
        self.packet([self.command('camera.take', {'camera': camera, 'transition': 'cut', 'durationMs': 0})])
        self.observe(seconds, label)
        self.capture_pair(label)

    def grand(self, move, duration):
        move_id = str(uuid.uuid4())
        self.packet([self.command('camera.move.prepare', {'moveId': move_id, 'move': move})])
        self.observe(1, move+'-prepare')
        self.active_move = {'id': move_id, 'move': move, 'durationMs': duration,
                            'started': self.clock.monotonic()}
        self.packet([self.command('camera.move.take', {'moveId': move_id, 'move': move, 'durationMs': duration})])
        marks = {'grand-opening':[5000,15000,28000], 'grand-intro':[5000,22000,43000],
                 'grand-finale':[5000,10000,18000]}[move]
        for position in marks:
            remaining = position/1000-(self.clock.monotonic()-self.active_move['started'])
            require(remaining > .05, 'Missed real Grand image checkpoint; never replay to fill it')
            self.observe(remaining,move+'-to-'+str(position))
            self.capture_pair(move+'-at-'+str(position))
        remaining = duration/1000+1-(self.clock.monotonic()-self.active_move['started'])
        require(remaining > .05, 'Grand observation exceeded its fixed window')
        self.observe(remaining,move+'-end')
        end = self.receipt().get('cameraMove') or {}
        require(end.get('id') == move_id and end.get('status') == 'finished' and
                end.get('positionMs') == duration, 'Grand did not reach its real natural end')
        self.active_move = None
        self.snapshot['cameraMove'] = None

    def case(self, template):
        private, artifact = copy.deepcopy(template['privateResult']), copy.deepcopy(template['artifact'])
        private['id'], private['resultId'], private['epoch'] = str(uuid.uuid4()), str(uuid.uuid4()), self.epoch
        keys = ['mode','version','id','profile','gameId','resultId','roundIndex','goalIndex','epoch','gameCode','winnerId','seed','preparedAt','durationSeconds','entrants']
        canonical = {k: private[k] for k in keys}
        canonical['entrants'] = [{k: e[k] for k in ['id','label','ticket']} for e in private['entrants']]
        artifact['preparationHash'] = hashlib.sha256(json.dumps(canonical, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()
        source = pathlib.Path(artifact['path'])
        require(private['gameCode'] == 'case' and digest(source) == artifact['sha256'] == CASE_SHA,
                'Only the preserved fictitious Case geometry is allowed')
        folder = self.root / 'ipc/results' / private['id']
        folder.mkdir(parents=True, mode=0o700)
        os.chmod(folder.parent, 0o700)
        destination = folder / 'geometry.bin'
        blob = folder.parent/'fixed-fictitious-case-geometry.bin'
        if not blob.exists():
            with source.open('rb') as src, blob.open('xb') as dst:
                while block := src.read(1024*1024):
                    dst.write(block)
                dst.flush();os.fsync(dst.fileno())
        require(digest(blob) == CASE_SHA, 'Owned fixed geometry blob differs')
        os.link(blob,destination)
        require(digest(destination) == CASE_SHA, 'Copied geometry differs')
        artifact['path'] = str(destination)
        now = int(self.clock.time()*1000)
        self.atomic(self.root / 'ipc/private-result-v5.json', {**self.binding, 'brandId': 'vlampie',
                    'sessionId': self.session, 'sequence': self.sequence+1, 'issuedAt': now,
                    'expiresAt': now+10000, 'privateResult': private, 'artifact': artifact})
        self.observe(2, 'case-private-load')
        ready = self.receipt().get('resultState') or {}
        require(ready.get('loaded') and ready.get('presentationId') == private['id'], 'Private Case did not load')
        winner = next(x for x in private['entrants'] if x['id'] == private['winnerId'])
        self.snapshot.update(scene='minigame', camera='game', result={'id': private['resultId'],
            'acknowledged': True, 'presenting': True, 'winner': {'name': winner['label'], 'ticket': winner['ticket']}})
        self.result_cue = {'id': private['id'], 'resultId': private['resultId'], 'mode': 'start'}
        started = self.clock.monotonic()
        self.packet()
        for position in [2000,41000,80000]:
            remaining = position/1000-(self.clock.monotonic()-started)
            require(remaining > .05, 'Missed real Case image checkpoint; never replay to fill it')
            self.observe(remaining,'case-to-'+str(position))
            self.capture_pair('case-at-'+str(position))
        remaining = 83-(self.clock.monotonic()-started)
        require(remaining > .05, 'Case observation exceeded its fixed window')
        self.observe(remaining,'case82-end')
        end = self.receipt().get('resultState') or {}
        require(end.get('presentationId') == private['id'] and end.get('frame') == 2459 and
                end.get('frameCount') == 2460 and end.get('finalFrameApplied') is True,
                'Case did not apply the complete last native frame')

    def run_groups(self, template):
        failure = None
        try:
            for index, group in enumerate(['baseline','rect-lights','baseline','static-studio','baseline']):
                self.phase = str(index)+'-'+group
                self.switch(group)
                self.camera('wide', 'empty-wide', 30)
                self.camera('board', 'board75-detail')
                self.camera('host', 'skin-detail')
                self.camera('prize', 'gold-floor-fog-detail')
                for move, duration in [('grand-opening',30000),('grand-intro',45000),('grand-finale',20000)]:
                    self.grand(move, duration)
                self.case(template)
        except BaseException as error:
            failure = error
            self.atomic(self.root/'scenario-failure.json',{'phase':self.phase,
                        'type':type(error).__name__,'reason':str(error)})
            raise
        finally:
            # A failed scenario must still request actual restoration before exit.
            self.phase = 'final-restore'
            previous_stop = self.ns['stop']
            self.ns['stop'] = False
            try:
                self.switch('baseline')
            except BaseException as error:
                self.atomic(self.root/'restoration-open.json',{'type':type(error).__name__,
                    'reason':str(error),'nativeAutoRestoresOnControlExpiryAndClose':True,
                    'actualRestorationConfirmed':False})
                if failure is None:
                    raise
            finally:
                self.ns['stop'] = previous_stop


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--queue-factor', required=True, choices=['2u','32u'])
    parser.add_argument('--candidate-receipt')
    parser.add_argument('--prepared-manifest')
    parser.add_argument('--prepared-manifest-sha256')
    parser.add_argument('--release-proof')
    parser.add_argument('--release-proof-sha256')
    parser.add_argument('--execute-local-only', action='store_true')
    args = parser.parse_args()
    policy = module('offline_vsm_policy', HERE / 'video-offline-vsm-isolation.py')
    original, ns, observer_sha = load_sampler()
    if not args.execute_local_only:
        print(json.dumps({'sourceOnly': True, 'executionDriverReady': True, 'startsRenderer': False,
                          'samplerSha256': SAMPLER_SHA, 'observeFunctionSha256': observer_sha,
                          'queueFactor': args.queue_factor, 'runtime': policy.RUNTIMES[args.queue_factor]}))
        return
    require(os.getuid() == 1000, 'Run only as studio UID1000')
    release = pathlib.Path(args.release_proof or '')
    require(release.is_file() and digest(release) == args.release_proof_sha256, 'Genuine release proof required')
    validate_release(json.loads(release.read_text()))
    preflight = module('original_vsm_preflight', HERE / 'video-postshow-native-preflight.py')
    config = preflight.validate_config(json.loads((HERE / 'video-postshow-native-config.json').read_text()))
    preflight.verify_inputs(config)
    require(not preflight.active_renderers(), 'Live own renderer blocks this offline run')
    for path in pathlib.Path('/proc').iterdir():
        if path.name.isdigit():
            try:
                command = (path/'cmdline').read_bytes()
                require(path.stat().st_uid != 1000 or not any(token in command for token in [
                    b'/tmp/vlampie-v51-staging-full-show-r4-20261216/',
                    b'/tmp/vlampie-v51-programme-full-r4-20261216/',
                    b'/tmp/vlampie-v51-telemetry-r4-20261216/']), 'An owned R4 role is still active')
            except (FileNotFoundError,PermissionError,ProcessLookupError):
                pass
    receipt = pathlib.Path(args.candidate_receipt or '')
    prepared_path = pathlib.Path(args.prepared_manifest or '')
    require(prepared_path.is_file() and digest(prepared_path) == args.prepared_manifest_sha256,
            'Actual prepared-source manifest required')
    build = verify_candidate(json.loads(receipt.read_text()),json.loads(prepared_path.read_text()),
                             args.prepared_manifest_sha256)
    root = pathlib.Path(policy.RUNTIMES[args.queue_factor])
    require(not root.exists(), 'Preserve every old run; fixed runtime already exists')
    template = json.loads(CASE.read_text())
    require(template['privateResult']['gameCode'] == 'case', 'Fictitious Case fixture required')
    os.umask(0o077)
    root.mkdir(mode=0o700)
    for name in ['ipc','capture','preview-capture','xdg']:
        (root/name).mkdir(mode=0o700)
    import shutil
    shutil.copytree(CACHE, root/'ddc')
    binding = {'version': 1, 'profile': 'duindorp-v22',
               'gameId': template['privateResult']['gameId'], 'engineId': str(uuid.uuid4()),
               'generation': 1, 'environment': 'offline-vsm-only',
               'offlineDiagnostic': 'v51-shadow-isolation', 'noPlatformAuthority': True}
    original.atomic(root/'ipc/binding-v5.json', binding)
    argv = [str(ENGINE/'Engine/Binaries/Linux/UnrealEditor'), str(PROJECT/'DuindorpLive.uproject'),
            '-game','-VlampiePlatformV5','-VlampieV51Diagnostics','-VlampieV51OfflineDiagnostic',
            '-VlampieV51OfflineShadowControl','-VlampiePlatformDirectory='+str(root/'ipc'),
            '-VlampiePlatformCaptureDirectory='+str(root/'capture'),
            '-VlampiePlatformPreviewCaptureDirectory='+str(root/'preview-capture'),
            '-RenderOffScreen','-ForceRes','-Windowed','-vulkan','-UseGlobalVulkanLoader',
            '-ini:Engine:[SystemSettings]:r.DefaultBackBufferPixelFormat=0',
            '-ini:Engine:[/Script/Engine.RendererSettings]:r.DefaultBackBufferPixelFormat=0',
            '-DDC=(EnginePak=InstalledEnginePak,VlampieLocal=(Type=FileSystem,Path='+str(root/'ddc')+',DeleteUnused=false,PromptIfMissing=false,DeprecationWarning=false))',
            '-DDC-NoDefaultGraph','-DDC-ForceMemoryCache','-nosound','-NoSplash','-Unattended',
            '-NoMessaging','-NoZenAutoLaunch','-notraceserver','-traceautostart=0',
            '-ResX=1280','-ResY=720','-ExecCmds=t.MaxFPS 60','-stdout','-FullStdOutLogOutput',
            '-abslog='+str(root/'native-vulkan.log')]
    if args.queue_factor == '32u':
        argv.append('-VlampieV51ShadowQueue')
    env = {'HOME':'/home/ubuntu','PATH':'/usr/bin:/bin','XDG_RUNTIME_DIR':str(root/'xdg'),
           'LD_LIBRARY_PATH':LOADER+':/usr/lib/x86_64-linux-gnu'}
    logs = (root/'native-stdout.log').open('xb')
    proc = subprocess.Popen(argv, env=env, stdout=logs, stderr=subprocess.STDOUT, start_new_session=True)
    original.atomic(root/'intent.json', {'pid':proc.pid,'argv':argv,'nativeBuildSha256':build,
                    'queueFactor':args.queue_factor,'releaseProofSha256':args.release_proof_sha256,
                    'samplerSha256':SAMPLER_SHA,'observeFunctionSha256':observer_sha,'api':False})
    m = Measurement(root, binding, build, proc, (original,ns,observer_sha))
    signal.signal(signal.SIGTERM, lambda *_: m.ns.update(stop=True))
    signal.signal(signal.SIGINT, lambda *_: m.ns.update(stop=True))
    try:
        deadline = time.monotonic()+600
        while time.monotonic() < deadline and not m.ns['stop']:
            require(proc.poll() is None, 'Candidate exited before actual capture')
            m.packet(recovery=True)
            time.sleep(.25)
            try:
                f = json.loads((root/'capture/frame.json').read_text())
                original.validate_frame(f,binding,build,'programme',int(time.time()*1000))
                break
            except (FileNotFoundError,json.JSONDecodeError,ValueError):
                pass
        else:
            raise RuntimeError('No fresh actual capture within600s')
        m.run_groups(template)
        text = (root/'native-vulkan.log').read_text(errors='replace')
        original.atomic(root/'diagnostic-result.json', {'status':'completed','queueFactor':args.queue_factor,
            'stages':m.ns['stages'],'nativeBuildSha256':build,'vsmOverflowWarnings':text.count('Non-Nanite Marking Job Queue overflow'),
            'programmeReceived':False,'audio':False,'officialServerResult':False,'thirtyFpsClaimed':False})
    except BaseException as error:
        original.atomic(root/'diagnostic-failure.json', {'type':type(error).__name__,'reason':str(error),
                        'stages':m.ns['stages'],'flagsRestorationMustBeReadFromActualReceipt':True})
        raise
    finally:
        m.rows.close()
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=45)
            except subprocess.TimeoutExpired:
                original.atomic(root/'shutdown-open.json',{'pid':proc.pid,'reason':'No normal exit; no escalation'})
        logs.close()
        preflight.verify_inputs(config)


if __name__ == '__main__':
    main()
