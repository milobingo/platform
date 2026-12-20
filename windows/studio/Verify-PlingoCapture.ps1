#Requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Video,
    [Parameter(Mandatory = $true)][string]$FFmpegRoot,
    [Parameter(Mandatory = $true)][string]$EvidenceFile
)

$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath $EvidenceFile) { throw 'Gebruik een nieuw bewijsbestand.' }
$inputPath = (Get-Item -LiteralPath $Video).FullName
$ffprobe = Join-Path $FFmpegRoot 'ffprobe.exe'
$ffmpeg = Join-Path $FFmpegRoot 'ffmpeg.exe'
$probeText = & $ffprobe -v error -count_frames -show_streams -show_format -of json $inputPath
if ($LASTEXITCODE -ne 0) { throw 'FFprobe kon de opname niet analyseren.' }
$probe = ($probeText -join "`n") | ConvertFrom-Json
$picture = @($probe.streams | Where-Object codec_type -eq 'video')
$audio = @($probe.streams | Where-Object codec_type -eq 'audio')
if ($picture.Count -ne 1 -or $audio.Count -lt 1) { throw 'Verwacht één videotrack en minstens één audiotrack.' }
if ([Math]::Abs([double]$probe.format.duration - 82) -gt [double](1/30) -or
    $picture[0].width -lt 1280 -or $picture[0].height -lt 720 -or
    $picture[0].avg_frame_rate -ne '30/1' -or [int]$picture[0].nb_read_frames -ne 2460) {
    throw 'Verwacht 82 seconden Unreal-uitvoer, minstens 1280 × 720, met exact 2460 videoframes op 30 fps.'
}

$motion = & $ffmpeg -v error -nostdin -xerror -i $inputPath -map 0:v:0 -an -vf 'fps=1,scale=160:90' -f framemd5 -
if ($LASTEXITCODE -ne 0) { throw 'Beeld kon niet volledig worden gedecodeerd.' }
$separateFrames = @($motion | Where-Object { $_ -match '^\s*0,' } |
    ForEach-Object { ($_ -split ',')[-1].Trim() } | Sort-Object -Unique).Count
if ($separateFrames -lt 75) { throw "Onvoldoende bewegingsbewijs: $separateFrames unieke éénsecondeframes." }

$decoded = & {
    # Windows PowerShell 5.1 wraps diagnostic lines on stderr in ErrorRecords.
    # Keep the exception policy scoped to FFmpeg and check its actual exit code.
    $ErrorActionPreference = 'Continue'
    & $ffmpeg -hide_banner -nostdin -xerror -i $inputPath -map 0:a:0 -af volumedetect -vn -f null NUL 2>&1
}
if ($LASTEXITCODE -ne 0) { throw 'Audio kon niet volledig worden gedecodeerd.' }
$levels = $decoded | ForEach-Object { "$_" } | Select-String 'mean_volume:\s+(-?\d+(?:\.\d+)?) dB'
if (@($levels).Count -ne 1 -or [double]$levels.Matches[0].Groups[1].Value -lt -48) {
    throw 'De audiotrack bevat onvoldoende hoorbaar signaal.'
}

$evidence = [ordered]@{
    sha256 = (Get-FileHash -LiteralPath $inputPath -Algorithm SHA256).Hash.ToLowerInvariant()
    durationSeconds = [double]$probe.format.duration
    width = $picture[0].width
    height = $picture[0].height
    frames = [int]$picture[0].nb_read_frames
    fps = $picture[0].avg_frame_rate
    audioTracks = @($audio | Select-Object codec_name,channels,sample_rate,codec_type)
    averageAudioDbfs = [double]$levels.Matches[0].Groups[1].Value
    distinctFrameHashesAtOneFps = $separateFrames
    technicalInspection = 'passed'
    visualReviewRequired = $true
}
$evidence | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $EvidenceFile -Encoding UTF8
$evidence
