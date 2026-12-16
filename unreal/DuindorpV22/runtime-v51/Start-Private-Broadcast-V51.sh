#!/usr/bin/env bash
set -euo pipefail
[[ $# == 2 || $# == 3 ]]
v51_project="$1"
v51_runtime="$2"
v51_preview=false
if [[ $# == 3 ]]; then [[ "$3" == --preview ]]; v51_preview=true; fi
[[ "$(id -u)" == 1000 ]]
v51_helpers="$(dirname -- "$0")"
python3 - "$v51_project" "$v51_runtime" "$v51_helpers" "$v51_preview" <<'PY'
import hashlib,json,os,pathlib,re,shutil,sys,time
sys.path.insert(0,sys.argv[3])
from private_native_targets_v51 import native_target_v51,BUILD
project=pathlib.Path(sys.argv[1]);root=pathlib.Path(sys.argv[2]);target=native_target_v51(root)
if str(project)!='/tmp/vlampie-v51-native-20261216/project' or project.resolve()!=project:raise ValueError('Use the separate verified V5.1 native copy')
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
receipt=json.loads((project/'Platform-V5-Build-Receipt.json').read_text())
if receipt.get('compiled') is not True or receipt['binary']['sha256']!=BUILD or sha(project/'Binaries/Linux/libUnrealEditor-DuindorpLive.so')!=BUILD:raise ValueError('Actual native module differs from the V5.1 allowlist')
for item in receipt['source']:
 p=project/item['path']
 if p.is_symlink() or sha(p)!=item['sha256']:raise ValueError('Source differs from the actual build receipt')
engine=pathlib.Path('/workspace/Vlampie/apps/UE_5.9.0-preview-2');v=json.loads((engine/'Engine/Build/Build.version').read_text())
if (v['MajorVersion'],v['MinorVersion'],v['PatchVersion'],v['Changelist'])!=(5,9,0,60738873):raise ValueError('Unverified Unreal engine')
for p in [root,*[root/n for n in ['private','ipc','capture','xdg']]]:
 st=p.lstat()
 if p.is_symlink() or not p.is_dir() or p.resolve()!=p or st.st_uid!=1000 or st.st_mode&0o777!=0o700:raise ValueError('Private owned V5.1 runtime directories required')
p=root/'private/session-metadata.json';st=p.lstat()
if p.is_symlink() or not p.is_file() or st.st_uid!=1000 or st.st_mode&0o777!=0o600 or st.st_nlink!=1:raise ValueError('Private actual session metadata required')
m=json.loads(p.read_text());now=int(time.time()*1000)
if m.get('version')!=1 or m.get('gameId')!=target['gameId'] or m.get('origin')!=target['origin'] or m.get('ownerId')!=target['ownerId'] or m.get('fixtureMarker',m.get('marker'))!=target['marker'] or m.get('nativeBuildSha256')!=BUILD or not re.fullmatch(r'[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}',m.get('engineId','')) or type(m.get('generation')) is not int or m['generation']<1 or type(m.get('expiresAt')) is not int or not now+30000<m['expiresAt']<=now+7200000:raise ValueError('Only the actual limited new V5.1 engine/show binding is accepted')
binding=root/'ipc/binding-v5.json'
if binding.exists():
 b=json.loads(binding.read_text())
 if any(b.get(k)!=m[k] for k in ['gameId','engineId','generation']) or b.get('environment')!=target['origin']:raise ValueError('Existing IPC belongs to another actual session')
manifest=pathlib.Path('/tmp/vlampie-v5-vsm-ab-tools-20261215/runtime-deps/dependency-manifest.json')
if sha(manifest)!='4f7acbc0ac0c979648028066be834301bae20b29e7470cd93246528d4475312a':raise ValueError('Verified GLVND dependency manifest differs')
loader=pathlib.Path('/tmp/vlampie-v5-vulkan-loader-20261215/deps/usr/lib/x86_64-linux-gnu');libraries=json.loads(manifest.read_text())['libraries']
if {p.name for p in loader.iterdir()}!=set(libraries):raise ValueError('Private GLVND entries differ')
for name,item in libraries.items():
 p=loader/name
 if 'symlink' in item:
  if not p.is_symlink() or p.readlink().as_posix()!=item['symlink']:raise ValueError('Private GLVND symlink differs')
 elif p.is_symlink() or sha(p)!=item['sha256']:raise ValueError('Private GLVND library differs')
for process in pathlib.Path('/proc').iterdir():
 if not process.name.isdigit():continue
 try:
  if process.stat().st_uid==1000 and b'-VlampiePlatformV5' in (process/'cmdline').read_bytes().split(b'\0'):raise ValueError('Another own native renderer is active')
 except (FileNotFoundError,PermissionError,ProcessLookupError):pass
cache=root/'ddc'
if not cache.exists():shutil.copytree('/tmp/vlampie-v5-vsm-ab-tools-20261215/ddc-seed',cache)
if cache.is_symlink() or cache.resolve()!=cache or cache.stat().st_uid!=1000 or cache.stat().st_mode&0o777!=0o700:raise ValueError('Private process-local cache required')
if sys.argv[4]=='true':
 p=root/'preview-capture';p.mkdir(mode=0o700,exist_ok=True)
 if p.is_symlink() or p.resolve()!=p or p.stat().st_uid!=1000 or p.stat().st_mode&0o777!=0o700:raise ValueError('Private preview ring required')
proof={'version':1,'at':now,'gameId':target['gameId'],'engineId':m['engineId'],'generation':m['generation'],'expiresAt':m['expiresAt'],'nativeBuildSha256':BUILD,'preview':sys.argv[4]=='true','programmeAudioOwner':'existing-output','localAudio':False,'originalProjectModified':False}
f=root/('native-v51-start-'+str(time.time_ns())+'.json')
with f.open('x') as out:json.dump(proof,out,separators=(',',':'))
f.chmod(0o600)
PY
umask 077
v51_extra=()
if [[ "$v51_preview" == true ]]; then v51_extra+=("-VlampiePlatformPreviewCaptureDirectory=$v51_runtime/preview-capture"); fi
exec env -i HOME=/home/ubuntu PATH=/usr/bin:/bin XDG_RUNTIME_DIR="$v51_runtime/xdg" LD_LIBRARY_PATH=/tmp/vlampie-v5-vulkan-loader-20261215/deps/usr/lib/x86_64-linux-gnu:/usr/lib/x86_64-linux-gnu \
 /workspace/Vlampie/apps/UE_5.9.0-preview-2/Engine/Binaries/Linux/UnrealEditor \
 "$v51_project/DuindorpLive.uproject" -game -VlampiePlatformV5 -VlampiePrivateBroadcastV5 -VlampieV51Diagnostics "${v51_extra[@]}" \
 "-VlampiePlatformDirectory=$v51_runtime/ipc" "-VlampiePlatformCaptureDirectory=$v51_runtime/capture" \
 -RenderOffScreen -ForceRes -Windowed '-ini:Engine:[SystemSettings]:r.DefaultBackBufferPixelFormat=0' '-ini:Engine:[/Script/Engine.RendererSettings]:r.DefaultBackBufferPixelFormat=0' \
 -vulkan -UseGlobalVulkanLoader "-DDC=(EnginePak=InstalledEnginePak,VlampieLocal=(Type=FileSystem,Path=$v51_runtime/ddc,DeleteUnused=false,PromptIfMissing=false,DeprecationWarning=false))" -DDC-NoDefaultGraph -DDC-ForceMemoryCache \
 -nosound -NoSplash -Unattended -NoMessaging -NoZenAutoLaunch -notraceserver -traceautostart=0 \
 -ResX=1280 -ResY=720 '-ExecCmds=t.MaxFPS 30' -stdout -FullStdOutLogOutput "-abslog=$v51_runtime/native-vulkan.log"
