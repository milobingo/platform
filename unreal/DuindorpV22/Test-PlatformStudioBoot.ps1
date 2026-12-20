#Requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$PackageRoot,
    [Parameter(Mandatory = $true)][string]$EvidenceDirectory,
    [ValidateRange(30, 600)][int]$BootTimeoutSeconds = 360
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'Package-Inventory.ps1')
. (Join-Path $PSScriptRoot 'Native-Inspection.ps1')
$package = (Resolve-Path -LiteralPath $PackageRoot).Path
$evidence = [IO.Path]::GetFullPath($EvidenceDirectory)
$insidePackage = $evidence.StartsWith($package.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)
if ($insidePackage -or (Test-Path -LiteralPath $evidence)) {
    throw 'Kies voor bootbewijs een nieuwe map buiten het Unreal-pakket.'
}
[void][IO.Directory]::CreateDirectory($evidence)
$userDirectory = Join-Path $evidence 'user'
[void][IO.Directory]::CreateDirectory($userDirectory)
$runtimeLog = Join-Path $evidence 'DuindorpLive.log'
$proofPath = Join-Path $evidence 'V22-Native-Boot-Evidence.json'
$map = '/Game/DuindorpLive/L_StudioV4'
$process = $null
$temporaryEnvironment = @{ TEMP = $env:TEMP; TMP = $env:TMP }
$patterns = [ordered]@{
    version = '(?im)LogInit:\s+Engine Version:[^\r\n]*5\.9\.0-60738873[^\r\n]*'
    map = '(?im)LogLoad:[^\r\n]*Took[^\r\n]*seconds to LoadMap\(/Game/DuindorpLive/L_StudioV4\b[^\r\n]*'
    d3d12 = '(?im)LogD3D12RHI:[^\r\n]*Creating D3D12 RHI[^\r\n]*\bSM6\b[^\r\n]*'
    online = '(?m)[^\r\n]*V22 ONLINE \| player[^\r\n]*'
    controller = '(?m)[^\r\n]*V13 ONLINE [^\r\n]*'
    originalRig = '(?m)[^\r\n]*V22 ACTORS:[^\r\n]*rig=V22\b[^\r\n]*'
    light = '(?m)[^\r\n]*V22 LIGHT \| floor[^\r\n]*'
    wall = '(?m)[^\r\n]*V22 WALL \| beach[^\r\n]*'
}
$proof = [ordered]@{
    schema = 'vlampie-v22-win64-development-native-boot-v2'
    packageRoot = $package
    originalMap = $map
    profile = 'offline-original-runtime-d3d12-offscreen'
    startedUtc = [DateTime]::UtcNow.ToString('o')
    runtimeLog = $runtimeLog
    userDirectory = $userDirectory
    completed = $false
    cameraFrames = @()
    milestones = [ordered]@{}
}

