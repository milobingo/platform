# V5.1: directe videoroute en JPEG-vergelijking

Een geïsoleerde H.264 NVENC/WHIP-proef heeft nu de volledige circa 83 seconden
bewegend 720p-beeld en synthetisch geluid doorgegeven. De ontvanger gebruikte
Chromium met `--disable-gpu`. De ontvangen presentatie haalt in deze proef
geen stabiele 30 fps. Dit is een lokale transportcomponent, zonder echte
staging-ingang, officiële Plingo-onthulling of live Unreal-bron. Alle eerdere
mislukte kandidaten zijn behouden. Er is geen tweede stagingpublisher gestart.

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

## Geïsoleerde directe WHIP-kandidaat

De read-only inventarisatie op de echte RunPod-machine vond FFmpeg
`6.1.1-3ubuntu5` met `h264_nvenc`, maar zonder WHIP-muxer:
`ffmpeg -h muxer=whip` gaf `Unknown format 'whip'.`. Zowel `gst-launch-1.0`
als `gst-inspect-1.0` ontbreken. Er is geen geschikte aanvullende FFmpeg
gevonden in de onderzochte `/tmp/*/bin`- en `/opt/*/bin`-paden.

De aanvullende versiegebonden toolchain is zonder systeeminstallatie gebouwd
uit ondertekende FFmpeg 8.0.4-bron, Opus 1.5.2 en gepinde NVIDIA-headers.
Drie afzonderlijke configure-/capabilityfouten zijn bewaard: statische Opus
vereiste `--pkg-config-flags=--static`, expliciete `--enable-ffnvcodec` en
vervolgens `--enable-protocol=dtls`. De vierde kandidaat bevat werkelijk
WHIP en `h264_nvenc`: 6.506.784 bytes, SHA-256
`42fa0a5faf817f473e3e94f7166856219cfc661f65e5476d21beb2232193303a`.
De binary is hashgelijk overgedragen naar een eigen RunPod-map; daar is de eerste uitvoering daadwerkelijk gestart. De vereiste GLIBC-/OpenSSL-versies passen bij de
werkelijk gelezen Pod-libraries. Dat is een compatibiliteitscontrole,
geen geslaagde mediaoverdracht.

De nieuwe `video-direct-whip-loopback.mjs` is volledig getest met twee
eigen Chromium-contexten, echte H.264/Opus-negotiatie, lokale HTTP 201,
bewegend 720p-beeld, positieve PCM en geflushte, gehashte WebM. Deze
CPU-proef gebruikte uitsluitend een synthetische canvas en testtoon;
geen staging-ingang, showaudio, provider of officieel resultaat. Alle
eigen tracks, peer en HTTP-server sloten daadwerkelijk.

`video-direct-whip-probe.mjs` bereidt een afzonderlijke circa 83s-GPU-proef
voor met hetzelfde bewaarde fictieve bestand. Hij vereist de expliciete
SHA van de werkelijk normaal afgesloten R3-show en alle acht oude
R3-processen aantoonbaar afwezig. Configuratie bevat geen showcredentials
of externe bestemming. De ontvanger is uitsluitend een nieuwe eigen
loopbackverbinding; audio is een gelabelde synthetische 440Hz-toon. De
invoer behoudt de oorspronkelijke tijdstempels via `passthrough` en
`-enc_time_base:v demux`, zonder `-r` of interpolatie. De launcher start
alleen met expliciet `--run`; de eerste werkelijk uitgevoerde proef volgde op de normale afsluiting
en bleef zonder ontvangen frames.

Deze route is nog geen directe Unreal-naar-WHIP-integratie. Het bestaande
bestand bevat reeds een NVENC-encode, die voor de componentproef opnieuw
wordt gedecodeerd en gecodeerd. Een complete vergelijking vereist daarna
dezelfde asynchrone native BGRA-bron, de bestaande uitzendmix precies
eenmaal, een aparte eigen ontvanger en metingen van unieke frames,
vertraging, kwaliteit en audio. Er is geen tweede stagingpublisher gestart.

Bewijsbestanden:

- `verification/vlampie-v51/native/55febab4-B-codec-comparison.json`
- `verification/vlampie-v51/native/55febab4-B-codec-nvenc-encoder-result.json`
- `verification/vlampie-v51/native/55febab4-B-codec-nvenc-actual-decode-result.json`
- `verification/vlampie-v51/native/55febab4-B-codec-jpeg-encoder-result.json`
- `verification/vlampie-v51/nvenc-whip-readonly-capability-2026-12-16.json`
- `verification/vlampie-v51/rehearsal/direct-whip-toolchain-build-2026-12-16.json`
- `verification/vlampie-v51/rehearsal/direct-whip-pod-abi-2026-12-16.json`
- `verification/vlampie-v51/rehearsal/direct-whip-transfer-actual-2026-12-16.json`
- `verification/vlampie-v51/rehearsal/direct-whip-local-cpu-runtime-2026-12-16.json`
- `verification/vlampie-v51/rehearsal/direct-whip-gpu-attempt1-2026-12-16.json`

Deze metingen leveren geen bewezen 30fps-uitzending, hardware-encoding in
Chromium, hoorbare showmix of betere end-to-end-vertraging op. Die claims
vereisen afzonderlijke ontvangen beeld-, audio- en tijdcodemetingen.

