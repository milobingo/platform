# V5-vervolg: onafhankelijke acceptatie- en overdrachtscontrole

## Actuele aanvulling: R4 gesloten, normale configuratie bevestigd

Deze aanvulling staat los van het behouden historische controlepunt hieronder.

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

## Historisch controlepunt van 22:46 UTC


Controlepunt: 15 december 2026, 22:46 UTC. Vergeleken met `START-HIER.md` uit
`Vlampie-V5-Codex-Diagnose-en-Vervolg.zip`, de aanwezige broncode en de hieronder
genoemde bewijsbestanden. Dit document voert geen nieuwe uitzending uit en
vervangt het [werkrapport](VLAMPIE-V5-VERVOLG-RAPPORT-2026-12-15.md) niet.
Een geïmplementeerde helper, geslaagde build of native ACK bewijst afzonderlijk
geen ontvangen uitzending, fysieke apparatuurtest of integrale vrijgave.

## Vastgelegde omgeving

- R2 draaide op `3f7f023eee1fdaa0ca93bb0d7f6d84cca6318555`
  (`49610344881-1`). De afzonderlijke R3-functionele proeven en de nieuwe Grand-cyclus zijn werkelijk uitgevoerd op
  `b20c23a785c144cc70b06c87796078d62de621ab` (`49647614532-1`), met
  de pauzecorrectie en renderbarrière.
  [R3-releasebewijs](../verification/vlampie-v5/vervolg-2026-12-15/r3-staging-deployment.json).
  De eerdere [ruimteweigering](../verification/vlampie-v5/vervolg-2026-12-15/deploy-capacity-refusal.json)
  blijft als historische mislukte poging bewaard.
- Finalecode `fd56eb04b2b88e3694cbd4b8ec5036c8eebe8f75` heeft groene main-CI,
  maar beschermde stagingpogingen `49662940351-1` en `49662940351-2` faalden vóór activatie. Deze historische weigeringen zijn behouden.
  De voorwaardelijke nieuwe observer weigerde daarom vóór navigatie: nul
  browserdocumenten geopend, geen eigenaarreload of runtimewrites. [Eerste gatebewijs](../verification/vlampie-v5/vervolg-2026-12-15/r3-final-observer-deploy-gate-refusal.json). De [afzonderlijke tweede weigering](../verification/vlampie-v5/vervolg-2026-12-15/r3-final-observer-deploy-retry2-gate-refusal.json) bewaart dezelfde nulacties en een eigen bevestiging dat b20 actief bleef.
  De derde gewone poging `49662940351-3` is daarna volledig geslaagd en publieke
  health bevestigt exact fd56/R3/release3. De [echte nieuwe observer](../verification/vlampie-v5/vervolg-2026-12-15/r3-observer-final-fd56-actual.json)
  controleerde vervolgens 320/390/1920 vanuit de juiste eigenaarcontext zonder
  eigenaarreload, writes of media. De titel/knop/label-overlap is weg; 390 en
  desktop passen. Op320px blijft de stille receiver te breed voor zijn smallere
  monitorcard en wordt de rechterrand geknipt. De visuele320px-acceptatie is
  daarom expliciet niet geslaagd. De live-audiocorrectie vereist nog haar eigen
  nieuwe werkelijke oproepmeting; deploy of observer bewijst die niet.
- De geteste native module is
  `a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0`,
  gebouwd met Unreal 5.9 Preview 2, CL 60738873, op de bestaande RunPod.
  [Buildreceipt](../verification/vlampie-v5-vervolg/2026-12-15/native/build-receipt.json)
  en [bronreceipt](../verification/vlampie-v5-vervolg/2026-12-15/native/source-receipt.json)
  binden de proeven aan de concrete build.
- Productie is niet uitgerold. De laatste bewaarde behoudcontrole bewijst
  productie 1/1 en staging 11/11 oorspronkelijke shows ongewijzigd; alleen de
  vier exact toegelaten technische dossiers zijn toegevoegd.
  [Databasecontrole](../verification/vlampie-v5/vervolg-2026-12-15/original-games-after-r3.json)
  en [490 oorspronkelijke Unreal-bestanden](../verification/vlampie-v5-vervolg/2026-12-15/native/originals-after-r2-complete.json).

