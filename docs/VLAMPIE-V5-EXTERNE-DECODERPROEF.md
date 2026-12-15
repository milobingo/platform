# V5: onafhankelijke ontvangstproef vanaf de dev-VPS

`scripts/vlampie-v5/private-receive-probe.mjs` is een afzonderlijke technische
ontvanger. Hij publiceert geen beeld, audio, data, uitslag of spelhandeling en
laadt geen gebruikerssessie. Hij start alleen na een expliciete private
configuratie met `ready:true`. Alleen de drie exacte show-/markerparen uit
`scripts/vlampie-v5/private-fixture-targets.mjs` zijn toegestaan op
`https://milo-staging.dgwebservices.nl`: R1 `e3a59cb6-f6f5-4a92-aad8-24561316915c`
en de aparte R2 `c71bcd73-bc2b-4e05-b98a-34fc8b844a40`, plus de afzonderlijke
Plingo-herhaalfixture R3 `02704d1c-297c-473c-8765-0315e8a56f3d` met marker
`c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5`. De ontvangermachtiging
moet voor de gekozen show zijn uitgegeven. Productie, verwisselde markers en
andere shows worden afgewezen. Dit is geen capaciteitsproef en geen fysieke OBS-, Chromecast- of
AirPlay-meting.

R3 heeft één nieuwe Plingo-vollekaartronde en vier nieuwe codes, met dezelfde
fictieve accounts en kindprofielen. R1 en R2 blijven inclusief hun uitslagen en
kaarten aan de bewaarde hashes gebonden. De private hostroot is
`/var/lib/milobingo-v5-private-broadcast-r3`, de GPU-runtime
`/tmp/vlampie-v5-staging-broadcast-20261215-r3` en het beschermde configuratie-ID
`staging-vlampie-v5-broadcast-r3-2026-12-15`. Dit pakket is verzegeld maar op dit
controlepunt nog niet als stagingconfiguratie gedeployd. Een toegelaten target
of voorbereide ontvangerconfiguratie bewijst geen uitgevoerde R3-mediaproef.
Zie [de afzonderlijke Plingo-herhaalproef](VLAMPIE-V5-PLINGO-HERHAALPROEF.md).

## Voorwaarden

De bevoegde regie/rootprocedure bereidt de besloten bron en de bestaande
HLS-feed voor. Zij maakt kort voor de proef twee beperkte ontvangerrechten:
een LiveKit-viewer-JWT met uitsluitend abonneren en een private v2-HLS-link voor
een toegelaten fictief gezin. De ontvangermachtiging, show-ID, account-ID,
uitzendgeneratie en vervaltijd moeten bij elkaar passen. De scriptcontrole
leest de JWT-claims; de echte LiveKit-server controleert de handtekening tijdens
verbinden. De client bevat geen providersleutel, producergrant, streamkey,
aanmeldcookie of accountwachtwoord.

De verbinding gebruikt de publieke staginghost en normale WebRTC-onderhandeling,
niet de Tailscale-mediaroute. DNS moet uitsluitend naar de eerder gecontroleerde
VPS-adressen `128.140.93.95` en/of `2a01:4f8:c015:60a6::1` wijzen. Het script
gebruikt de in het project vastgelegde Playwright/Chromium- en SDK-versies.

De configuratie is een eigen canoniek bestand met mode 0600. De uitvoermap is
een nieuwe, nog niet bestaande map onder een private bovenmap. Een voorbeeld
zonder geldige rechten:

