# Vlampie prepared-call: lokale componentproef

Zes browserproeven geslaagd op 15 december 2026 in 8,7 seconden: de vijf bestaande Milo-gezinsproeven en één aanvullende Vlampie-proef. De aanvullende proef gebruikt `callProfile=vlampie-v5-prepared-v1`, dezelfde PlayerLiveCallController, FamilyParticipation en LegacyFamilyLiveCall, en de echte transities uit live-call-model. De fixture bestaat uitsluitend uit fictieve gezinnen en synthetische media.

De nieuwe proef toont de verplichte controle van de laatste officiële bal, afzonderlijk gezinsakkoord in de privékamer, prepared readiness zonder OpenAI-sessie, één magiekeuze, direct stoppen en het behouden van het strengere Vlampie-formulier voor terugkeer naar YouTube. De centrale trekkingsblokkade blijft vast. De gewone Milo-proeven behouden hun bestaande videobediening en bewijzen geen fysieke verbinding.

```sh
BROWSER_BASE_URL=http://127.0.0.1:4175 FAMILY_CALL_EVIDENCE_ROOT=verification/vlampie-v5/browser/calls node_modules/.bin/playwright test tests/browser/family-calls.spec.mjs --workers=1 --output=.local/vlampie-v5-call-browser-final --reporter=line
```

Deze browserproef gebruikt geen echte microfoon, LiveKit-provider, YouTube-stream, OBS, publiek of AI. De V5-runtimeguard voor externe oproepen blijft gesloten; de afzonderlijke servercontractproef toetst de daadwerkelijke handler met expliciete providerstubs. Het screenshot en JSON-bestand `vlampie-prepared-strict-return` tonen de uiteindelijke veilige terugkeerstatus. Er wordt geen geslaagde fysieke belrepetitie geclaimd.
