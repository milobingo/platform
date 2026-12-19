#Requires -Version 5.1
[CmdletBinding()]
param(
    [string]$CacheRoot = (Join-Path $PSScriptRoot '..\..\.local\windows-build-cache'),
    [string]$OutputDirectory = (Join-Path $PSScriptRoot 'dist'),
    [string]$ElectronDistribution,
    [switch]$UseExistingDependencies
)

$ErrorActionPreference = 'Stop'
$CacheRoot = [IO.Path]::GetFullPath($CacheRoot)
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

    & node --test --test-isolation=none control.test.cjs obs.test.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Desktopregressietests mislukt.' }

    & '.\node_modules\@esbuild\win32-x64\esbuild.exe' bridge-entry.mjs --bundle --platform=node --format=esm --target=node24 --outfile=dist-bridge/platform.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Bridge-build mislukt.' }

    $target = [IO.Path]::GetFullPath($OutputDirectory)
    $builderArguments = @('--win', 'nsis', '--x64', "--config.directories.output=$target")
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