## Opdracht tegenover implementatie en echte proeven

| Vereiste | Aanwezige implementatie | Werkelijk bewijs en resterende grens |
| --- | --- | --- |
| Afzonderlijke besloten stagingroute, één mix, 2D-terugval | `server/vlampie-v5-policy.js`, `server/studio-3d.js`, `server/program-broadcast.js`, `scripts/vlampie-v5/private-programme.mjs` en `private-programme-browser.mjs` gebruiken show-/generatiegebonden rechten, bestaande WHIP/HLS en `existing-output`. De oorspronkelijke 2D-fixture blijft afzonderlijk afgeschermd. | R2 heeft echt 2D- en 3D-programma via WHIP ontvangen en is na elke uitslag teruggekeerd naar 2D/manualpause. [Ontvangen 2D](../verification/vlampie-v5-vervolg/2026-12-15/programme/r2-actual-received-2d.json) en de zeven driverbestanden onder [driverbewijs voor Plingo](../verification/vlampie-v5/vervolg-2026-12-15/plingo-r2-driver-actual.json). Dit is de softwarecompositor, geen fysieke OBS-proef. |
| Versiegebonden export, exacte serverwinnaar, private voorbereiding | `scripts/vlampie-v5/vendor/duindorp-v22-20261215/show/export-v5.cjs`, `geometry-worker.mjs`, `geometry-sandbox.py` en `result-artifacts.mjs` behouden de 14 originele bronnen, koppelen canonieke winnaar-ID aan index en vereisen exact `(duur + 22) × 30` frames, seed en hashes. | [28 strikte varianten](../verification/vlampie-v5/vervolg-2026-12-15/current-strict-diagnosis-28.json): 14 origineel geweigerd, 14 aparte V5-exports geaccepteerd. [Acht werkelijke workerexports](../verification/vlampie-v5/vervolg-2026-12-15/worker-eight-real-geometry-exports.json) inclusief maxima. Dit bestandsbewijs staat los van uitzending. |
| Verborgen uitslag tot officiële vrijgave; Plingo en overige zes | `server/vlampie-v5-results.js`, `scripts/vlampie-v5/adapter.mjs`, `unreal/DuindorpV22/Source/DuindorpLive/VlampiePlatformGamesV5.inl` en de gewone bingohandlers delen dezelfde officiële uitslag. Geen extra loting of zelfstandige audio. | Alle zeven R2-serveruitslagen zijn via de normale claims en echte meldvensters vrijgegeven. Native hidden/start/beweging/eind en ontvangen winnaarbeelden zijn bewaard. Zie [native overzicht](../verification/vlampie-v5-vervolg/2026-12-15/native/r2-seven-native-summary.json), [ontvangstvoorbeeld Plingo](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/r2-plingo.json) en afzonderlijke `*-r2-driver-actual.json`. De aparte R3-Plingo is via echte UI gepauzeerd en hervat; [native freeze](../verification/vlampie-v5-vervolg/2026-12-15/native/r3-plingo-native-freeze.json) en [bewuste 3D → 2D → 3D](../verification/vlampie-v5/vervolg-2026-12-15/r3-paused-source-switch-actual.json) bewaren dezelfde frame386, uitslag, epoch, bordstand en audio-eigenaar. Een ontvangen opname van die bronwissel is daarmee nog niet bewezen. |
| Geen tweede onthulling bij duplicaat of herstart | `adapter.mjs`, `duplicate-result-probe.mjs` en de native result-loader bewaren IDs/fingerprints en herstellen in `restore` zonder oude commands/audio. | Alle zeven exacte oorspronkelijke startcue-duplicaten en UE-only warme herstarts zijn geslaagd met dezelfde uitslag, epoch, bordstand en manualpause/2D. [Native overzicht](../verification/vlampie-v5-vervolg/2026-12-15/native/r2-seven-native-summary.json). Warme startup duurde circa 221–234 s; dit is geen naadloze beeldcontinuïteit. |
| Verkeerde seed/winnaar/beschadigd bestand weigeren | Strikte Node- en native hash-/canonicalisatiecontrole, plus `tests/vlampie-v5-geometry-worker.test.mjs`, `vlampie-v5-adapter.test.mjs` en `vlampie-v5-results.mjs`. | [Geïsoleerde echte GPU-proef](../verification/vlampie-v5-vervolg/2026-12-15/native/gpu-isolated-plingo-protocol-proof.json) wijst verkeerde seed, winnaar en hash af. Geen ongeldige productie- of deelnemerinput gebruikt. |
| Grand onafhankelijk voorbereiden/TAKE/pauze/hervat/annuleren | `server/studio-3d-model.js`, `scripts/vlampie-v5/native-controls.mjs`, `frontend/VlampieV5Workspace.jsx` en `VlampiePlatformCameraV5.inl` scheiden previewmove, programma en serverklok. | [R2-opening](../verification/vlampie-v5/vervolg-2026-12-15/grand-r2-opening-actual.json) bewijst normale UI, native/serverklokken, pauze/hervat en annuleren op 3D met dezelfde bordstand. In R2 was de gelijktijdige decoder al gestopt. De eerste afzonderlijke [R3-poging](../verification/vlampie-v5/vervolg-2026-12-15/r3-grand-single-attempt-failed.json) bewijst wel onafhankelijke PREPARE, maar de enige TAKE werd geweigerd nadat de native-heartbeat verdween. Die mislukte TAKE is nooit herhaald. Na geteste adapterreparatie is een [nieuwe bewuste poging met nieuw move-ID](../verification/vlampie-v5/vervolg-2026-12-15/r3-grand-new-bounded-attempt-actual.json) werkelijk geslaagd: PREPARE/TAKE/pauze/native freeze/hervat/annuleren via gewone UI; cancel op server 20318/native 19688 ms van de vaste 45000 ms. De onafhankelijke [RTC/HLS-opname](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/r3-grand-cycle-av60.json) omvat de echte cyclus en statische intervallen, met positieve PCM, p95-bovengrenzen en herstelde korte haperingen. Dit is geen 45 of 60 seconden ononderbroken camerabeweging en geen exacte 30fps-claim. [Gewone 2D-fallback zonder Unreal](../verification/vlampie-v5/vervolg-2026-12-15/r3-native-loss-2d-fallback-actual.json) is daarop werkelijk geslaagd met dezelfde mix en officiële staat. Een aparte bewegende preview en bruikbare gastdeur/gastacteur zijn niet bewezen. |
| Bewegend 720p30, vertraging en onderbrekingsherstel | Native capture/JPEG, begrensde prefetch, expliciete bron-ACK en `frontend/vlampie-v5-programme-capture.js` zijn aanwezig. De actieve R3-release beperkt verborgen 2D-renderwerk en vereist een vers frame vóór terugkeer. | Native [120 s](../verification/vlampie-v5-vervolg/2026-12-15/native/r2-initial-capture-120s.json) en [Race 60 s](../verification/vlampie-v5-vervolg/2026-12-15/native/r2-race-motion-capture-60s.json) halen circa 29,9 unieke voltooide GPU-frames/s. De echte programmabrowser haalt circa 22 fps; [Plingo](../verification/vlampie-v5/vervolg-2026-12-15/plingo-r2-programme-fps-actual.json) heeft expliciet `target30UniqueFramesPassed:false`. R3 heeft afzonderlijke [bewegende native/JPEG-bronmetingen](../verification/vlampie-v5-vervolg/2026-12-15/native/r3-plingo-native-moving-source60.json). De nieuwe externe proef decodeert op het uitgespeelde eindbeeld 28,124 RTC- en 29,916 HLS-frames/s; dat bewijst nog geen 30 unieke bewegende geometriebeelden/s door de gehele keten. |
| HLS opnieuw meten; fysiek OBS/Cast/AirPlay | `private-receive-probe.mjs`, `private-clock-bounds.mjs`, bestaande HLS-diagnostiek en de beveiligde tv-route zijn aanwezig. | [R2 60 s](../verification/vlampie-v5/vervolg-2026-12-15/external-decoder-r2-first-partial.json) decodeert echt 720p WebRTC/HLS, gebruikt 1s-segmenten en heeft nul reconnects/freeze-events. p95-bovengrenzen zijn circa 138 ms/3508 ms. De volledige AV-gate faalt omdat de laatste positieve PCM ouder is dan 20 s; 2D is geen 3D30-bewijs. De [R3-eindbeeldproef](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/r3-static-finale-av60.json) heeft inmiddels 60,3 s echte 720p WebRTC/HLS, recente positieve PCM op beide routes en NTP-gecontroleerde p95-bovengrenzen 305,18/3643,18 ms. Er was één herstelde HLS-gap van 300 ms. Dit betreft een uitgespeeld 3D-eindbeeld met bewegende tijdcode, geen bewegende Plingo-proef. [Bronmetingen in hetzelfde venster](../verification/vlampie-v5-vervolg/2026-12-15/native/r3-endstill-av-source-windows.json) blijven afzonderlijk. Geen fysieke OBS-, Chromecast/Google TV- of AirPlay-proef uitgevoerd. |
| Privé/live/retour zonder backstagelek | De bestaande callstatus, LiveKit, gezinsopt-in en programmabus worden hergebruikt; `frontend/VlampieV5CallPanel.jsx` en de private beltools voegen geen tweede belsysteem toe. | Werkelijke [A](../verification/vlampie-v5-vervolg/2026-12-15/calls/r2-call-a-actual-private-return.json) en [B](../verification/vlampie-v5-vervolg/2026-12-15/calls/r2-call-b-actual-private-return.json) bewijzen privéaudio, afwezigheid van de meettonen in programma en herstel van video/PCM vóór bewuste holdvrijgave. R3 [A](../verification/vlampie-v5-vervolg/2026-12-15/calls/r3-call-a-private-live-attempt-return.json) bevestigt privé/retour, maar de enige echte live-muted poging **faalde**: gekozen gezinstoon ontbrak aantoonbaar in de programmaopname. R3 [B](../verification/vlampie-v5-vervolg/2026-12-15/calls/r3-call-b-app-closure-return.json) bewijst echte appsluiting, gesloten gespreksbronnen met behouden hold, nieuw passief document en gemeten retour vóór expliciet beoordeelde host-manualvrijgave. Dit is geen netwerkverlies- of player-returned-API-proef. De eerdere CDP-pakketverliespoging brak WebRTC niet. |
| Eén hoorbare mix en voorbereide show-/belspraak | De bestaande mix is behouden; [nummer 72](../verification/vlampie-v5-vervolg/2026-12-15/calls/r2-last-number72-programme-before-calls.json) is via de gewone audiobankroute daadwerkelijk gespeeld en ontvangen. | Positieve PCM is afzonderlijk bewaard bij Race, Case, Pusher en Midnight. Stack/Wheel waren stil. [TTS-readiness](../verification/vlampie-v5-vervolg/2026-12-15/calls/r2-fixed-call-speech-readiness.json) is 0/105, met tien ontbrekende vaste belteksten. De aanwezige Vlampie-audiobank vervangt die ontbrekende cache niet. |
| Twee volledige besloten shows, één door operator zonder ontwikkelaar | Fixture-, driver- en operatorrunbooks zijn aanwezig. | **Open:** zeven technische vollekaartrondes en gerichte gesprekken omvatten geen normale opening, volledige showopzet, alle uitvalroutes en finale. Er zijn geen twee integrale repetitieopnamen of onafhankelijke operatorrepetitie vastgelegd. |

