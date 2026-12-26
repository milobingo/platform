# Duindorp Live V22 — alleen meelezen vanuit Vlampie Studio V5

Dit is de echte C++-bron uit het meegeleverde V22-project, met een afzonderlijke
platformmodus. Dit pakket bevat **geen volledig Unreal-contentproject**. Het
originele bronmanifest staat in `Original-Source-SHA256.json`; de oorspronkelijke
bestanden worden niet aangepast om controlefouten te verbergen.

## Lokaal decor en aanvullende spellen op Windows

De Win64-speler leest bij het openen optionele UTF-8-bestanden uit
`%LOCALAPPDATA%\VlampieStudio\StudioCustom\v1`. Wijzig bestanden tussen
repetities. Zonder deze map blijven het meegeleverde bord, de schermtitel
en de zeven oorspronkelijke spellen beschikbaar.

- `Title.json` bevat bijvoorbeeld `{"version":1,"title":"Vlampie’s Oudejaarsbingo"}`
  voor de titels in beeld. De letters op het fysieke bord zijn onderdeel van de geometrie.
- `Decor.json` bepaalt de opstelling. De maten zijn in centimeters, de rotaties
  in graden. Het bord heeft een relatieve verschuiving en schaal. Geef voor
  maximaal acht losse objecten de positie van het middelpunt op. De opties
  voor `shape` zijn `box`, `sphere` en `cylinder`.

```json
{
  "version": 1,
  "sign": {"offset": [0,0,0], "scale": 0.86, "color": "#80d6fc"},
  "props": [
    {"shape":"cylinder","position":[150,-320,60],"rotation":[0,0,0],"size":[72,72,120],"color":"#d99e3d"}
  ]
}
```

Voor een eigen bord zet je `custom` in `sign` op `true` en plaats je
`Sign.dlb` in dezelfde map. Voor een eigen voorwerp vervang je de hele
vermelding door bijvoorbeeld `{"slot":1,"position":[150,-320,60],"scale":1}`
en lever je `Prop1.dlb` aan. De speler accepteert DLB2 met acht
lampgroepen voor een bord en uitsluitend statische secties voor voorwerpen.
Ongeldige decorinstellingen leiden tot het standaarddecor.

Bij koppeling kan `Games.json` maximaal 32 extra codes voor de bestaande
V22-speler registreren. Een voorbeeld van de indeling is
`{"version":1,"games":[{"id":"sneeuwrace","min":2,"max":6,"minSeconds":30,"maxSeconds":90}]}`.
Het bestand registreert alleen capaciteit en tijdsgrenzen. Geometrie, spelregels,
officiële uitslag en vrijgave blijven afhankelijk van de exporteur, server,
regie en afzonderlijke repetitie per spel. Houd de oorspronkelijke bronset
intact. Nieuwe spelinhoud vereist een eigen versie en controles.

## Versie en installatie

V22 gebruikt Unreal **5.9.0 Preview 2, CL60738873, ++UE5+Release-5.9**.
De bestaande Milo-installatie voor UE5.8 is hiervoor niet geschikt.
Bereid een nieuwe projectmap voor op basis van een complete werkende V22-kopie:

```sh
node scripts/vlampie-v5/prepare-unreal-project.mjs \
  /privé/volledig-V22/project /privé/V22-platform-proef /pad/UE_5.9.0-preview-2
bash unreal/DuindorpV22/Build-PlatformStudio.sh \
  /pad/UE_5.9.0-preview-2 /privé/V22-platform-proef
```

De voorbereiding weigert een bestaande doelmap, een andere enginebuild en
ontbrekende V22-content. De bronreceipt registreert voorbereiding met
`compiled:false`. Het Windows-bouwscript gebruikt dezelfde verifieerbare
bronvoorbereiding en verpakt het Win64 Game-target met DirectX 12 en Shader
Model 6. Geef een originele V22-projectmap en een nieuwe uitvoermap op.

```powershell
& .\unreal\DuindorpV22\Build-PlatformStudio.ps1 `
  -SourceProjectRoot 'D:\V22-origineel\project' `
  -EngineRoot 'D:\UE_5.9.0-preview-2' `
  -OutputDirectory 'D:\Vlampie-builds\V22-Development' `
  -ScratchRoot 'D:\Vlampie-cache\UE5' `
  -Configuration Development