try {
    $receipt = Assert-PlatformStudioPackage -PackageRoot $package -Configuration Development
    $receiptPath = Join-Path $package 'Vlampie-Windows-Package-Receipt.json'
    $proof['packageReceiptSha256'] = (Get-FileHash -LiteralPath $receiptPath -Algorithm SHA256).Hash.ToLowerInvariant()
    $proof['sourceReceiptSha256'] = $receipt.sourceReceiptSha256
    $runtimeRelative = @($receipt.files | Where-Object path -In @(
        'DuindorpLive/Binaries/Win64/DuindorpLive.exe',
        'DuindorpLive/Binaries/Win64/DuindorpLive-Win64-Development.exe'
    ))
    if ($runtimeRelative.Count -ne 1) { throw 'De geverifieerde Development-runtime is niet eenduidig.' }
    $runtimeExe = Join-Path $package ($runtimeRelative[0].path.Replace('/', '\'))
    $proof['runtimeBinary'] = $runtimeRelative[0]
    $tempDirectory = Join-Path $evidence 'temp'
    [void][IO.Directory]::CreateDirectory($tempDirectory)
    $env:TEMP = $tempDirectory
    $env:TMP = $tempDirectory
    $arguments = @($map, '-d3d12', '-sm6', '-RenderOffscreen', '-unattended', '-windowed',
        '-ResX=1280', '-ResY=720', '-nosound', '-nosplash', '-nop4', '-NoCrashDialog', '-nocrashreports',
        '-stdout', '-FullStdOutLogOutput', '-FORCELOGFLUSH', '-V22Inspect', '-ExecCmds="t.MaxFPS 30"',
        ('-UserDir="{0}"' -f $userDirectory), ('-ABSLOG="{0}"' -f $runtimeLog))
    $process = Start-Process -FilePath $runtimeExe -WorkingDirectory $package -ArgumentList $arguments `
        -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $evidence 'runtime-stdout.log') `
        -RedirectStandardError (Join-Path $evidence 'runtime-stderr.log')
    $proof['runtimePid'] = $process.Id
    $runtimeStarted = [DateTime]::UtcNow
    $proof['runtimeStartedUtc'] = $runtimeStarted.ToString('o')
    Add-Type -AssemblyName System.Drawing
    $deadline = $runtimeStarted.AddSeconds($BootTimeoutSeconds)
    $healthySince = $null
    do {
        $process.Refresh()
        $log = Get-Content -LiteralPath $runtimeLog -Raw -ErrorAction SilentlyContinue
        if ($log) {
            if ($log -match '(?im)Fatal error:|DXGI_ERROR_DEVICE_REMOVED|DXGI_ERROR_DEVICE_HUNG|V22 LIGHT \| incomplete bindings|V13 installation incomplete|V22 load/playback failure') {
                throw 'Unreal rapporteerde een onvolledige studio of een opstart- of GPU-fout.'
            }
            foreach ($key in $patterns.Keys) {
                if ($log -match $patterns[$key]) { $proof.milestones[$key] = $Matches[0].Trim() }
            }
            if ($log -match 'Chosen D3D12 Adapter Id = (\d+)') {
                $adapterId = $Matches[1]
                if ($log -match "Found D3D12 adapter ${adapterId}: ([^\r\n]+)") {
                    $proof['selectedD3D12Adapter'] = $Matches[1].Trim()
                }
            }
        }
        if ($process.HasExited) { throw "De Development-runtime stopte voortijdig met exitcode $($process.ExitCode)." }
        if ($proof.milestones.Count -eq $patterns.Count) {
            if ($null -eq $healthySince) {
                $healthySince = [DateTime]::UtcNow
                $proof['runtimeStartupSeconds'] = [Math]::Round(($healthySince - $runtimeStarted).TotalSeconds, 2)
            }
            $inspection = Join-Path $userDirectory 'Saved\V22'
            if (!$proof.cameraFrames.Count -and (Test-Path -LiteralPath $inspection -PathType Container)) {
                $wide = Request-V22CameraFrame $inspection 'wide' 1 $process $deadline
                $proof.cameraFrames += $wide.evidence
                $proof['gpuFrame'] = $wide.evidence
                $hostFrame = Request-V22CameraFrame $inspection 'host' 2 $process $deadline
                $proof.cameraFrames += $hostFrame.evidence
                $proof['cameraChange'] = Measure-V22CameraChange $wide $hostFrame
                continue
            }
            if ($proof.cameraFrames.Count -eq 2 -and $log -match 'V22 INSPECT 001 ' -and
                $log -match 'V22 INSPECT 002 ' -and ([DateTime]::UtcNow - $healthySince).TotalSeconds -ge 10) {
                $proof.completed = $true
                break
            }
        }
        Start-Sleep -Seconds 2
    } while ([DateTime]::UtcNow -lt $deadline)

    if (-not $proof.completed) {
        $missing = $patterns.Keys | Where-Object { -not $proof.milestones.Contains($_) }
        throw "De runtime bevestigde de bootproef niet binnen $BootTimeoutSeconds seconden. Mijlpalen open: $($missing -join ', '). Camerabeelden: $($proof.cameraFrames.Count)/2."
    }
} catch {
    $proof['error'] = $_.Exception.Message
    throw
} finally {
    if ($process) {
        $process.Refresh()
        if (-not $process.HasExited) {
            try {
                if ($proof.completed) {
                    try {
                        Write-V22InspectionFile (Join-Path $inspection 'inspect22.txt') '-1'
                        $proof['cleanExit'] = $process.WaitForExit(15000) -and $process.ExitCode -eq 0
                    } catch { $proof['cleanExit'] = $false }
                    if (!$proof.cleanExit) { $proof['ownedRuntimeStopError'] = 'Native inspectie sloot niet normaal af.' }
                }
                if (!$process.HasExited) { $process.Kill() }
                $proof['ownedRuntimeStopped'] = $process.WaitForExit(5000)
                if (-not $proof.ownedRuntimeStopped) { $proof['ownedRuntimeStopError'] = 'Exit was not observed within five seconds.' }
            } catch {
                $proof['ownedRuntimeStopError'] = $_.Exception.Message
            }
        } elseif ($proof.completed) {
            $proof['ownedRuntimeStopError'] = 'De inspectiespeler sloot voortijdig af.'
        }
        $process.Dispose()
    }
    if ($proof.ownedRuntimeStopError) { $proof.completed = $false }
    foreach ($name in $temporaryEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($name, $temporaryEnvironment[$name], 'Process')
    }
    $proof['finishedUtc'] = [DateTime]::UtcNow.ToString('o')
    [IO.File]::WriteAllText($proofPath, ($proof | ConvertTo-Json -Depth 6) + [Environment]::NewLine)
}
if ($proof.ownedRuntimeStopError) { throw $proof.ownedRuntimeStopError }
Write-Output $proofPath
