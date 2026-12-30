#Requires -Version 5.1

function Get-PlatformStudioPackageFiles {
    param([Parameter(Mandatory = $true)][string]$PackageRoot)

    $root = Get-Item -LiteralPath $PackageRoot -Force -ErrorAction Stop
    if (-not $root.PSIsContainer -or ($root.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Ongeldige pakketmap: $PackageRoot"
    }

    $directories = [Collections.Generic.Stack[string]]::new()
    $directories.Push($root.FullName)
    while ($directories.Count -gt 0) {
        foreach ($entry in Get-ChildItem -LiteralPath ($directories.Pop()) -Force -ErrorAction Stop) {
            if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) {
                throw "Het pakket bevat een gekoppeld pad: $($entry.FullName)"
            }
            if ($entry.PSIsContainer) {
                $directories.Push($entry.FullName)
            } else {
                $entry
            }
        }
    }
}

function Assert-PlatformStudioPackage {
    param(
        [Parameter(Mandatory = $true)][string]$PackageRoot,
        [Parameter(Mandatory = $true)][ValidateSet('Development', 'Shipping')][string]$Configuration
    )

    $package = Get-Item -LiteralPath $PackageRoot -Force -ErrorAction Stop
    if (-not $package.PSIsContainer -or ($package.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Ongeldige pakketmap: $PackageRoot"
    }
    $root = $package.FullName
    $receiptName = 'Vlampie-Windows-Package-Receipt.json'
    $receiptPath = Join-Path $root $receiptName
    $receiptFile = Get-Item -LiteralPath $receiptPath -Force -ErrorAction Stop
    if ($receiptFile.PSIsContainer -or ($receiptFile.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Het pakket bevat geen geldig receipt-bestand.'
    }
    $receipt = Get-Content -LiteralPath $receiptPath -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json
    $engine = $receipt.engineBuild
    if ($receipt.schema -cne 'vlampie-duindorp-v22-win64-package-v2' -or
        $receipt.configuration -ne $Configuration -or $receipt.platform -cne 'Win64' -or
        $receipt.launcher -cne 'DuindorpLive.exe' -or $engine.MajorVersion -ne 5 -or
        $engine.MinorVersion -ne 9 -or $engine.PatchVersion -ne 0 -or
        $engine.Changelist -ne 60738873 -or $engine.BranchName -cne '++UE5+Release-5.9') {
        throw "Pakket-receipt bevat geen gecontroleerde V22 $Configuration-build."
    }
    $files = @(Get-PlatformStudioPackageFiles -PackageRoot $root | Where-Object { $_.FullName -cne $receiptPath })
    if ($files.Count -ne @($receipt.files).Count) {
        throw 'Het aantal pakketbestanden wijkt af van de receipt.'
    }
    $expected = [Collections.Generic.Dictionary[string, object]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($entry in $receipt.files) {
        if ($entry.path -isnot [string] -or -not $entry.path -or $expected.ContainsKey($entry.path) -or
            ($entry.bytes -isnot [int] -and $entry.bytes -isnot [long]) -or $entry.bytes -lt 0 -or
            $entry.sha256 -cnotmatch '^[a-f0-9]{64}$') {
            throw 'Ongeldige bestandsvermelding in de pakket-receipt.'
        }
        $expected.Add($entry.path, $entry)
    }
    $gameBinary = $false
    $cookedContainer = $false
    foreach ($file in $files) {
        $name = $file.FullName.Substring($root.Length + 1).Replace('\', '/')
        $entry = $null
        if (-not $expected.TryGetValue($name, [ref]$entry) -or $entry.path -cne $name -or
            $entry.bytes -ne $file.Length -or (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash -ne $entry.sha256) {
            throw "Pakketbestand wijkt af: $name"
        }
        if ($file.Length -gt 0) {
            $gameBinary = $gameBinary -or $name -in @(
                'DuindorpLive/Binaries/Win64/DuindorpLive.exe'
                "DuindorpLive/Binaries/Win64/DuindorpLive-Win64-$Configuration.exe"
            )
            $cookedContainer = $cookedContainer -or $name -match '^DuindorpLive/Content/Paks/[^/]+\.(pak|utoc|ucas)$'
        }
    }
    if (-not $expected.ContainsKey($receipt.launcher) -or $expected[$receipt.launcher].bytes -lt 1 -or
        -not $gameBinary -or -not $cookedContainer) {
        throw 'Het pakket mist de launcher, Win64-runtime of cooked containers.'
    }
    return $receipt
}
