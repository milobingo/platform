# V5.1: kandidaat voor beperkte pixeluitlezing

Status: CPU-pixels, CPU-componentmeting en een echte offline DEV-browservergelijking
zijn uitgevoerd. De kandidaat is niet gebruikt door de bestaande stagingrepetitie.
De actieve v4-helper en zijn browsers blijven ongewijzigd. Lagere browserkosten
zijn gemeten;30fps of winst in de echte uitzendketen is hiermee niet bewezen.

## Wijziging en begrenzing

`scripts/vlampie-v51/private-full-strip-candidate.mjs` is een afzonderlijk,
expliciet opt-in startpunt. Alleen de twee afzonderlijke besloten fullshow-fixtures
`BROADCAST_READY_FULL_GAME` (`25adab81-caf4-4f25-b6c0-2cc3a30ba93a`) en
`BROADCAST_READY_FULL_R2_GAME` (`ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6`) op
`https://milo-staging.dgwebservices.nl` kunnen dit gebruiken. De normale
`runPrivateProgramme()` blijft standaard het bestaande pad gebruiken. De browser
controleert aanvullend de bestaande publisher-identiteit en het expliciete
profiel `vlampie-v51-full-strip-v1`. Alle bestaande configuratie-, grant-,
sessie-, ontvangst- en ACK-controles blijven gelden.

De kandidaat gebruikt twee afzonderlijke scratch-canvassen:

| Controle | Bestaand pad | Kandidaat |
| --- | --- | --- |
| Tijdcode, maximaal eenmaal per seconde | Kopie van 1280 × 720, uitlezing van rij 680 | Kopie van precies rij 680 naar 1280 × 1 |
| Bronmarker bij een ontvangstcontrole | Kopie van 1280 × 720, uitlezing van pixel (96, 612) | Kopie van precies pixel (96, 612) naar 1 × 1 |

Dezelfde 64 bitcentra, RGB-drempels en canonieke CRC16-decoder bepalen de
tijdcode. Dezelfde bronpixel en drempels bepalen `2d`, `3d` of onbekend. Een
afwijkende videomaat wordt geweigerd. De kandidaat schrijft uitsluitend naar de
scratch-canvassen: programmabeeld, programme-canvas, videotracks, bitrate,
framerate, encoder, audio, browserrechten en geldigheid van ontvangstbewijs
veranderen niet. De exacte UUID/marker/runtime-tuples staan gedeeld in
`scripts/vlampie-v51/full-native-targets.mjs`. De nieuwe tuple verlengt geen
bestaande machtiging en activeert de kandidaat niet automatisch. Andere
profielen blijven het bestaande pad gebruiken.

Dit verkleint de aangevraagde kopie naar 1280 of 1 pixels. Het bewijst niet dat
de browser of GPU intern alleen die pixels converteert of terugleest. Alleen de
onderstaande afzonderlijke proef kan de werkelijke kosten aantonen.

## Uitgevoerde controle

```text
node --test tests/vlampie-v51-programme-pixel-readback.test.mjs
node --check scripts/load/browser-probe.mjs
node --check scripts/vlampie-v5/private-programme.mjs
node --check scripts/vlampie-v51/private-full-strip-candidate.mjs
```

Zes tests geslaagd met `@napi-rs/canvas`, zonder Chromium, GPU, mediasessie,
uitzending of API-verzoek. De tests vergelijken werkelijk getekende pixels voor
zes tijdcodes, een beschadigde CRC, bronkleuren op de bestaande grenswaarden,
afwijkende maten en de bestaande TAKE-bewijspolitiek bij vers, oud en verkeerd
bronbeeld. Een hashcontrole bevestigt dat de bronpixels gelijk blijven. Een
rechthoekcontrole bevestigt dat uitsluitend de afgesproken rij en pixel worden
gekopieerd en uitgelezen. Productie en de eerdere Plingo-fixture kunnen de
opt-in niet gebruiken.

Deze CPU-tests zijn geen browser-, decodeer- of prestatietest.

## Uitgevoerde begrensde DEV-microproef

```bash
node scripts/vlampie-v51/video-pixel-readback-cpu-bench.mjs \
  --execute-dev-cpu-only \
  verification/vlampie-v51/native/pixel-readback-dev-cpu-abba.json
```

