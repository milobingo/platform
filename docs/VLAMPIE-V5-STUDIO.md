# Vlampie Studio V5 — studioroute en private media

De server laat uitsluitend de expliciet geconfigureerde proefshow/eigenaar toe
met profiel `duindorp-v22`. De standaard is uit; productie blijft uitgesloten.
De bestaande spelserver, bedienperiode, producer-generatie en 2D-uitgang blijven
leidend. Een werkruimte openen, tab wisselen of een renderer verbinden verandert
de programmabron niet.

## Duindorp V22 koppelen

Gebruik de bestaande showgebonden enginegrant en loopbacksidecar. De nieuwe
`scripts/vlampie-v5/adapter.mjs` vertaalt de beperkte bevestigde projectie naar
V22. Ronde-index 0 wordt hier ronde 1; lobby −1 heeft geen actieve V22-ronde.
Een prijsstap met een nieuwe epoch binnen dezelfde ronde behoudt alle nummers.
De adapter roept het lokale `Studio22.prepare(ball)` niet aan: die referentieroute
heeft een eigen registratie- en afspeelklok en is geen officiële spelbron.

De echte native bron en reproductiestappen staan in
[unreal/DuindorpV22/README.md](../unreal/DuindorpV22/README.md).
De privébestanden staan buiten Unreal Content en browserassets. Er is geen
openbare V22-beheerpoort. De bestaande tijdelijke grant bewaakt omgeving, show,
engine en producer-generatie; de adapter houdt een eigen duurzaam ontvangstlog.

De gekoppelde speler heeft een aparte game-threadroute die de oorspronkelijke
lokale bestanden, lokale cues, film/proof-playback en alle eigen audio omzeilt.
Hij tekent het complete bevestigde bord rechtstreeks, toont tijdens reserveren
alleen de neutrale draai en onthult een nieuwe commit hoogstens één keer.
Een snapshot, herstart of herstel herhaalt geen audio, entree, prijs of balcue.
Een hold of verlopen pakket neutraliseert de mond en verhindert onthullingscues.

Houd drie signalen uit elkaar:

| Signaal | Bewijst |
| --- | --- |
| Ontvangen door de adapter | Geldige binding en geselecteerde data ontvangen |
| Toegepast door de engine | De echte bord-, molen- en camerafuncties hebben de stand toegepast |
| Programmabeeld bevestigd | Afzonderlijk OBS-/beeldsignaal; deze eerste proef bevestigt dat niet |

Camera's en functies worden pas geadverteerd nadat de native ontvanger een
projectie echt heeft bevestigd. De lokale fake ontvanger heet uitdrukkelijk
`SIMULATED`; die levert geen Unreal-, OBS- of geluidsbewijs.
De eerste proef houdt 2D op programma, ook als een camera in V22 wordt genomen.

## Verborgen beslisuitslagen

`presentation`/`presentation-ack` gebruiken hetzelfde beperkte enginekanaal,
maar hebben een afzonderlijke `privatePresentation`-envelop. Een gewone poll,
herstel-snapshot, publieke uitvoer of generieke studio-opdracht bevat die
verborgen winnaar niet. De namen zijn goedgekeurde korte schermnamen; tijdelijke
kaart-ID's onderscheiden ook twee finalisten met dezelfde naam.

De eerste native ontvanger meldt `minigames:[]`. Zonder de complete en geteste
V22-spelruntime claimt de adapter geen geslaagde native voorbereiding. Het aparte,
standaard uitgeschakelde `allowPrivatePreparation` gebruikt de hieronder beschreven
private geometriegrens. Ontbrekende echte V22-bron of laadbevestiging levert een
expliciete terugval op. De vaste
uitkomst blijft op de server; regie gebruikt de expliciete officiële
2D-bekendmaking. Een metadatabestand is geen bewijs van een geladen animatie.

## Private mediabibliotheek en cuewachtrij

`/api/vlampie-v5/media?game=<UUID>` geeft uitsluitend de eigen toegelaten
proefshow terug. `PUT /api/vlampie-v5/media/assets` neemt echte bestandsbytes aan,
geen externe URL. De server controleert MIME, magic bytes en grootte: maximaal
5 MiB voor PNG/JPG/WebP en 24 MiB voor WAV/MP3/OGG/MP4/WebM. HTML, SVG en scripts
zijn uitgesloten. Bestanden krijgen een onveranderlijk SHA-256-ID in de bestaande
private objectopslag. De server controleert die hash ook bij lezen. De assetroute
vereist iedere keer platformaanmelding en ondersteunt bereikverzoeken voor video.

