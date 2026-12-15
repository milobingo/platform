# Afzonderlijke Plingo-herhaalproef (R3)

Deze roottool is alleen bedoeld voor de vaste stagingfixture `02704d1c-297c-473c-8765-0315e8a56f3d`, marker `c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5`. Hij maakt één nieuwe technische vollekaartronde met Plingo, vier nieuwe boekjes/codes en de bestaande drie fictieve accounts en twee bestaande kindprofielen. Hij maakt geen Auth-account, schrijft geen gezinsprofiel of rol en wijzigt geen eerder spel, kaart of uitslag. Productie is uitgesloten door de bestaande host-, project-, bucket- en TLS-controles.

De eerdere Plingo-uitslagen blijven bestaan. Deze fixture biedt een afzonderlijke proef van de herstelde normale pauzeknop; zij reset of herhaalt geen oude uitslag. `seed-next`, gewone `create`, Auth-bootstrap en gezinsvoorbereiding zijn voor R3 verboden. De resultaatdriver accepteert alleen index 0 / Plingo en meldt daarna `single-plingo-completed`.

## Voorwaarden

1. Rond de zeven R2-proeven en de R2-belproeven af. Beoordeel bewijs per onderdeel; een werkende native decoder bewijst geen volledige 720p30-doorgifte en keurt geen spel automatisch goed.
2. Laat R2 bewust op 2D en handmatige pauze staan, zonder bal, meldvenster, resultaatbeslissing, belblokkade of open oproep. Een bestaande oproep moet afgesloten zijn met gesloten mediaresources.
3. Stop de eigen R2-regie en transports netjes via de bestaande route. De R2-spelcontrole moet verlopen zijn; geen heartbeat mag het te bewaren document blijven wijzigen. Wijzig zelf geen `control.until`, uitslag of kaart om aan deze voorwaarde te voldoen.
4. R1 moet zijn ongewijzigde, bevestigde eerste Plingo-uitslag behouden. R2 moet precies zeven bevestigde uitslagen in de vaste spelvolgorde en vier boekjes met zeven rondekaarten behouden.
5. Deploy en controleer eerst de nieuwe app en de geplande renderoptimalisatie. De onderstaande bronwijziging alleen is geen uitgevoerde R3-repetitie.

## Herhaalbare uitvoering na expliciete technische vrijgave

Bouw met de lockfile en Node 24:

```sh
node scripts/vlampie-v5/build-staging-tools.mjs /private/r3-tools
node --test tests/vlampie-v5-reused-fixture.test.mjs tests/vlampie-v5-original-games.test.mjs tests/vlampie-v5-result-driver.mjs
```

Plaats alleen de gecontroleerde bundels op de bevestigde staginghost. De nieuwe private root is `/var/lib/milobingo-v5-private-broadcast-r3`; bestanden hebben modus 0600 en de directory 0700. De uitvoer bevat geen wachtwoorden of tokens.

```sh
node fixture-r3.mjs inspect-reuse
```

Deze inspectie schrijft geen databasegegevens of manifest. Controleer de exacte R1- en R2-hashes uit `preservedGames` tegen de afgeronde proef. Leg pas na review in `preservation-review.json` het volgende vast, met de werkelijke ongewijzigde preview-array:

```json
{
  "version": 1,
  "gameId": "02704d1c-297c-473c-8765-0315e8a56f3d",
  "marker": "c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5",
  "preservedGames": []
}
```

De lege voorbeeldarray is opzettelijk ongeldig. Elke echte entry bevat uitsluitend `gameId`, `marker`, `gameSha256`, `resultsSha256` en `booksSha256`, in de volgorde R1, R2. De factory weigert een gewijzigde bron; maak daarvoor geen nieuwe baseline. De database-insert controleert bovendien beide volledige brondocumenten, revisies, gezinsdocumenten, rollen, gesloten oproep en opgeslagen 2D-uitvoer atomair. Alleen de nieuwe show en vier codes worden ingevoegd.

```sh
node fixture-r3.mjs create-reuse
node fixture-r3.mjs seed-plingo
```

De tweede opdracht vult alleen de nieuwe technische kaartstand en maakt geen uitslag of gekozen winnaar. De normale twee gezinsclaims, het volledige meldvenster, de serveruitslag en de bestaande resultaatdriver blijven verantwoordelijk voor de winnaar. Open de echte regie, koppel nieuwe showgebonden grants en maak de nieuwe beschermde configuratie pas via de afzonderlijke goedgekeurde installprocedure actief. Gebruik geen R2-token of oude presentatie-ID.

Voer de normale `claims`, `prepare`, `source3d`, `release`, `observe` en `return2d` met `result-r3.mjs` uit. Toets tijdens deze nieuwe presentatie de werkelijke UI-pauze, stilstaande native klok en hervatting. Bewaar gedecodeerd programmabeeld, echte PCM en de aparte native-/herstelbewijzen. Houd de capabilitycatalogus leeg tot de integrale beoordeling. De behoudchecker vergelijkt vanaf R3 ook beide volledige bewaarde brondocumenten en hun resultaten/kaarten met de vastgelegde hashes.