Deze afzonderlijke proef is werkelijk uitgevoerd op DEV met CPU-canvas, zonder
browser, decoder, netwerk of GPU. A is de bestaande volledige kopie; B is de
kandidaat. Per componentpaar wordt één CRC en één bronmarker uit dezelfde
1280 × 720-proefpixels gelezen. Vier reeksen van32 componentparen, met50ms
wachttijd tussen paren, duurden samen6,989s. Het proces gebruikte223,858ms CPU,
gemiddeld circa3,2% van één core. Dit belastte geen RunPod-proces.

| Reeks | Paar p50 | Paar p95 | Maximum |
| --- | --- | --- | --- |
| A1 |2,692ms |5,941ms |6,401ms |
| B1 |0,257ms |0,377ms |0,405ms |
| B2 |0,248ms |0,316ms |0,421ms |
| A2 |1,089ms |1,770ms |2,300ms |

Alle128 uitkomsten kwamen overeen met de canonieke CRC en bronmarker. De
bronpixelhashes bleven gelijk. Het verschil tussen A1 en A2 laat tevens
opwarming/cachevariatie zien. Dit is bewijs van lagere kosten voor deze
CPU-component, niet van winst in Chromium, de GPU, videodecodering of de echte
uitzending. Het simuleert niet de werkelijke frequentie van ontvangstcontroles.

De reproduceerbare browserfile-harness staat in
`scripts/vlampie-v51/video-pixel-readback-file-bench.mjs`. Hij accepteert
uitsluitend de gepinde fictieve MP4 hieronder, werkt
alleen op DEV na expliciete postshow-vrijgave en gebruikt softwaredecodering,
geen GPU. De server bindt uitsluitend aan loopback; de browser blokkeert andere
bestemmingen. Er zijn geen show-, grant-, API-, publisher- of ACK-paden.

```bash
node scripts/vlampie-v51/video-pixel-readback-file-bench.mjs \
  --after-show-cpu-browser \
  /absoluut/pad/naar/de/gecontroleerde/fictieve-video-candidate.mp4 \
  /nieuwe/lokale/proefmap/readback-file-abba.json
```

De positieve CPU-proef en de afzonderlijke helperguards hebben eigen gerichte
tests. De browserharness houdt HTML-videocounters, rVFC-callbacks,
`metadata.presentedFrames`, processingDuration, readbackduur en long tasks apart.
Een ontbrekende RTP-decoderstatistiek wordt niet ingevuld of afgeleid uit
callbacks. Dezelfde daadwerkelijk gedecodeerde eindpixels worden buiten de
timingmeting met beide readers vergeleken. De ongestempelde MP4 levert normaal
geen bruikbare CRC/bronmarker: dat wordt niet als geslaagd uitzendbewijs gemeld.

## Werkelijke offline DEV-browserproef

Op16december2026 van14:06:43.003 tot14:12:18.058UTC is de volledige A–B–B–A-proef
uitgevoerd met Chromium156.0.8078.4. De originele fictieve MP4 is via begrensde
private MCP-blokken naar een nieuwe0600 DEV-kopie overgebracht. Bron en kopie
waren vóór en na exact36.006.392bytes/SHA`628c5cf966281400f8a0537cbfe30d87d8ea0e59451a087b52a72000a1b310e1`.
Geen publiek endpoint is toegevoegd en er is geen live showverbinding gebruikt.
GPU en versnelde videodecodering waren uitgeschakeld; de hele procesboom was
met `taskset -c 0` tot één CPU-core begrensd. Alle vier reeksen speelden het
volledige bestand van82,833333seconden met snelheid1 af.

| Reeks | CRC p50/p95 | Bronmarker p50/p95 | HTML totalVideoFrames / droppedVideoFrames | rVFC-callbacks |
|---|---|---|---|---|
| A1 |5,5/11,0ms |8,7/16,5ms |2466/265 |2201 |
| B1 |4,4/7,5ms |4,2/5,9ms |2466/263 |2202 |
| B2 |4,3/6,9ms |4,1/5,1ms |2466/263 |2203 |
| A2 |4,9/8,6ms |9,4/14,3ms |2466/265 |2201 |

Deze meting toont lagere kosten van de beperkte browseruitlezing. Het verschil
in gepresenteerde beelden is klein: twee minder gerapporteerde drops per B-run.
De eerdere R1-filmexport gebruikte parallel meerdere andere CPU-cores tijdens
A1 en mogelijk het begin van B1; bij een read-only procescontrole om14:08:28.137UTC
was die export-PID weg. B2 en A2 leveren dezelfde richting zonder die export,
maar deze reeks blijft als deels belaste meting gelabeld. Geen GPU-conclusie
of winst bij echte WebRTC-/HLS-ontvangst wordt daaruit afgeleid.