## Geen integrale vrijgave

De capabilitycatalogus blijft leeg. De zeven native decoderproeven zijn geen
goedkeuring van alle zeven spellen voor normaal gebruik. Ook de werkelijk
ontvangen Case-opname toont nog een
[VSM-overflowwaarschuwing](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/r2-case-vsm-warning.png).
Ook de nieuwe daadwerkelijk ontvangen [Grand-beelden](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/r3-grand-received-visual-review.json) tonen de native VSM-overflowwaarschuwing op opnameframes 33 en 40 s. De echte bediening en AV-doorvoer zijn daarmee geen geslaagde visuele kwaliteitsacceptatie. De waarschuwing is niet gemaskeerd.
De [geïsoleerde A/B-voorbereiding](../verification/vlampie-v5-vervolg/2026-12-15/native/vsm-ab-preparation.json)
is geen bewezen oplossing. Inmiddels is de afzonderlijke offline
[window7 A1/B/A2-reeks](../verification/vlampie-v5-vervolg/2026-12-15/native/vsm-ab-window7.json)
daadwerkelijk volledig uitgevoerd: dezelfde Case82/immutableDDC/a6-module,
waarden1→0→1, echte completed-frameondergrenzen29,909/29,907/29,870fps en
volledige10s-eindmeting/12s-legeACKs. De initiële queue-overflow is in alle
drie processen gelogd. Root heeft uitsluitend de
[drie gelijkgetimede45s-beelden](../verification/vlampie-v5-vervolg/2026-12-15/native/vsm-ab-window7-root-visual-review.json)
werkelijk bekeken: geen grove schaduw-/volumetrischewijziging en geen
warningtekst op die middelbeelden. Alle negen originele beeldhashes zijn
bewaard. Dit toont geen verbetering of integrale programmaacceptatie;
geen kandidaat is goedgekeurd/toegepast. De eerdere vijf GPU-fouten en
afzonderlijke artifact-preflightweigering blijven behouden. De
[afsluitaudit](../verification/vlampie-v5-vervolg/2026-12-15/native/originals-after-vsm-window7.json)
bevestigt490/36/26/a6/773d onveranderd en geen eigen renderer. Een nieuwe
kwaliteitsvariant of programmaverificatie heeft afzonderlijke toestemming
en een nieuwe geldige scope nodig.