Metadata en wachtrij worden met de bestaande BingoStore en compare-and-swap
bewaard. Schrijven vraagt dezelfde actieve gamebediening en producer-instance,
plus een eenmalig verzoek-ID. Herhaalde of gelijktijdige verzoeken voegen geen
tweede cue toe. Dezelfde cue-ID kan niet stil aan een ander bestand worden gekoppeld.

De eerste mediaproef is **lokaal in de regie**, zichtbaar als `broadcast:false`.
Er wordt geen tweede audio-outputclient of rechtstreekse uitzending gestart.
De knop afspelen vraagt een sessiegebonden `playbackId`; de status blijft
onbevestigd totdat het media-element een echt `playing`-event meldt. Einde volgt
alleen na een eerder bevestigde start en een `ended`-event. Een fout breekt de cue
af. Een browser-event bewijst deze lokale proef, niet de OBS-mix of een tv.

Pauze, noodstop, overname, uitslag-/belblokkade en herstel houden cues stil.
Een herladen werkruimte start niets automatisch. Bij verlopen bedienrecht
pauzeert de lokale speler direct; oude instances kunnen geen afspeelmelding
bevestigen. Hervatten vraagt een nieuwe bewuste afspeelactie.

## Proeven

```sh
node --test tests/vlampie-v5-adapter.test.mjs tests/studio-3d-sidecar.test.mjs
node --test tests/check-vlampie-v5-media.mjs
```

De adapterproef gebruikt echte loopback-HTTP-verbindingen met een herkenbaar
nagebootste native ontvanger. De media-proeven gebruiken SQLite en de echte
private lokale objectopslag, inclusief ongeldige inhoud, bereikverzoeken,
hashcorruptie, replay, twee instanties, pauze en verlopen rechten. De officiële
nummeruitspraak blijft onder de bestaande server-/regie-audiotests vallen;
de native ontvanger spreekt zelf geen nummers uit.

Voor een aanvullende geïsoleerde proef op een draaiende echte native speler:

```sh
node scripts/vlampie-v5/native-proof-fixture.mjs /privé/vlampie-native 1
# Pas na die eerste proef: de vier vaste testnummers
node scripts/vlampie-v5/native-proof-fixture.mjs /privé/andere-lege-native-map 1,15,16,31
```

Dit is uitdrukkelijk een fictieve bron zonder API-aanvragen, berichten of geluid.
De native speler moet met dezelfde privémap worden gestart. Native build,
volledig V22-decor, stagingbron, OBS/WHIP, fysieke telefoon/tv en langdurige
repetitie worden afzonderlijk gerapporteerd; een lokale protocolproef vervangt
geen van die controles.


## Native beslisspellen: private geometriegrens

De adapter heeft nu een uitvoerbare, getypeerde voorbereidingsroute voor Plingo,
Bingoballenrace, Stapelstrijd, Rad van Vlampie, Gouden Koffer, Muntschuiver en
Poort van Middernacht. De aantallen en tijden volgen de meegeleverde V22-catalogus.
De officiële server levert de geordende tijdelijke deelnemer-ID's, namen,
kaartlabels, winnaar-ID en seed. Een andere winnaar of gewijzigde seed past niet
bij dezelfde voorbereiding. De adapter voert nooit een loting uit.

De echte meegeleverde C++-uitvoering gebruikt `ReadObjects`/`Advance` voor vooraf
berekende `.bin`-geometrie. De zeven spelmachines zijn geen zeven meegeleverde
Unreal-actorclasses. De ZIP bevat `control22.py` en de C++-afspeler, maar niet diens
vereiste `regie.py`/`media22.py`, volledige V22-geometriegeneratoren of Content.
De op de GPU gevonden V13-generatoren zijn bewust niet als V22 aangemerkt.
Daarom blijft `minigames:[]` zolang de echte complete V22-bron niet is bevestigd.
Er is geen fictieve native-toepassing; de regie kan de officiële 2D-bekendmaking
kiezen. Een manifest alleen levert geen spelbeelden op.

