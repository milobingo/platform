#Requires -Version 5.1
[CmdletBinding()]
param(
    [string]$CacheRoot = (Join-Path $PSScriptRoot '..\..\.local\windows-build-cache'),
    [string]$OutputDirectory = (Join-Path $PSScriptRoot 'dist'),
    [string]$ElectronDistribution,
    [string]$NativePackage,
    [switch]$DesktopOnly,
    [switch]$UseExistingDependencies
)

$ErrorActionPreference = 'Stop'
$CacheRoot = [IO.Path]::GetFullPath($CacheRoot)
$runtimeSource = $null
if ([bool]$NativePackage -eq $DesktopOnly.IsPresent) {
    throw 'Gebruik -NativePackage voor de volledige installer of -DesktopOnly voor een afzonderlijke ontwikkelbuild.'
}
if ($NativePackage) {
    $runtimeSource = (Get-Item -LiteralPath $NativePackage).FullName
    $receipt = Get-Content -LiteralPath (Join-Path $runtimeSource 'Vlampie-Windows-Package-Receipt.json') -Raw | ConvertFrom-Json
    if ($receipt.schema -cne 'vlampie-duindorp-v22-win64-package-v1' -or $receipt.platform -cne 'Win64' -or
        $receipt.configuration -cne 'Shipping' -or $receipt.engineBuild.Changelist -ne 60738873 -or
        $receipt.launcher -cne 'DuindorpLive.exe') { throw 'Het native pakket voldoet niet aan het V22 Win64 Shipping-ontvangstbewijs.' }
    $verified = @()
    $rootPrefix = $runtimeSource.TrimEnd('\') + '\'
    foreach ($entry in $receipt.files) {
        if ($entry.path -notmatch '^[A-Za-z0-9._/-]+$' -or $entry.sha256 -notmatch '^[a-f0-9]{64}$') { throw 'Ongeldige pakketvermelding.' }
        $file = [IO.Path]::GetFullPath((Join-Path $runtimeSource $entry.path))
        if (!$file.StartsWith($rootPrefix, [StringComparison]::OrdinalIgnoreCase)) { throw 'Native pakketpad valt buiten het pakket.' }
        $info = Get-Item -LiteralPath $file
        if ($info.PSIsContainer -or ($info.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $info.Length -ne $entry.bytes -or
            (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $entry.sha256) { throw "Native pakketbestand verschilt: $($entry.path)" }
        $verified += $entry.path
    }
    if ($verified -cnotcontains 'DuindorpLive.exe' -or
        @($verified -cmatch '^DuindorpLive/Binaries/Win64/DuindorpLive(-Win64-Shipping)?\.exe$').Count -ne 1 -or
        @($verified -cmatch '^DuindorpLive/Content/Paks/[^/]+\.(pak|utoc|ucas)$').Count -lt 1) {
        throw 'Het Shipping-pakket bevat geen geverifieerde launcher, native gamebinary en cooked content.'
    }
    if (Get-ChildItem -LiteralPath $runtimeSource -Recurse -Attributes ReparsePoint | Select-Object -First 1) {
        throw 'Gebruik een zelfstandig Win64-pakket zonder links en junctions.'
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

    if (-not $UseExistingDependencies) {
        & npm.cmd ci --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'Pakketinstallatie mislukt.' }
    }

    & node --test --test-isolation=none control.test.cjs obs.test.cjs native-monitor.test.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Desktopregressietests mislukt.' }

    & '.\node_modules\@esbuild\win32-x64\esbuild.exe' bridge-entry.mjs --bundle --platform=node --format=esm --target=node24 --outfile=dist-bridge/platform.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Bridge-build mislukt.' }

    $target = [IO.Path]::GetFullPath($OutputDirectory)
    $config = (Get-Content -LiteralPath 'package.json' -Raw | ConvertFrom-Json).build
    $config.directories.output = $target
    if ($runtimeSource) {
        $config | Add-Member -NotePropertyName extraResources -NotePropertyValue @(@{from=$runtimeSource;to='StudioRuntime'})
    }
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
    foreach ($name in $originalEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($name, $originalEnvironment[$name], 'Process')
    }
    Pop-Location
}
