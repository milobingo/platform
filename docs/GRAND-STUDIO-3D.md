# Milo Grand Studio V2 — platformregie

## Ingang en verantwoordelijkheden

Open een opgeslagen Milo-show en kies **3D-regie**. De directe link is
`/#/live3d/<show-UUID>`; **2D-regie** gebruikt `/#/live/<show-UUID>`. De show-ID
wordt via de eigen, geautoriseerde showlijst hersteld. Een andere werkruimte
openen of vernieuwen wijzigt de programmabron niet. Vlampies navigatie, studio,
draaiboek en uitvoer krijgen deze nieuwe bediening niet.

De server bewaart de bronkeuze per show in hetzelfde `studio_outputs`-document
als de bestaande producer. De standaardbron is 2D en 3D staat standaard uit.
Er komen geen nieuwe spelserver, deelnemersdatabase of audio-outputclient bij.

```mermaid
flowchart LR
  UI[2D- of 3D-werkruimte] --> Lease[Bestaande regie- en producercontrole]
  Lease --> Bingo[Bestaande officiële bingo-API]
  Bingo --> Projection[Beperkte bevestigde visualisatiestand]
  Projection --> Native[Loopbacksidecar → Unreal 5.8]
  Native --> NativeAck[Native shotbevestiging]
  NativeAck --> OBS[OBS-compositor → echt scene- en framesignaal]
  Audio[Bestaand uitzendvenster: één showmix] --> OBS
  OBS --> Existing[Bestaande WHIP → LiveKit → beveiligde tv-feed]
```

`frontend/engine.js` blijft de regie-engine. De bestaande `stage()` en
`OutputBridge` verzorgen de 2D-presentatie en uitzendmix. `server/bingo.js`
blijft eigenaar van reserveren, bevestigen, interval, meldvenster, uitslag,
prijzen en belblokkade. Een 3D-knop voor een bal gebruikt dezelfde `draw()`.
De nieuwe machinecatalogus bevat geen DrawNumber, Undo, NextRound of reset.

De visualisatieprojectie selecteert velden expliciet: show/omgeving/generatie,
spelversie, ronde/epoch, bevestigde nummers, laatste commit, patroon, fase,
hold, scène en de relevante presentatiestand. Een gereserveerd nummer,
trekstapel, gezin, bestelgegevens, backstageaudio of providersleutel hoort
niet in deze projectie. Een herstelsnapshot speelt geen geluid of oud effect.

## Regiebediening

1. Verbind de regie bewust. Een tweede venster kan kijken. **Regie overnemen**
   vergelijkt de getoonde controller, verloop en epoch opnieuw op de server,
   pauzeert een lopende show en behoudt alle onafhankelijke spelblokkades.
   De nieuwe producer-generatie maakt oude machinekoppelingen ongeldig.
2. Schakel **3D voor deze show inschakelen** in. Kies **Unreal koppelen** en
   **OBS-brug koppelen** voor twee afzonderlijke beperkte machtigingen.
   Kopieer elke machtiging naar een privébestand op de uitzendcomputer.
   Ze verlopen na vier uur en kunnen afzonderlijk worden ingetrokken.
3. Bereid een beschikbare camera voor. De cameracatalogus komt uit de
   verbonden build. Ontbrekende acteurs, expressies of effecten zijn geen
   werkende knoppen. De meegeleverde Blender-referentiestill is uitdrukkelijk
   geen Unreal-runtimebeeld. Zonder monitorfeed toont de UI dat eerlijk.
4. Kies naast de monitor de gewenste programmabron. **TAKE** wacht bij 3D
   eerst op native toepassing en daarna op OBS-bevestiging. Deze zijn apart
   zichtbaar. Een ontvangen commando telt niet als uitgezonden beeld.
5. Gebruik **Naar 2D-uitzending** om bewust terug te gaan. Dezelfde ronde,
   nummers, meldvensters, uitslag en audiomix blijven bestaan. Er start geen
   nieuwe show of extra audiolease.

De bingobediening, controle, belkaart en audiobediening zijn bestaande
componenten. Licht, decor en actorfuncties gebruiken de beperkte catalogus.
Per conceptcue kunnen aanvullende 3D-instellingen in het bestaande draaiboek
worden opgeslagen. Gepubliceerde of lopende draaiboeken worden niet herschreven.
Tijdelijke handmatige lichtbediening en het herstelgedrag staan bij de native
bronoverdracht; momentane puls/actie hoort niet in een herstelsnapshot.

Sneltoetsen: **Spatie** pauze/hervat, **N** volgende bal, **T** TAKE.
Ze werken buiten tekstvelden, knoppen, links en modals en alleen voor de
bevoegde regie. Een blokkade wordt ook op de server gecontroleerd.
**Noodstop** pauzeert en stopt de presentatie; hij wist geen bingo- of belhold.
Controleer de reden en gebruik daarna de gewone bevoegde hervatactie.

