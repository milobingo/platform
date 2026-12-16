# V5.1: directe videoroute en JPEG-vergelijking

De uitgevoerde hardware-encoderproef bewijst een lokale H.264-bestandsroute.
Een directe hardware-encoder naar de bestaande WHIP-ingang is nog niet
gebouwd of ontvangen. De staginguitzending blijft de bestaande Chromium-
WHIP-route gebruiken. Er is tijdens herstel geen tweede publisher gestart.

## Werkelijk uitgevoerde componentvergelijking

Beide kandidaten lazen gelijktijdig dezelfde bewegende, fictieve native
720p-bron vanaf frame 0 gedurende ongeveer 83 seconden. De bron was build
`55febab46e39257435c7b89a3b8389af06bfb7eade270ae27458548ade2a5dfc`
met de geïsoleerde Nanite-B-beeldvariant. Die beeldvariant is vanwege
materiaalmeldingen afgewezen voor de live-uitzending. Deze meting is een
transportcomponentvergelijking; zij kwalificeert de B-beeldkwaliteit of de
latere B5-uitzending niet.

| Meting | Lokale H.264 NVENC | JPEG, kwaliteit 85 |
| --- | ---: | ---: |
| Meetduur | 83,193 s | 83,002 s |
| Gelezen frames | 2472 | 2471 |
| Ingediende/gecodeerde frames | 2466 | 2471 |
| Overgeslagen bronsequenties | 6 | 6 |
| Extra vervallen frames in begrensde workerqueue | 6 | n.v.t. |
| JPEG-encodeertijd gemiddeld / p95 | n.v.t. | 12,192 / 16 ms |
| JPEG-componentverkeer, vóór WHIP | n.v.t. | 63,084 Mbit/s |

De echte H.264-bestandsdecode gaf 2466 frames met 2466 verschillende
gedecodeerde inhoudshashes, op 1280 × 720, over 82,833333 seconden. Dat is
ongeveer 29,771 unieke frames per seconde. Alleen de nominale metadata
`30/1` lezen zou deze afname verhullen. Het bestand heeft SHA-256
`628c5cf966281400f8a0537cbfe30d87d8ea0e59451a087b52a72000a1b310e1`.
Er waren geen audio, netwerkontvanger, WHIP-ingang, LiveKit-kijker of
officiële speluitslag in deze componentproef.

De reproduceerbare scripts zijn `scripts/vlampie-v51/video-nvenc-capture.py`
en `video-jpeg-candidate.py`. De encoder gebruikt H.264 NVENC, preset `p4`,
`ull`, CBR 3,5 Mbit/s, GOP 30 en geen B-frames. Invoertijdstempels volgen
de werkelijke klok en worden zonder frameverdubbeling doorgegeven.

## Welke buffers werkelijk worden gebruikt

De geteste route is native render → asynchrone GPU-readback → BGRA-ringbestand
→ begrensde latest-frame-worker → FFmpeg `h264_nvenc` → lokaal MP4-bestand.
Er zijn dus nog CPU-kopieën en bestandsoverdrachten. Dit is geen geteste
GPU-zero-copy- of Unreal-Pixel-Streaming-route. De JPEG-kandidaat gebruikt
dezelfde native ring, waarna de bestaande browser decodeert, componeert en
via WHIP publiceert. De showmix blijft bij de bestaande audio-eigenaar.

## Concrete ontbrekende koppeling

De read-only inventarisatie op de echte RunPod-machine vond FFmpeg
`6.1.1-3ubuntu5` met `h264_nvenc`, maar zonder WHIP-muxer:
`ffmpeg -h muxer=whip` gaf `Unknown format 'whip'.`. Zowel `gst-launch-1.0`
als `gst-inspect-1.0` ontbreken. Er is geen geschikte aanvullende FFmpeg
gevonden in de onderzochte `/tmp/*/bin`- en `/opt/*/bin`-paden.

Een directe route is daarom niet uitvoerbaar met alleen de nu geverifieerde
binaryset. Dat bewijst niet dat de machine of de encoder deze route nooit
kan ondersteunen. Een vervolg vereist een afzonderlijk versiegebonden
WHIP/RTP-transport, de bestaande uitzendmix precies eenmaal koppelen, dezelfde
show-/grant-/verloopcontroles behouden, en echte externe ontvangst meten.
Dat is geen veilige drop-in-wijziging tijdens het herstel van de enige
staginguitzending.

Bewijsbestanden:

- `verification/vlampie-v51/native/55febab4-B-codec-comparison.json`
- `verification/vlampie-v51/native/55febab4-B-codec-nvenc-encoder-result.json`
- `verification/vlampie-v51/native/55febab4-B-codec-nvenc-actual-decode-result.json`
- `verification/vlampie-v51/native/55febab4-B-codec-jpeg-encoder-result.json`
- `verification/vlampie-v51/nvenc-whip-readonly-capability-2026-12-16.json`

Deze metingen leveren geen bewezen 30fps-uitzending, hardware-encoding in
Chromium, hoorbare showmix of betere end-to-end-vertraging op. Die claims
vereisen afzonderlijke ontvangen beeld-, audio- en tijdcodemetingen.