```

Development en Shipping houden elk een eigen projectkopie, logboek en pakket.
Voor beide gebruikt Unreal dezelfde lokale cache voor afgeleide gegevens
wanneer de werkmappen onder de `.cache` van de werkruimte staan. Bij een
externe werkmap staat `v22-ue-60738873` onder `-ScratchRoot`. Bewaar die map
voor volgende builds. Unreal bepaalt zelf welke gegevens het kan hergebruiken.
De C++-compilatie en de controle van de pakketbestanden blijven afzonderlijke stappen.

Start het verpakte `DuindorpLive.exe` uit de uitvoermap. Gebruik
`-Configuration Shipping` voor het releaseprofiel. De pakket-receipt bevat de
SHA-256 van elk verpakt bestand, inclusief losse DLL's en assets, met
uitzondering van de receipt zelf. `Assert-PlatformStudioPackage` in
`Package-Inventory.ps1` controleert de volledige uitvoermap. De geïntegreerde
studiereceipt gebruikt de hash van de werkelijk draaiende gamebinary, of de
hash van de module-DLL wanneer die los geladen wordt in de editor.

## Aansluiten zonder nieuwe spelstaat of tweede geluid

1. Laat uitsluitend de bestaande, expliciet toegelaten besloten Vlampie-show toe
   via de serverconfiguratie. Andere shows en productie blijven uitgesloten.
2. Koppel vanuit die show een engine via de bestaande tijdelijke studiogrant.
   Bewaar config, grant en lokale tokens buiten browser, Git en Unreal Content.
3. Start de bestaande `scripts/studio-3d/sidecar.mjs` met de privéconfiguratie.
   Deze luistert alleen op `127.0.0.1:17858/bridge`; poort 8722 gaat niet open.
4. Maak een eigen IPC-map met mode 0700, of een Windows-ACL voor uitsluitend de
   operator en systeembeheerders. Start eerst het gebouwde project met die map:

```sh
UnrealEditor /privé/V22-platform-proef/DuindorpLive.uproject \
  -game -VlampiePlatformV5 -VlampiePlatformDirectory=/privé/vlampie-native \
  -nosound -ResX=1280 -ResY=720 -windowed
