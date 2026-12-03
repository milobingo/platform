Deze map bevat de bronoverlay voor het **werkelijke vierdelige Milo Grand Studio V2.0-project (Unreal Engine 5.8)**. De originele pakketten zijn in deze sessie op Drive gevonden en alle 283 bestanden (373.360.966 bytes) zijn tegen hun oorspronkelijke SHA-256-manifest gecontroleerd. De binaire assets worden niet opnieuw in Git opgenomen.

De overlay wijzigt de echte `MiloShowDirector`, `MiloStudioLightRig`, `MiloGrandStudioDirector` en `MiloShowGameMode`. `MiloPlatformStudioSubsystem` gebruikt het beproefde V1-patroon van een loopback-HTTP-client en uitvoering op de game thread, met de platformmachtiging en het beperkte nieuwe commandocontract. De losse V1-webserver en zijn autonome spelcommando’s worden niet mee gestart.

**Buildstatus: bron voorbereid en statisch/transport getest; niet met Unreal gecompileerd of op een GPU uitgevoerd.** Op deze ontwikkelmachine en de geverifieerde VPS is geen bruikbare Unreal 5.8-installatie/GPU gevonden. De native-, bewegende-preview-, OBS- en tv-repetities blijven daarom open. De bron is geen claim van een werkende native build.

Installeren op de uitzendcomputer:

1. Pak alle vier oorspronkelijke ZIP-delen in één nieuwe map uit. Bouw/importeer eerst de originele installatie met `Tools/Build-GrandStudio-Full.ps1 -EngineRoot '<werkelijk UE5.8-pad>'`. Die oorspronkelijke procedure controleert het ongewijzigde pakket en maakt de definitieve kaart `/Game/Maps/MiloStudioGrandStudio` uit de bronassets. Het pad wordt door de aanwezige `Engine/Build/Build.version` gecontroleerd.
2. Maak vanuit de platformrepository een **aparte** geïntegreerde kopie. De oorspronkelijke installatie en het oorspronkelijke manifest blijven intact:

   ```sh
   node scripts/studio-3d/prepare-project.mjs --verify-source /pad/GrandStudio-origineel
   node scripts/studio-3d/prepare-project.mjs --source /pad/GrandStudio-origineel --target /pad/GrandStudio-platform
   ```

3. Compileer op Windows met Visual Studio C++-toolchain en de gekozen UE5.8-installatie:

   ```powershell
   ./unreal/GrandStudioV2/Build-PlatformStudio.ps1 -ProjectRoot 'D:\Milo\GrandStudio-platform' -EngineRoot 'D:\Epic Games\UE_5.8'
   ```

   Dit roept de echte `Build.bat MiloCinematicStudioEditor Win64 Development -Project=... -WaitMutex -NoHotReloadFromIDE` aan. Alleen een geslaagde build met een bestaande DLL levert `Platform-Native-Build.json` met engineversie en hashes op. Gebruik na de overlay niet de originele bouw-/startwrapper: die hoort bij de oorspronkelijke bronhashes en oorspronkelijke DLL-bevestiging. Hernoem of herschrijf dat manifest niet om een fout te omzeilen.

4. Open in het platform de juiste afgeschermde repetitieshow, neem bewust de bestaande regie over, zet 3D voor die show aan en maak een **Unreal-koppeling**. Bewaar uitsluitend die tijdelijke engine-machtiging in een lokaal privébestand. Een compositor-machtiging is een andere rol; een Unreal-ACK kan OBS niet bevestigen. Maak een vaste UUID voor `engineId`, neem `gameId`, de exacte omgevingsoorsprong en de actuele producer-generatie over. Begin met `scripts/studio-3d/example-sidecar.json`; zet echte paden/configuratie buiten project/Content/assets en buiten Git. Geen providerkey, eigenaarscookie of Supabase-serviceaccount is nodig.
5. Beperk op Linux de privémappen tot 0700 en configuratie/grant tot 0600. Beperk op Windows de ACL van die map en bestanden tot de huidige operator, SYSTEM en Administrators; verwijder geërfde toegang van Users/Authenticated Users/Everyone. De sidecar weigert brede ACLs. Laat de sidecar alleen op de GPU-computer lopen:

   ```sh
   node scripts/studio-3d/sidecar.mjs /private/milo-studio/sidecar.json
   ```

   De sidecar bindt vast op `127.0.0.1`, maakt een afzonderlijk 0600-native-tokenbestand en bewaart de upstreamvolgorde duurzaam vóór elke aanvraag. Native HTTP bevat geen upstreammachtiging. Naar het platform gaat uitsluitend HTTPS met de showmachtiging; er is geen inkomende Unreal-poort op internet nodig. Voor een remote GPU: gebruik dit uitgaande HTTPS-pad over een geauthenticeerd privétransport waar de omgeving dat vereist, en stel de loopbackpoort niet publiek open.
