# R2: oorspronkelijke adapterexception vastleggen

De werkelijke R2-adapter met SHA-256
`b000580096a9ca38d55475b3138a10b94d2c839a5863ce31a08d5a370b0323d6`
is op 16 december 2026 om **17:03:48,771 UTC** geëindigd. Zijn laatste
toegepaste packet, sequentie 7949, was uitgegeven om 17:03:42,195 UTC.
Het bestaande veilige log bevat alleen de generieke terminale melding.
Dat bewijst geen HTTP 502, netwerkfout of precieze exceptionklasse. De afstand
van 6,576 seconden past bij de bestaande begrensde requestduur, maar is geen
gemeten requesttiming. Een `TimeoutError`, `TypeError` of `SyntaxError` blijft
zonder oorspronkelijke exceptiongegevens niet onderscheidbaar.

De diagnostiekkandidaat observeert uitsluitend de bestaande
requestpromise. Bij falen onthoudt een WeakMap de oorspronkelijke actie en
gemeten duur. Hij werpt exact hetzelfde exceptionobject opnieuw op, zonder
retry, responsevervanging, extra request of aangepast stopgedrag. Alleen de
terminale CLI-catch kan voor de vaste R2-show, generatie 9 en oorspronkelijke
deadline 19:11:50,363 UTC een extra gestructureerde logregel schrijven.

De regel bevat alleen vaste binding/provenance, toegestane exceptionnaam,
een toegestane code en cause-code, bestaande upstreamactie/status en gemeten
duur. Bericht, stack, URL, responsebody, headers en credentials worden niet
gelezen of doorgegeven. Onbekende waarden worden `unknown`/`null`. De bestaande
menselijke veilige terminale melding blijft behouden. Bij een fout vóór de
eerste bevestigde grant staat `grantExpiryServerConfirmed:false`: de vaste
fixturedeadline is dan een bekende scopebinding, geen beweerde serverbevestiging
of nieuwe machtiging.

De kandidaat wijzigt geen 401/403/409-afhandeling, bestaande 502-backoff,
nativewachtbudget, grantverloop, sequence, ACK, snapshot-, onthullings- of
audiobeleid. De oorspronkelijke adapterbytes en foutlogs blijven intact.

De kandidaat is eenmaal gestart op staging om **17:22:11,102 UTC**, met
dezelfde bestaande enginegrant, generatie 9, pollinstelling 250 ms en vaste
vervaltijd. De native studio en media zijn daarbij niet herstart. Rond
120 seconden na de start was de adapter nog gezond; de later gestarte
read-only sampler bewaarde 146 werkelijke waarnemingen over 72,925 seconden,
zonder gewijzigde spelstand of nieuwe onthulling. Het eerste kortstondige
herstelpacket is niet vastgelegd en geldt dus niet als runtimebewijs.
Zie `verification/vlampie-v51/rehearsal/r2-adapter-diagnostic-restore-120s.json`.
Er was geen actieve programmepublisher: deze proef dekt niet de volledige
videoketen of mogelijke extra belasting tijdens audiovoorbereiding.

Gerichte controle:

```text
node --test tests/vlampie-v51-adapter-exit-diagnostic.test.mjs tests/vlampie-v51-native-heartbeat-recovery.test.mjs tests/vlampie-v5-adapter.test.mjs
```

Werkelijk resultaat: **49/49 geslaagd**, geen skips; ESLint geslaagd. Er zijn
echte lokale loopback-/CLI-tests en geïsoleerde native simulaties in deze
reeks, geen stagingrequest of echt deelnemersgesprek. De nieuwe terminale
fetchtest controleert oorspronkelijke erroridentiteit, geen extra retry,
geen tweede native toepassing en geen audio-/balreplay. Privacytests maken
`message` en `stack` onleesbaar en controleren dat onbekende private waarden
niet in de diagnose terechtkomen.

Het afzonderlijke werkelijke negatieve programmabewijs staat in
`verification/vlampie-v51/rehearsal/r2-recovery-publication-stale.json`.
Daar is de eerste captureguardfout `publication-stale` aantoonbaar; de
oorzaak van de ontbrekende ownerpublicaties moet afzonderlijk worden gemeten.

De afzonderlijke diagnosekandidaat is op 16 december gebouwd zonder de geïmporteerde oude runtime te vervangen. Een build van de ongewijzigde adapterbron reproduceert exact de werkelijke oude bundle `b000580096a9ca38d55475b3138a10b94d2c839a5863ce31a08d5a370b0323d6` (96.272 bytes). De kandidaat is `4a2a311e46d0f258f16c30970e6426b6065e156ab898adeabbf7fe30c7d9cfe4` (99.346 bytes). Beide behouden 250 ms polling, de oorspronkelijke zes seconden requestdeadline, dezelfde retry-, lease-, native- en autorisatiecontroles en hetzelfde bestaande journal.

`scripts/vlampie-v51/video-r2-adapter-diagnostic-restore.py` is een afzonderlijke eenmalige, standaard alleen lezende launchguard voor uitsluitend deze reeds uitgegeven R2/gen9-binding en de behouden officiële bal 38. Starten vereist een nieuwe expliciete opdracht, een rootcheckpoint met zowel een echte private-storecontrole als ownerpublicatie van hoogstens vijf seconden oud, de bestaande native- en sidecaridentiteiten, afwezige oude adapter/publishers en alle vastgelegde bron-, config-, journal-, grant-, metadata- en Node-hashes. De guard vernieuwt geen machtiging, voert geen API-verzoeken uit en verstuurt geen processignaal. Starten schrijft nieuwe exclusieve logs en een werkelijke procesidentiteit in een nieuwe private directory; de normale adapter haalt vervolgens eerst een geauthenticeerde heartbeat en gevalideerde projectie op voordat hij native staat toepast.

Vier gerichte Python-regressies voor die launchguard zijn lokaal geslaagd. Dit is bron- en admissionbewijs; de daadwerkelijke herstart en daaropvolgende netwerk-/databasegedragingen moeten afzonderlijk met tijdstempels worden vastgelegd.
