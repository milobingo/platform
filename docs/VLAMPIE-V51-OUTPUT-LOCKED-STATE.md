# Actuele spel- en uitvoerbinding onder gelijktijdige heartbeats

De offline PostgreSQL-proef in CI `49892586999` vond opnieuw een conflict in
`repeated healthy outputwrites cannot starve guarded game commits`. De eerdere
rijlocks alleen voorkomen dit niet: de SERIALIZABLE-snapshot bestaat al vanaf
de eerste spelquery. Wanneer een outputschrijver daarna commit terwijl de
speltransactie op de tweede rij wacht, geeft PostgreSQL `40001` vóór de
callback. Iedere volledige retry kan hetzelfde venster raken.

De gerichte lokale proef reproduceert dit zonder timer als toelatingsbewijs:
een tweede echte verbinding houdt een outputupdate open, de proef controleert
in `pg_stat_activity` dat de guard werkelijk op de outputrij wacht en commit
dan pas de schrijver. De oorspronkelijke SERIALIZABLE-scope geeft aantoonbaar
`40001`, zonder callback. Die default blijft bewust behouden.

## Beperkte opt-in

`withGameOutputGuard(id, operation, {lockedState:true})` opent alleen voor
expliciete spel-/uitvoerinvarianten een READ COMMITTED-transactie. Eerst worden
de werkelijke spelrij en daarna de bijbehorende outputrij met `FOR UPDATE`
gelockt. Pas daarna beginnen actuele reads, autorisatie, leasecontrole, replay,
callback en de bestaande dubbele CAS. Beide locks blijven tot COMMIT behouden.
Een ontbrekende rij weigert vóór de callback. Er is geen advisory-lockprotocol
waar gewone SQL-schrijvers zich afzonderlijk bij moeten aansluiten.

De opt-in gebruikt de PostgreSQL-regel dat `FOR UPDATE` na wachten de actuele
gecommitte rij retourneert. Na beide locks bestaat voor deze twee bekende rijen
een stabiele toestand: directe UPDATEs vanuit andere verbindingen wachten.
Zie de officiële documentatie over
[READ COMMITTED](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-READ-COMMITTED)
en [rijlocks](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS).

`BingoStore` selecteert dit uitsluitend met de interne expliciete optie
`lockedOutputState:true` én een outputGuard, zonder chatGuard. De vaste V5-
spelhandelingen en gecontroleerde remote spelacties geven die optie mee. Alleen
het bestaan van een outputGuard is onvoldoende: nullable guards van gewone
Milo-uitzendvoorbereiding en conceptbeoordelingen behouden hun bestaande pad.
Binnen de opt-in weigeren account- en betaalbewijsopties vóór familie- of
receiptreads. De guard moet zowel vóór callback/replay als vóór commit een
geldige binding teruggeven; null is hier onvoldoende. De spel-/eigenaarbinding
kan niet worden verwisseld. Nieuwe boekjes en gewijzigde bestellingen weigeren
vóór uitgiftequeries of writes. Alle bestaande CAS-, request-ID-, hold-,
generatie-, bron-, lease- en eindautorisatiecontroles blijven actief.

ChatGuard gebruikt de oorspronkelijke SERIALIZABLE-route. De defaultguard,
nullable guards, private alleen-lezen herstelproeven, losse batches, families, kaartcodes,
betaalbewijzen en de unieke bestelreferentie over verschillende shows behouden
hun oorspronkelijke isolatie. SQLite en adapters zonder de optionele hook
behouden hun bestaande pad. De budgetten blijven acht spelpogingen en zes
publicatiepogingen. Savepoints en volledige rollback blijven behouden.

## Werkelijk lokaal bewijs

Op 16 december 2026 draaide één eigen PostgreSQL17-testcontainer uit exact de
CI-image, uitsluitend loopback, maximaal één CPU/512MiB en256MiB tijdelijk
datavolume. Iedere testcase maakte en verwijderde zijn eigen fictieve database.
De29 gerichte tests en de uitgebreide85 opslag-/queue-/guard-/uitzend-/
annulerings-/chat-/conceptregressies slaagden,
zonder skips. ESLint en diffcontrole slaagden. Geen staging-, productie-,
provider-, audio- of deelnemersactie is voor deze proef uitgevoerd.

Ook de werkelijke private V5-reservehandler selecteert de opt-in en reserveert
na de gecontroleerde lockrace precies één bal, zonder deze te trekken. Gewone
Milo-WHIP-/HLS-voorbereiding en Vlampie-conceptbeoordeling werken aantoonbaar
zonder bestaande outputrij. De oorspronkelijke nullable familieguard behoudt
SERIALIZABLE en zijn gezamenlijke game-/familiecommit.

Twintig afzonderlijke, geforceerde updates ná de eerste snapshot en vóór de
outputlock leveren exact20 callbacks en20 commits via de opt-in. Afwijzing na
overname, bronwissel, verlopen lease, callhold, nieuwe epoch en annulering,
START-deduplicatie, savepointrollback en de oude retrygrenzen blijven getest.

De gemengde proef draaide40 guarded spelcommits,40 publicaties en twee
gelijktijdige officiële START-verzoeken naast continue directe spelupdates,
directe outputupdates en OBS-heartbeats. De spelcommits hadden p50/p95
13,011/18,392ms; publicaties 13,033/17,682ms. Ook 43 gewone OBS-heartbeats
slaagden naast 125 directe outputupdates en 43 directe spelupdates. Beide START-verzoeken slaagden,
waarvan exact één duurzame toestemming gaf. Dit is lokale database- en
handlerverificatie, geen mediacapaciteits- of staginguitzendbewijs.

De gehashte meetmetadata staan in
`verification/vlampie-v51/rehearsal/r3-output-lock-local-postgres-2026-12-16.json`.
De eerder gefaalde CI en uitzending blijven als afzonderlijk negatief bewijs
bewaard. Een nieuwe volledige CI, stagingrelease en werkelijke uitzendproef
moeten de wijziging nog afzonderlijk verifiëren.
