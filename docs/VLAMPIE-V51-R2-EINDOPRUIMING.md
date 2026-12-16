# R2: eindopruiming na gewone serverafsluiting

Dit is een voorbereide procedure; er is hiermee nog geen proces gestopt of
grant ingetrokken. Zij staat los van de incidentproef na exact zeven
uitslagen. De huidige generatie blijft 9 en verloopt ongewijzigd op
16 december 2026 om **19:11:50,363 UTC**. Plan de normale afsluiting ruim vóór
19:09 UTC en rond de procesopruiming vóór 19:10 UTC af.

## Server eerst, daarna uitsluitend eigen lokale processen

1. Bewaar de werkelijk ontvangen films, meetbestanden en officiële eindstand.
   Schakel via de gewone bediening bewust terug naar bewezen 2D. Gebruik een
   voltooide finale of een echte handmatige pauze zonder pending bal,
   meldvenster, uitslaghold, gesprek of andere drawhold.
2. Root voert de bestaande geautoriseerde owner-API-acties uit: uitzending
   stoppen, enginegrant intrekken, compositorgrant intrekken en OBS-toegang
   intrekken. Bewaar de vier echte HTTP-resultaten. Sluit de regie en wacht
   de bestaande producer- en controlleases af. Controleer via de gewone
   server-GET dat de uitzending geëindigd is, beide grants en OBS-toegang weg
   zijn en beide leases verlopen zijn. De canonieke spelhash vóór en na deze
   normale afsluiting moet gelijk blijven. De cleanuphelper voert geen van
   deze API-acties zelf uit.
3. Maak uit deze actuele waarnemingen het private checkpoint
   `R2/private/normal-end-cleanup-checkpoint.json`. Gebruik onderstaande
   veldnamen; zet waarden alleen op waar na echte bevestiging. De helper
   weigert een checkpoint ouder dan 30 seconden. Een vernieuwde gewone
   serverwaarneming verandert geen lease of machtiging.
4. Gebruik uitsluitend het actuele manifest met de **laatst werkelijk
   gestarte processen**, inclusief de nieuwe publisher en heraangehechte
   telemetrie, de na de incidentproef herstartte adapter en eventueel het
   herstartte native proces. Oude procesreceipts blijven bewaard. Schrijf
   `R2/private/end-cleanup-processes.json` en registreer de exacte SHA-256
   daarvan afzonderlijk vóór overdracht. Geen PID uit een oude handleiding
   invullen: de juiste PID, startticks, UID, cmdlinehash, executable en argv
   komen uit de echte laatste startreceipt en `/proc`-controle.
5. Gebruik `scripts/vlampie-v51/video-r2-end-cleanup.py` als UID 1000.
   Standaard doet die alleen een inspectie. Geef de afzonderlijk vastgelegde
   manifesthash via `--manifest-sha256` mee. Alleen na inspectie kan exact
   dezelfde opdracht met `--sigterm-own <identitySha256>` de bekende processen
   via kernel-pidfds SIGTERM geven. De helper hercontroleert identiteiten en
   checkpoint vóór signaleren, wacht samen maximaal tien seconden en meldt
   per proces of de kernel de echte procesexit bevestigt. Er is geen
   SIGKILL-, naam-, procesgroep- of herstartroute.

Hier betekent `R2` uitsluitend:

```text
/tmp/vlampie-v51-staging-full-show-r2-20261216
```

De cleanuphelper verifieert het oorspronkelijke manifest en alle 490
oorspronkelijke projectbestanden, plus de ongewijzigde B5-module, vóór en na
signaleren. Hij verwijdert geen bron, logs, opnames, caches, configuratie,
secretbestanden of runtimebestanden. Een niet tijdig gesloten proces blijft
als expliciet open opruimpunt staan; er volgt geen escalatie. Een verdwenen
proces krijgt geen signaal. Een hergebruikte PID of gewijzigde startticks,
eigenaar, argv of executable blokkeert de handeling.

## Private handovervelden

Het checkpoint bevat de vaste R2-velden `version:1`,
`profile:"vlampie-v51-r2-normal-end-cleanup"`, `gameId`, `marker`, `ownerId`,
`origin`, `generation:9`, `expiresAt:1797448310363`, en een werkelijk vers `at`.
Verder zijn vereist:

- `normalApiOnly:true`, `scopeExtended:false`;
- `programmeSourceBeforeRevoke:"2d"`,
  `programmeOutputBeforeRevoke:"verified"`;
- de bevestigde booleans `broadcastEnded`, `engineGrantRevoked`,
  `compositorGrantRevoked`, `obsAccessRevoked`, `controlExpired`,
  `producerExpired`;
- identieke `canonicalBeforeSha256` en `canonicalAfterSha256`;
- `preserved:{status,paused,pending:false,resultHold:false,windowOpen:false,
  call:false,drawHold:false}`;
- `actions`, in volgorde `broadcast-stop`, `revoke-engine`,
  `revoke-compositor`, `revoke-obs`, elk met echte `status:200`, `at` en
  `responseAt` uit de normale API-uitvoering.

Het manifest heeft `profile:"vlampie-v51-r2-actual-final-processes"`, de vaste
R2-binding en `metadataSha256`, plus `processes`. Elke procesentry bevat
`role`, `pid`, `uid:1000`, `startTicks`, `cmdSha256`, `executable` en `argv`.
De rollen zijn `native`, `adapter`, `sidecar`, `geometry`, `programme-jpeg`,
`preview-jpeg`, `programme`, `telemetry`, en optioneel `resources`.
De resourceobserver moet aan hetzelfde laatste native PID/startticks-paar
gebonden zijn. De helper laat uitsluitend de concrete R2-programmapaden,
bridgepaden en native projectbinding toe.

Deze handover bevat geen tokens, providerkeys, cookies, streamkeys of CDP-URL's.
Private configuratie- en tokenbestanden blijven op hun bestaande plaats.
Het afzonderlijke alleen-lezen VPS-observerproces blijft aan zijn bestaande
vaste verloop gebonden; sluit dat desgewenst via zijn eigen actuele
UID/PID/startticks/cmdline-receipt af. Gebruik geen algemene SSH- of
procesnaamopruiming.

## Uitgevoerde controle

`PYTHONDONTWRITEBYTECODE=1 python3 tests/vlampie-v51-end-cleanup.test.py`
geeft zes geslaagde pure/mock-tests: eindfase zonder zeven-resultatengate,
ontbrekende revokes en actieve spelholds, vreemde runtime/rol, hercontrole
vóór signaleren, kernel-exitbewijs en de afwezigheid van netwerk-, herstart-,
groep- en force-kill-routes. Deze tests hebben geen werkelijk proces gestopt.
De echte shutdown, nieuwe procesmanifestbinding en voor/na-projecthashes
blijven uitvoeringsstappen na afloop van de stagingrepetitie.
