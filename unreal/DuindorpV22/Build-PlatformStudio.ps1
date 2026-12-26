#Requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$SourceProjectRoot,

    [Parameter(Mandatory = $true)]
    [string]$EngineRoot,

    [Parameter(Mandatory = $true)]
    [string]$OutputDirectory,

    [ValidateSet('Development', 'Shipping')]
    [string]$Configuration = 'Development',

    [string]$ScratchRoot = (Join-Path $PSScriptRoot '..\..\..\.cache\ue-v22')
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Package-Inventory.ps1')

function Test-WithinDirectory([string]$Path, [string]$Root) {
    $comparison = [StringComparison]::OrdinalIgnoreCase
    $rootPrefix = $Root.TrimEnd('\', '/') + '\'
    return $Path.Equals($Root, $comparison) -or $Path.StartsWith($rootPrefix, $comparison)
}

function Assert-DirectPath([string]$Path) {
    while ($Path) {
        $item = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
        if ($item -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Gebruik het werkelijke pad in plaats van een symlink of junction: $Path"
        }
        $Path = [IO.Path]::GetDirectoryName($Path)
    }
}

function Get-BuildPath([string]$Path) {
    $resolved = [IO.Path]::GetFullPath($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path))
    if ($resolved.Length -gt [IO.Path]::GetPathRoot($resolved).Length) {
        return $resolved.TrimEnd('\', '/')
    }
    return $resolved
}

function Get-LocalCacheRoot([string]$ScratchPath, [string]$WorkspaceCache, [string[]]$Excluded) {
    # The two local packaging jobs have separate scratch directories. Only
    # Unreal's keyed, regenerable data may persist across their clean copies.
    $parent = $ScratchPath
    if (Test-WithinDirectory $ScratchPath $WorkspaceCache) { $parent = $WorkspaceCache }
    $root = Join-Path $parent 'v22-ue-60738873'
    foreach ($path in $Excluded) {
        if ((Test-WithinDirectory $root $path) -or (Test-WithinDirectory $path $root)) {
            throw 'Houd de lokale Unreal-cache gescheiden van bron, engine en uitvoer.'
        }
    }
    foreach ($name in 'ddc', 'zen') { Assert-DirectPath (Join-Path $root $name) }
    return $root
}

if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT -or
    -not [Environment]::Is64BitOperatingSystem) {
    throw 'Voor deze Win64-build is een 64-bits Windows-host vereist.'
}

$sourceProject = (Get-Item -LiteralPath $SourceProjectRoot).FullName
$engine = (Get-Item -LiteralPath $EngineRoot).FullName
$output = Get-BuildPath $OutputDirectory
$scratch = Get-BuildPath $ScratchRoot

if (Test-Path -LiteralPath $output) {
    throw "Kies een nieuwe uitvoermap. Deze locatie bestaat al: $output"
}
if ((Test-WithinDirectory $output $sourceProject) -or (Test-WithinDirectory $scratch $sourceProject) -or
    (Test-WithinDirectory $output $engine) -or (Test-WithinDirectory $scratch $engine) -or
    (Test-WithinDirectory $scratch $output)) {
    throw 'Kies werk- en uitvoermappen buiten de originele bron en de engine-installatie.'
}
if ([IO.Path]::GetPathRoot($scratch) -ne [IO.Path]::GetPathRoot($output)) {
    throw 'Plaats de werkmap en uitvoermap op dezelfde Windows-schijf om het pakket in een keer te verplaatsen.'
}
if ($engine -match '[&^%!\r\n]' -or $scratch -match '[&^%!\r\n]') {
    throw 'Gebruik engine- en werkpaden zonder cmd-metatekens (&, ^, %, ! of regeleinden).'
}
Assert-DirectPath $sourceProject
Assert-DirectPath $scratch
Assert-DirectPath $output

