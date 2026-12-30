#Requires -Version 5.1
# Recreate the two bundled, offline 720p30 test signals with FFmpeg on Windows.
# This script is only needed when updating the assets, never on a show PC.
[CmdletBinding()]
param([string]$FFmpeg = 'ffmpeg.exe', [string]$Destination = (Join-Path $PSScriptRoot 'test-signals'))
$ErrorActionPreference = 'Stop'
$executable = (Get-Command $FFmpeg -CommandType Application -ErrorAction Stop).Source
$target = [IO.Directory]::CreateDirectory($Destination).FullName
Push-Location (Join-Path $env:WINDIR 'Fonts')
try {
    foreach ($letter in 'A','B') {
        $frequency, $base, $accent, $bar = if ($letter -eq 'A') {
            440, '211630', 'FFCC79', '473254'
        } else {
            660, '0A2733', '6DE5DB', '165367'
        }
        $motion = if ($letter -eq 'A') {'80+mod(9*n,1080)'} else {'1160-mod(9*n,1080)'}
        $graph = @(
            "color=c=0x${base}:s=1280x720:r=30:d=4"
            "drawbox=x=80:y=78:w=16:h=30:c=0x${accent}:t=fill"
            "drawtext=fontfile=segoeuib.ttf:text='VLAMPIE STUDIO':fontsize=28:fontcolor=white:x=114:y=78"
            "drawtext=fontfile=segoeui.ttf:text='LOKALE PROEF':fontsize=24:fontcolor=0x${accent}:x=1200-text_w:y=80"
            "drawbox=x=80:y=144:w=1120:h=2:c=0x${bar}:t=fill"
            "drawtext=fontfile=segoeuib.ttf:text='Testbeeld $letter':fontsize=106:fontcolor=white:x=74:y=224"
            "drawtext=fontfile=segoeui.ttf:text='1280 x 720     /     30 fps     /     $frequency Hz':fontsize=36:fontcolor=0x${accent}:x=82:y=376"
            "drawbox=x=80:y=522:w=1120:h=8:c=0x${bar}:t=fill"
            "drawtext=fontfile=segoeuib.ttf:text='I':fontsize=58:fontcolor=0x${accent}:x='$motion':y=506"
        )
        $colours = 'F5F5F5','E7D051','63E8DB','65D689','CA78DC','F26775','4C7EE3','212129'
        for ($i=0; $i -lt $colours.Count; $i++) {
            $graph += "drawbox=x=$(80+140*$i):y=600:w=140:h=44:c=0x$($colours[$i]):t=fill"
        }
        $output = Join-Path $target "Vlampie-$letter.mp4"
        & $executable -nostdin -n -v error -filter_threads 1 -f lavfi -i ($graph -join ',') `
            -f lavfi -i "sine=frequency=$($frequency):sample_rate=48000:duration=4" `
            -c:v libx264 -threads 1 -pix_fmt yuv420p -g 60 -crf 16 -c:a aac -ac 2 -af volume=0.65 -b:a 96k `
            -movflags +faststart -map_metadata -1 $output
        if ($LASTEXITCODE -ne 0) { throw "FFmpeg failed to generate signal $letter." }
    }
} finally { Pop-Location }
