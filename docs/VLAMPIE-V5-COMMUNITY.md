# Besloten V5-meldingen en mededelingen

De bestaande showchat en `ChatStore` blijven de bron. Alleen de exact toegelaten V5-fixture krijgt voorafgaande moderatie. Andere Milo- en Vlampie-shows behouden hun bestaande directe chatpublicatie.

## Moderatie

Een gezinsbericht begint als `pending`. Alleen de afzender en de bestaande host/moderator zien de tekst. Goedkeuren publiceert hetzelfde bericht-ID; twee tabs of herhaling maken geen tweede publieke melding. Afwijzen wist de tekst. Verwijderen van een eerder goedgekeurd bericht verwijdert ook zijn actieve mededelingen.

Snapshots, cursorpagina's en SSE filteren vóór projectie. Onzichtbare gebeurtenissen laten de cursor doorlopen, zonder een later goedgekeurd bericht over te slaan. Verwijderingen van goedgekeurde berichten bereiken gezinnen direct als uitsluitend bericht-ID; de afwijzing van een nog privébericht bereikt alleen de afzender en moderatie. De meldingenweergave toont maximaal veertig recente berichten en geeft geen gezinsaccount, kindprofiel-ID, member-ID of boekjescode door.

Voor deze besloten proef bevat `bingo_chat_messages.body` een intern versie-1-document met een control-prefix, tekst, moderatiestatus en oorspronkelijke indieningsstatus. De publieke sanitizer verwijdert de control-prefix uit ingevoerde tekst. Alleen de server schrijft het document. Decoderen gebeurt één keer met een exacte veldlijst; verkeerd gevormde documenten worden als onzichtbaar afgewezen. Historische platte tekst blijft goedgekeurd. Buiten de V5-fixture blijft de bestaande platte opslag en projectie ongewijzigd. Er zijn geen schemawijzigingen of nieuwe tabellen.

## Regiecontract

`GET /api/vlampie-v5/community?game=SHOW_ID` geeft `gameId`, `revision`, `chatCursor`, `queue`, `approved`, `announcements`, `announcement` en `playerAnnouncement`. De wachtrij bevat `id`, `name`, `text`, `moderation` en `at`.

`POST` gebruikt de bestaande aangemelde eigenaar en `X-Vlampie-V5: 1`:

- `approve` / `reject`: `messageId`, `requestId`.
- `announce`: `messageId`, `target: program|players|both`, `durationSeconds` (5–120; standaard 15), `requestId`, `expectedRevision`.
- `dismiss`: `announcementId`, `requestId`, `expectedRevision`.

Programma en beide bestemmingen vereisen daarnaast de actuele `clientId`, `instanceId` en `generation` van de bestaande producer. Alleen goedgekeurde, niet-verwijderde chattekst van maximaal 500 Unicode-codepunten kan worden gepubliceerd; meegestuurde naam of tekst wordt niet overgenomen. Ook langere historische tekst en te lange opgeslagen mededelingen worden geweigerd. De berichttekst en de game-/output-CAS worden aan dezelfde bestaande chatrij gebonden. Een gelijktijdige verwijdering blokkeert publicatie.

Mededelingen staan duurzaam onder `game.v5Operations.announcements`, met behoud van andere operatievelden. De reeks bevat maximaal twintig items. Nieuwe mededelingen vervangen uitsluitend overlappende bestemmingen. De selectie `activeV5Announcement(game, target)` geeft uitsluitend een huidige, goedgekeurde servercue terug als `{id,name,text,target,expiresAt}`.

De bestaande gezinsprojectie geeft `game.v5Announcement` voor spelers. De reeds gebonden `/media/program`-poll geeft `announcement` voor het programma. Beide gebruiken dezelfde vastgelegde tekst en vervaltijd. Het is een visuele mededeling; er wordt geen stem gegenereerd, geen audio-eigenaar toegevoegd en geen provider gestart.

## Verificatie

`tests/check-vlampie-v5-community.mjs` controleert codecspoofing, geneste JSON, privéfiltering in SSE/historie, dubbele goedkeuring, afwijzing, verwijderingen in delta/SSE, verborgen cursorpagina's, canonieke tekst, de grens van 500 codepunten, idempotentie, bestemming, verval en gelijktijdige verwijdering. De PostgreSQL-proef gebruikt uitsluitend een eigen loopback-testdatabase met een tijdelijk schema. De volledige gerichte reeks staat in `verification/vlampie-v5/2026-12-15/community-rundown-regressions.log`: 76 geslaagd, geen overgeslagen proeven.
