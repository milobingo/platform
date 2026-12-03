[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$ProjectRoot, [Parameter(Mandatory=$true)][string]$EngineRoot)
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2
$ProjectRoot=(Resolve-Path -LiteralPath $ProjectRoot).Path
$EngineRoot=(Resolve-Path -LiteralPath $EngineRoot).Path
$VersionPath=Join-Path $EngineRoot 'Engine\Build\Build.version'
$EngineVersion=([IO.File]::ReadAllText($VersionPath)|ConvertFrom-Json)
if($EngineVersion.MajorVersion -ne 5 -or $EngineVersion.MinorVersion -ne 8){throw 'Deze bron vereist de projectgekozen Unreal Engine 5.8.'}
$Check=Join-Path $PSScriptRoot '..\..\scripts\studio-3d\prepare-project.mjs'
& node $Check '--verify-target' $ProjectRoot
if($LASTEXITCODE -ne 0){throw 'De bronoverlay is gewijzigd of onvolledig.'}
$Build=Join-Path $EngineRoot 'Engine\Build\BatchFiles\Build.bat'
$Project=Join-Path $ProjectRoot 'MiloCinematicStudio.uproject'
& $Build 'MiloCinematicStudioEditor' 'Win64' 'Development' "-Project=$Project" '-WaitMutex' '-NoHotReloadFromIDE'
if($LASTEXITCODE -ne 0){throw 'Native build mislukt. Geen bruikbare buildbevestiging opgeslagen.'}
$Binary=Join-Path $ProjectRoot 'Binaries\Win64\UnrealEditor-MiloCinematicStudio.dll'
$Receipt=@{schema='milo-platform-native-build-v1';at=[DateTime]::UtcNow.ToString('o');engine=$EngineVersion;binary_sha256=(Get-FileHash -LiteralPath $Binary -Algorithm SHA256).Hash;overlay_sha256=(Get-FileHash -LiteralPath (Join-Path $ProjectRoot 'Platform-Overlay-SHA256.json') -Algorithm SHA256).Hash;runtime_tested=$false}
$Receipt|ConvertTo-Json -Depth 10|Set-Content -LiteralPath (Join-Path $ProjectRoot 'Platform-Native-Build.json') -Encoding UTF8
Write-Host 'Native bron gecompileerd. Runtime-, OBS- en GPU-repetitie staan nog open.'
