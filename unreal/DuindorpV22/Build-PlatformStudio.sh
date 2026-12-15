#!/usr/bin/env bash
set -euo pipefail
if [[ $# != 2 ]]; then printf '%s\n' 'Gebruik: bash Build-PlatformStudio.sh /pad/UE_5.9.0-preview-2 /pad/nieuw-volledig-V22-project'; exit 2; fi
vlampie_engine="$1"
vlampie_project="$2"
python3 - "$vlampie_engine" "$vlampie_project" <<'PY'
import sys,json,pathlib
engine=pathlib.Path(sys.argv[1]);project=pathlib.Path(sys.argv[2]);v=json.loads((engine/'Engine/Build/Build.version').read_text())
if (v['MajorVersion'],v['MinorVersion'],v['PatchVersion'],v['Changelist'],v['BranchName'])!=(5,9,0,60738873,'++UE5+Release-5.9'):raise SystemExit('Verkeerde Unreal-build; vereist 5.9 Preview 2 CL60738873.')
for name in ['DuindorpLive.uproject','Source/DuindorpLive/VlampiePlatformV5.inl','Content/V22/strand.dlv']:
 if not (project/name).is_file():raise SystemExit('Volledig V22-project ontbreekt: '+name)
PY
"$vlampie_engine/Engine/Build/BatchFiles/Linux/Build.sh" DuindorpLiveEditor Linux Development "$vlampie_project/DuindorpLive.uproject" -NoHotReloadFromIDE -NoEngineChanges -NoUBA -NoPCH -MaxParallelActions=4