De eerste RunPod-proef eindigde na ongeveer zeven seconden met exit146,
0 ontvangen frames en0 positieve PCM-samples. De generieke fouttekst was
`DTLS handshake timeout`, maar de werkelijke FFmpeg-toestand6 betekent
`ICE_CONNECTING`: DTLS was nog niet gestart. Dezelfde fout is op DEV zonder
GPU gereproduceerd met een synthetische H.264-copybron. Een afzonderlijke
STUN-compatibiliteitskandidaat met PRIORITY en een stabiele ICE-CONTROLLING-
tiebreaker bereikte ICE/DTLS/SRTP binnen219ms; daarna werd een ontbrekende
RTP-muxer zichtbaar. Deze afzonderlijke reparaties zijn nog geen geslaagde
83s-mediaoverdracht, Unreal-integratie, M1-opname of30fps-acceptatie.

## Volledige lokale NVENC/WHIP-proef na de STUN-reparaties

De zevende kandidaat bereikte ICE/DTLS/SRTP en ontving de eerste vijftien
seconden beeld en testgeluid. Daarna verloor de ontvanger de verbinding,
terwijl de encoder zijn 2466 frames bleef indienen. Een echte 25s-proef op
dezelfde CPU-bron reproduceerde dit. De achtste kandidaat behandelt ook
tijdens mediaoverdracht binnenkomende STUN-bindingrequests met de reeds
bestaande responder. HMAC-, fingerprint-, DTLS- en timeoutcontroles zijn
behouden. Dezelfde 25s-proef en daarna één volledige GPU-proef slaagden.

De uiteindelijke FFmpeg-binary telt 6.547.744 bytes en heeft SHA-256
`29c9e332ebf867bcb960d22e7f5235d59d8f7324cfdd8cf4649f160ccb49c2f0`.
De werkelijke proef liep van 23:14:38 tot 23:16:02 UTC op 16 december.
Hij gebruikte hetzelfde bewaarde bestand met hash `628c5c…`, H.264 NVENC
`p4`/`ull`, CBR 1,186 Mbit/s, GOP 60, geen B-frames en Opus 64 kbit/s.
De testtoon was een expliciet synthetische 440Hz-stereotoon. De werkelijke
invoertijdstempels bleven behouden; er zijn geen frames toegevoegd om een
framerate te forceren.

| Werkelijk gemeten teller | Resultaat |
| --- | ---: |
| Door encoder ingediend | 2466; 0 duplicaten, 0 drops |
| RTP-videoframes ontvangen | 2466; 0 pakketverlies |
| Decoderframes bij direct afsluiten | 2450; WebRTC-drops 0 |
| Decoder freezeCount | 0 |
| HTML-videoframes totaal / dropped | 2450 / 250 |
| rVFC-callbacks / gemiste callbackdeltas | 2126 / 81 |
| Callbackfrequentie over 81,729 s | 26,001/s |
| `presentedFrames`-delta / frequentie | 2206 / 26,992/s |
| Callbackgat p50 / p95 / p99 / maximum | 49 / 67 / 84 / 134 ms |
| PCM-meetpunten positief / totaal | 818 / 821 |
| Ontvangen WebM | 37.294.633 bytes |

Deze tellers beschrijven verschillende stappen. De zestien frames die bij
de onmiddellijke afsluiting nog niet gedecodeerd waren, zijn niet als
getoond geteld. `requestVideoFrameCallback`-tijdstempels zijn geen
inhoudshashes. De callbackfrequentie bewijst daarom geen verlies in het
RTP-transport, en 2466 ontvangen frames bewijzen geen vloeiende 30fps-
presentatie. De bron bevat zelf circa 29,771 unieke frames/s. De ontvanger
had GPU-versnelling uitgeschakeld; CPU-affiniteit was niet expliciet gepind
en is van de inmiddels geëindigde processen niet achteraf verzonnen.

De volledige ontvangen WebM blijft gehasht op de eigen RunPod-machine;
de rapporten, encodertellers, startidentiteit en configuratie zijn ook
hashgelijk lokaal gearchiveerd. Eigen tracks, peer, browser en encoder
zijn afgesloten. De originele 490 Unreal-bestanden en B5-module zijn
vóór deze proef opnieuw gecontroleerd en onveranderd.

Aanvullend bewijs:

- `verification/vlampie-v51/rehearsal/direct-whip-gpu-candidate7-2026-12-16.json`
- `verification/vlampie-v51/rehearsal/direct-whip-consent-repair-preparation-2026-12-16.json`
- `verification/vlampie-v51/rehearsal/direct-whip-gpu-candidate8-2026-12-16.json`

De volgende runtimeproef gebruikt de gewone besloten staging-WHIP-ingang
met één publisher en een onafhankelijke LiveKit-ontvanger. Eerst kan het
bewaarde technische bestand de transportverbinding toetsen. Daarna moeten
de echte native BGRA-bron en de bestaande enige uitzendmix samen volgen.
Daarvoor zijn nog geen nieuwe rechten uitgegeven of externe publicaties
gestart. Live beeldkwaliteit, audio-eigenaarschap, bronwisselingen,
vertraging en stabiele 30fps-presentatie blijven afzonderlijke acceptaties.