## Eerdere vervolgstappen en huidige uitvoergrens

1. De R3-proef is normaal gesloten; haar machtigingen zijn verlopen en worden
   niet opnieuw gebruikt. Behoud de afzonderlijke historische R3-show
   `02704d1c-297c-473c-8765-0315e8a56f3d`, marker
   `c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5`. De eigen nieuwe Plingo-ronde en
   vier nieuwe codes behouden de volledige R1/R2-hashes. Open geen oude uitslag
   opnieuw. De bestaande bewijsbestanden voor aanmaken en verzegelen zijn geen
   vervanging van werkelijk releasebewijs. De nieuwe R4 is een afzonderlijke
   strikt2D-belproef met eigen target/config/scope; die neemt geen oude
   3D-/nativegrants over. Alleen haar afzonderlijke actuele meetrapport kan
   later een R4-uitkomst aantonen.
2. De echte UI-pauze/hervat en bewuste 3D → 2D → 3D tijdens dezelfde Plingo-cue
   zijn nu bewezen met native/server-ACKs. De eerste geplande bewegende AV-proef
   weigerde vóór media door een exclusieve werkmapfout; het latere geslaagde
   AV-venster begon pas na het echte native eindframe. Bewaar dit onderscheid.
3. Bewaar de eerste mislukte Grand-TAKE en veilige 2D-terugval. De eerste
   upstream 409 verloor zijn responsebody; alleen een later incident is expliciet
   als 409/conflict/heartbeat vastgesteld. Na geteste begrensde transportafhandeling
   volgde één nieuwe bewuste poging met nieuw move-ID, niet een retry van het oude
   commando. Die normale vijfstappencyclus en drie nativeklokproeven zijn nu
   geslaagd, met onafhankelijke 60 s AV-opname. De +45-testcue overlapte annuleren;
   beide acties zijn echt bevestigd en de tijdstippen blijven in het bewijs.
   Afzonderlijke bewegende preview en gastdeur/acteur blijven open.
