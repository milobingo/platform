[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$ProjectRoot, [Parameter(Mandatory=$true)][string]$EngineRoot, [Parameter(Mandatory=$true)][string]$PrivateConfig, [switch]$StandaloneRehearsal, [switch]$EnableLocalPreview)
$ErrorActionPreference='Stop'
Set-StrictMode -Version 2
$ProjectRoot=(Resolve-Path -LiteralPath $ProjectRoot).Path
$EngineRoot=(Resolve-Path -LiteralPath $EngineRoot).Path
$v=([IO.File]::ReadAllText((Join-Path $EngineRoot 'Engine\Build\Build.version'))|ConvertFrom-Json)
if($v.MajorVersion -ne 5 -or $v.MinorVersion -ne 8){throw 'Unreal Engine 5.8 vereist.'}
$Project=Join-Path $ProjectRoot 'MiloCinematicStudio.uproject'
$Map=Join-Path $ProjectRoot 'Content\Maps\MiloStudioGrandStudio.umap'
$Receipt=Join-Path $ProjectRoot 'Platform-Native-Build.json'
foreach($p in @($Project,$Map,$Receipt)){if(!(Test-Path -LiteralPath $p -PathType Leaf)){throw "Ontbreekt: $p. Bouw/importeer eerst de originele V2.0-studio en compileer daarna de bronoverlay."}}
$r=([IO.File]::ReadAllText($Receipt)|ConvertFrom-Json)
$Binary=Join-Path $ProjectRoot 'Binaries\Win64\UnrealEditor-MiloCinematicStudio.dll'
if((Get-FileHash -LiteralPath $Binary -Algorithm SHA256).Hash -ne $r.binary_sha256){throw 'Native binary komt niet overeen met de buildbevestiging.'}
if(Get-Process -Name 'UnrealEditor','UnrealEditor-Cmd' -ErrorAction SilentlyContinue){throw 'Sluit de andere Unreal-processen om dubbele studioaansturing te voorkomen.'}
$env:MILO_STUDIO_CONFIG_FILE=(Resolve-Path -LiteralPath $PrivateConfig).Path
$Mode=if($StandaloneRehearsal){'-MiloStandaloneRehearsal'}else{'-MiloPlatformStudio'}
$Preview=if($EnableLocalPreview){@('-MiloPlatformPreview')}else{@()}
# The platform output is the sole audio owner; Unreal contributes picture only.
& (Join-Path $EngineRoot 'Engine\Binaries\Win64\UnrealEditor.exe') $Project '/Game/Maps/MiloStudioGrandStudio' '-game' $Mode @Preview '-windowed' '-ResX=1280' '-ResY=720' '-NoSplash' '-NoSound'
exit $LASTEXITCODE
