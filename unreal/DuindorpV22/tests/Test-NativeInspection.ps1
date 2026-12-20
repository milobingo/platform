#Requires -Version 5.1
# Only tests the inspection code with temporary colour charts. No runtime proof.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\Native-Inspection.ps1')
Add-Type -AssemblyName System.Drawing
$directory = Join-Path ([IO.Path]::GetTempPath()) ('V22-unit-' + [Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($directory)
function Assert-Rejection([scriptblock]$Action, [string]$Expected) {
    try { $null = & $Action }
    catch {
        if ($_.Exception.Message -like "*$Expected*") { return }
        throw
    }
    throw "Verwachte afwijzing ontbreekt: $Expected"
}
function New-TestChart([string]$Name, [int]$Width, [int]$WhiteWidth) {
    $path = Join-Path $directory $Name
    $image = [Drawing.Bitmap]::new($Width, 720)
    try {
        $graphics = [Drawing.Graphics]::FromImage($image)
        try {
            $graphics.Clear([Drawing.Color]::Black)
            $graphics.FillRectangle([Drawing.Brushes]::White, 0, 0, $WhiteWidth, 720)
        } finally { $graphics.Dispose() }
        $image.Save($path, [Drawing.Imaging.ImageFormat]::Png)
    } finally { $image.Dispose() }
    return $path
}
try {
    $path = Join-Path $directory 'inspect22.txt'
    foreach ($number in '1','2','-1') {
        Write-V22InspectionFile $path $number
        if ([IO.File]::ReadAllText($path) -cne $number -or [IO.File]::Exists($path + '.tmp')) { throw 'Onvolledige opdracht.' }
    }
    $wide = New-TestChart 'wide.png' 1280 320
    $close = New-TestChart 'host.png' 1280 960
    $black = New-TestChart 'black.png' 1280 0
    $scaled = New-TestChart 'scaled.png' 960 320
    $first = Get-V22CameraFrame $wide 'wide' 1
    $second = Get-V22CameraFrame $close 'host' 2
    $change = Measure-V22CameraChange $first $second
    if ($change.changed -ne 480 -or $change.sampled -ne 960) { throw 'Onjuiste steekproef.' }
    Assert-Rejection { Get-V22CameraFrame $black 'wide' 3 } 'onvoldoende contrast'
    Assert-Rejection { Get-V22CameraFrame $scaled 'wide' 4 } '1280 x 720'
    Assert-Rejection { Measure-V22CameraChange $first (Get-V22CameraFrame $wide 'host' 5) } 'Onvoldoende zichtbaar verschil'
    Assert-Rejection { Measure-V22CameraChange $second $first } 'Overzicht en presentator'
    $stale = '{"session":"00000000000000000000","serial":1,"play":"","file":"","failure":"","audio":0}'
    Write-V22InspectionFile (Join-Path $directory 'response22.json') $stale
    $runtime = [pscustomobject]@{HasExited = $false}
    Assert-Rejection { Request-V22CameraFrame $directory 'wide' 1 $runtime ([DateTime]::UtcNow.AddSeconds(1)) } 'Laatste antwoordnummer 0'
    $runtime.HasExited = $true
    Assert-Rejection { Request-V22CameraFrame $directory 'wide' 1 $runtime ([DateTime]::UtcNow.AddSeconds(1)) } 'Speler gestopt'
    Write-Output "PowerShell $($PSVersionTable.PSVersion) - acht controles geslaagd met tijdelijke testpatronen."
} finally {
    foreach ($file in 'wide.png','host.png','black.png','scaled.png','inspect22.txt','v22.json','response22.json') {
        [IO.File]::Delete((Join-Path $directory $file))
    }
    [IO.Directory]::Delete($directory, $false)
}