4. De [instrumenteerde tweede-tabpoging](../verification/vlampie-v5/vervolg-2026-12-15/r3-observer-actual-refusal.json)
   weigerde bij wachten op de observerwerkruimte: document volledig geladen,
   doelhash verdwenen, geen werkruimte, API-fout of geblokkeerde write/socket.
   Alleen de nieuwe tab werd gesloten. De [concrete diagnose](../verification/vlampie-v5/vervolg-2026-12-15/r3-observer-context-diagnosis.json)
   bewees daarna een harnasfout: CDP vouwde meerdere werkelijke Chromiumcontexten
   samen in één Playwrightcontextobject; `context.newPage()` opende daardoor een
   andere context zonder aanmeldcookie en kwam op `/login`. De appautorisatie
   was daarmee niet defect bevonden. De [echte lokale regressie](../verification/vlampie-v5/vervolg-2026-12-15/r3-observer-context-chromium-regression.json)
   met twee synthetische contexten bewijst de afgeschermde helperfix, zonder
   stagingrequests. De [gecorrigeerde stagingherhaling](../verification/vlampie-v5/vervolg-2026-12-15/r3-observer-actual.json)
   is vervolgens werkelijk geslaagd na native herstel: 1920/390, geen horizontale
   overflow, geen writes/sockets/audio, andere client-ID en dezelfde bevoegde
   regisseur, 2D-programma, 24/62 en audio-eigenaar. Alleen de nieuwe tab werd
   gesloten. De 390px-opname toont nog overlappende placeholdertekst in de
   ongeopende stille Programma-monitor; dit is een afzonderlijke visuele
   beperking in de gedeployde release. Een minimale lokale CSS-correctie is
   daarna werkelijk gecontroleerd op320/390/1920 met idle- en foutfase; alle
   dertien lokale monitortests slaagden. Na echte fd56-uitrol bevestigde de nieuwe
   gewone observer390/1920 zonder overlap. Op320px bleek echter een aanvullende
   ancestor-clippinglimiet: de receiverbreedte320 past niet in de270px kaart.
   De eerste boxassertie vergeleek inhoud met de te brede receiver en miste dat;
   de echte screenshots en afzonderlijke visuele beoordeling bewaren die
   beperking. Geen stagingherhaling of appcorrectie is daarmee geclaimd. De afzonderlijke [negatieve renewOnly-proef](../verification/vlampie-v5-vervolg/2026-12-15/authority/r3-renewonly-wrong-client.json) is daadwerkelijk uitgevoerd: precies één gewone heartbeatPOST van de andere client kreeg 409/control_expired, zonder controleclaim, overname of gewijzigde spel-/programme-/audio-eigenaar. Dit bewijst niet alle verkeerde-client-acties of een runtimeverlopen lease.
5. Herstel en herhaal de werkelijk gefaalde live-gezinsaudio, rond de echte
   netwerkverliesproef, fysieke apparaten en beide volledige
   operatorrepetities af. Besluit daarna apart over beschikbaarheid en productie.

De private R3-helpers zijn inmiddels verlopen historische uitvoerhulpmiddelen.
Een nieuwe proef vraagt een nieuwe expliciet begrensde scope. Alleen de hierboven gekoppelde
werkelijke proeven tellen als uitgevoerd. De hierboven afzonderlijk gekoppelde runtimeproeven zijn wel uitgevoerd; het
bijwerken van dit document verandert geen grant, database, GPU-proces of Git.


Aanvullende lokale 320px-correctie: [14 echte Chromium-checks](../verification/vlampie-v5/browser/programme-monitor/containment-fix-local-summary.json)
zijn geslaagd met 26px appinsets en alle ancestorgrenzen. De bekeken opname toont
264px receiver in 266px kaart, ook met fouttekst. Dit is een afzonderlijke lokale
bronvalidatie; de bewaarde echte fd56-clipping wordt daardoor niet als geslaagd
aangemerkt. Live 16:9 en alle bestaande monitor-/bronwisseltests blijven groen.
