# V5: versiegebonden private geometrievoorbereiding

De bronselectie uit het diagnosepakket staat in
`scripts/vlampie-v5/vendor/duindorp-v22-20261215/`. Alle veertien oorspronkelijke
hashes blijven gelijk, inclusief de oude zelfstandige exporter. De afzonderlijke
`export-v5.cjs` schrijft exact `totalSeconds*30` beelden: nul tot eind exclusief.
De Node- en Unreal-validatie blijven dit exacte aantal vereisen.

De herhaalde [diagnose met 28 varianten](../verification/vlampie-v5/vervolg-2026-12-15/original-diagnosis-28.json)
gebruikt de ongewijzigde validator uit de vorige release. Veertien oorspronkelijke
exports worden afgewezen; veertien tijdelijke V5-exports worden geaccepteerd.
Dat is bestandsbewijs. Native afspelen, een officiële serveruitslag en de
daadwerkelijke programmadoorvoer krijgen afzonderlijk bewijs.

## Installeren en starten

Gebruik Linux en Node 24, een eigen private werkmap (0700), en de bestaande
geautoriseerde native IPC-map. De broninstaller weigert een al bestaande doelmap.

```bash
node scripts/vlampie-v5/geometry-worker.mjs --install-source /private/v5/source
node scripts/vlampie-v5/geometry-worker.mjs /private/v5/worker.json
```

De mode 0600-configuratie bevat uitsluitend:

```json
{
  "version": 1,
  "profile": "duindorp-v22",
  "sourceDirectory": "/private/v5/source",
  "nativeDirectory": "/private/v5/ipc"
}
```

De bestaande adapter schrijft na een bewuste private voorbereiding
`artifact-preparation-request.json`. De worker leest die bestaande opdracht;
er is geen tweede uitslagen-API. Stoppen kan met SIGINT/SIGTERM. Met `--once`
achter de configuratie verwerkt de worker één opdracht.

De canonieke voorbereiding bindt show, ronde, doel, epoch, resultaat-ID,
presentatie-ID, de geordende tijdelijke deelnemer-ID's en hun labels, winnaar-ID,
seed en speelduur. `canonicalPrivateResult` selecteert de velden en maakt de duur
expliciet. De worker vereist precies dezelfde canonieke JSON en SHA-256.
De winnaar is de unieke index van die winnaar-ID in de officiële deelnemerslijst.
Een ontbrekende winnaar of seed wordt afgewezen; er is geen lokale loting.
Een apart opgegeven requestduur moet exact gelijk zijn aan de canonieke duur.

De generator draait met een lege omgeving, Node-bestandsmachtigingen voor alleen
de gecontroleerde bron en de eigen tijdelijke uitvoermap, zonder machtiging voor
subprocessen, addons of workers. Een Linux-seccompfilter weigert daadwerkelijk
socketaanmaak en netwerkoperaties. Er gelden daarnaast 100 CPU-seconden,
120 seconden maximale looptijd, 512 MiB V8 old-space, 2 GiB data-allocaties,
64 bestandsdescriptors en 256 MiB per bestand. Niet-ondersteunde platforms of
een mislukte isolatie leveren geen artefact. Python dient uitsluitend als
standaardbibliotheeklauncher voor deze kernelgrenzen; de Python-showrunner,
zelfstandige media, TTS en providerintegraties worden niet uitgevoerd.

## Publicatie, herstel en verborgen uitslag

De worker produceert in een private tijdelijke map en publiceert een complete
`results/<presentationId>/` met één atomaire directoryrename. De map bevat alleen
`geometry.bin` en `manifest.json`. Beide worden gecontroleerd en naar schijf
geschreven vóór publicatie. Het manifest bindt ook `winnerIndex`,
`entrantOrderHash` (SHA-256 van compact JSON met de geordende UUID's),
`sourceFingerprint`, `exporterVersion` en `exporterSha256`.

Een bestaande geldige voorbereiding wordt hergebruikt. Een gewijzigde seed,
winnaar, duur of beschadigd bestand wordt nooit stilzwijgend overschreven.
Een exclusieve lock voorkomt twee exports voor dezelfde presentatie. Na een
procescrash kan dezelfde opdracht uitsluitend aantoonbaar verlaten eigen
werkbestanden met dezelfde identiteit opruimen en opnieuw produceren. Onbekende
bestanden, een actieve export of een ongeldige eigenaarregistratie stoppen de
route. Bij een onderbreking vóór de eigenaarregistratie is gerichte controle
nodig. Er passen maximaal 32 artefacten en 2 GiB in de private store; vóór een
nieuwe export moet ten minste 512 MiB vrij zijn. Retentie gebeurt bewust.

`artifact-preparation-status.json` vermeldt status en presentatie-ID, nooit
winnaar, kindnaam of kaartlabel. Voorbereiden verandert geen camera, programmebron,
spelstand, hold of audio. De bestaande adapter laat de native actor eerst frame
nul verborgen laden. Alleen de officiële servervrijgave kan zichtbaar maken.
Pauze, dubbele input en herstel worden ook in de native proeven gecontroleerd.

## Bron beschikbaar versus spel goedgekeurd

Bronhashes alleen adverteren geen spellen. `rehearsalMinigames` is een aparte
voorbereidingscatalogus voor uitsluitend de afzonderlijk beschermde stagingproef.
Die catalogus vereist de exacte uitvoerbare bron en een werkelijk ontvangen
native decoderprotocol/buildhash. De gewone `minigames` blijft leeg totdat per
spel een volledige geïntegreerde proef is goedgekeurd.

Goedkeuren gebeurt bewust met een private mode 0600-configuratie:

```json
{
  "sourceDirectory": "/private/v5/source",
  "proofFile": "/private/v5/plingo-integrated-proof.json",
  "approve": true
}
```

```bash
node scripts/vlampie-v5/approve-native-game.mjs /private/v5/approval.json
```

Het bewijs moet `status:passed`, `simulated:false`, de exacte bron-, export- en
native buildhash, `localAudio:false`, en alle checks bevatten: `privateHidden`,
`officialServerResult`, `officialWinner`, `lastFrame`, `paused`,
`duplicateNoReplay`, `restartNoReplay`, `gpuFrames`. Het private
`integrated-v5.json` bindt de expliciete goedkeuring aan de hash van dat bewijs.
Herstart daarna de adapter zodat de nieuwe goedkeuring wordt ingelezen. Een
andere native binary, gewijzigde bron, ontbrekend bewijs of gesimuleerde ontvanger
wordt niet als beschikbaar spel geadverteerd. Elk van de zeven spellen heeft
zijn eigen bewijs en goedkeuring nodig.

Voor een afzonderlijke synthetische GPU/IPC-proef maakt
`node scripts/vlampie-v5/geometry-fixture.mjs /private/new-fixture` acht echte
exports: Plingo op minimum en maximum, plus de andere zes op maximale bezetting
en speelduur. Dit script start geen Unreal, API, audio of uitzending; de index
vermeldt expliciet `officialServerResult:false` en `nativePlaybackVerified:false`.
Een dergelijke lokale proef vervangt de geïntegreerde stagingproef niet.
