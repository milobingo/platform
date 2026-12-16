# Spelmutaties beschermen tegen concurrerende uitzendheartbeats

De spelserver kan een gezonde trekking na acht CAS-pogingen weigeren: de
`outputGuard` valideert de huidige uitzendbron en legt ook de volledige
`studio_outputs.revision` vast. Publicatie-, output-, engine- en
compositorheartbeats wijzigen diezelfde rij. Daardoor kan een ongewijzigde,
geldige autorisatie toch iedere bestaande CAS-batch verliezen. Previewupload
schrijft uitsluitend naar RAM en is niet de oorzaak.

## Structurele wijziging

Alleen PostgreSQL-spelmutaties met een bestaande `options.outputGuard` krijgen
een nieuwe `withGameOutputGuard`-scope. Die opent één SERIALIZABLE transactie en
vergrendelt eerst de werkelijke `bingo_games`-rij, daarna de bijbehorende
`studio_outputs`-rij. Autorisatie, guard, replaycontrole, callback, actuele
serverklok, eindguard en de oorspronkelijke dubbele CAS-batch gebruiken
vervolgens dezelfde databaseverbinding. Normale outputupdates wachten op de
werkelijke rijlock, ook vanuit een andere adapter of ander serverproces.

De bestaande SQL-predicaten en de tweede `UPDATE studio_outputs SET revision =
revision` blijven aanwezig. Geen eigenaar-, revisie-, lease-, bron-, generatie-,
hold-, request-ID- of autorisatiecontrole wordt vervangen door een minder
strenge vergelijking. Autorisatie gebeurt na eventueel wachten en vóór replay.
Een verlopen lease wordt ook na een callback opnieuw geweigerd. De standaard
request-ID blijft gedurende alle interne pogingen gelijk.

`AsyncLocalStorage` bindt deze scope aan de juiste adapter en verbinding. De
bestaande batch gebruikt binnen de scope een savepoint. Een gewone CAS-misser
rolt de batch terug. SQLSTATE `40001` of `40P01` herstart de volledige buitenste
transactie, met een verse snapshot en nieuwe autorisatie; een savepoint geldt
niet als nieuwe autorisatietoestand. Het totale budget blijft acht pogingen.
Uitgestelde taken kunnen een afgesloten transactieverbinding niet hergebruiken.
Geneste guarded scopes, ook via een andere adapter, worden direct geweigerd.

SQLite, D1/facades zonder de optionele hook en mutaties zonder outputGuard
houden hun bestaande CAS-pad. De bestaande expliciete lokale familie-FIFO kan
de guarded scope omvatten; de rijlock introduceert geen tweede lokale queue.

## Lockvolgorde en afweging

De gecontroleerde primary-bron heeft deze volgorde:

| Schrijver | Volgorde |
| --- | --- |
| Nieuwe guarded spelmutatie | `bingo_games` → `studio_outputs` |
| `studio-3d.js`, `writeState` | `bingo_games revision=revision` → output-CAS |
| `output.js`, publicatie met gameGuard | `bingo_games revision=revision` → output-CAS |
| Gewone outputheartbeat/OBS-linkwijziging | Alleen `studio_outputs` |

Geen van deze gecontroleerde paden houdt eerst de outputrij vast en probeert
daarna de spelrij te wijzigen. De bestaande lock-/statement-/idle-timeouts en
poollimiet blijven gehandhaafd. De afweging is dat outputschrijvers tijdens de
korte kritieke sectie wachten. De callback moet daarom korte, herhaalbare
spel-/databasehandelingen uitvoeren. Lange provider- of audiogeneratie hoort
buiten deze mutaties. Een echte serialization-, deadlock- of lock-timeout blijft
een mogelijke fout; die wordt niet als geslaagde spelmutatie voorgesteld.

