#Requires -Version 5.1
[CmdletBinding()]
param(
    [string]$CacheRoot = (Join-Path $PSScriptRoot '..\..\.local\windows-build-cache'),
    [string]$OutputDirectory = (Join-Path $PSScriptRoot 'dist'),
    [string]$ElectronDistribution,
    [string]$NativePackage,
    [string]$ObsArchive,
    [switch]$DesktopOnly,
    [switch]$UseExistingDependencies
)

$ErrorActionPreference = 'Stop'
$CacheRoot = [IO.Path]::GetFullPath($CacheRoot)
$runtimeSource = $null
$obsSource = $null
if ([bool]$NativePackage -eq $DesktopOnly.IsPresent) {
    throw 'Gebruik -NativePackage voor de volledige installer of -DesktopOnly voor een afzonderlijke ontwikkelbuild.'
}
if ($NativePackage) {
    $runtimeSource = (Get-Item -LiteralPath $NativePackage).FullName
    . (Join-Path $PSScriptRoot '..\..\unreal\DuindorpV22\Package-Inventory.ps1')
    $null = Assert-PlatformStudioPackage -PackageRoot $runtimeSource -Configuration Shipping
    if (-not $ObsArchive) { throw 'Geef het officiele OBS Studio 32.0.4 Win64 ZIP-bestand op met -ObsArchive.' }
}
if ($ObsArchive) {
    $ObsArchive = (Get-Item -LiteralPath $ObsArchive).FullName
    $obsSha256 = 'fd367a7f156319426f1a600720c1288ad0011da168dff41e0f94dbb18cc1dc0f'
    if ((Get-FileHash -LiteralPath $ObsArchive -Algorithm SHA256).Hash -ne $obsSha256) {
        throw 'De OBS-zip wijkt af van het officiele OBS Studio 32.0.4 Win64-archief.'
    }
}

$originalEnvironment = @{}
$buildEnvironment = @{
    npm_config_cache = (Join-Path $CacheRoot 'npm')
    electron_config_cache = (Join-Path $CacheRoot 'electron')
    ELECTRON_CACHE = (Join-Path $CacheRoot 'electron')
    ELECTRON_BUILDER_CACHE = (Join-Path $CacheRoot 'builder')
    TEMP = (Join-Path $CacheRoot 'tmp')
    TMP = (Join-Path $CacheRoot 'tmp')
}

Push-Location -LiteralPath $PSScriptRoot
try {
    foreach ($name in $buildEnvironment.Keys) {
        $originalEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
        [Environment]::SetEnvironmentVariable($name, $buildEnvironment[$name], 'Process')
    }
    New-Item -Path $env:TEMP -ItemType Directory -Force | Out-Null
    if ($ObsArchive) {
        $obsSource = Join-Path $env:TEMP ('obs-vlampie-' + [Guid]::NewGuid().ToString('N'))
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::ExtractToDirectory($ObsArchive, $obsSource)
        if (-not (Test-Path -LiteralPath (Join-Path $obsSource 'bin\64bit\obs64.exe') -PathType Leaf) -or
            (Test-Path -LiteralPath (Join-Path $obsSource 'config'))) { throw 'Onverwachte indeling van OBS Studio.' }
        [IO.File]::WriteAllText((Join-Path $obsSource 'OBS-Studio-source.txt'), "OBS Studio 32.0.4 - GPLv2 or later`r`nhttps://github.com/obsproject/obs-studio/tree/32.0.4`r`n")
    }

    if (-not $UseExistingDependencies) {
        & npm.cmd ci --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'Pakketinstallatie mislukt.' }
    }

    & node --test --test-isolation=none control.test.cjs obs.test.cjs native-monitor.test.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Desktopregressietests mislukt.' }

    & node build-bridge.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Bridge-build mislukt.' }

    $target = [IO.Path]::GetFullPath($OutputDirectory)
    $config = (Get-Content -LiteralPath 'package.json' -Raw | ConvertFrom-Json).build
    $config.directories.output = $target
    $resources = @()
    if ($runtimeSource) { $resources += @{from=$runtimeSource;to='StudioRuntime'} }
    if ($obsSource) { $resources += @{from=$obsSource;to='OBSStudio'} }
    if ($resources.Count) { $config | Add-Member -NotePropertyName extraResources -NotePropertyValue $resources }
    $configFile = Join-Path $env:TEMP ('vlampie-build-' + [Guid]::NewGuid().ToString('N') + '.json')
    [IO.File]::WriteAllText($configFile, ($config | ConvertTo-Json -Depth 16))
    $builderArguments = @('--win', 'nsis', '--x64', '--config', $configFile)
    if ($ElectronDistribution) {
        $builderArguments += '--config.electronDist=' + (Resolve-Path -LiteralPath $ElectronDistribution).Path
    }
    & node node_modules/electron-builder/out/cli/cli.js @builderArguments
    if ($LASTEXITCODE -ne 0) { throw 'Installerbuild mislukt.' }
    Get-ChildItem -LiteralPath $target -Filter 'VlampieStudio-*-Setup.exe' -File | Get-FileHash -Algorithm SHA256
} finally {
    if ($obsSource -and (Test-Path -LiteralPath $obsSource)) {
        $targetObs = [IO.Path]::GetFullPath($obsSource)
        $temporaryRoot = [IO.Path]::GetFullPath($buildEnvironment.TEMP).TrimEnd('\') + '\'
        if ($targetObs.StartsWith($temporaryRoot, [StringComparison]::OrdinalIgnoreCase)) {
            Remove-Item -LiteralPath $targetObs -Recurse -Force -ErrorAction Continue
        }
    }
    foreach ($name in $originalEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($name, $originalEnvironment[$name], 'Process')
    }
    Pop-Location
}