Voor een volledige V22-installatie zet de operator in de private adapterconfig:
`allowPrivatePreparation:true`, `resultSourceDirectory` en
`resultArtifactDirectory:<nativeDirectory>/results`. De bronmap bevat een private
`source-v22.json` met `version:1`, `profile:duindorp-v22`, `sourceVersion:22`,
`geometryOnly:true`, `localWinnerSelection:false`, `localAudio:false`, de beschikbare
`games` en `files:[{path,sha256}]`, inclusief `show/regie.py`, `show/media22.py`, `show/control22.py`,
`show/podium.js`, `show/machines.js` en `show/duels.js`.
De hashes worden echt gecontroleerd. De adapter start geen generator, provider,
TTS of externe download; de volledige geometrieproductie moet eerst beschikbaar
zijn. Zodra de regie bewust voorbereidt, vraagt de engine uitsluitend de private
uitslag op en schrijft `artifact-preparation-request.json` in de afgeschermde
IPC-map. De adapter blijft tijdens maximaal 120 seconden wachten gewoon heartbeats sturen.
De gekoppelde V22-geometrieproductie levert vóór de native laadstap:

- `results/<presentationId>/geometry.bin`: het bestaande 13009/30fps-formaat,
  maximaal 256 MiB, 4096 objecten en 3400 frames.
- `results/<presentationId>/manifest.json`: `version`, `profile`, `sourceVersion`,
  `preparationHash`, `gameCode`, `resultId`, `winnerId`, `seed`,
  `localAudio:false`, `localWinnerSelection:false`, `durationSeconds`,
  `totalSeconds:durationSeconds+22`, `title`, `rule`, `sha256` en `objectCount`.
  `preparationHash` is SHA-256 van de expliciet geselecteerde canonieke private
  invoer uit `canonicalPrivateResult`, niet van een zelf samengestelde uitslag.

De Node-ontvanger controleert ieder mesh, iedere index, ieder transformgetal en
ieder frame vóór overdracht. De native game-thread controleert binding, ronde,
capaciteit, integriteit en hetzelfde binaire formaat opnieuw. Hij maakt de echte
procedurele meshes aan en past frame nul toe, maar houdt alle meshes verborgen.
Pas die daadwerkelijke laadstap levert `status:loaded`, `frame:0`, `visible:false`,
`localAudio:false` en `programmeConfirmed:false`. De server krijgt daarna pas
`presentation-ack:applied` voor deze private voorbereiding. Dat is geen bewijs van
zichtbare animatie of OBS-beeld.

Alleen een officiële `snapshot.result` met `acknowledged:true` en `presenting:true`
kan de voorbereide machine zichtbaar maken. De native brug vergelijkt de
vrijgegeven naam én kaart met de al vastgelegde winnaar. De adapter journaliseert
de vrijgave vóór verzending. Verversen, dubbele events of herstart spelen de
animatie niet opnieuw: herstel gaat rechtstreeks naar het laatste frame. De
private winnaar komt nooit in een herstel-snapshot, algemene log of publieke
voorbereidingsstatus. De bestaande audio-eigenaar blijft behouden.

De artefactproeven gebruiken herkenbare fictieve driehoekgeometrie. Daarmee zijn
alle zeven validatieroutes, grensgevallen, corrupte data, een privé-laad-ACK,
release en herstel getest; zij bewijzen geen zeven echte V22-spelmachines. Voor
die beeldproef ontbreken exact de volledige V22-generatoren en content. Ook een
werkende GPU-driver/renderer en fysieke OBS/tv-proeven blijven afzonderlijk nodig.


## Mondbeweging bij goedgekeurde programmamedia

Vaste presentatormedia gebruiken dezelfde bestaande uitzendmix. De V5-projectie
herkent uitsluitend de canonieke actieve programcue met een werkelijk bevestigde
`playing`-melding, huidige outputbinding, ingeladen bestand en actuele goedkeuring.
De server berekent de goedkeuringshash ook bij een studio-enginepoll opnieuw;
een veranderde tekst, stem, snelheid, expressie, asset of draaiboekscène kan geen
oude opname als goedgekeurd laten spreken. Een bron met alleen muziek of media
in de privépreview activeert de mond niet.

De mondstand komt uitsluitend uit `meters.voice` van het huidige geactiveerde
uitzendvenster. Een verlopen lease, verkeerde generatie, pauze of meer dan
1,5 seconde oude outputheartbeat maakt de mond neutraal. De projectie bevat
hiervoor alleen `speaking` en `mouth`; geen goedkeuringshash, tekst of asset-URL.
De bestaande Milo-keten blijft hetzelfde.