$versionPath = Join-Path $engine 'Engine\Build\Build.version'
$engineBuild = Get-Content -LiteralPath $versionPath -Raw | ConvertFrom-Json
if ($engineBuild.MajorVersion -ne 5 -or $engineBuild.MinorVersion -ne 9 -or
    $engineBuild.PatchVersion -ne 0 -or $engineBuild.Changelist -ne 60738873 -or
    $engineBuild.BranchName -cne '++UE5+Release-5.9') {
    throw 'DuindorpLive V22 vereist Unreal Engine 5.9.0 Preview 2 CL60738873 (++UE5+Release-5.9).'
}
$runUat = Join-Path $engine 'Engine\Build\BatchFiles\RunUAT.bat'
$buildTool = Join-Path $engine 'Engine\Build\BatchFiles\Build.bat'
$editorCommandlet = Join-Path $engine 'Engine\Binaries\Win64\UnrealEditor-Cmd.exe'
if (-not (Test-Path -LiteralPath $runUat -PathType Leaf) -or
    -not (Test-Path -LiteralPath $editorCommandlet -PathType Leaf)) {
    throw 'De gecontroleerde engine-installatie bevat geen Win64 RunUAT of UnrealEditor-Cmd.'
}

$node = Get-Command node -CommandType Application | Select-Object -First 1 -ExpandProperty Source
$prepareScript = Join-Path $PSScriptRoot '..\..\scripts\vlampie-v5\prepare-unreal-project.mjs'
$runRoot = Join-Path $scratch ([Guid]::NewGuid().ToString('N'))
$projectRoot = Join-Path $runRoot 'project'
$archive = Join-Path $runRoot 'archive'
$logs = Join-Path $runRoot 'logs'
$temp = Join-Path $runRoot 'temp'
$workspaceCache = Get-BuildPath (Join-Path $PSScriptRoot '..\..\..\.cache')
$cacheRoot = Get-LocalCacheRoot $scratch $workspaceCache @($sourceProject, $engine, $output)
$ddc = Join-Path $cacheRoot 'ddc'
$zen = Join-Path $cacheRoot 'zen'
foreach ($directory in @($runRoot, $logs, $temp, $ddc, $zen)) {
    [void][IO.Directory]::CreateDirectory($directory)
}
Write-Host "V22-bouwlogboeken en tijdelijke bestanden staan in $runRoot"
Write-Host "Lokale Unreal-cache voor deze engineversie: $cacheRoot"

& $node $prepareScript $sourceProject $projectRoot $engine 'Win64'
if ($LASTEXITCODE -ne 0) {
    throw 'Voorbereiding van de V22-projectkopie mislukt. De originele bron is niet aangepast.'
}

$projectFile = Join-Path $projectRoot 'DuindorpLive.uproject'
$uatArguments = @(
    'BuildCookRun'
    "-project=$projectFile"
    '-target=DuindorpLive'
    '-platform=Win64'
    "-clientconfig=$Configuration"
    '-nop4'
    '-unattended'
    '-utf8output'
    '-build'
    '-cook'
    '-stage'
    '-pak'
    '-package'
    '-prereqs'
    '-archive'
    "-archivedirectory=$archive"
)

$environment = @{
    TEMP = $temp
    TMP = $temp
    'UE-LocalDataCachePath' = $ddc
    'UE-ZenDataPath' = $zen
    'UE-SharedDataCachePath' = 'None'
    uebp_LogFolder = (Join-Path $logs 'uat')
    uebp_FinalLogFolder = (Join-Path $logs 'final')
}
$toolCaches = @{
    DOTNET_CLI_HOME = 'dotnet-home'
    NUGET_PACKAGES = 'nuget-packages'
    NUGET_HTTP_CACHE_PATH = 'nuget-http'
}
foreach ($name in $toolCaches.Keys) {
    if (-not [Environment]::GetEnvironmentVariable($name, 'Process')) {
        $environment[$name] = Join-Path $scratch $toolCaches[$name]
        [void][IO.Directory]::CreateDirectory($environment[$name])
    }
}
$packagingTools = @(
    @{Name = 'ShaderCompileWorker'; Configuration = 'Development'; File = 'ShaderCompileWorker.exe'}
    @{Name = 'UnrealPak'; Configuration = 'Development'; File = 'UnrealPak.exe'}
    @{Name = 'BootstrapPackagedGame'; Configuration = 'Shipping'; File = 'BootstrapPackagedGame-Win64-Shipping.exe'}
)
$previousEnvironment = @{}
foreach ($name in $environment.Keys) {
    $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
try {
    foreach ($name in $environment.Keys) {
        [Environment]::SetEnvironmentVariable($name, $environment[$name], 'Process')
    }
    foreach ($tool in $packagingTools) {
        $binary = Join-Path $engine ('Engine\Binaries\Win64\' + $tool.File)
        if (Test-Path -LiteralPath $binary -PathType Leaf) { continue }
        if ((Test-Path -LiteralPath (Join-Path $engine 'Engine\Build\InstalledBuild.txt')) -or
            -not (Test-Path -LiteralPath $buildTool -PathType Leaf)) {
            throw "De engine-installatie bevat geen $($tool.File)."
        }
        $toolLog = Join-Path $logs ($tool.Name + '.log')
        & $buildTool $tool.Name Win64 $tool.Configuration '-WaitMutex' "-Log=$toolLog"
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $binary -PathType Leaf)) {
            throw "De bouw van $($tool.Name) is mislukt. Controleer $toolLog."
        }
    }
    & $runUat @uatArguments
    if ($LASTEXITCODE -ne 0) {
        throw "RunUAT stopte met exitcode $LASTEXITCODE. Controleer de logboeken in $logs."
    }
}
finally {
    foreach ($name in $previousEnvironment.Keys) {
        if ($null -eq $previousEnvironment[$name]) {
            Remove-Item -LiteralPath ("Env:" + $name) -ErrorAction SilentlyContinue
        } else {
            [Environment]::SetEnvironmentVariable($name, $previousEnvironment[$name], 'Process')
        }
    }
}

