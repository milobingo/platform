#!/usr/bin/env bash
set -euo pipefail
# Deliberately separate from the immutable 773d diagnostic launcher.
if (( $# < 3 || $# > 7 )); then exit 2; fi
v5_bundle="$1"
v5_runtime="$2"
v5_loader="$3"
shift 3
v5_broadcast=false
v5_reuse=false
v5_prepared=false
v5_file_cache=false
for v5_option in "$@"; do
 case "$v5_option" in
  --private-broadcast) [[ "$v5_broadcast" == false ]]; v5_broadcast=true ;;
  --reuse-runtime) [[ "$v5_reuse" == false ]]; v5_reuse=true ;;
  --prepared-runtime) [[ "$v5_prepared" == false ]]; v5_prepared=true ;;
  --private-file-cache) [[ "$v5_file_cache" == false ]]; v5_file_cache=true ;;
  *) exit 2 ;;
 esac
done
[[ "$v5_runtime" =~ ^/tmp/vlampie-[a-zA-Z0-9._-]+$ ]]
[[ "$v5_reuse" == false || "$v5_prepared" == false ]]
if [[ "$v5_reuse" == true || "$v5_prepared" == true ]]; then
 [[ "$v5_broadcast" == true && -d "$v5_runtime" && ! -L "$v5_runtime" ]]
else
 [[ ! -e "$v5_runtime" && ! -L "$v5_runtime" ]]
fi
[[ "$(id -u)" = 1000 ]]
v5_helper_dir="$(dirname -- "$0")"
if [[ -f "$v5_helper_dir/tests/private_native_targets.py" ]]; then v5_helper_dir="$v5_helper_dir/tests"; fi
if [[ "$v5_broadcast" == true ]]; then
 python3 - "$v5_runtime" "$v5_helper_dir" <<'PY'
import sys
sys.path.insert(0,sys.argv[2])
from private_native_targets import native_target
native_target(sys.argv[1])
PY
fi
python3 - "$v5_bundle" "$v5_loader" "$(dirname -- "$0")/runtime-deps/dependency-manifest.json" <<'PY'
import json,sys,pathlib,hashlib,re
bundle=pathlib.Path(sys.argv[1]).resolve(strict=True)
receipt=json.loads((bundle/'Platform-V5-Build-Receipt.json').read_text())
binary=bundle/'Binaries/Linux/libUnrealEditor-DuindorpLive.so'
if receipt.get('compiled') is not True or binary.is_symlink() or hashlib.sha256(binary.read_bytes()).hexdigest()!=receipt['binary']['sha256']:
 raise SystemExit('Native build identity differs; rebuild and verify before rehearsal')
for item in receipt['source']:
 path=bundle/item['path']
 if path.is_symlink() or not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=item['sha256']:
  raise SystemExit('Native source differs from the built receipt')
engine=pathlib.Path('/workspace/Vlampie/apps/UE_5.9.0-preview-2')
v=json.loads((engine/'Engine/Build/Build.version').read_text())
if (v['MajorVersion'],v['MinorVersion'],v['PatchVersion'],v['Changelist'],v['BranchName'])!=(5,9,0,60738873,'++UE5+Release-5.9'):
 raise SystemExit('Wrong verified V22 engine')
loader=pathlib.Path(sys.argv[2]).resolve(strict=True)
if not re.fullmatch(r'/tmp/vlampie-[A-Za-z0-9._-]+/deps/usr/lib/x86_64-linux-gnu',str(loader)):
 raise SystemExit('Private GLVND prefix required')
expected=json.loads(pathlib.Path(sys.argv[3]).read_text())['libraries']
if {p.name for p in loader.iterdir()}!=set(expected):raise SystemExit('Private loader entry mismatch')
for name,item in expected.items():
 p=loader/name
 if 'symlink' in item:
  if not p.is_symlink() or p.readlink().as_posix()!=item['symlink']:raise SystemExit('Loader link mismatch')
 elif p.is_symlink() or hashlib.sha256(p.read_bytes()).hexdigest()!=item['sha256']:raise SystemExit('Loader hash mismatch')
PY
umask 077
if [[ "$v5_reuse" == true || "$v5_prepared" == true ]]; then
 python3 - "$v5_runtime" "$v5_helper_dir" "$v5_prepared" <<'PY'
import json,os,pathlib,re,sys,time
sys.path.insert(0,sys.argv[2])
from private_native_targets import native_target,BUILD
runtime=pathlib.Path(sys.argv[1])
target=native_target(runtime)
for path in [runtime,*[runtime/name for name in ['ipc','capture','xdg']+(['private'] if sys.argv[3]=='true' else [])]]:
 info=path.lstat()
 if path.is_symlink() or not path.is_dir() or info.st_uid!=1000 or info.st_mode&0o777!=0o700 or path.resolve()!=path:
  raise SystemExit('Existing private runtime ownership differs')