```

5. Wacht tot de speler zijn assets heeft geïnitialiseerd (`V13 ONLINE` in het
   private runtime-log). Totdat een geldige projectie arriveert blijft hij in
   een veilige wachtstand. Start daarna de adapter met het voorbeeld zonder geheimen:

```sh
node scripts/vlampie-v5/adapter.mjs /privé/vlampie-adapter.json
```

Een native bevestiging moet binnen acht seconden komen. Start de adapter dus
na de engine-initialisatie; verhoog geen wachttijd om een ontbrekende engine als
verbonden voor te stellen.

De adapter schrijft `binding-v5.json` en `platform-v5.json` atomair. De nieuwe
`TickPlatformV5` leest uitsluitend deze beperkte, versiegebonden projectie op de
game thread. `response-v5.json` ontstaat na toepassing op bord, molen en camera.
Dat is een **engine-status**, geen bewijs van een OBS-frame of tv-beeld.
2D blijft op programma. De adapter kan geen bron naar 3D bevestigen.

De gekoppelde modus omzeilt `v22.json`, `current.json`, lokale cues, media en
lokale uitslagkeuze. Ook `Load`, `PlayAudio` en `StartTracks` hebben eigen guards.
Film, `V13Proof` en `Legacy15` zijn niet tegelijk met platformmodus toegestaan.
De aparte `VlampiePlatformProof`-vlag maakt uitsluitend diagnostische screenshots;
zij is niet nodig voor gewone geïntegreerde weergave.
De gewone standalone V22-repetitie blijft beschikbaar zonder platformflag.

## Rechten en herstel

- De bestaande sidecar bewaakt show, engine, omgeving, producer-generatie,
  tijdelijke machtiging en duurzame volgorde. De adapter vereist bovendien het
  expliciete `vlampie`/`duindorp-v22`-profiel en een 2D-programmabron.
- Ronde-index 0 wordt alleen op deze grens V22-ronde 1; lobby-index −1 wordt
  `round:null`. Een andere prijsstap binnen dezelfde ronde wist het bord niet.
- Tijdens reserve komt alleen `scene:spin` binnen. De geheime bal bestaat niet
  in deze projectie. De bestaande servercommit bepaalt het cijfer; de studio
  doet geen trekking, prijstoekenning, registratie of eigen nummeruitspraak.
- Een nieuwe bevestigde commit geeft hoogstens één korte visuele onthulling.
  Herstel, herstart, verlopen pakket of een hold herhaalt geen oude onthulling,
  winnaarscene, entree, geluid of effect. Het volledige bord wordt rechtstreeks
  hersteld. Een verkeerde engine-ACK stopt de adapter; de show blijft behouden.
- Camera voorbereiden wijzigt alleen de voorbereide camera. Camera TAKE werkt
  in de studio; bronkeuze en OBS-bevestiging blijven afzonderlijke stappen.
- Alle audio blijft bij de bestaande platformmix. Alleen de gemeten mondstand
  gaat naar Vlampie. Bij hold, verlies of verlopen pakket gaat de mond neutraal.

## Uitvoerbare lokale proeven

```sh
node --test tests/vlampie-v5-adapter.test.mjs tests/studio-3d-sidecar.test.mjs
```

`fake-native.mjs` is expliciet een simulatie op loopback met eigen testbinding.
Die bewijst transport, privacy, volgorde en foutafhandeling. Hij bewijst geen
Unreal-compilatie, echte actorbinding, geluid, OBS, WHIP, telefoon of televisie.
Een build op V15-referentiecontent is alleen een bron-/API-proef. De latere
volledige V22-installatie is hieronder afzonderlijk geregistreerd.

## Uitgevoerde bronbuild op 15 december 2026

De 22 bronbestanden zijn daadwerkelijk gecompileerd en gelinkt met Unreal
5.9 Preview 2 CL60738873 en Clang 20.1.8 op de bestaande RunPod GPU-machine.
[De buildreceipt](../../verification/vlampie-v5/2026-12-15/native-build-receipt.json)
bevat het commando, de toenmalige bronhashes en de SHA-256 van die echte native
library. De definitieve overlay met 23 bronbestanden en framing is verderop
afzonderlijk geregistreerd.

De geïsoleerde bron-/API-proef gebruikte de aanwezige V15-content als
alleen-lezen referentie. Dat is geen vervanging voor het volledige V22-project.
De oorspronkelijke NFS-schrijfquota blokkeerde een shared-PCH; de geslaagde
herhaling gebruikte uitsluitend eigen `/tmp`-scratch en `-NoPCH`. Bestaande
projecten, enginebestanden, bronnen en content zijn niet aangepast.
Het runtime- en uitzendbewijs wordt afzonderlijk geregistreerd.


## Native beslisspelgeometrie

`VlampiePlatformGamesV5.inl` gebruikt de bestaande procedurele mesh-afspeler,
zonder lokale loting, cueautoriteit of audio. De getypeerde private voorbereiding
controleert de canonieke uitslag, spelcapaciteit en alle geometrieframes vóór
actorallocatie. Een echte laad-ACK bevestigt frame nul met verborgen meshes.
Officiële vrijgave maakt de machine zichtbaar; herstel toont een eindstill.

De volledige bron voor de zeven V22-geometriegeneratoren is niet meegeleverd.
Er zijn dus geen zeven extra gameactors of complete spelassets in deze overlay.
Het [private artefactcontract](../../docs/VLAMPIE-V5-STUDIO.md) beschrijft de
verplichte bronhashes, resultaten en fouten. De adapter start geen generator,
provider of TTS. Zonder die echte bron blijven de native gamecapabilities leeg.
De 2D-bekendmaking behoudt alle officiële finalisten en dezelfde winnaar.

`VlampiePlatformControlsV5.inl` koppelt de aanwezige `FHouding::Cue/Pose`,
`FV22Licht::Tick`, `FV14Sign::SetMode`, `FV22Gala` en `FBord::Show22` aan dezelfde
beperkte projectie. De vier expressiestijlen zijn expliciete Smile/Brow-mappings
op de bestaande kanalen; er is geen extra rigasset. Lichtintensiteit schaalt
uitsluitend de gebonden rig en laat de bestaande gezichtslamp staan. De puls
dimt eenmaal 18% gedurende één seconde. Handmatige acties en effecten zijn
momentaan, gededupliceerd en stoppen bij een hold. Hun herstel speelt niets af.
`sea` en `sign` gebruiken de al aanwezige camera-lambda's; voorbereiden verplaatst
de huidige camera niet. Zichtbaarheid ondersteunt werkelijk alleen het lichtbord
en de aanwezige prijspresentatie, geen gastdeur.

De native binary meldt in iedere receipt zijn eigen `controlProtocolVersion:2`
en `supportedFunctions`. De adapter mag uitsluitend de doorsnede daarvan
adverteren; een oude binary zonder lijst krijgt geen nieuwe functieknoppen.
`camera.framing` en de optionele framing bij prepare/TAKE gebruiken
`{offset:{x,y,z},fov}`: wereldruimte-centimeters ±150, beeldhoek 15–100 graden.
Voorbereiden bewaart metadata zonder de huidige camera aan te raken. TAKE past
de framing toe en een reset wist deze. `cameraState` in de receipt meet de echte
camera-actorpositie en beeldhoek; dat blijft gescheiden van OBS-bevestiging.
De zelfstandige, tijdgestuurde Grand-bewegingen zijn niet als geïntegreerde
losse move geadverteerd. Er wordt geen ontbrekende previewfeed nagebootst.

De echte één-bal-IPC-proef is uitgevoerd in Unreal met `-NullRHI`, op de
V15-contentreferentie. [Dit bewijs](../../verification/vlampie-v5/2026-12-15/native-nullrhi-fixture.json)
registreert de toegepaste bordstand en de eenmalige commit. NullRHI produceert
geen GPU-frames. [De afzonderlijke Vulkan-proef](../../verification/vlampie-v5/2026-12-15/native-gpu-runtime.json)
faalde vóór de spelmap op `VK_ERROR_INCOMPATIBLE_DRIVER`; er is geen OBS- of
televisiebeeld bevestigd. De bestaande pod is behouden en systeemdrivers zijn
niet veranderd.

## Volledig V22-project: build en staging op 15 december 2026

Na het bovenstaande eerste bronbewijs is de volledige installatie gevonden op
`/workspace/Vlampie/DuindorpLiveV22/project`. Alle 490 bestanden matchten het
originele SHA-256-manifest, inclusief 467 Content-bestanden. Na de proeven is
dat opnieuw gecontroleerd zonder verschillen. De aparte kopie
`/tmp/vlampie-v5-full-v22-20261215` bevat de V5-overlay en is succesvol gecompileerd
en gelinkt met dezelfde UE 5.9 Preview 2. Het origineel is alleen gelezen.

- [Volledige inventarisatie](../../verification/vlampie-v5/2026-12-15/native-full-v22-inventory.json).
- [Buildlog](../../verification/vlampie-v5/2026-12-15/native-full-v22-build.log) en
  [receipt met overeenkomende bronhashes](../../verification/vlampie-v5/2026-12-15/native-full-v22-build-receipt.json).
- [Echte staging-API/sidecar/native-proef](../../verification/vlampie-v5/2026-12-15/native-full-v22-staging-proof.json):
  de complete V22-actor bevestigde dezelfde officieel getrokken bal 29, ronde 1,
  epoch en pauze. Herstel speelde geen onthulling of geluid. 2D bleef op programma.
- [Vulkan-proef met deze complete kopie](../../verification/vlampie-v5/2026-12-15/native-full-v22-gpu.json):
  `vkCreateInstance` faalde vóór de spelmap op `VK_ERROR_INCOMPATIBLE_DRIVER` (-9).

Deze eerste volledige native proef gebruikte `-NullRHI` en bewees echte
actor-/bordtoepassing en transport. De bovenstaande Vulkan-fout is het historische
resultaat vóór het hieronder beschreven private runtimeherstel. Pod en
systeemdrivers zijn behouden.

Het complete Unreal-project heeft de eerder ontbrekende studio-Content opgelost.
De aparte V22-geometrieproductie (`show/regie.py`, `show/media22.py` en de volledige
bijbehorende generatoren) is ook hierin niet aanwezig. Native minigames blijven
daarom expliciet niet beschikbaar; er wordt geen geladen spelbeeld geveinsd.

## Afgeronde Vulkan- en stagingproef

De definitieve build bevat 23 gecontroleerde bronbestanden en module-SHA256
`773d0d7689819ba6d0485aacd1f5da65e254cf1ee692957c4b421515bd21f891`.
Dezezelfde module draaide op de bestaande RTX PRO 4000 Blackwell met driver
595.112.07, UE 5.9 Preview 2 CL60738873, Vulkan offscreen 1280×720 en `-nosound`.
De [buildreceipt](../../verification/vlampie-v5/2026-12-15/native-framing-build-receipt.json)
en [uiteindelijke GPU-proef](../../verification/vlampie-v5/2026-12-15/native-gpu-final-proof.json)
leggen bron, omgeving, commando's en afzonderlijke bewijzen vast.

Een dynamische loadertrace toonde de ontbrekende GLVND-dispatcher `libEGL.so.1`.
De officiële Ubuntu Noble-pakketten `libegl1` en `libglvnd0`, beide versie
1.7.0-1build1 amd64, zijn na controle van Release-handtekening, index en
pakket-SHA256 uitsluitend in een eigen tijdelijke prefix uitgepakt. Alleen de
procesgebonden `LD_LIBRARY_PATH` veranderde. `vkCreateInstance` ging van −9 naar 0;
er is geen `apt install`, driverwijziging, globale loaderaanpassing of alias naar
de NVIDIA-vendormodule uitgevoerd. De reproduceerbare scripts en manifesten staan
in [runtime-deps](runtime-deps/README.md); de .debs staan niet in Git.

De echte staging-API draaide commit
`2b83ef64efcf3a0747b282c33805982738a27648`, release `49463839577-1`.
De privéshow bleef steeds op officieel nummer 29, ronde-index 0, prijsstap 0,
dezelfde epoch, pauze en 2D-programma. De eerste diagnostische screenshotreadback
overschreed de wachttijd van acht seconden voor een volgende native receipt.
De adapter stopte correct; er werd geen stabiele verbinding geveinsd. Na herstart
van uitsluitend de reader bevestigde de warme engine 27 opeenvolgende polls in
14 seconden en daarna de drie echte serveropdrachten `camera.framing`,
`camera.prepare` en `camera.reset`. De bestaande serverregels zijn niet versoepeld.
De capturevlag is diagnostisch; dit is geen OBS- of prestatietest.

De volledige oorspronkelijke PNG's zijn apart geverifieerd op bestandsgrootte,
1280×720, alle chunk-CRC's, IEND en SHA256 en visueel bekeken:

- [Voor de framingproef](../../verification/vlampie-v5/2026-12-15/native-gpu-before-staging-framing.png):
  echte studio met Vlampie, machine en publiek; nummer 29 in kop, desk en
  75-ballenbord; status `Gepauzeerd`.
- [Na de framingproef en reset](../../verification/vlampie-v5/2026-12-15/native-gpu-after-staging-framing.png):
  dezelfde officiële stand en pauze in het herstelde wide-shot.

Dit bewijst werkelijk gerenderde GPU-frames. Het bevestigt geen OBS-programma,
hoorbare audio, WHIP, Chromecast of AirPlay. Voorbereiden heeft geen TAKE of
bronwissel uitgevoerd; 2D bleef actief. Fysieke uitzendproeven blijven afzonderlijk.

Na serverintrekking van de tijdelijke grant zijn alleen de eigen reader en
Unreal-runtime gestopt. De tijdelijke RSA-sleutel, envelopes, grants en private
configuraties zijn verwijderd. De [cleanupreceipt](../../verification/vlampie-v5/2026-12-15/native-final-cleanup-proof.json)
bevestigt afwezige eigen processen, 40 exacte kopieën, dezelfde 23 bronbestanden
en opnieuw 490 van 490 ongewijzigde originele projectbestanden. De geteste bundle
blijft beschikbaar onder
`/workspace/Vlampie/Codex-V5-Rehearsal-20261215/full-v22-773d0d76`, met verwijzing
naar originele Content en zonder credentials. De pod en andere projecten zijn
niet gestopt of gewijzigd.

## Win64-speler na het verpakken controleren

Voer vanuit de repository in PowerShell de offline proef uit met een nieuwe
bewijsmap buiten het pakket. Geef bij Shipping de door electron-builder
verpakte kopie in `win-unpacked\resources\StudioRuntime` op.

```powershell
& .\unreal\DuindorpV22\Test-PlatformStudioBoot.ps1 -Configuration Shipping `
    -PackageRoot $shippingRoot -EvidenceDirectory $newEvidenceDirectory
```

De proef verifieert de pakketbestanden, start de interne gamebinary zonder
showkoppeling en vraagt via de V22-inspectie twee verschillende beelden op.
Beide PNG's moeten 1280 × 720 zijn. Alleen na een normale afsluiting slaagt
de proef. Development vereist bovendien de logregels voor de engineversie,
het level, D3D12/SM6, de studio en de twee camerawissels. Shipping kan zonder
UE-log werken. In dat geval beschrijft het rapport het aangevraagde level
en renderer. De vastgelegde beelden bevestigen dan alleen de camera-uitvoer.
