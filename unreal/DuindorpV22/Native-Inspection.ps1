# Echte V22-inspectie in de eigen Saved-map van de offline speler.
# Geen cues, trekkingen, audio, platformverbinding of toegang tot een bestaande show.
function Get-V22InspectionBinary {
    param($Receipt, [ValidateSet('Development', 'Shipping')][string]$Configuration)
    if ($Receipt.configuration -ne $Configuration) { throw 'De pakketconfiguratie wijkt af.' }
    $runtimes = @($Receipt.files | Where-Object path -In @(
        'DuindorpLive/Binaries/Win64/DuindorpLive.exe',
        "DuindorpLive/Binaries/Win64/DuindorpLive-Win64-$Configuration.exe"
    ))
    if ($runtimes.Count -ne 1 -or $runtimes[0].bytes -lt 1) { throw "De geverifieerde $Configuration-runtime is niet eenduidig." }
    return $runtimes[0]
}

function Test-V22InspectionReady {
    param([ValidateSet('Development', 'Shipping')][string]$Configuration,
        [string]$Log, [bool]$AllMilestones, [int]$Frames, [double]$Seconds)
    if ($Frames -ne 2 -or $Seconds -lt 10) { return $false }
    # Shipping disables UE_LOG by default. Camera validation and the clean
    # shutdown handshake are mandatory in both configurations.
    if ($Configuration -eq 'Shipping') { return $true }
    return $AllMilestones -and $Log -match 'V22 INSPECT 001 ' -and $Log -match 'V22 INSPECT 002 '
}

function Write-V22InspectionFile([string]$Path, [string]$Text) {
    $temporary = $Path + '.tmp'
    [IO.File]::WriteAllText($temporary, $Text, [Text.UTF8Encoding]::new($false))
    if (![IO.File]::Exists($Path)) { [IO.File]::Move($temporary, $Path); return }
    # UE can still have v22.json open when the next heartbeat arrives.
    for ($retry = 0; ; $retry++) {
        try { [IO.File]::Replace($temporary, $Path, [NullString]::Value); return }
        catch [IO.IOException] {
            if ($retry -ge 5) { throw }
            Start-Sleep -Milliseconds 20
        }
    }
}

function Get-V22CameraFrame([string]$Path, [string]$Camera, [int]$Serial) {
    $bitmap = [Drawing.Bitmap]::new($Path)
    try {
        if ($bitmap.Width -ne 1280 -or $bitmap.Height -ne 720 -or
            $bitmap.RawFormat.Guid -ne [Drawing.Imaging.ImageFormat]::Png.Guid) {
            throw "De opname van $Camera is geen PNG van 1280 x 720."
        }
        $samples = for ($y = 15; $y -lt 720; $y += 30) {
            for ($x = 16; $x -lt 1280; $x += 32) {
                $pixel = $bitmap.GetPixel($x, $y)
                [int](0.2126 * $pixel.R + 0.7152 * $pixel.G + 0.0722 * $pixel.B)
            }
        }
        $stats = $samples | Measure-Object -Minimum -Maximum
        $range = $stats.Maximum - $stats.Minimum
        if ($range -lt 8) { throw "De opname van $Camera heeft onvoldoende contrast." }
        return @{
            luminance = $samples
            evidence = [ordered]@{
                camera = $Camera
                responseSerial = $Serial
                path = $Path
                width = $bitmap.Width
                height = $bitmap.Height
                sha256 = (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
                sampledLuminanceRange = $range
            }
        }
    } finally { $bitmap.Dispose() }
}

function Measure-V22CameraChange($First, $Second) {
    if ($First.evidence.camera -cne 'wide' -or $Second.evidence.camera -cne 'host' -or
        $First.luminance.Count -ne 960 -or $Second.luminance.Count -ne 960) {
        throw 'Overzicht en presentator zijn beide nodig voor de beeldcontrole.'
    }
    $changed = 0
    for ($i = 0; $i -lt $First.luminance.Count; $i++) {
        if ([Math]::Abs($First.luminance[$i] - $Second.luminance[$i]) -ge 12) { $changed++ }
    }
    if ($changed -lt 96) { throw 'Onvoldoende zichtbaar verschil tussen overzicht en presentator.' }
    return [ordered]@{ changed = $changed; sampled = 960; minimumLuminanceDelta = 12 }
}

function Request-V22CameraFrame {
    param([string]$Directory, [string]$Camera, [int]$Number, $Runtime, [DateTime]$Deadline)
    # Each camera uses a fresh session so a late reply cannot confirm the next shot.
    $session = [Guid]::NewGuid().ToString('N').Substring(0,20)
    $control = @{
        session = $session; serial = 0; output = 'unreal'; transport = 'idle'; time = 0
        camera = $Camera; light = 'auto'; outage = $false; mix = @{}; balls = @(); file = ''; play = ''
    }
    $commandPath = Join-Path $Directory 'v22.json'
    $responsePath = Join-Path $Directory 'response22.json'
    $framePath = Join-Path $Directory ('check{0:000}.png' -f $Number)
    $lastReply = 0
    $firstReply = $null
    $requested = $false
    while ([DateTime]::UtcNow -lt $Deadline) {
        if ($Runtime.HasExited) { throw "Speler gestopt tijdens beeldcontrole van $Camera." }
        $control.serial++
        Write-V22InspectionFile $commandPath ($control | ConvertTo-Json -Compress)
        Start-Sleep -Milliseconds 200
        try { $reply = [IO.File]::ReadAllText($responsePath) | ConvertFrom-Json -ErrorAction Stop }
        catch { continue }
        if ($reply.session -cne $session -or $reply.serial -le $lastReply) { continue }
        if ($reply.play -cne '' -or $reply.file -cne '' -or $reply.failure -cne '' -or $reply.audio -ne 0) {
            throw 'De geisoleerde inspectiespeler is niet in rust.'
        }
        $lastReply = $reply.serial
        if (!$firstReply) { $firstReply = [DateTime]::UtcNow; continue }
        if (!$requested -and ([DateTime]::UtcNow - $firstReply).TotalSeconds -ge 3) {
            Write-V22InspectionFile (Join-Path $Directory 'inspect22.txt') "$Number"
            $requested = $true
        }
        if ($requested -and [IO.File]::Exists($framePath)) {
            # Wait for the PNG writer to release the file before decoding it.
            try { [IO.File]::Open($framePath, 'Open', 'Read', 'None').Dispose() }
            catch [IO.IOException] { continue }
            return Get-V22CameraFrame $framePath $Camera $lastReply
        }
    }
    throw "Geen bevestigd camerabeeld van $Camera voor de tijdslimiet. Laatste antwoordnummer $lastReply."
}
