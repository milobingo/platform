# V5.1 — actuele besloten R4-proef

Dit is een uitvoeringslog, geen vrijgave. Productie, bestaande shows en `approvedGames=[]` blijven behouden. Een opname of duurproef telt pas na werkelijk ontvangen beeld en geluid.

## Werkelijk bevestigd op 16 december 2026

- Beschermde staginguitrol [49930657531](https://github.com/milobingo/platform/actions/runs/49930657531) is geslaagd: app `0753e2edf7cf87aad0e40fa966c24fea8b698a82`, release `49930657531-1`, configuratie `staging-vlampie-v51-full-r4-2026-12-16`.
- Productie-health bevestigt ongewijzigd `d7d14958afe1b000d6da4f4310c0aab02c88da36`, release `45229874387-1` en `production-2026-11-15-v1`.
- Eén nieuwe besloten show `6927c706-5b2c-4170-8499-9d9a90af449e` heeft vier proefboekjes. Twintig oudere spelrecords, twee fictieve kindprofielen en drie rollen zijn bij aanmaak ongewijzigd gecontroleerd. Er zijn geen echte deelnemers uitgenodigd.
- De scope is daadwerkelijk uitgegeven om **23:21:12.196 UTC** en vervalt op **17 december 03:21:12.196 UTC**. Deze eindtijd is niet verlengd.
- De gewone browserbediening doorliep claim (generatie 13), overname in een tweede tab (14) en herladen (15). Daarna is dezelfde bestaande regiehouder via de gewone API gekoppeld aan engine, compositor en OBS; geen nieuwe producerclaim of wijziging van spelcontrole.
- De show is gewoon gestart en gepauzeerd, met nul getrokken ballen en nul uitslagen op het koppelmeetpunt.
- Alle 127 vaste audiofragmenten zijn cache-only hergebruikt: nul nieuwe fragmenten en nul providerverzoeken. Voor de 24 bel-/naamclips zijn 24 nieuwe showbindingen gemaakt, zonder oude goedkeuring over te nemen. Volledige afspeelcontrole loopt afzonderlijk; dit is geen menselijke uitspraakgoedkeuring.
- De helperbundel is apart bewaard op `c978556c5419e2f24839026ee738e7ec30550321`. De echte scopegebonden bundel bevat 202 gehashte bestanden, manifest `578b5b5cd30c2a4eacb6988db4ab95bd753c0fb0dbb52aaec1196fb02eef8f7b`. Een afzonderlijke importderivaat maakt alleen de receiver geschikt voor zijn exacte private SHM-profielmap; de oorspronkelijke 202 bestanden blijven behouden.
- Onafhankelijke read-only NTP-pakketparen van GPU-machine en ontvangende machine worden werkelijk opgeslagen. Dit verandert geen systeemklok en bewijst op zichzelf geen beeldvertraging.

Het [openbare koppelbewijs](../verification/vlampie-v51/rehearsal/r4-actual-authority-and-pairing-2026-12-16.json) bevat uitsluitend technische metadata en hashes. Toegangsmiddelen en opnames staan buiten Git.

## Werkelijke opname gestart op 17 december

De aparte ontvanger neemt sinds **00:01:15.749 UTC** de gewone 720p-uitzendmix op. Het oorspronkelijke duurvenster loopt van **00:01:15.751 tot 02:01:15.751 UTC**. Dit blijft open totdat werkelijk 7200 seconden zijn ontvangen; een tussentijdse status met nul continuïteitsfouten is geen voltooide duurproef. Beide gezinsclients ontvingen de eenmalige testtoon. De RAW begon te laat om die korte toon daarin te bewijzen; opening, welkom en uitleg zijn daarna wel met positieve PCM en echte frames ontvangen.

De volledige showrunner is eenmaal gestart vanuit dezelfde regiegeneratie 15 en dezelfde oorspronkelijke scope. De tv-feed startte via de gewone bediening na de eerste officiële bal. De gewone JPEG-route blijft actief; de losse directe transportproef is na 48,7 seconden veilig gestopt en blijft als mislukt bewaard. Zie [de afzonderlijke transportmeting](VLAMPIE-V51-DIRECTE-STAGINGPROEF-R4.md).

Het [opnamestartbewijs](../verification/vlampie-v51/rehearsal/r4-actual-recording-start-2026-12-17.json) bevat de oorspronkelijke recorderidentiteit, proces- en bronhashes en echte ontvangercounters. Korte freezes zijn daarin zichtbaar; stabiele 30 fps is nog niet aangetoond. De eerste Plingo-export wacht op één volledige officiële uitslag met de volledige animatie en bevestigde terugkeer naar 2D. Een lopende RAW of technische toon wordt daarvoor niet als voltooide opname aangemerkt.

## Eerste uitslag: voorbereiding gestopt vóór onthulling

De eerste HLS-watch stopte op een fout bij het lezen van een privaat bestand; de tv-encoder is via de gewone stoproute bevestigd gestopt. De fout blijft als mislukt bewaard. Een expliciete WebRTC-voortzetting gebruikte dezelfde journals, recorder, regiegeneratie en oorspronkelijke eindtijd. Alleen de optionele HLS-meetpointer ontbreekt in die afzonderlijke configuratie; de oorspronkelijke configuratie en de zeven-film-/7200-secondenvoorwaarden blijven behouden.

De R4-HLS-bronlezers gebruiken nu een gedeelde strikte JSON-lezer die maximaal drie keer heropent wanneer het geopende inode werkelijk is ontkoppeld en een ander, even strikt privaat bestand aanwezig is. Rechten, eigenaar, canoniek pad, hardlink- en groottegrenzen blijven gehandhaafd. Tien gerichte tests omvatten een echte `open → rename → fstat(nlink=0)`-volgorde en onveilige vervangingen. Dit is bron- en regressiebewijs: de oorspronkelijke HLS-fout bevatte geen inode-diagnose, dus die specifieke oorzaak is niet bewezen. De immutable oorspronkelijke 202-runtimebestanden worden hierdoor niet aangepast en een nieuwe tv-meting blijft afzonderlijk nodig.

Bal 53 (nummer 4) is vervolgens één keer via de gewone audio-cue uitgesproken en werkelijk met beeld en positieve PCM ontvangen. De eerdere 52 uitspraken zijn niet herhaald. Na het gewone meldvenster ontstond de eerste officiële uitslag. De native voorbereiding daarvan faalde met `native_v22_geometry_unavailable_or_not_applied`; er was nog geen 3D-TAKE of animatiestart. De huidige diagnose betreft deze ongeopenbaarde uitslag. Dit is geen geslaagde Plingo-opname. Zie [het afzonderlijke fout- en ontvangstbewijs](../verification/vlampie-v51/rehearsal/r4-first-speech-and-native-prepare-failure-2026-12-17.json).

De native oorzaak is daarna concreet afgebakend: het echte geometriebestand staat onder `/dev/shm/.../ipc/results/`, terwijl Unreal het lexicale `/tmp/.../ipc/results/`-pad controleert. Beide wijzen via de bestaande IPC-symlink naar hetzelfde device en inode. Bytes, SHA-256, CRC, canonieke voorbereiding, winnaarbinding en alle 2460 frames passen; de geometrie was nog niet geladen. De aparte R4-aliasderivaat verandert uitsluitend de padspelling bij de private pakketwrite en controleert daarvoor de oorspronkelijke scope, UID, rechten, symlink, bestandsgrootte en inodegelijkheid. Vier Node- en drie Pythongevallen slagen; de inverse afleiding herstelt de oorspronkelijke adapterhash `bf0025e6…` exact. De oorspronkelijke 202-runtime en B5-binary worden niet overschreven. Dit bronbewijs is nog geen uitgevoerde herstart of geslaagde native voorbereiding.

## Stilstand in het oorspronkelijke duurvenster

De oorspronkelijke soak bevat drie `receiver-stalled`-meldingen om **00:48:26.925**, **00:48:27.949** en **00:48:28.971 UTC**, met bron 2D. Het venster is niet opnieuw gestart en kan niet meer als foutloze 7200-secondenproef slagen. Dezelfde RAW en tracks bleven actief. De bewaarde samples tonen tijdelijk gelijke frame-/bytecounters en daarna voortgang; de oorzaak is nog niet bewezen. De aparte `progress.failures:0`-waarde mag deze soakmeldingen niet verbergen. Zie [het onveranderde stilstandbewijs met 21 oorspronkelijke samples](../verification/vlampie-v51/rehearsal/r4-original-7200-stall-2026-12-17.json). De opname loopt verder voor de showproef; een latere hervatting maakt de eerdere stilstand niet ongedaan.

## Neutraal adapterherstel en resterende stagingcontrole

Om **01:25:28 UTC** is de aliasadapter daadwerkelijk hersteld. De eerste nieuwe native ACK bevat uitsluitend herstel van dezelfde bevestigde stand: 53 ballen, laatste nummer 4, dezelfde nog onbevestigde uitslag, bron 2D, geen onthulling en geen audioherhaling. De overige zeven processen en de oorspronkelijke scope zijn behouden. Het [afzonderlijke herstelbewijs](../verification/vlampie-v51/rehearsal/r4-actual-neutral-adapter-repair-2026-12-17.json) bewaart ook de mislukte eerste start: de lokale sidecar weigerde die wegens de bestaande lease van tien seconden. De latere eenmalige start wachtte die lease af; eerdere fouten blijven zichtbaar. Dit herstel bewijst nog geen afspelen van Plingo.

De kleine appcorrecties uit #34–#36 zijn samengevoegd naar main `946c787fa77d5be136af159e6a9c388e115dd509`. De nieuwe voorbereiding gebruikt een nieuwe presentatie-ID voor dezelfde canonieke uitslag en bewaart de mislukte poging. Na werkelijk geblokkeerde browseraudio is expliciete activering nodig; transportherstel blijft begrensd. Alle 61 gerichte OBS-controles slagen. Exacte main-CI [49950904918](https://github.com/milobingo/platform/actions/runs/49950904918) is volledig geslaagd: 157 browsercases, tien V5.1-herstelcases en beide heartbeatcases. De beschermde staginguitrol [49953129154](https://github.com/milobingo/platform/actions/runs/49953129154) is geslaagd; de publieke healthcheck bevestigde om 01:48:07 UTC app `946c787`, release `49953129154-1` en dezelfde R4-configuratie. De bestaande regie- en outputbrowsers zijn niet herladen en gebruiken nog hun eerdere `0753e2e`-clientassets. Zie [CI-, deploy- en clientherkomstbewijs](../verification/vlampie-v51/rehearsal/r4-main946-ci-and-staging-deploy-2026-12-17.json). Er is geen productie-uitrol.

Voor de latere storingstest is een afzonderlijke bronvariant gecontroleerd die pas na kernelbevestigde adapterexit en tien seconden leasewachttijd een nieuwe gewone game-/studio-/ontvangerstatus leest. Het herstel blijft begrensd tot negentig seconden vanaf die oorspronkelijke exit; de termijn wordt niet per fase vernieuwd. Vijf pure tests en exacte inverse bronafleiding slagen. Deze variant is nog niet uitgevoerd. De oorspronkelijke kwaliteitsproef blijft FAILED; een afzonderlijke technische herstelproef kan dat oordeel niet vervangen.

De oorspronkelijke duurmeting is daadwerkelijk voltooid om **02:01:15.752 UTC**: 7200,001 seconden, 6991 samples en 160 positieve PCM-samples. `durationPassed=true`, maar `receiverContinuityPassed=false` en status **mislukt** door exact de drie bovenstaande stilstanden. Dezelfde recorder ging daarna verder als `recording-after-soak`; er is geen nieuw venster of nieuwe opname aangemaakt. Zie [het definitieve duur- en continuïteitsresultaat](../verification/vlampie-v51/rehearsal/r4-original-7200-final-2026-12-17.json).

## Herstelactie na de staginguitrol afgewezen

De gewone herstelactie is om **01:51:32.406 UTC** één keer uitgevoerd en door de server afgewezen met HTTP 409 `v51_result_recovery_engine`. De actuele engine was verbonden en de oorspronkelijke grant was geldig, maar zowel `minigames` als `rehearsalMinigames` was leeg. Dezelfde oude voorbereiding bleef mislukte status houden: geen nieuwe ID, geen 3D-TAKE, geen onthulling en geen audioherhaling. De wrapper is daadwerkelijk gestopt; er volgt geen automatische herhaling. De reden waarom de adapter geen spellen meer adverteert wordt apart onderzocht. Zie [het daadwerkelijke afwijzingsbewijs](../verification/vlampie-v51/rehearsal/r4-actual-recovery-refusal-2026-12-17.json).

## Nog niet als geslaagd geteld

De nieuwe volledige officiële Plingo-opname van 82 seconden plus bronwissels, alle zeven ontvangen spellen, volledige proefuitzending, daadwerkelijke 7200-secondencontinuïteit en de resterende gesprekken/storingen zijn op dit checkpoint nog open. De eerdere directe GPU-component ontving circa 83 seconden synthetisch materiaal; dit vervangt geen officiële proefuitslag of showmix. De ontvangende CPU-browser presenteerde daarin circa 27 fps; stabiele 30 fps is daarmee niet bewezen.

Fysieke OBS, Chromecast/Google TV, AirPlay en twee menselijke generale repetities zijn voorbereid maar niet uitgevoerd. Zie [operatorrepetities](VLAMPIE-V51-OPERATORREPETITIES.md).

## Exact hervatpunt voor dezelfde werkomgeving

Privéwerkmap: `/home/codex/repos/milobingo/.local/v51-broadcast-private-20261216/full-runtime-r4`.

- Actuele machtiging: `issued-scope.json`; normale browserautoriteit: `bootstrap-authority/final-binding.json`.
- Werkelijke koppeling: `adopt-broadcast-confirmed.json`; beperkte credentials: `adopted/`.
- Immutable oorspronkelijke runtimebron: `runtime-tools-actual/source/`; echte bronpin: `runtime-tools-actual/runtime-manifest.json`.
- Gewone volledige-showconfig: `full-config.json`; iedere toegestane wijziging heeft een apart origineel en amendmentbewijs.
- Afzonderlijk technisch 83s-ontvangerplan: `technical83-preparation/`; dit start geen recorder of duurproef.
- Reguliere 7200s-ontvangerderivaat: `receiver-shm-entry-overlay/`, manifest `5eb19b46ab7a2cf560b915bcab70b78708226a51f5745b966f45472c547e4485`.
- Klokcollector: `clock-watch-attempt1-process.json`; bronpulscontroller: `clock-mcp-pulse-attempt2-controller.json`, functions-cel `2260`. De eerste cel `2258` is gestopt na een lokale fout vóór de eerste inboxpublicatie; die fout is behouden.
- Native-runtime op RunPod: `/tmp/vlampie-v51-staging-full-show-r4-20261216`; eigen IPC: `/dev/shm/vlampie-v51-staging-full-show-r4-20261216/ipc`; originele 490 bestanden blijven onder `/workspace/Vlampie/DuindorpLiveV22/project`.

Controleer vóór een vervolg eerst de oorspronkelijke eindtijd en daadwerkelijke PID/starttijd/commandofingerprints. Herstart geen verlopen scope, herhaal geen officiële onthulling en neem oude mislukte duurvensters niet over. Gebruik na afloop de gewone beperkte intrekkingen, stop uitsluitend eigen geverifieerde processen, bewaar de opnames en herstel staging via de beschermde uitrolroute naar de normale configuratie. De [R3-uitvoering](VLAMPIE-V51-R3-UITVOERING.md) blijft als afzonderlijke mislukte historie behouden.
