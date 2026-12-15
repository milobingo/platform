# Duindorp Live V22 — alleen meelezen vanuit Vlampie Studio V5

Dit is de echte C++-bron uit het meegeleverde V22-project, met een afzonderlijke
platformmodus. Dit pakket bevat **geen volledig Unreal-contentproject**. Het
originele bronmanifest staat in `Original-Source-SHA256.json`; de oorspronkelijke
bestanden worden niet aangepast om controlefouten te verbergen.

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
ontbrekende V22-content. De bronreceipt zegt nadrukkelijk `compiled:false` totdat
een echte build is uitgevoerd. Bouw op Windows dezelfde `DuindorpLiveEditor`
Development-target via de `Build.bat` van deze gecontroleerde engine.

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
Film, proof en legacy-modi zijn niet tegelijk met platformmodus toegestaan.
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
Een eventuele build op V15-referentiecontent is alleen een bron-/API-proef en
maakt de ontbrekende volledige V22-installatie niet compleet.

## Uitgevoerde bronbuild op 15 december 2026

De 22 bronbestanden zijn daadwerkelijk gecompileerd en gelinkt met Unreal
5.9 Preview 2 CL60738873 en Clang 20.1.8 op de bestaande RunPod GPU-machine.
[De buildreceipt](../../verification/vlampie-v5/2026-12-15/native-build-receipt.json)
bevat het commando, de bronhashes en de SHA-256 van de echte native library.
Alle gecompileerde bronhashes komen overeen met deze overlay.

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

De echte één-bal-IPC-proef is uitgevoerd in Unreal met `-NullRHI`, op de
V15-contentreferentie. [Dit bewijs](../../verification/vlampie-v5/2026-12-15/native-nullrhi-fixture.json)
registreert de toegepaste bordstand en de eenmalige commit. NullRHI produceert
geen GPU-frames. [De afzonderlijke Vulkan-proef](../../verification/vlampie-v5/2026-12-15/native-gpu-runtime.json)
faalde vóór de spelmap op `VK_ERROR_INCOMPATIBLE_DRIVER`; er is geen OBS- of
televisiebeeld bevestigd. De bestaande pod is behouden en systeemdrivers zijn
niet veranderd.
