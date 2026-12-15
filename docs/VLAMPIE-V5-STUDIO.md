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
Het veld `environment` in de engine-/sidecarbinding is de exacte HTTPS-origin
`https://milo-staging.dgwebservices.nl`, niet het deploymentlabel `staging`.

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
projectie echt heeft bevestigd. Bovendien meldt de native binary zelf
`controlProtocolVersion:2` en `supportedFunctions`; de adapter meldt alleen de
doorsnede met zijn eigen getypeerde catalogus. Een oudere binary zonder deze
lijst kan de nieuwe bediening of camerakadrering niet per ongeluk aanbieden.
De lokale fake ontvanger heet uitdrukkelijk
`SIMULATED`; die levert geen Unreal-, OBS- of geluidsbewijs.
De eerste proef houdt 2D op programma, ook als een camera in V22 wordt genomen.

De V22-catalogus koppelt nu ook de aanwezige lichtpartituren, het lichtbord,
presentator- en publiekscurves, decor en korte procedurele effecten. Naast de
bestaande shots zijn de echte `sea`- en `sign`-camera's bereikbaar. De server
geeft alleen geselecteerde actuele scène- en prijsgegevens mee; controle en
winnaars blijven afhankelijk van de officiële spelstand. Een caller krijgt
nooit automatisch de naam van een eerdere winnaar.

`light.mode:auto` volgt het draaiboek. Een handmatig gekozen preset blijft in
die stand voor de actuele cue gelden en vervalt bij de volgende cue. `manual`
houdt de gekozen preset vast. De intensiteit 0–1 regelt de gekoppelde V22-rig;
de oorspronkelijke vaste gezichtslamp blijft behouden. De puls is één rustige
dimbeweging van één seconde en 18%, zonder herhalende flits.

De handelingen Rust, Zwaaien, Aanwijzen, Luisteren en Knikken gebruiken de
bestaande presentatorcurves; Applaus en Publiek staat op gebruiken de echte
publiekskanalen. Warm, Trots, Enthousiast en Rustig zijn expliciete begrensde
Smile/Brow-mappings op de aanwezige rig. De bestaande spraakmeter blijft de mond
besturen. Er worden geen nieuwe gastactoren, deuren of spelmachines geclaimd.
Een caption, blik, expressie, rigpreset en decorzichtbaarheid worden hersteld.
Een actie, vonk-, confetti- of scenecue wordt bij koud herstel niet herhaald.
Bij een hold stopt zo'n momentane cue; er komt dan geen onjuiste afspeelbevestiging.

De optionele kadrering gebruikt `camera.prepare` of `camera.framing` met
`{camera,framing:{offset:{x,y,z},fov}}`. De offset is een wereldruimteverplaatsing
in centimeters, begrensd tot ±150 per as; de beeldhoek ligt tussen 15 en 100
graden. Ontbrekende framing behoudt het oorspronkelijke shot. Voorbereiden
bewaart alleen metadata: deze build heeft geen afzonderlijke preview-renderfeed.
Pas een bewuste `camera.take` met diezelfde framing past het huidige studioshot
aan. Herstel bewaart programme- en previewkadrering apart; Wide-reset wist de
programmaverplaatsing. De native receipt meet de werkelijk toegepaste camera,
positie en beeldhoek afzonderlijk van een OBS-frame.

De bestaande V22-Grand-bewegingen zijn gekoppeld aan lokale zelfstandige
showtijd en `bPlaying`. In gekoppelde modus blijven ze bewust niet als losse
`camera.move`-functies beschikbaar: er is geen geteste onafhankelijke bewegingscue
die herstel, pauze en cameravoorbereiding al correct afhandelt. De opgeslagen
shots en begrensde kadrering gebruiken wel de echte aanwezige V22-camera's.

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
Unreal-actorclasses. De oorspronkelijke ZIP bevat `control22.py` en de C++-afspeler,
maar niet diens vereiste `regie.py`/`media22.py` of volledige V22-geometriegeneratoren.
Het volledige Unreal-project met Content is inmiddels afzonderlijk gevonden en
alle 490 bestanden zijn tegen het originele manifest gecontroleerd. Ook die
installatie bevat deze geometriegeneratoren niet.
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
die beeldproef ontbreken exact de volledige V22-geometriegeneratoren. Ook een
werkende GPU-driver/renderer en fysieke OBS/tv-proeven blijven afzonderlijk nodig.

## Volledig V22-project en echte stagingbron

Op 15 december 2026 is `/workspace/Vlampie/DuindorpLiveV22/project` volledig
geverifieerd: 490 manifestbestanden, waaronder 467 Content-bestanden, zonder
hashverschillen. Het origineel bleef alleen-lezen. Een aparte kopie met deze
V5-overlay is succesvol gebouwd met de voorgeschreven UE 5.9 Preview 2 CL60738873.
De [buildreceipt](../verification/vlampie-v5/2026-12-15/native-full-v22-build-receipt.json)
bevat de bron- en binaryhashes; een controle na de runtimeproef bevestigde opnieuw
alle 490 oorspronkelijke hashes.

De echte staging-API, bestaande beveiligde sidecar en complete V22-native actor
hebben samen de officiële stand toegepast: ronde-index 0, bevestigd nummer 29,
dezelfde epoch en `hold:pause`. De bestaande 2D-bron en audio-eigenaar bleven
behouden; herstel had `reveal:null` en speelde geen geluid.
[Het stagingbewijs](../verification/vlampie-v5/2026-12-15/native-full-v22-staging-proof.json)
registreert een echte `applied`-ACK. Deze proef gebruikte `-NullRHI` en bewijst
geen zichtbare GPU-frames, OBS-beeld of tv-weergave.

