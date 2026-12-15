#!/usr/bin/env bash
set -euo pipefail
if test "$#" -lt 3 || test "$#" -gt 4; then exit 2; fi
if test "$#" = 4 && test "$4" != --verify-only; then exit 2; fi
script_dir="$(cd -- "$(dirname -- "$0")" && pwd)"
bundle="${1:?persistent verified V22 bundle required}"
runtime_dir="${2:?new private /tmp/vlampie-* runtime directory required}"
deps_lib="${3:?private GLVND prefix usr/lib/x86_64-linux-gnu required}"
test "$(id -u)" = 1000
[[ "$runtime_dir" =~ ^/tmp/vlampie-[a-zA-Z0-9._-]+$ ]]
test ! -e "$runtime_dir"
test ! -L "$runtime_dir"
deps_lib="$(python3 - "$deps_lib" "$script_dir/dependency-manifest.json" <<'PY'
import hashlib,json,pathlib,re,sys
prefix=pathlib.Path(sys.argv[1]).resolve(strict=True)
if re.fullmatch(r"/tmp/vlampie-[A-Za-z0-9._-]+/deps/usr/lib/x86_64-linux-gnu",str(prefix)) is None:
    raise SystemExit("Private loader prefix has an unsafe path")
expected=json.loads(pathlib.Path(sys.argv[2]).read_text())["libraries"]
if {p.name for p in prefix.iterdir()} != set(expected):
    raise SystemExit("Private loader prefix has missing or unexpected entries")
for name,item in expected.items():
    path=prefix/name
    if "symlink" in item:
        if not path.is_symlink() or path.readlink().as_posix()!=item["symlink"]:
            raise SystemExit("Private library symlink mismatch")
    elif path.is_symlink() or not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=item["sha256"]:
        raise SystemExit("Private library hash mismatch")
print(prefix)
PY
)"
python3 "$bundle/Verify-Persistent.py"
test "$(sha256sum "$bundle/Binaries/Linux/libUnrealEditor-DuindorpLive.so" | cut -d ' ' -f1)" = 773d0d7689819ba6d0485aacd1f5da65e254cf1ee692957c4b421515bd21f891
if test "${4:-}" = --verify-only; then exit 0; fi
umask 077
mkdir "$runtime_dir"
mkdir "$runtime_dir/ipc" "$runtime_dir/xdg" "$runtime_dir/screenshots"
exec env -i HOME=/home/ubuntu PATH=/usr/bin:/bin XDG_RUNTIME_DIR="$runtime_dir/xdg" LD_LIBRARY_PATH="$deps_lib:/usr/lib/x86_64-linux-gnu" \
 /workspace/Vlampie/apps/UE_5.9.0-preview-2/Engine/Binaries/Linux/UnrealEditor \
 "$bundle/DuindorpLive.uproject" -game -VlampiePlatformV5 -VlampiePlatformProof \
 "-VlampiePlatformDirectory=$runtime_dir/ipc" -RenderOffScreen -vulkan -UseGlobalVulkanLoader \
 -DDC=NoStores -DDC-ForceMemoryCache -nosound -NoSplash -Unattended -NoMessaging \
 -notraceserver -traceautostart=0 -ResX=1280 -ResY=720 "-ExecCmds=t.MaxFPS 30" \
 -stdout -FullStdOutLogOutput "-abslog=$runtime_dir/native-vulkan.log"
