# Begrensde native-beeldpipeline

De besloten stagingpublisher haalt één volgende native frame op terwijl het huidige JPEG-beeld wordt gedecodeerd. Er blijft maximaal één fetch en één decode actief, met één wachtend resultaat. De framevalidatie, show/epoch/build-binding, bron-TAKE en bestaande audio-eigenaar blijven van toepassing. Stoppen annuleert de fetch; een oude browserrun kan geen laat gedecodeerd beeld toepassen. Een decode die intussen te oud is geworden of bij een andere actuele epoch hoort, wordt gesloten.

De publisher start Chromium met expliciete uitschakeling van background timer throttling, renderer backgrounding en occluded-window backgrounding. Dit verandert geen spelklok, treksnelheid, regierechten of native camera.

Gerichte controles:

```sh
node --test tests/vlampie-v5-native-prefetch.test.mjs tests/vlampie-v5-native-prefetch-browser.test.mjs tests/vlampie-v5-programme-capture.test.mjs tests/vlampie-v5-programme-bundle.test.mjs tests/vlampie-v5-programme-transport.test.mjs tests/vlampie-v5-private-receive-probe.test.mjs
```

De Chromiumvergelijking gebruikt herkenbaar synthetisch 1280×720 JPEG-beeld, 40 ms aangebrachte fetchvertraging en 35 ms aangebrachte decodevertraging, zonder echte peer/publicatie. Op 15 december 2026 duurden 16 frames serieel circa 1391 ms en met prefetch circa 786 ms. Dit bewijst overlap en de begrenzing; het is geen meting van de echte Unreal-uitzending. Een tweede uitgevoerde browsertest laadt de werkelijke publishermodule met een lokale stub-peer en stopt midden in een decode: de bitmap wordt gesloten en geen native frame wordt bevestigd. Een derde laadt de echte receiver-SDK-bundle via een Buffer-response zonder een mediasessie te starten.

Echte bron-FPS moet na inzet worden afgeleid uit de toename van `nativeFrames` over een gemeten duur. `framesEncoded`, een 30-fps canvas of een 30-fps HLS-transcode bewijst geen 30 unieke Unreal-beelden per seconde. De echte externe proef vóór deze aanpassing staat in `verification/vlampie-v5/vervolg-2026-12-15/external-decoder-partial.json`: 60,259 seconden 720p-weergave, RTC 22,95 decode-fps en HLS 29,29 decode-fps. Geluid was in de warmup aantoonbaar aanwezig, maar bleef tijdens die meetduur stil; de volledige audiogate is daarom terecht niet geslaagd. De klokgrens was te breed om de RTC-doelstelling van maximaal één seconde te bewijzen. De proef moet met het normale testgeluid binnen de meting worden herhaald.