```json
{
  "format": "vlampie-v5-private-receive-v1",
  "origin": "https://milo-staging.dgwebservices.nl",
  "ready": true,
  "testOnly": true,
  "realParticipants": 0,
  "gameId": "c71bcd73-bc2b-4e05-b98a-34fc8b844a40",
  "fixtureMarker": "3b70dfde-5f99-4001-a3eb-9bc5b91137d6",
  "generation": 1,
  "broadcastGeneration": "00000000000000000000000000000000",
  "viewerAccountId": "f9ac0e4b-4e4f-4b33-8ec9-1ff0a78f7394",
  "expiresAt": 0,
  "seconds": 60,
  "workDirectory": "/private/v5/new-external-receive",
  "viewer": {
    "url": "wss://milo-staging.dgwebservices.nl",
    "token": "REPLACE_WITH_SHORT_LIVED_READ_ONLY_VIEWER_TOKEN",
    "publisherIdentity": "programme-c71bcd73-bc2b-4e05-b98a-34fc8b844a40"
  },
  "hls": {
    "url": "https://milo-staging.dgwebservices.nl/api/broadcast/hls/REPLACE_WITH_PRIVATE_V2_CAPABILITY/live.m3u8"
  },
  "referenceSegmentSeconds": 1
}
```

`generation` is de integer van de regiesessie; `broadcastGeneration` is de
32-cijferige hexwaarde `n` uit de uitzend-/HLS-status. De account-ID moet een van de twee vaste fictieve gezinsaccounts zijn en exact
de private HLS-claim `a` zijn. De HLS-link verloopt binnen maximaal vijf minuten;
de meetduur plus opstartmarge moet binnen de configuratievervaltijd passen.
Een technische rookproef kan 20–90 seconden duren. Gebruik voor het uiteindelijke
decoderbewijs minimaal 60 seconden. Plan gewone hoorbare testcues tijdens warmup
en opnieuw tijdens de meting, waaronder in de laatste twintig seconden; stil
audio-RTP is geen positieve PCM-controle. Een 120s-bronproef kan een 60s-decoderproef
omvatten zonder de korte kijkmachtiging te verlengen. Deel de rechten via een lokaal bestand,
nooit via stdout, Git, screenshots of chat.

```bash
node scripts/vlampie-v5/private-receive-probe.mjs /private/v5/receive.json
```

De maker levert `ready:true` pas wanneer de echte bron klaarstaat. De probe
start of stopt die bron niet. SIGINT/SIGTERM sluit uitsluitend zijn eigen
ontvangers en browser. De configuratie blijft bruikbaar als bewijsinput tot
intrekking of verval; een nieuwe poging krijgt een nieuwe uitvoermap.

## Wat wordt werkelijk gemeten

Eén externe Chromium-pagina ontvangt WebRTC en één ontvangt HLS. Beide gebruiken
de bestaande `browser-probe.mjs`, de bestaande tijdcode en HLS-diagnostiek. Een
derde, gepaceerde HTTP-ontvanger volgt de liveplaylist en haalt segmenten op hun
normale kijktempo op; hij telt niet als echte decoder. Een verse browsercontext
heeft geen cookies. Een netwerkguard weigert POST/andere schrijfmethoden,
aanmeldcookies, andere domeinen en andere HLS-capabilities. Signalling mag
uitsluitend met exact het eigen beperkte viewer-token via `/rtc` of `/rtc/v1`.

Het rapport bevat onder meer:

- Echt gedecodeerde 1280×720-frames, gemeten frames per seconde en extra gedropte
  frames; 30 fps is een profielinstelling totdat de gemeten snelheid dit staaft.
- Gedecodeerde PCM via de bestaande analyser: verse monsters, positieve RMS en
  leeftijd van de laatste positieve PCM. Alleen een audiotrack of RTP-bytes is
  geen geslaagde geluidsproef.
- Ontvangen WebRTC-mediabitrate, transporttype, pakketverlies, reconnects,
  RTC-freezetellers en onafhankelijk gemeten gaten tussen zichtbare frames.
- HLS-events, afspeel-/bufferstatus, playlist- en segmentcontinuïteit en de
  werkelijk aangetroffen segmentduur.
- p50/p95 van werkelijk gedecodeerde tijdcodes, met afzonderlijke status van de
  klokcontrole en de vertragingsdoelen.

