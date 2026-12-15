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
"$vlampie_engine/Engine/Build/BatchFiles/Linux/Build.sh" DuindorpLiveEditor Linux Development "$vlampie_project/DuindorpLive.uproject" -NoHotReloadFromIDE -NoEngineChanges -NoUBA -NoPCH -MaxParallelActions=4 -WaitMutex
python3 - "$vlampie_engine" "$vlampie_project" <<'PY'
import sys,json,pathlib,hashlib,datetime
engine=pathlib.Path(sys.argv[1]);project=pathlib.Path(sys.argv[2]);binary=project/'Binaries/Linux/libUnrealEditor-DuindorpLive.so'
if not binary.is_file() or binary.stat().st_size==0:raise SystemExit('De build meldde succes maar de native library ontbreekt; geen buildreceipt gemaakt.')
receipt={'version':1,'profile':'duindorp-v22','at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'compiled':True,'runtimeTested':False,'engineBuild':json.loads((engine/'Engine/Build/Build.version').read_text()),'binary':{'path':str(binary),'bytes':binary.stat().st_size,'sha256':hashlib.sha256(binary.read_bytes()).hexdigest()},'source':[{'path':str(p.relative_to(project)),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted((project/'Source').rglob('*')) if p.is_file()]}
(project/'Platform-V5-Build-Receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
print('Native library gebouwd en gehasht; runtime en beeld zijn nog afzonderlijk te testen.')
PY
