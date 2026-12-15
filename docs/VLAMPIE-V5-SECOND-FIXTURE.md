# Tweede besloten technische V5-fixture

De oorspronkelijke technische show `e3a59cb6-f6f5-4a92-aad8-24561316915c` blijft volledig bewaard. De eerste Plingo-uitslag, kaarten, deelnemers, toestemming en belhistorie worden niet gereset. De nieuwe show `c71bcd73-bc2b-4e05-b98a-34fc8b844a40` heeft marker `3b70dfde-5f99-4001-a3eb-9bc5b91137d6` en een eigen privéjournalmap `/var/lib/milobingo-v5-private-broadcast-r2`.

`scripts/vlampie-v5/private-fixture-targets.mjs` bevat de twee onveranderlijke doelrecords. Een willekeurige derde UUID, verwisselde marker of ander account wordt niet toegestaan. Deze gereedschapslijst geeft geen apprechten: uitsluitend de beschermde stagingconfiguratie bepaalt welke show daadwerkelijk bereikbaar is.

`fixture-r2.mjs inspect-reuse` voert dezelfde broncontroles uitsluitend lezend uit en meldt eligibility, aantallen en hashes; er wordt geen manifest of DB-rij geschreven. `fixture-r2.mjs create-reuse` is een afzonderlijke roottool op de bestaande geverifieerde staginghost. Vooraf moeten oude show en programma bewust op pauze/2D staan, zonder open claimvenster, uitslag, pending commando of onhersteld gesprek. De factory controleert de bestaande drie fictieve accounts/rollen, twee bestaande kindprofielen, vier oude boekjes en de eerste bevestigde Plingo-uitslag. Zij maakt uitsluitend een nieuwe game en vier unieke boekjescodes in één transactie. De oorspronkelijke game-/resultaat-/kaarthashes en familiehashes worden voor vergelijking vastgelegd. De insert is atomair gebonden aan de oude game-, familie-, output- en callrevisies en bestaande rollen.

Er zijn nul Auth-, rol-, familie-, toestemmings- of oude-gamewrites. De nieuwe vier boekjes verwijzen naar de bestaande twee profiel-ID's; er zijn geen orders, uitslagen of overgenomen beltoestemmingen. Aanmelden en eventuele nieuwe opt-in verlopen daarna via de gewone app. `prepare`, `create`, `bind-legacy-auth` en `prepare-families` zijn bij de r2-wrapper uitgeschakeld.

De ondertekende providerconfiguratie en deploy blijven bij de bestaande operator. De source-only gereedschappen wijzigen die niet. Maak eerst de nieuwe fixture en beoordeel het redacted receipt; stel pas na bewuste controle de beschermde stagingconfiguratie in op het nieuwe game-ID/marker. Gebruik daarna `fixture-r2.mjs seed-plingo` en de normale, afzonderlijke `result-r2.mjs`-stappen. Die laatste blijven de bestaande server-API gebruiken voor twee echte fictieve claims, het volledige meldvenster, voorbereiding, bron-TAKE, officiële uitslag en pauze/2D-terugkeer. Er wordt geen winnaar gekozen door de factory.

Bouwen en lokale verificatie (geen stagingmutatie):

```sh
node scripts/vlampie-v5/build-staging-tools.mjs /absoluut/prive/nieuw-toolpakket
node --test tests/vlampie-v5-reused-fixture.test.mjs tests/vlampie-v5-fixture-lifetime.test.mjs tests/vlampie-v5-result-driver.mjs
```

De build bevat afzonderlijke `fixture.mjs`/`result.mjs` voor het oude dossier en `fixture-r2.mjs`/`result-r2.mjs` voor het nieuwe. Bewaar bestaande geïnstalleerde bundles en journals. Een crash laat een zichtbaar provisioninglock achter; dat lock geeft geen toestemming om andere accounts, families of een derde fixture te maken. Herhalen van create-reuse werkt alleen zolang het exact bestaande nieuwe dossier nog in zijn lege conceptstatus staat en alle bewaarte hashes gelijk zijn.