6. Start de ingebouwde echte studio, op 720p zonder Unreal-audio:

   ```powershell
   ./unreal/GrandStudioV2/Start-PlatformStudio.ps1 -ProjectRoot 'D:\Milo\GrandStudio-platform' -EngineRoot 'D:\Epic Games\UE_5.8' -PrivateConfig 'D:\Milo-private\sidecar.json'
   ```

   De start gebruikt `-game -MiloPlatformStudio -ResX=1280 -ResY=720 -NoSound`. OBS neemt dit venster als afzonderlijke **videobron**. De bestaande Milo-uitzendbron blijft de enige eigenaar van nummers, muziek, effecten en livegesprekken. Activeer geen Unreal/desktop/microfoonaudio erbij. De bronwissel en echte outputbevestiging lopen via de aparte OBS-compositor en bestaande WHIP/tv-route.

Zonder `-MiloStandaloneRehearsal` zijn lokale start/pauze/reset/undo/volgende ronde/trekking/standalonecues en toetsen geblokkeerd. Ook Blueprint-aanroepen op deze bestaande schrijffuncties lopen door dezelfde guard. Alleen de aparte expliciete repetitiestart met `-MiloStandaloneRehearsal` geeft de oude zelfstandige proefbediening vrij; deze modus maakt geen platformverbinding. Beide modusvlaggen samen geven geen standalone schrijfrecht. Gebruik nooit de V1-webbrug naast de geïntegreerde versie.

De native momentopname herstelt uitsluitend bevestigde nummers, ronde, hold, camera en duurzame visuele instellingen. De machine toont het laatste nummer; de bestaande onafhankelijke 2048×408-desk toont alle 75 cijfers. Reserveringen dragen geen verborgen nummer over. Een nieuwe canonieke `commitId` kan via de aparte `PlatformReveal` een beperkte Point/Idle-presentatie en machineaccent starten, uitsluitend bij een bevestigd nummer zonder hold. Eerste snapshot en herverbinding zetten alleen de commitbaseline en spelen deze onthulling niet opnieuw af. Resultaatcaptions komen uitsluitend uit de officiële gepubliceerde serveruitkomst. Een momentopname speelt geen oude uitspraak, winnaaractie, puls of gastentree af. Automatische verlichting wordt alleen bij een werkelijke mode-/cue-/presetwijziging hersteld; een herhaalde snapshot schakelt niet naar de oude standalone Welcome-cue. Blikrichting en de laatst ingestelde expressie worden hersteld; een nieuwe expressie en Stop wissen alleen de vorige expressie en laten audio-visemen/mondsturing intact. Publiek mondsignaal komt uitsluitend uit de bestaande audio-eigenaar; stop/pauze/uitval zet de mond neutraal.

De beschikbare camera’s, Grand-bewegingen, echte animaties, morphs, belichte rig en aanwezige gastactor bepalen de functiecatalogus. Een ontbrekende gast wordt niet gespawned. Deurblokkades verschijnen in de cataloguslabel en een onveilige beweging geeft `failed`. `light-pulse` gebruikt de bestaande langzame enkelvoudige rigpuls. Handmatige lichtpresets zijn een tijdelijke override van de lopende cue in automatische modus; de volgende draaiboekcue herstelt de ingestelde automatische verlichting. `manual` blijft staan tot bewust `auto` wordt gekozen.

