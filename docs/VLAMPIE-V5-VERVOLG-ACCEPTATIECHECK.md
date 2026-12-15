# V5-vervolg: onafhankelijke acceptatie- en overdrachtscontrole

Controlepunt: 15 december 2026, 20:32 UTC. Vergeleken met `START-HIER.md` uit
`Vlampie-V5-Codex-Diagnose-en-Vervolg.zip`, de aanwezige broncode en de hieronder
genoemde bewijsbestanden. Dit document voert geen nieuwe uitzending uit en
vervangt het [werkrapport](VLAMPIE-V5-VERVOLG-RAPPORT-2026-12-15.md) niet.
Een geïmplementeerde helper, geslaagde build of native ACK bewijst afzonderlijk
geen ontvangen uitzending, fysieke apparatuurtest of integrale vrijgave.

## Vastgelegde omgeving

- De bewezen R2-apprelease is `3f7f023eee1fdaa0ca93bb0d7f6d84cca6318555`
  (`49610344881-1`). De nieuwe pauze- en rendercorrecties hebben nog geen
  geslaagde stagingherhaling; de latere activering is op de ruimtecontrole
  geweigerd. Zie [releasebewijs](../verification/vlampie-v5/vervolg-2026-12-15/r2-deployed-release-health.json)
  en [deploydiagnose](../verification/vlampie-v5/vervolg-2026-12-15/deploy-capacity-refusal.json).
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
| Afzonderlijke besloten stagingroute, één mix, 2D-terugval | `server/vlampie-v5-policy.js`, `server/studio-3d.js`, `server/program-broadcast.js`, `scripts/vlampie-v5/private-programme.mjs` en `private-programme-browser.mjs` gebruiken show-/generatiegebonden rechten, bestaande WHIP/HLS en `existing-output`. De oorspronkelijke 2D-fixture blijft afzonderlijk afgeschermd. | R2 heeft echt 2D- en 3D-programma via WHIP ontvangen en is na elke uitslag teruggekeerd naar 2D/manualpause. [Ontvangen 2D](../verification/vlampie-v5-vervolg/2026-12-15/programme/r2-actual-received-2d.json) en de zeven driverbestanden onder [driverbewijs](../verification/vlampie-v5/vervolg-2026-12-15/). Dit is de softwarecompositor, geen fysieke OBS-proef. |
| Versiegebonden export, exacte serverwinnaar, private voorbereiding | `scripts/vlampie-v5/vendor/duindorp-v22-20261215/show/export-v5.cjs`, `geometry-worker.mjs`, `geometry-sandbox.py` en `result-artifacts.mjs` behouden de 14 originele bronnen, koppelen canonieke winnaar-ID aan index en vereisen exact `(duur + 22) × 30` frames, seed en hashes. | [28 strikte varianten](../verification/vlampie-v5/vervolg-2026-12-15/current-strict-diagnosis-28.json): 14 origineel geweigerd, 14 aparte V5-exports geaccepteerd. [Acht werkelijke workerexports](../verification/vlampie-v5/vervolg-2026-12-15/worker-eight-real-geometry-exports.json) inclusief maxima. Dit bestandsbewijs staat los van uitzending. |
| Verborgen uitslag tot officiële vrijgave; Plingo en overige zes | `server/vlampie-v5-results.js`, `scripts/vlampie-v5/adapter.mjs`, `unreal/DuindorpV22/Source/DuindorpLive/VlampiePlatformGamesV5.inl` en de gewone bingohandlers delen dezelfde officiële uitslag. Geen extra loting of zelfstandige audio. | Alle zeven R2-serveruitslagen zijn via de normale claims en echte meldvensters vrijgegeven. Native hidden/start/beweging/eind en ontvangen winnaarbeelden zijn bewaard. Zie [native overzicht](../verification/vlampie-v5-vervolg/2026-12-15/native/r2-seven-native-summary.json), [ontvangstopnamen](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/) en afzonderlijke `*-r2-driver-actual.json`. Plingo mist nog de echte pauze-/hervatproef. |
| Geen tweede onthulling bij duplicaat of herstart | `adapter.mjs`, `duplicate-result-probe.mjs` en de native result-loader bewaren IDs/fingerprints en herstellen in `restore` zonder oude commands/audio. | Alle zeven exacte oorspronkelijke startcue-duplicaten en UE-only warme herstarts zijn geslaagd met dezelfde uitslag, epoch, bordstand en manualpause/2D. [Native overzicht](../verification/vlampie-v5-vervolg/2026-12-15/native/r2-seven-native-summary.json). Warme startup duurde circa 221–234 s; dit is geen naadloze beeldcontinuïteit. |
| Verkeerde seed/winnaar/beschadigd bestand weigeren | Strikte Node- en native hash-/canonicalisatiecontrole, plus `tests/vlampie-v5-geometry-worker.test.mjs`, `vlampie-v5-adapter.test.mjs` en `vlampie-v5-results.mjs`. | [Geïsoleerde echte GPU-proef](../verification/vlampie-v5-vervolg/2026-12-15/native/gpu-isolated-plingo-protocol-proof.json) wijst verkeerde seed, winnaar en hash af. Geen ongeldige productie- of deelnemerinput gebruikt. |
| Grand onafhankelijk voorbereiden/TAKE/pauze/hervat/annuleren | `server/studio-3d-model.js`, `scripts/vlampie-v5/native-controls.mjs`, `frontend/VlampieV5Workspace.jsx` en `VlampiePlatformCameraV5.inl` scheiden previewmove, programma en serverklok. | [R2-opening](../verification/vlampie-v5/vervolg-2026-12-15/grand-r2-opening-actual.json) bewijst normale UI, native/serverklokken, pauze/hervat en annuleren op 3D met dezelfde bordstand. Een daadwerkelijk ontvangen bewegende Grand-opname ontbreekt: de gelijktijdige decoder was al gestopt. Een aparte bewegende preview en bruikbare gastdeur/gastacteur zijn niet bewezen. |
| Bewegend 720p30, vertraging en onderbrekingsherstel | Native capture/JPEG, begrensde prefetch, expliciete bron-ACK en `frontend/vlampie-v5-programme-capture.js` zijn aanwezig. De kandidaat beperkt verborgen 2D-renderwerk en vereist een vers frame vóór terugkeer. | Native [120 s](../verification/vlampie-v5-vervolg/2026-12-15/native/r2-initial-capture-120s.json) en [Race 60 s](../verification/vlampie-v5-vervolg/2026-12-15/native/r2-race-motion-capture-60s.json) halen circa 29,9 unieke voltooide GPU-frames/s. De echte programmabrowser haalt circa 22 fps; [Plingo](../verification/vlampie-v5/vervolg-2026-12-15/plingo-r2-programme-fps-actual.json) heeft expliciet `target30UniqueFramesPassed:false`. Volledige 720p30-doorgifte en de nieuwe renderoptimalisatie blijven open. |
| HLS opnieuw meten; fysiek OBS/Cast/AirPlay | `private-receive-probe.mjs`, `private-clock-bounds.mjs`, bestaande HLS-diagnostiek en de beveiligde tv-route zijn aanwezig. | [R2 60 s](../verification/vlampie-v5/vervolg-2026-12-15/external-decoder-r2-first-partial.json) decodeert echt 720p WebRTC/HLS, gebruikt 1s-segmenten en heeft nul reconnects/freeze-events. p95-bovengrenzen zijn circa 138 ms/3508 ms. De volledige AV-gate faalt omdat de laatste positieve PCM ouder is dan 20 s; 2D is geen 3D30-bewijs. Geen fysieke OBS-, Chromecast/Google TV- of AirPlay-proef uitgevoerd. |
| Privé/live/retour zonder backstagelek | De bestaande callstatus, LiveKit, gezinsopt-in en programmabus worden hergebruikt; `frontend/VlampieV5CallPanel.jsx` en de private beltools voegen geen tweede belsysteem toe. | Werkelijke [A](../verification/vlampie-v5-vervolg/2026-12-15/calls/r2-call-a-actual-private-return.json) en [B](../verification/vlampie-v5-vervolg/2026-12-15/calls/r2-call-b-actual-private-return.json) bewijzen privéaudio, afwezigheid van de meettonen in programma en herstel van video/PCM vóór bewuste holdvrijgave. Live-muted/live en echte verbindingsuitval zijn nog niet gerepeteerd. De CDP-pakketverliespoging brak de echte WebRTC-verbinding niet. |
| Eén hoorbare mix en voorbereide show-/belspraak | De bestaande mix is behouden; [nummer 72](../verification/vlampie-v5-vervolg/2026-12-15/calls/r2-last-number72-programme-before-calls.json) is via de gewone audiobankroute daadwerkelijk gespeeld en ontvangen. | Positieve PCM is afzonderlijk bewaard bij Race, Case, Pusher en Midnight. Stack/Wheel waren stil. [TTS-readiness](../verification/vlampie-v5-vervolg/2026-12-15/calls/r2-fixed-call-speech-readiness.json) is 0/105, met tien ontbrekende vaste belteksten. De aanwezige Vlampie-audiobank vervangt die ontbrekende cache niet. |
| Twee volledige besloten shows, één door operator zonder ontwikkelaar | Fixture-, driver- en operatorrunbooks zijn aanwezig. | **Open:** zeven technische vollekaartrondes en gerichte gesprekken omvatten geen normale opening, volledige showopzet, alle uitvalroutes en finale. Er zijn geen twee integrale repetitieopnamen of onafhankelijke operatorrepetitie vastgelegd. |