path=runtime/('private/session-metadata.json' if sys.argv[3]=='true' else 'ipc/binding-v5.json');info=path.lstat()
if path.is_symlink() or not path.is_file() or info.st_uid!=1000 or info.st_mode&0o777!=0o600 or info.st_nlink!=1:
 raise SystemExit('Existing rehearsal binding is not private')
b=json.loads(path.read_text());prepared=sys.argv[3]=='true'
if b.get('version')!=1 or (not prepared and b.get('profile')!='duindorp-v22') or b.get('gameId')!=target['gameId'] or b.get('origin' if prepared else 'environment')!=target['origin'] or not re.fullmatch(r'[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}',b.get('engineId','')) or type(b.get('generation')) is not int or b['generation']<1:
 raise SystemExit('Only the same real private staging fixture can be restored')
if prepared:
 if b.get('nativeBuildSha256')!=BUILD:
  raise SystemExit('Prepared native module differs')
 if type(b.get('expiresAt')) is not int or b['expiresAt']<int(time.time()*1000)+10000 or any((runtime/'ipc').iterdir()) or any((runtime/'capture').iterdir()):
  raise SystemExit('Prepared runtime must be empty and have fresh limited grants')
expected=('-VlampiePlatformDirectory='+str(runtime/'ipc')).encode()
for process in pathlib.Path('/proc').iterdir():
 if not process.name.isdigit():continue
 try:
  if process.stat().st_uid==1000 and expected in (process/'cmdline').read_bytes().split(b'\0'):
   raise SystemExit('The existing native process is still running; stop only that verified rehearsal process first')
 except (FileNotFoundError,PermissionError,ProcessLookupError):pass
PY
else
 mkdir "$v5_runtime"
 mkdir "$v5_runtime/ipc" "$v5_runtime/capture" "$v5_runtime/xdg"
fi
v5_extra=()
if [[ "$v5_broadcast" == true ]]; then v5_extra+=(-VlampiePrivateBroadcastV5); fi
v5_ddc=(-DDC=NoStores -DDC-ForceMemoryCache)
if [[ "$v5_file_cache" == true ]]; then
 python3 - "$v5_runtime/ddc" <<'PY'
import pathlib,sys
p=pathlib.Path(sys.argv[1]);p.mkdir(mode=0o700,exist_ok=True);s=p.lstat()
if p.is_symlink() or not p.is_dir() or p.resolve()!=p or s.st_uid!=1000 or s.st_mode&0o777!=0o700:
 raise SystemExit('The process-local file cache must be private')
PY
 v5_ddc=("-DDC=(EnginePak=InstalledEnginePak,VlampieLocal=(Type=FileSystem,Path=$v5_runtime/ddc,DeleteUnused=false,PromptIfMissing=false,DeprecationWarning=false))" -DDC-NoDefaultGraph -DDC-ForceMemoryCache)
fi
python3 - "$v5_runtime" "$v5_file_cache" "$v5_reuse" "${v5_ddc[@]}" <<'PY'
import json,os,pathlib,sys,time
p=pathlib.Path(sys.argv[1])/('native-start-'+str(time.time_ns())+'.json')
record={'version':1,'startedAt':int(time.time()*1000),'reuseRuntime':sys.argv[3]=='true','privateFileCache':sys.argv[2]=='true','cacheArguments':sys.argv[4:],'localAudio':False,'originalProjectModified':False}
with p.open('x') as f:json.dump(record,f,separators=(',',':'))
os.chmod(p,0o600)
PY
exec env -i HOME=/home/ubuntu PATH=/usr/bin:/bin XDG_RUNTIME_DIR="$v5_runtime/xdg" LD_LIBRARY_PATH="$v5_loader:/usr/lib/x86_64-linux-gnu" \
 /workspace/Vlampie/apps/UE_5.9.0-preview-2/Engine/Binaries/Linux/UnrealEditor \
 "$v5_bundle/DuindorpLive.uproject" -game -VlampiePlatformV5 "${v5_extra[@]}" \
 "-VlampiePlatformDirectory=$v5_runtime/ipc" "-VlampiePlatformCaptureDirectory=$v5_runtime/capture" \
 -RenderOffScreen -ForceRes -Windowed \
 '-ini:Engine:[SystemSettings]:r.DefaultBackBufferPixelFormat=0' \
 '-ini:Engine:[/Script/Engine.RendererSettings]:r.DefaultBackBufferPixelFormat=0' \
 -vulkan -UseGlobalVulkanLoader "${v5_ddc[@]}" \
 -nosound -NoSplash -Unattended -NoMessaging -NoZenAutoLaunch -notraceserver -traceautostart=0 \
 -ResX=1280 -ResY=720 '-ExecCmds=t.MaxFPS 30' -stdout -FullStdOutLogOutput \
 "-abslog=$v5_runtime/native-vulkan.log"