## Native installatie en materiaal

De vier zelfstandige ZIP-delen zijn gevonden in de gekoppelde Drive-map
[Milo Grand Studio V2.0 — volledig project](https://drive.google.com/drive/folders/1ks1kbMJVhWra6XBVM5m19qXrWmaF1BDr).
De [V1-webregie](https://drive.google.com/drive/folders/1-huC0m_KqXp1zW4NxGeOy3Grj9CjCCdg)
is referentie voor de bestaande loopbackbenadering. Alle vier delen zijn
met ZIP-CRC gecontroleerd en in één nieuwe map uitgepakt. De oorspronkelijke
manifestcontrole en de native bronoverlay staan onder `unreal/GrandStudioV2/`.
Volg daar de exacte installatie- en UE5.8-buildstappen; wijzig het originele
pakketmanifest niet om een fout te verbergen. De native componenten worden
gebouwd tegen de werkelijke `MiloShowDirector`, `MiloStudioLightRig` en
`MiloGrandStudioDirector` uit dit pakket.

De bestaande rig is de basis. De pluizige Milo of nieuwe gasten worden niet
als geteste live-optie gepresenteerd. Compilatie, shaderimport, framebudget,
bewegende preview en actorbinding vragen de Windows/GPU-runtime.

De sidecar draait op de Unreal-machine:

```sh
node scripts/studio-3d/sidecar.mjs /privé/sidecar.json
```

Gebruik de voorbeeldconfiguratie bij de native bron. De lokale HTTP-brug
bindt alleen op `127.0.0.1`. De platformverbinding gebruikt HTTPS en de
showgebonden machtiging. Houd privébestanden buiten Git, browserassets en
Unreal Content. De sidecar controleert eigendom/mode op Linux en ACL's op
Windows. Een remote GPU-machine heeft alleen een geauthenticeerd privépad
nodig, geen openbare Unreal-beheerpoort. Herkoppelen na een bewuste
regieovername vervangt de oude generatie; automatisch overnemen is verboden.

## OBS voorbereiden: één browsermix, twee beeldscènes

Schakel in OBS **Studio Mode** en WebSocket 5 op loopback met wachtwoord in.
Gebruik de bestaande 2D-browserbron als `audioInput`; maak geen tweede
browserbron voor 3D. De twee speciale Milo-scènes zijn:

| Scène | Bronnen | Geluid |
|---|---|---|
| Milo 2D | De bestaande 2D-browserbron | Enige showmix |
| Milo 3D | Dezelfde browserbron, buiten beeld; Unreal game capture | Dezelfde showmix; Unreal gedempt |

De browser blijft actief (`shutdown: false`). In de 3D-scène staat zijn
beeld buiten het 1280×720-canvas; zijn audiolease blijft hetzelfde.
Globale desktop- en microfoonbronnen moeten gedempt zijn. Privéregie en
backstage gaan uitsluitend via de bestaande besloten gespreksverbinding.

`prepare-obs.mjs` kan de twee dedicated scènes voorbereiden. Het script
overschrijft geen bestaande broninstellingen of programma en start geen
stream. Gebruik de echte capture-windowwaarde van de draaiende UE-build.

```json
{
  "origin": "https://milo-staging.dgwebservices.nl",
  "gameId": "00000000-0000-4000-8000-000000000001",
  "engineId": "00000000-0000-4000-8000-000000000002",
  "generation": 1,
  "obsUrl": "ws://127.0.0.1:4455",
  "grantTokenFile": "/privé/obs-grant.txt",
  "obsPasswordFile": "/privé/obs-password.txt",
  "obsLinkFile": "/privé/bestaande-obs-link.txt",
  "journalFile": "/privé/obs-journal.json",
  "audioInput": "Milo browser",
  "unrealWindow": "KIES_DE_ECHTE_OBS_WINDOWWAARDE",
  "scenes": {
    "2d": {"scene": "Milo 2D", "videoInput": "Milo browser"},
    "3d": {"scene": "Milo 3D", "videoInput": "Milo Unreal"}
  }
}
```

De voorbeeld-ID's zijn placeholders. Neem show, generatie en machine-ID
over uit de eigen koppeling. Gebruik absolute Windows-paden met correct
geëscapete backslashes wanneer dit op Windows draait.

```sh
node scripts/studio-3d/prepare-obs.mjs /privé/obs.json
node scripts/studio-3d/obs-compositor.mjs /privé/obs.json
```

De compositor verifieert de scene-items, mutestatus, actieve videobron en
een werkelijk door OBS teruggegeven frame. Daarna bevestigt hij de bron aan
het platform. Een mislukking probeert het vorige programma te herstellen;
een onbevestigde rollback vraagt direct controle in OBS. Deze signalen
bewijzen de OBS-scène, niet vanzelf een geslaagde WHIP-/tv-decodering.
Een stilstaand of zwart capturebeeld kan nog steeds een geldig frame zijn:
controleer op de echte uitzendcomputer beweging, cijfers en testgeluid.

Er draait één compositorproces per privéjournal. De exclusieve `.lock` bevat
alleen procesidentiteit; een tweede proces start niet. Verwijder een oude lock
pas na controle dat het vermelde proces echt is gestopt. Voor iedere TAKE
bewaart het proces eerst een unieke reservering en wacht het op de bijbehorende
serverbevestiging. Een tweede proces met gekopieerde machineconfiguratie kan
die reservering niet overnemen. Na een crash wordt het echte OBS-programma
uitgelezen; een oude TAKE of rollback wordt niet blind opnieuw uitgevoerd.
Een gebruikt oud compositorjournal zonder commandohistorie wordt geweigerd:
controleer eerst OBS en maak daarna een nieuwe koppeling met een nieuw
privéjournal. Bewaar het oude journal voor diagnose.

Automatische studio-opdrachten horen bij één draaiboekcue. Na cuewissel of
herverbinden vervallen onafgehandelde oude cues; het snapshot herstelt alleen
de toestand. Lange camera- en gastbewegingen hebben maximaal 50 seconden voor
een native bevestiging; overige opdrachten 20 seconden. De native beweging
stopt bij verlopen opdracht of een expliciete stop. **Acteur in rust** krijgt
voorrang op oudere studio-opdrachten. De bestaande showpauze en noodstop
houden spelstand en onafhankelijke bingo-/belblokkades in stand.

## LiveKit, tv en audio

Dezelfde operatorroute blijft beschikbaar in 3D:
**Uitzending testen → Rechtstreeks uitzenden & tv → Eigen uitzending
voorbereiden → gegevens overnemen in OBS → Start tv-feed**.
Zie [LiveKit productie](LIVEKIT-PRODUCTIE.md) en
[OBS-uitzending](OBS-UITZENDING.md). De uiteindelijke OBS-scène levert één
720p/30-programmabeeld en één mix via de bestaande WHIP-ingang. De beveiligde
HLS-feed en kijkrechten worden niet vervangen.

Als alleen de regiewerkruimte sluit, blijft OBS zelf publiceren zolang OBS,
Unreal en de bestaande uitzendbron draaien. Het webgestuurde showverloop,
2D-presentatie en de mix blijven echter afhankelijk van de bestaande
regie-/outputleases: dit is geen onbeheerde autonome uitzending. Neem bij
verbindingsverlies de expliciete herstelroute; trek geen gemiste ballen in.

Een verloren ongebruikte 3D-preview verandert een 2D-uitzending niet. Bij
verlies van de actieve 3D-bron: pauzeer met de bestaande bediening, controleer
audio/OBS, kies de voorbereide 2D-bron en hervat bewust. Geen herstelactie
mag een andere call-, bingo- of uitslaghold wissen.

## Repetitie en terugrollen

Gebruik uitsluitend een herkenbare, afgeschermde stagingtestshow met
fictieve deelnemers. Start geen echte uitnodigingen of providerstemmen
vanuit simulaties. Voor lokaal werk staan de normale controles in
`package.json`; de 3D-contracttests draaien mee met `pnpm test`.

De oorspronkelijke HLS-meting staat in
[de firewallhertest](LIVEKIT-FIREWALL-HERTEST-2026-11-22.md) en
`verification/media/production/2026-11-23/`. De korte decoderproef gebruikte
720p/30, H.264 circa 1,186 Mbit/s plus Opus 64 kbit/s, segmenten van één
seconde, Chromium en hls.js met `lowLatencyMode:false`,
`liveSyncDurationCount:1`, `liveMaxLatencyDurationCount:4`, `startPosition:-1`.
De laatste 60,451 seconden proef bevatten 171 dropped frames en één
herstellende `bufferStalledError`; dat is geen fysieke castproef.
Herhaal onder dezelfde condities met echte 2D–3D–2D-beelden en noteer per
hapering tijd, duur en herstel. Een synthetisch 3D-label is geen Unreal-bewijs.

Terugrollen van de functie: zet eerst via de bevestigde OBS-route 2D op
programma, stop de compositor en sidecar, trek de twee machtigingen in en
zet 3D voor deze show uit. Het extra studiojournal kan blijven staan;
speldata, boekjes en uitslagen worden niet teruggezet. Een approllback
gebruikt de bestaande stagingreleaseprocedure. Native rollback vervangt
de overlay door de ongewijzigde bestanden uit het gevalideerde basispakket
en bouwt die opnieuw in een aparte projectmap.

De concrete teststatus, gebruikte commits en nog benodigde hardware staan
in [het regressie- en overdrachtsrapport](GRAND-STUDIO-3D-RESULTAAT.md).