`camera.prepare` bewaart alleen de voorbereiding. De camera verplaatst pas bij TAKE. Deze bron levert nog geen beveiligde videomonitor: `preview.kind` en `programme.kind` zijn eerlijk `none`. Er wordt geen still of bewegende preview voorgespiegeld. De bron bevat een optionele geïsoleerde 640×360 `SceneCaptureComponent2D` met `GetLocalPreviewTarget()` voor een lokale UMG-monitor (`-EnableLocalPreview` in de startwrapper). Die beweegt alleen de capturecomponent en nooit de programmcamera. Deze extra renderpass staat standaard uit tot de GPU-belasting is gemeten. Beveiligde webmonitor/Pixel Streaming-doorgifte en de GPU-kwaliteit moeten op de aanwezige uitzendcomputer worden ingericht en beproefd voordat dit als livefunctie kan gelden.

Voor commands wordt eerst een lokale duurzame receipt geschreven, vervolgens een `accepted`-ACK op het platform bevestigd en daarna de echte actorfunctie uitgevoerd. Camera- en deurbewegingen blijven `accepted` tot de beweging werkelijk klaar is; een gesloten/bezette deur of ontbrekende asset geeft `failed`. Native `applied` betekent studio toegepast, en is nooit OBS/WHIP/televisiebewijs. Een gastbeweging is pas geslaagd na het expliciete voltooide route-eindresultaat van dezelfde routepoging; stilstand na blokkade, verdwenen acteur of afbreken geeft `failed`. Native bewegingsdeadlines zijn begrensd door de echte commandvervaltijd, inclusief transporttijd en ACK-marge. Timeout, pauze, einde of verbindingsverlies bevriezen gast, deur en camera voordat een fout wordt gemeld. Een expliciete Stop annuleert oudere native bewegingen en verouderde ACKs zodat die later niet alsnog uitvoeren. Commands worden bij een herstart niet opnieuw afgespeeld. De sidecar laat na tien seconden zonder het oude native proces een nieuw proces met dezelfde engine-identiteit toe; gelijktijdige processen zijn geblokkeerd. Bewaar het volgordejournal. Bij een sidecarherstart maakt hij een nieuw lokaal token: herstart daarna ook Unreal zodat het dat token opnieuw leest. Wis een achtergebleven tokenbestand alleen nadat beide processen aantoonbaar gestopt zijn. Bij ingetrokken/verlopen koppeling wordt de studio stilgezet en moet in het platform opnieuw expliciet worden gekoppeld.

Terugrollen: kies en bevestig in de bevoegde regie **Naar 2D-uitzending**, controleer OBS/WHIP, stop Unreal en de sidecar en trek hun showmachtigingen in. Schakel daarna 3D uit. Nummers, rondes, resultaten, eventuele spelblokkades en de bestaande uitzendmix blijven op de platformserver staan. De ongewijzigde originele studio kan in de aparte map blijven staan voor geïsoleerde repetitie.

Uitgevoerde tests staan in `tests/studio-3d-sidecar.test.mjs` en `tests/studio-3d-native-source.test.mjs`. Het HTTP-transport is werkelijk gestart met een herkenbare lokale fixture, inclusief authenticatie aan beide kanten, afwijzing van cross-origin/cookies, uitsluiten van privédata en herstel van de aanvraagvolgorde. De native schrijfguards zijn een bronaudit; daarnaast worden de gedeelde pure C++-beleidsfuncties voor lichtwijzigingen, routevoltooiing en vervaltijden werkelijk gecompileerd en uitgevoerd met de beschikbare systeemcompiler. Dit is geen Unreal-compilatie of actorproef. Voor hervatten: controleer opnieuw overlayhashes, compileer op de echte GPU-machine en registreer buildreceipt/commit vóór de volledige stagingrepetitie met ronde/claims/gelijkspel/belmoment en 2D–3D–2D.

Gebruikte primaire technische documentatie: [UE5.8 FHttpModule](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/HTTP/FHttpModule?application_version=5.8), [UE HTTP-module](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/HTTP?application_version=5.8) en de meegeleverde V1-loopbackbron. De exacte actorfuncties zijn geverifieerd tegen het oorspronkelijke V2.0-project, niet tegen veronderstelde API’s.