Alle vier runs controleerden de daadwerkelijk gedecodeerde eindpixels met beide
readers en kregen dezelfde uitkomst. CRC en bronmarker waren onbekend, zoals bij
de ongestempelde bron verwacht. Dat is geen ontvangen-TAKE-bewijs. HTML-counters,
rVFC-callbacks en `metadata.presentedFrames` blijven afzonderlijke metingen; een
RTP-decoderstatistiek ontbreekt. Er zijn geen waargenomen long tasks. De maximale
rVFC-tussenpozen waren283,3/250,0/250,1/300,0ms. De kandidaat maakt dit bestand
of de echte uitzending daarmee niet tot een bewezen30fps-route.

De volledige feitelijke browsercounters staan in
`verification/vlampie-v51/native/pixel-readback-dev-browser-abba-contended.json`
(SHA`a5678b35c2105e8cb7c56505e9fcb9ff0b75d0e90deaf5066917e131e8c00287`),
met afzonderlijke duiding in `pixel-readback-dev-browser-abba-summary.json`.
De actieve v4-helper is niet gewijzigd of herstart. Een nieuwe volledige
ontvangstproef blijft nodig voordat de kandidaat als verbetering van de
uitzendketen kan worden gepresenteerd.

## Schone herhaling na de filmexport

Om de gemelde exportoverlap uit te sluiten is dezelfde proef daadwerkelijk
herhaald van14:13:36.800 tot14:19:11.718UTC. Het bestand, browserprofiel,
softwaredecodering, afspeelsnelheid1, loopbackserver en volledige procesaffiniteit
op core0 waren gelijk. De eerdere export was aantoonbaar afgelopen vóór alle
vier reeksen. Kleine bronbuilds en gerichte tests waren afzonderlijk op core1
begrensd. Er zijn geen renderer-, provider- of livebrowserprocessen gewijzigd.

| Reeks | CRC p50/p95 | Bronmarker p50/p95 | Gemeten CRC+markertijd totaal | HTML total / dropped | rVFC-callbacks |
|---|---|---|---|---|---|
| A1 |4,8/7,9ms |7,7/11,4ms |1737,1ms |2466/263 |2202 |
| B1 |4,3/6,2ms |5,8/9,1ms |1293,7ms |2466/263 |2203 |
| B2 |4,3/6,6ms |4,5/8,9ms |1144,8ms |2466/263 |2202 |
| A2 |4,8/8,7ms |7,0/10,3ms |1656,3ms |2466/263 |2203 |

De gemiddelde totale gemeten observerkosten namen circa28,1% af. Alle vier
runs hadden hetzelfde gerapporteerde dropaantal. Er is **geen bewezen FPS-winst**:
de callbacks en presentatiecounters bleven vrijwel gelijk. De daadwerkelijke
eindpixeluitkomsten waren opnieuw4/4 gelijk en opnieuw onbekend voor de
ongestempelde CRC/bronmarker. De grootste rVFC-tussenpoos was circa250ms; er
waren geen waargenomen long tasks. De invoerhash bleef vóór en na gelijk.

Bewijs: `verification/vlampie-v51/native/pixel-readback-dev-browser-abba-clean.json`,
SHA`95ec58351d18aad0aa6769bd9a6da6bb3cf2d502a5731e4655607ca25096b653`,
met afzonderlijke duiding in `pixel-readback-dev-browser-abba-clean-summary.json`.
De eerste, deels belaste reeks is apart bewaard. Deze schone browserproef
rechtvaardigt verder testen van de expliciete R2-opt-in met dezelfde
pixel-/bewijsregels; de echte RTP-, decodeer-, programma- en nativecounters
moeten bij die nieuwe ontvangstproef alsnog afzonderlijk worden gemeten.
Er wordt geen30fps-garantie, GPU-winst of geslaagde livebronwissel aan ontleend.

## Herhalen na vrijgave van de show

Voer dit pas uit nadat de lopende volledige opname en repetitie zijn afgerond
en de eigenaar van de runtime de machine heeft vrijgegeven. Sluit niet aan op
de actieve browsers. Start geen Unreal, WHIP, LiveKit, officiële onthulling of
showrunner voor deze proef. Gebruik een nieuwe lokale proefmap en een nieuwe
browser zonder account, cookies, tokens, netwerkbestemmingen of servicecalls.

Het bestaande fictieve, geïsoleerde native proefbestand is beschikbaar als
vergelijkingsbron:

```text
/tmp/vlampie-v51-video-B4-nanite-B-20261216/codec-nvenc/video-candidate.mp4
SHA-256: 628c5cf966281400f8a0537cbfe30d87d8ea0e59451a087b52a72000a1b310e1
```

De eerdere werkelijke bestandsdecode staat in
`verification/vlampie-v51/native/55febab4-B-codec-nvenc-actual-decode-result.json`:
1280 × 720 H.264, 82,833333 seconden, 2466 gedecodeerde frames en 2466 unieke
framehashes. Het betreft een stille lokale componentproef met fictieve
geometrie, geen ontvangen uitzending en geen officiële staginguitslag. De
Nanite-B-beeldvariant is als livekandidaat afgewezen; het bestand dient hier
uitsluitend als identieke bewegende decodeerbron.

Dit bestand bevat geen canonieke programme-tijdcode of bronmarker. Gebruik het
daarom voor de decodeer- en callbackvergelijking, niet als vals positief
tijdcodebewijs. Maak voor de pixelgelijkheid desgewenst daarnaast een duidelijk
gelabelde lokale testafgeleide met de canonieke CRC-strook en bronmarker over
dezelfde fictieve frames. Bewaar het invoerbestand. Behoud elke invoer-PTS en
iedere framevolgorde; geen `-r`, interpolatie, duplicatie of weglaten van frames.
Leg de afleiding, frameaantallen, PTS, uitvoerhash en gebruikte codec vast en
gebruik exact hetzelfde afgeleide bestand voor A en B. Een offline mediaklok is
geen verse UTC-uitzendtijd: vergelijk de gedecodeerde waarde met de verwachte
framewaarde, zonder de echte ontvangst- of ACK-policy te versoepelen.

1. Verifieer eerst de invoerhash en leg de daadwerkelijke browser-, GPU-,
   driver- en decoderinstellingen vast. Gebruik voor beide varianten dezelfde
   1280 × 720-speler, afspeelsnelheid 1, browserargumenten en observatiefrequentie.
   Houd Unreal, extra publishers en recorders uit. Lees de bron lokaal via een
   tijdelijk loopbackpad; geen externe verzoeken.
2. A gebruikt de bestaande volledige kopie voor de tijdcode en bronmarker. B
   gebruikt uitsluitend de nieuwe pure rij- en pixelreaders. Laat de echte
   native afspeeltiming intact. Wissel de volgorde A–B–B–A, met gelijke
   opwarmtijd en per run het volledige bestand. Maak browserprocessen tussen
   runs schoon; wijzig gedurende de vergelijking geen GPU-, kwaliteits- of
   encoderinstellingen.
3. Registreer per run afzonderlijk: `getVideoPlaybackQuality().totalVideoFrames`
   en `droppedVideoFrames`, `requestVideoFrameCallback`-aanroepen,
   `metadata.presentedFrames`, `mediaTime` en `processingDuration` wanneer de
   browser die werkelijk levert. Meet de eigen callback- en readbackduur met
   `performance.now()`, plus long tasks en eigen CPU/RSS/GPU-belasting. Vermeld
   ontbrekende velden als ontbrekend. Tel callbacks niet als gedecodeerde of
   unieke beelden; gebruik daarvoor de decodeer- en bestandsmetingen.
4. Vergelijk bij dezelfde frame-PTS de uitgelezen CRC/tijdcode en bronmarker,
   inclusief onbekende en beschadigde gevallen. Voor de ongestempelde bron zijn
   onbekende CRC/marker te verwachten. Vergelijk de programmabronpixels en
   bestandshashes vóór en na; de observer mag ze niet wijzigen. Rapporteer per
   variant p50/p95/max readback- en callbacktijd, dropaantallen en het verschil
   tussen decode, presentatie en callbacks.
5. Neem de kandidaat alleen verder als alle pixel- en bewijsuitkomsten gelijk
   zijn en de herhaalde vergelijking een concrete verbetering zonder extra
   drops of beeldverlies toont. Anders behoudt de normale helper zijn huidige
   gedrag. Zelfs een succesvolle lokale proef bewijst nog geen 30 unieke
   beelden per seconde in de volledige uitzendketen; daarvoor blijft een nieuwe
   afzonderlijke echte ontvangstproef nodig.

Het lokale bronbestand bevat gemiddeld circa 29,77 frames per seconde. De
`r_frame_rate=30/1`-metadata maakt dit geen bewijs van 30 unieke beelden per
seconde. Rapporteer bij deze proef de werkelijke aantallen en tijden.