Een latere controls-build met 23 bronbestanden is afzonderlijk vastgelegd in de
[controls-buildreceipt](../verification/vlampie-v5/2026-12-15/native-controls-build-receipt.json).
De echte stagingbediening bevestigde twaalf camera-, licht-, expressie- en
decoropdrachten terwijl bal 29 en de pauze behouden bleven. De
[native reader](../verification/vlampie-v5/2026-12-15/native-controls-staging-reader-proof.json)
registreert de echte game-thread-ACKs. De
[afzonderlijke fictieve IPC-proef](../verification/vlampie-v5/2026-12-15/native-controls-isolated-proof.json)
bewijst afwijzing van actie/effect/opening tijdens een hold, toepassing na een
fictieve hervatting en geen replay bij duplicaat of herstel. Deze tweede proef
deed geen serveraanvragen, officiële trekking, audio of uitzending.

Herhaal die native controle alleen op een eigen ongebruikte engine en privémap:
`node scripts/vlampie-v5/native-fixture.mjs /privé/native-fixture-config.json`.
De configuratie is `{isolatedFixture:true,nativeDirectory,proofFile}`; gebruik
`includeFraming:true` uitsluitend bij de bijpassende nieuwe native binary.
Dit wisselt alleen de lokale IPC-testbinding. Stop een bestaande proefreader
eerst en herstart de engine vóór koppelen aan een andere echte show.

De daaropvolgende [framing-build](../verification/vlampie-v5/2026-12-15/native-framing-build-receipt.json)
is eveneens echt gecompileerd: binary `773d0d76…`, 23 overeenkomende bronhashes.
De [native framingproef](../verification/vlampie-v5/2026-12-15/native-framing-isolated-proof.json)
is geslaagd met zestien geïsoleerde stappen. Voorbereiden liet de echte actieve
camera onveranderd; TAKE paste hostpositie `(-612,-136,253)` en beeldhoek 36° toe.
Een snapshot herstelde dezelfde framing; Wide-reset herstelde 64°. De native
binary meldde zelf zijn functielijst en weigerde de lichtpuls tijdens pauze.
Dit zijn daadwerkelijke game-thread-/componentmetingen onder NullRHI, zonder
GPU-frame, geluid of uitzending. De eigen runtime is na deze proef gestopt.

Een eerste afzonderlijke Vulkan-start van precies die volledige kopie faalde vóór de
spelmap met `vkCreateInstance`/`VK_ERROR_INCOMPATIBLE_DRIVER` (-9).
[Het GPU-foutbewijs](../verification/vlampie-v5/2026-12-15/native-full-v22-gpu.json)
legt vast dat graphics-capabilities, NVIDIA-mounts en renderdevice aanwezig zijn
en kernel/libraries dezelfde versie 595.112.07 melden. Systeemdrivers en
podconfiguratie zijn niet aangepast.
Een aanvullende minimale Vulkan-probe met expliciete loader/ICD, zonder
impliciete lagen en met een eigen schone omgeving faalde identiek als root en
als operator UID 1000. Daarmee zijn die eenvoudige gebruikers-/omgevings-
varianten uitgesloten; het is nog geen verklaring of oplossing voor de driver.
[Beide metingen](../verification/vlampie-v5/2026-12-15/native-vulkan-minimal-users.json)
staan afzonderlijk geregistreerd.

Een latere dynamische loadertrace vond de oorzaak: NVIDIA's ICD probeerde
`libEGL.so.1` te laden, maar die GLVND-dispatcher ontbrak. Twee officiële Ubuntu
Noble-pakketten zijn via hun ondertekende Release/index-keten en SHA256
gecontroleerd en alleen in een eigen private map uitgepakt. Met uitsluitend een
procesgebonden `LD_LIBRARY_PATH` slaagden zowel ICD-negotiatie als
`vkCreateInstance`. De echte Vulkan-engine laadde vervolgens de volledige
V22-spelmap en meldde ONLINE. Er is geen pakket globaal geïnstalleerd en het
originele project is gelijk gebleven. Zie
[loaderbewijs](../verification/vlampie-v5/2026-12-15/native-vulkan-loader-private-deps.json),
[ONLINE vóór koppelen](../verification/vlampie-v5/2026-12-15/native-vulkan-online-before-grant.json)
en [herstelhandleiding](../unreal/DuindorpV22/runtime-deps/README.md).

De repo-launcher controleert alle 490 originele hashes, de eigen bronkopie en de
module vóór starten. De positieve verify-only-proef en acht verwachte
afwijzingen van onveilige of gewijzigde invoer zijn
[afzonderlijk vastgelegd](../verification/vlampie-v5/2026-12-15/native-vulkan-runtime-handoff-guards-proof.json).
Deze controles starten geen engine. ONLINE zonder showgrant bewijst nog geen
toegepast officieel snapshot of vastgelegd GPU-frame; de laatste gekoppelde
proef staat in [het overdrachtsrapport](VLAMPIE-V5-OVERDRACHT-2026-12-15.md).

De daaropvolgende echte stagingkoppeling op eindrelease `2b83ef64` heeft
inmiddels drie framing-/prepare-/resetopdrachten native toegepast, met behoud
van uitsluitend 29, pauze en 2D. Het werkelijk vastgelegde 1280×720-Vulkan-frame
toont die officiële bal op bord en desk en de status Gepauzeerd. De
[PNG-review](../verification/vlampie-v5/2026-12-15/native-gpu-before-visual-review.json)
bevestigt integriteit en visuele inhoud. Dit is bewijs van een native GPU-still,
geen bewegende previewfeed, OBS-/WHIP-beeld, audio of televisie.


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
