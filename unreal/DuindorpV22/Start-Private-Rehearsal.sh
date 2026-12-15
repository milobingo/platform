#!/usr/bin/env bash
set -euo pipefail
# Deliberately separate from the immutable 773d diagnostic launcher.
if [[ $# != 3 && $# != 4 ]]; then exit 2; fi
if [[ ${4:-} != '' && ${4:-} != --private-broadcast ]]; then exit 2; fi
v5_bundle="$1"
v5_runtime="$2"
v5_loader="$3"
[[ "$v5_runtime" =~ ^/tmp/vlampie-[a-zA-Z0-9._-]+$ ]]
[[ ! -e "$v5_runtime" && ! -L "$v5_runtime" ]]
[[ "$(id -u)" = 1000 ]]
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
mkdir "$v5_runtime"
mkdir "$v5_runtime/ipc" "$v5_runtime/capture" "$v5_runtime/xdg"
v5_extra=()
if [[ ${4:-} == --private-broadcast ]]; then v5_extra+=(-VlampiePrivateBroadcastV5); fi
exec env -i HOME=/home/ubuntu PATH=/usr/bin:/bin XDG_RUNTIME_DIR="$v5_runtime/xdg" LD_LIBRARY_PATH="$v5_loader:/usr/lib/x86_64-linux-gnu" \
 /workspace/Vlampie/apps/UE_5.9.0-preview-2/Engine/Binaries/Linux/UnrealEditor \
 "$v5_bundle/DuindorpLive.uproject" -game -VlampiePlatformV5 "${v5_extra[@]}" \
 "-VlampiePlatformDirectory=$v5_runtime/ipc" "-VlampiePlatformCaptureDirectory=$v5_runtime/capture" \
 -RenderOffScreen -ForceRes -Windowed \
 '-ini:Engine:[SystemSettings]:r.DefaultBackBufferPixelFormat=0' \
 '-ini:Engine:[/Script/Engine.RendererSettings]:r.DefaultBackBufferPixelFormat=0' \
 -vulkan -UseGlobalVulkanLoader -DDC=NoStores -DDC-ForceMemoryCache \
 -nosound -NoSplash -Unattended -NoMessaging -NoZenAutoLaunch -notraceserver -traceautostart=0 \
 -ResX=1280 -ResY=720 '-ExecCmds=t.MaxFPS 30' -stdout -FullStdOutLogOutput \
 "-abslog=$v5_runtime/native-vulkan.log"