## Geen integrale vrijgave

De capabilitycatalogus blijft leeg. De zeven native decoderproeven zijn geen
goedkeuring van alle zeven spellen voor normaal gebruik. Ook de werkelijk
ontvangen Case-opname toont nog een
[VSM-overflowwaarschuwing](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/r2-case-vsm-warning.png).
De [geïsoleerde A/B-voorbereiding](../verification/vlampie-v5-vervolg/2026-12-15/native/vsm-ab-preparation.json)
is geen bewezen oplossing; een volledig gecontroleerde A1/B/A2-uitkomst en
daarna aparte programmaverificatie ontbreken op dit controlepunt.

## Concrete volgende uitvoerstap

1. Activeer eerst een exacte geslaagde apprelease met de pauzecorrectie,
   renderbarrière en gecontroleerde publisher. Verifieer release-SHA én actief
   configuratie-ID; lokale tests vervangen die controle niet.
2. Gebruik uitsluitend de afzonderlijke R3-show
   `02704d1c-297c-473c-8765-0315e8a56f3d`, marker
   `c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5`. De show en het pakket zijn
   [aangemaakt](../verification/vlampie-v5/vervolg-2026-12-15/r3-fixture-created.json)
   en [verzegeld](../verification/vlampie-v5/vervolg-2026-12-15/r3-config-sealed.json),
   maar `stagingServiceActivated:false`. Eén nieuwe Plingo-ronde en vier nieuwe
   codes behouden de volledige R1/R2-hashes. Geen oude uitslag opnieuw openen.
3. Na afzonderlijke runtime-GO: echte UI-pauze tijdens die nieuwe Plingo-cue;
   bewust 3D → 2D → 3D met dezelfde epoch, uitslag, 24 nummers, hold en
   audio-eigenaar; daarna bewust hervatten. Meet native klok en daadwerkelijk
   ontvangen bewegend programma afzonderlijk.
4. Meet Grand en minimaal 60 s externe 3D-WebRTC/HLS met verse kijkrechten,
   echte klokmarge en recente positieve PCM. Beoordeel unieke native frames,
   publisherframes en ontvangstfps apart. Geplande chimes mogen een mislukte
   ontvanger niet beëindigen of ontbrekend afspeelbewijs vervangen.
5. Rond de ontbrekende live-/uitvalproef, fysieke apparaten en beide volledige
   operatorrepetities af. Besluit daarna apart over beschikbaarheid en productie.

De lokale R3-UI-/observer-/chimehelpers onder
`.local/v5-vervolg-private-r3-20261215/geometry-probes` zijn alleen voorbereiding.
Er is in deze acceptatiecontrole geen browser, grant, database, GPU-proces of
uitzending gestart en geen Git-handeling uitgevoerd.