$archiveFiles = @(Get-PlatformStudioPackageFiles -PackageRoot $archive)
$launchers = @($archiveFiles |
    Where-Object { $_.Name -ieq 'DuindorpLive.exe' -and $_.Length -gt 0 -and $_.DirectoryName -notmatch '\\Binaries\\' })
if ($launchers.Count -ne 1) {
    throw 'RunUAT leverde geen eenduidig Win64-startbestand voor DuindorpLive op.'
}
$launcher = $launchers[0]
$packageRoot = $launcher.DirectoryName
$gameBinaryDirectory = Join-Path $packageRoot 'DuindorpLive\Binaries\Win64'
$gameBinary = @(Get-ChildItem -LiteralPath $gameBinaryDirectory -File -Filter 'DuindorpLive*.exe' |
    Where-Object { $_.Length -gt 0 -and $_.BaseName -in 'DuindorpLive', "DuindorpLive-Win64-$Configuration" })
if ($gameBinary.Count -ne 1) {
    throw "RunUAT leverde geen eenduidige Win64-runtime voor $Configuration op."
}
$payloadDirectory = Join-Path $packageRoot 'DuindorpLive\Content\Paks'
$payload = @(Get-ChildItem -LiteralPath $payloadDirectory -File |
    Where-Object { $_.Extension -in '.pak', '.utoc', '.ucas' -and $_.Length -gt 0 })
if ($payload.Count -eq 0) {
    throw 'RunUAT leverde geen leesbare cooked assetcontainers op.'
}

$files = foreach ($file in ($archiveFiles | Where-Object { Test-WithinDirectory $_.FullName $packageRoot } | Sort-Object FullName)) {
    [ordered]@{
        path = $file.FullName.Substring($packageRoot.Length + 1).Replace('\', '/')
        bytes = $file.Length
        sha256 = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    }
}
$sourceReceipt = Join-Path $projectRoot 'Platform-V5-Source-Receipt.json'
$receipt = [ordered]@{
    schema = 'vlampie-duindorp-v22-win64-package-v2'
    createdAt = [DateTime]::UtcNow.ToString('o')
    configuration = $Configuration
    platform = 'Win64'
    engineBuild = $engineBuild
    sourceReceiptSha256 = (Get-FileHash -LiteralPath $sourceReceipt -Algorithm SHA256).Hash.ToLowerInvariant()
    launcher = $launcher.Name
    files = @($files)
    runtimeTested = $false
}
$receiptPath = Join-Path $packageRoot 'Vlampie-Windows-Package-Receipt.json'
if (Test-Path -LiteralPath $receiptPath) {
    throw 'De pakket-receipt bestaat al in het Unreal-archief.'
}
[IO.File]::WriteAllText($receiptPath, ($receipt | ConvertTo-Json -Depth 8) + [Environment]::NewLine)

[void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($output))
[IO.Directory]::Move($packageRoot, $output)
Write-Host "Win64-pakket: $output"