De eigen frame-observatie registreert ook gaten vanaf 100 ms. Daardoor kan een
korte hapering worden gerapporteerd die buiten de oudere 3s-stallteller valt.
Een gap bewijst op zichzelf niet of netwerk, decoder, bron of testmachine de
oorzaak is; alle bijbehorende tijdstippen blijven in het rapport.

Per echte decoder worden een begin-/eindscreenshot en een begrensde technische
WebM-opname van werkelijk ontvangen, gedecodeerd beeld en audio gemaakt. De
opname is afzonderlijk gecodeerd als VP8/Opus; het rapport vermeldt de inkomende
codec apart. De chunks worden in volgorde geschreven en de laatste chunk is
afgewacht vóór sluiten. Elke opname heeft een grens van 32 MiB. Dit bewijst
softwareontvangst op deze dev-VPS, geen hoorbaarheid op een fysieke tv.

## Klokken en historische vergelijking

Voor een geverifieerde vertraging tussen RunPod en dev-VPS is een echte
klokmeting nodig. Een optioneel `clock`-object kan een recent vastgelegde
UTC-roundtripmeting bevatten:

```json
{
  "method": "bounded-utc-roundtrip",
  "measuredAt": 0,
  "sourceOffsetLowerMs": -10,
  "sourceOffsetUpperMs": 10
}
```

De offset is **bronklok minus ontvangerklok**. Het rapport voegt deze marge aan
de ontvangen tijdcodes toe en toetst de bovengrens van p95 aan 1000 ms voor
WebRTC en 8000 ms voor HLS. Zonder werkelijke klokmeting blijven de ruwe
tijdcodes zichtbaar; `clockVerified:false` en de latencytarget wordt niet als
geslaagd geclaimd. NTP op alleen de dev-VPS verifieert de RunPod-klok niet.

De eerdere hapering van circa 842 ms staat bij
[`mixed-one-second-r4`](LIVEKIT-FIREWALL-HERTEST-2026-11-22.md), met 1s-segmenten,
720p30, H.264 1186 kbit/s en audio 64 kbit/s. Het eerdere 2s-profiel is een andere
proef. Deze korte onafhankelijke ontvangstproef gebruikt hetzelfde mediaprofiel
en registreert de echte segmentduur. Zij herhaalt geen 150+50-kijkersbelasting
en bewijst daarom geen gewijzigde maximale capaciteit of gelijk gebleven
belastingscondities.


Als UDP bereikbaar is, kan `private-clock-ntp.py` op beide eigen machines drie
read-only NTPv4-replies van dezelfde vaste publieke tijdbron meten. Er wordt
geen systeemklok ingesteld. Het bewijs bewaart de volledige 48-byte-pakketten,
peer, versie, mode, leap, stratum, precision, originate-match en vier tijden.
Ongeldige replies, Kiss-o'-Death, verkeerde oorsprong, klokstappen en ongeldige
afstanden worden geweigerd. Node controleert de pakketvelden en berekeningen
opnieuw met `private-clock-bounds.mjs`.

De berekening gebruikt `offset=((T2−T1)+(T3−T4))/2` en
`RTT=(T4−T1)−(T3−T2)`. De marge omvat halve RTT, root-delay/dispersion,
tijdstempelprecisie en conservatieve drift. Bron-minus-dev volgt uit het
verschil van beide offsetintervallen, zonder gunstige samples te middelen.
Dit volgt [IETF RFC 5905, §§8–11.2](https://www.rfc-editor.org/rfc/rfc5905.html).
De methode heet `bounded-ntp-common-source`; NTP is hier **niet geauthenticeerd**.
De marge veronderstelt de juistheid van de gerapporteerde publieke tijdbron,
niet een cryptografisch bewezen UTC-klok. Bij een ongeldige reply of geblokkeerde
UDP blijft de eerdere conservatieve roundtripmethode gelden.
