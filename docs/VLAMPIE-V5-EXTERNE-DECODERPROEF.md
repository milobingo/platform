# V5: onafhankelijke ontvangstproef vanaf de dev-VPS

## Actueel checkpoint: R4 gesloten, normale configuratie bevestigd

Staging draait definitief `8f0d8a3168d338036bc421ef290490c12381a6c7`,
release `49688491460-1`, normale configuratie
`staging-vlampie-v5-2026-12-15`.
[Exacte main-CI 49684668876](https://github.com/milobingo/platform/actions/runs/49684668876)
en [beschermde deploy 49688491460](https://github.com/milobingo/platform/actions/runs/49688491460)
zijn geslaagd. De [werkelijke eindcontrole](../verification/vlampie-v5/vervolg-2026-12-15/deployment/final-staging-normal-config.json)
bevestigt de publieke release/configuratie en een verse alleen-lezen
gegevenscontrole van 16 december 01:03:38.306 UTC: productie 1/1 en staging
11/11 oorspronkelijke shows ongewijzigd, exact vijf bekende technische
dossiers en nul R4-bestellingen. Productie bleef `d7d14958…`, release
`45229874387-1`. Alle tijdelijke R4-scopes en eigen media/eigenaarprocessen zijn
gesloten; de tijdelijke uitzendconfiguratie is niet meer actief. Dit is geen
integrale vrijgave. Voor de UI-herhaling was dezelfde bron eerst daadwerkelijk
uitgerold als [tijdelijke R4-release 49687049553-1](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-final-mobile-staging-deployment.json).

De [echte UI-herhaling op de nieuwe stagingrelease](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-post-update-ui-report.json)
is geslaagd op 320/390/1920 px: alle zes labels zichtbaar, tekst en kaarten binnen
alle bovenliggende inhoudsgrenzen, zonder writes, media-activatie of sockets.
Root heeft het [320px-monitorbeeld afzonderlijk bekeken](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-post-update-ui-root-review.json).
Dit was na mediastop een uitsluitend visuele controle, zonder nieuwe AV-claim.
De [eerdere echte verborgen mobiele bronlabels](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-observer-pre-label-fix.json)
blijven als mislukte meting bewaard. PR19 is gemerged; zijn ongewijzigde volledige
CI-poging 2 slaagde met 141/141 browserproeven en tien Chromium-tests. De
[diagnose](../verification/vlampie-v5/vervolg-2026-12-15/deployment/pr19-ci-rerun-diagnosis.json)
bewaart de eerdere 140/141-timeout en drie lokale geslaagde herhalingen; de
precieze eerste timeoutoorzaak blijft onbewezen.

De [werkelijke R4-A-oproep](../verification/vlampie-v5/vervolg-2026-12-15/calls/r4-actual-live-audio-and-return.json)
hoort afzonderlijk bij de eerdere app `f784543d83a2b6cb8d94bd2bfdbb2de526c75941`,
release `49676516521-1`. Privé-isolatie, gewone live-overgang met gedempte
presentator en verse hoorbare retour slaagden: 26 programmametingen over
7,868 s bij een achtsecondenactie, 1433 Hz op amplitude 0,08674 en 997/1877 Hz
afwezig, zonder eigen echo. Root las de retour op 1010 ms meetouderdom vóór de
gewone bevestigingen en bewuste holdvrijgave. Nul ballen, 2D en handmatige
pauze bleven behouden. De latere UI-herhaling bewijst deze audio niet opnieuw.
Vaste belspraak, naamuitspraak, magiekeuze, fysieke apparaten en volledige
operatorrepetities blijven open.

R4 is daarna [normaal gesloten en onafhankelijk gecontroleerd](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-ordinary-closure-root-verified.json).
De eerste sluitpoging weigerde vóór stop of intrekken door een ontbrekende
ESM-`createRequire`-banner; [fout en diagnose blijven behouden](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-closure-helper-packaging-failure-history.json).
De afzonderlijk beoordeelde helper `9f3d071e…` voegt uitsluitend de standaardbanner
van 109 bytes toe aan de bytegelijke `efb0495a…`-bedrijfslogica. Gewone sluiting
slaagde om 00:57:46 UTC; eigen media, eigenaar en zeven browserprocessen zijn
normaal gestopt. De [werkelijke providercontrole van 00:58:18.705 UTC](../verification/vlampie-v5/vervolg-2026-12-15/deployment/r4-final-provider-closure.json)
bevestigt uitgeschakelde ingress, nul actieve egress en programme-rooms,
verlopen leases, afwezige beperkte scopes en een voltooid gesprek met gesloten
resources. Nul ballen, handmatige pauze en geen hold bleven behouden; er zijn
geen rechten verlengd of eerdere shows verwijderd.

De [volledige offline window7-reeks](../verification/vlampie-v5-vervolg/2026-12-15/native/vsm-ab-window7.json)
voltooide 1 → 0 → 1 met Case82. Ondergrenzen van voltooide GPU-frames waren
29,909 / 29,907 / 29,870 fps; dit zijn geen ontvangen programmafps.
De initiële VSM-overflow staat in alle drie logs. Geen verbetering of
renderkandidaat is goedgekeurd of overgenomen; zie de
[bronverklaring](../unreal/DuindorpV22/V5-VSM-BRONANALYSE.md). De eerdere
R1/R2/R3-mislukkingen blijven afzonderlijk bewaard. Er is geen integrale
vrijgave of productie-uitrol.

## Ontvangergereedschap en historische R3-binding

`scripts/vlampie-v5/private-receive-probe.mjs` is een afzonderlijke technische
ontvanger. Hij publiceert geen beeld, audio, data, uitslag of spelhandeling en
laadt geen gebruikerssessie. Hij start alleen na een expliciete private
configuratie met `ready:true`. Alleen de exacte show-/markerparen uit
`scripts/vlampie-v5/private-fixture-targets.mjs` zijn toegestaan op
`https://milo-staging.dgwebservices.nl`: R1 `e3a59cb6-f6f5-4a92-aad8-24561316915c`
en de aparte R2 `c71bcd73-bc2b-4e05-b98a-34fc8b844a40`, plus de afzonderlijke
Plingo-herhaalfixture R3 `02704d1c-297c-473c-8765-0315e8a56f3d` met marker
`c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5`. Dit zijn de historische native-/decoderproeven.
De targetmap bevat inmiddels ook de afzonderlijke R4-show
`cedb402c-8da7-4b0f-87ce-b3743ab0b266` met marker
`a24da9e1-a555-45f4-9029-c2c6de0c435c`, bedoeld voor een nieuwe 2D-bel-/audioproef.
Daarvoor is de hierboven gekoppelde technische A-bel-/retourmeting werkelijk
uitgevoerd; de afzonderlijke 2D-route gebruikt geen native machine of GPU-grant.
Een vermelding in de targetmap geeft geen recht.
De ontvangermachtiging
moet voor de gekozen show zijn uitgegeven. Productie, verwisselde markers en
andere shows worden afgewezen. Dit is geen capaciteitsproef en geen fysieke OBS-, Chromecast- of
AirPlay-meting.

R3 heeft één nieuwe Plingo-vollekaartronde en vier nieuwe codes, met dezelfde
fictieve accounts en kindprofielen. R1 en R2 blijven inclusief hun uitslagen en
kaarten aan de bewaarde hashes gebonden. De private hostroot is
`/var/lib/milobingo-v5-private-broadcast-r3`, de GPU-runtime
`/tmp/vlampie-v5-staging-broadcast-20261215-r3` en het beschermde configuratie-ID
`staging-vlampie-v5-broadcast-r3-2026-12-15`. Dit pakket is inmiddels werkelijk
geactiveerd op stagingrelease `b20c23a785c144cc70b06c87796078d62de621ab`
(`49647614532-1`). De functionele R3- en ontvangen Grand-proeven
hieronder horen bij die appversie. Inmiddels is dezelfde beschermde R3-config
werkelijk geactiveerd met `fd56eb04b2b88e3694cbd4b8ec5036c8eebe8f75`
(`49662940351-3`), na twee bewaarde weigeringen vóór activatie. De
[nieuwe gewone observer](../verification/vlampie-v5/vervolg-2026-12-15/r3-observer-final-fd56-actual.json)
verifieert die release, behoud van de oorspronkelijke eigenaar en alleen-lezen
320/390/1920. De 320px-monitor heeft nog een afzonderlijk vastgelegd
clippingprobleem; de echte foutfase van de monitor is alleen lokaal getest. Zie [releasebewijs](../verification/vlampie-v5/vervolg-2026-12-15/r3-staging-deployment.json).
Een toegelaten target of voorbereide configuratie bewijst afzonderlijk geen
mediaproef. De [uitgevoerde R3-eindbeeldproef](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/r3-static-finale-av60.json)
is uitdrukkelijk geen bewegende Plingo- of fysieke apparaatproef.
Zie [de afzonderlijke Plingo-herhaalproef](VLAMPIE-V5-PLINGO-HERHAALPROEF.md).

## Status na de R3-afsluiting

R3 is normaal gesloten en zijn oorspronkelijke vervaltijd is verstreken zonder
verlenging. De
[fd56-live-herproef is niet uitgevoerd](../verification/vlampie-v5-vervolg/2026-12-15/calls/r3-fd56-call-retest-cutoff.json).
Alle hierboven en hieronder genoemde ontvangen R3-AV-beelden horen bij de
daadwerkelijke b20-proeven; de latere fd56-observer en adapterherstel zijn geen
nieuwe decoder-, live-audio- of bewegende Plingo-meting.

De [normale eigen procesafsluiting](../verification/vlampie-v5-vervolg/2026-12-15/native/r3-final-native-cleanup.json),
[490/36/26-bestandscontrole](../verification/vlampie-v5-vervolg/2026-12-15/native/originals-after-r3-final.json)
en [databasecontrole vóór R4](../verification/vlampie-v5-vervolg/2026-12-15/native/r3-final-database-preservation.json)
zijn afzonderlijk vastgelegd. De
[f42-hosthelperupdate](../verification/vlampie-v5-vervolg/2026-12-15/native/historical-bundle-helper-update.json)
veranderde alleen de gepinde helper, entry en sudoers. Zij behield beleid,
alle vijf bestaande bundels en actieve release en startte geen app of media.
Historische hashvalidatie van een verlopen pakket verandert zijn runtimeverval
niet.

R4 heeft een eigen configuratiepakket met afzonderlijke vervaltijd:
16 december 2026 01:16:40.154 UTC. De hierboven genoemde appuitrol is werkelijk
bevestigd. De hierboven gekoppelde hoorbare A-bel-/retourmeting is apart
uitgevoerd; nieuwe latency-, continuïteits- en capaciteitscijfers volgen
uitsluitend uit hun eigen daadwerkelijke proeven. Zie
[de actuele besloten proefstatus](VLAMPIE-V5-BESLOTEN-UITZENDPROEF.md#afsluiting-r3-en-huidige-grens).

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

## Gewone tweede tab via bestaande CDP-eigenaar

`scripts/vlampie-v5/private-owner-context.mjs` bevat de aparte, pure tabhelper
voor de besloten operatorproeven. `connectOverCDP` kan verschillende echte
Chromiumcontexten als één Playwrightcontext voorstellen; daarom is
`owner.context().newPage()` geen bewijs dat de nieuwe tab dezelfde aanmelding
heeft. De helper accepteert uitsluitend het exacte stagingtarget/eigenaarspaar
en de normale V5-ownerroute. Hij leest de echte `browserContextId`, telt de
stagingcookies zonder hun inhoud door te geven, maakt `about:blank` expliciet in
die bestaande context en controleert ID en cookieaantal opnieuw. Hij kopieert of
wijzigt geen aanmelding en start geen navigatie, media of regieactie. De aanroeper
moet eerst de bestaande netwerk-/socketguards installeren en mag daarna pas
navigeren. Sluit uitsluitend de nieuwe tab.

Controleer met `node --test tests/vlampie-v5-owner-context.test.mjs` en de bestaande
browsergroep `tests/vlampie-v5-browser-attach.test.mjs`. De echte lokale
Chromiumregressie gebruikt twee synthetische contexten en onderschept alle
documenten vóór navigatie; zij bewijst geen stagingobserver, appautorisatie of
uitzending. Zie [diagnose](../verification/vlampie-v5/vervolg-2026-12-15/r3-observer-context-diagnosis.json)
en [lokale regressie](../verification/vlampie-v5/vervolg-2026-12-15/r3-observer-context-chromium-regression.json).


## Werkelijk ontvangen Grand-venster

De [nieuwe bewuste Grand-cyclus](../verification/vlampie-v5/vervolg-2026-12-15/r3-grand-new-bounded-attempt-actual.json)
en [onafhankelijke 60 s RTC/HLS-ontvangst](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/r3-grand-cycle-av60.json)
zijn werkelijk uitgevoerd op b20/gen3, met nieuwe move-ID en bewaarde oude
mislukte poging. De opname omvat de echte TAKE/pauze/hervat/annulering en
statische intervallen. Recente PCM en NTP-gecontroleerde latentie slaagden;
RTC had één 195 ms freeze en HLS één herstelde 533 ms hapering. Dit is geen 45 of
60 s ononderbroken beweging en geen exact 30fps-bewijs. De coördinator zag in
[echte ontvangen frames](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/r3-grand-received-visual-review.json)
ook de nog onopgeloste native VSM-overflowwaarschuwing; een geslaagde
transportmeting is geen visuele kwaliteitsvrijgave.