Deze keuze gebruikt bestaande PostgreSQL-rijlocks en savepoints, geen nieuwe
tabellen, migraties, permissies, functies of RLS-wijzigingen. Zie de officiële
[PostgreSQL-documentatie over rijlocks](https://www.postgresql.org/docs/17/explicit-locking.html#LOCKING-ROWS)
en [SERIALIZABLE-transacties](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-SERIALIZABLE).

## Werkelijk uitgevoerd bewijs

DEV, eigen tijdelijke PostgreSQL17.11-container uit de reeds aanwezige image
`sha256:3645570cccdfa447589da9f57dd740faa29b30938e861289a5574b6ca6b03826`,
uitsluitend loopback, maximaal1 CPU en256MiB. Alleen fictieve nieuwe databases
en bestaande migraties zijn gebruikt. De eigen container en zijn eigen
anonieme datavolume zijn na de proef verwijderd; andere containers, staging,
RunPod, productie en bestaande gegevens zijn niet gewijzigd.

```bash
MILO_TEST_DATABASE_URL=<eigen-loopback-testdatabase> node --test \
  tests/check-node-output-guard.mjs \
  tests/check-node-storage.mjs \
  tests/check-node-game-queue.mjs
```

De volledige opslag-/RLS-/object-CAS-/queue-regressie slaagde:31 tests,31
geslaagd,0 overgeslagen, circa3,80s. Daarna slaagden de definitieve11 gerichte
tests opnieuw, inclusief door PostgreSQL zelf opgewekte SQLSTATE `40001` en
`40P01` ná de echte CAS-statements. Deze twee fouten zijn bewuste
faultinjecties, geen claim van spontaan opgetreden deadlocks.

De gerichte proeven bevestigen:

- Eén werkelijke PG-backend voor guard, callback en eindbatch; een andere
  outputverbinding wacht tot de speltransactie voltooid is.
- Twintig spelcommits slagen terwijl een aparte adapter continu gezonde
  outputupdates met2ms tussenruimte schrijft. Dit is een concurrentieproef,
  geen capaciteits- of uitzendbenchmark.
- Een vóór lockvrijgave vastgelegde regieovername, intrekking of bronwissel
  blokkeert callback én eerder opgeslagen replay.
- Een callhold wordt na wachten opnieuw gezien; de callback krijgt de actuele
  serverklok. Leaseverloop tijdens de callback weigert de eindmutatie.
- Een mislukte tweede CAS herstelt de eerste write; outer rollback en beide
  SQLSTATE-injecties laten uiteindelijk hoogstens één requesteffect achter.
- De oude achtpogingenlimiet, bestaande FIFO, crossadapter-nestingblokkade en
  afwijzing van uitgestelde transactietaken blijven aantoonbaar gelden.
- Een bestaande game→output-publicatie verliest bij een echte concurrerende
  spelwijziging veilig de CAS en vormt geen deadlock.

Logs en gepinde bronhashes staan in
`verification/vlampie-v51/node-output-guard-postgres.json`,
`node-output-guard-postgres-regression.log` en
`node-output-guard-postgres-final.log` in dezelfde bewijsmap.

Dit is een bronpatch met lokale echte PostgreSQL-verificatie. De nieuwe
stagingrelease en een echte volledige uitzending moeten deze wijziging nog
afzonderlijk doorlopen. Er is niets naar de actieve uitzending gedeployd.

De eerste volledige PR-CI (`49811211658`) ontdekte twee bestaande PostgreSQL-proeven die hun concurrente wijziging via een geneste batch-hook uitvoerden. Zo'n hook deelt nu de nieuwe transactie en de gesimuleerde concurrerende wijziging werd bij rollback teruggedraaid. De proeven laten de concurrerende verwijdering/outputvervanging daarom vóór locktoelating werkelijk committen; de vereiste 409 en behoudscontroles blijven gelijk. De elf aparte lockproeven blijven overlappende onafhankelijke PostgreSQL-verbindingen tijdens de kritieke sectie controleren. De gecombineerde echte PostgreSQL-regressie slaagt met **52/52, nul overgeslagen**. Bewijs: `verification/vlampie-v51/node-output-guard-ci-regression.json` en bijbehorende log. De eigen lokale container en het eigen datavolume zijn verwijderd.
