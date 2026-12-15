# Besloten V5-uitzendproef: echte regie en zeven uitslagen

Dit gereedschap is uitsluitend voor de nieuwe, expliciet toegelaten stagingfixture. Het gebruikt de bestaande API, Supabase-login, producer en spelcontrole. Het maakt geen eigen spelstatus, kiest geen winnaar en wijzigt geen productie of gewone shows. Alle accountgegevens en beperkte grants staan op de bevestigde host in rootbestanden onder `/var/lib/milobingo-v5-private-broadcast`, met modus 0600. De volledige host- en omgevingcontrole van de bestaande fixturehelper blijft verplicht.

## Bouwen

Vanuit de repository, met de vastgelegde Node 24- en esbuildversie:

```sh
node_modules/.bin/esbuild scripts/vlampie-v5/staging-broadcast-fixture.mjs --bundle --platform=node --format=esm --target=node24 --packages=external --outfile=/tmp/staging-broadcast-fixture.mjs
node_modules/.bin/esbuild scripts/vlampie-v5/staging-result-driver-cli.mjs --bundle --platform=node --format=esm --target=node24 --packages=external --outfile=/tmp/staging-result-driver-cli.mjs
node --test tests/vlampie-v5-result-driver.mjs
```

De bundels gebruiken geïnstalleerde, versiegebonden externe packages op de staginghost. De eigenaar controleert de bundelhash en bestaande deployprocedure vóór plaatsing. De gebundelde entrypointtest bewijst dat een import niet nogmaals de oorspronkelijke provisioning-CLI start.

## Eerst echte regie laten publiceren

Een leasekeeper publiceert geen beeld- of audiostatus. Gebruik voor de daadwerkelijke mediaproef een aangemelde browser met de echte V5-regie en StudioEngine. Plaats de eigenaarssessie uitsluitend in de afgeschermde browser op de ontwikkel-VPS. Alleen beperkte output-, engine-, compositor-, WHIP- en ontvangertokens mogen naar de GPU-machine.

1. Na de expliciete fixture-inrichting en `seed-plingo`: voer als root `node staging-broadcast-fixture.mjs auth-browsers` uit. Dit maakt `browser-state.json`, `browser-state-gezin-1.json` en `browser-state-gezin-2.json`; het claimt geen regie of producer.
2. Open met de eerste browserstatus de bestaande V5-show, verbind de regie via de normale UI en zet de bestaande programma-audioroute aan. Houd deze browser open. Een noodzakelijke overname is een afzonderlijke, bewuste UI-handeling.
3. Voer `node staging-broadcast-fixture.mjs adopt-broadcast` uit. Dit controleert dat `game.state.control.id` gelijk is aan de actuele, niet verlopen producer en neemt exact diens client-ID, instance-ID en generatie over. Het claimt, vernieuwt en publiceert geen producer of spelcontrole. Het maakt de bestaande beperkte sessiebestanden voor de nieuwe fixture.
4. Start de native adapter, de private programma-compositor en een afzonderlijke ontvangende LiveKit-client. Gebruik de bestaande handleiding voor daadwerkelijke 720p30-doorgifte, programma-audio, HLS en bronbevestiging. Een native ACK of publicatie is geen ontvangstbewijs. De ontvangende client moet echte videoframes en audio meten.

`session-broadcast-maintain` blijft een afzonderlijke technische leaseproef. Het vervangt deze echte publicerende regiebrowser niet.

## Per spel één vaste reeks

De fixture bevat zeven technische vollekaartrondes in vaste volgorde: Plingo, race, stack, wheel, case, pusher en midnight. Er worden per ronde twee echte API-claims van twee fictieve kindprofielen gebruikt, elk met één boekje. De gewone server loot de officiële winnaar na het volledige meldvenster van 30 seconden. De lokaal versnelde testklok bestaat alleen in de unit-/handlertest; de stagingdriver bevat geen klok- of databaseaanpassing.

Voer per ronde deze afzonderlijke opdrachten uit. Elke opdracht heeft een privécheckpoint en hergebruikt vastgelegde request-ID's na een verloren antwoord:

```sh
node staging-result-driver-cli.mjs inspect
node staging-result-driver-cli.mjs claims
node staging-result-driver-cli.mjs prepare
node staging-result-driver-cli.mjs source3d
node staging-result-driver-cli.mjs release
node staging-result-driver-cli.mjs observe
node staging-result-driver-cli.mjs return2d
```

- `claims` gebruikt de normale gezinsroutes `begin` en `claim`, wacht op de werkelijke serverdeadline en bewaart alleen het uitslag-ID en venstertijden. De winnaar, seed en private presentatie gaan vóór vrijgave niet naar logs.
- `prepare` gebruikt de bestaande `prepare-result` en wacht op native `applied`. Alleen de expliciet besloten verified-source-proef mag `rehearsalOnly` gebruiken; dit maakt het spel niet algemeen goedgekeurd.
- `source3d` vraagt een normale bewuste TAKE naar de spelcamera. Het wacht afzonderlijk op native toepassing en werkelijk ontvangen `private-whip-rehearsal`-bewijs. Fysieke OBS is hiermee niet getest.
- `release` gebruikt hetzelfde vastgelegde uitslag- en presentatie-ID voor `finish-result`. Daarna mag de bestaande pauze uitsluitend worden opgeheven wanneer `goalWon` vaststaat, geen pending bal, call of drawHold aanwezig is en de prijsstap voltooid blijft. De driver bevat geen trekverzoek. De officiële winnaar mag vanaf deze vrijgave in het log staan.
- `observe` vereist naast de officiële uitslag een verse echte native receipt van het laatste frame en een actuele aparte programmabevestiging. Alleen het verstrijken van de speelduur bewijst niets.
- `return2d` pauzeert de bestaande show en vraagt de normale TAKE naar 2D; het wacht op echte programmaontvangst. Stand, kaarten en alle eerdere officiële uitslagen blijven behouden.

Pas na een geslaagde retourcontrole mag root `node staging-broadcast-fixture.mjs seed-next` uitvoeren. Deze vaste helper kiest de volgende technische ronde en het bijbehorende spel, nooit een winnaar. Herhaal de zeven opdrachten. Na midnight bestaat geen achtste ronde. Elk volgend checkpoint controleert hashes van de eerdere officiële uitslagen en bijbehorende rondekaarten.

## Native ontvangstbewijs plaatsen

De native machine schrijft `response-v5.json` atomair. Laat de testoperator dit bestand op de GPU-host lezen en als volgt, zonder secrets, in een rootbestand op de staginghost plaatsen:

```json
{
  "version": 1,
  "capturedAt": 0,
  "receipt": {"version": 1}
}
```

Hier is `capturedAt` de werkelijk gemeten UTC-tijd in milliseconden bij het lezen van de complete receipt; `receipt` bevat de volledige, ongewijzigde native JSON. Het voorbeeld is expres ongeldig en vormt geen bewijs. Gebruik het vaste bestand `result-native-receipt-plingo.json`, vervolgens de overeenkomstige spelcode. Ververs het bestand atomair met modus 0600. `observe` accepteert alleen een maximaal tien seconden oude receipt, de actuele show/engine/generatie, een geldige runtime-session-ID, `programmeSource: "3d"`, de exacte uitslag/presentatie, `released`, `visible`, geladen objecten en het laatste frame. V22 verwijdert tijdelijke meshes aan het einde terwijl het winnaar-HUD blijft staan; nul zichtbare meshes op dat laatste frame is daarom toegestaan. Een eerdere receipt met werkelijk zichtbare animatiemeshes wordt apart vastgelegd wanneer die tijdens deze controle wordt ontvangen. De native build-, geometrie- en preparatiehash worden vastgelegd.

De native receipt zegt bewust `programmeConfirmed: false`. Bewaar het echte native frame met capture-ID, de door de LiveKit-ontvanger gedecodeerde afbeelding en de visuele controle van de officiële winnaar als afzonderlijk bewijs. De driver claimt geen fysieke OBS-, Chromecast- of AirPlay-proef en keurt een spel op basis van receipts alleen niet algemeen goed.

## Herstel en begrenzing

Een andere producer, verlopen controle, andere epoch, foute generatie, ontbrekende ontvangst of een afwijkende eerdere uitslag stopt de driver. Hij doet geen automatische overname, fallback, reroll of volgende trekking. Herstel de concrete verbinding via de bestaande regie en hervat dezelfde opdracht. De vaste `result-driver.lock` voorkomt twee gelijktijdige CLI-processen; na een crash moet root eerst controleren dat geen driver meer draait voordat uitsluitend die eigen lockmap handmatig wordt verwijderd.

`result-driver.json` is een privéjournal, geen publieke spelstaat. Kopieer dit bestand of eigenaarssessies niet naar de GPU of een browserlog. Logexports zijn gesaneerd en geven per stap aan dat fysieke/visuele controles afzonderlijk moeten worden geleverd. Bij verlopen/revoked grants wordt uitsluitend opnieuw gekoppeld via de bewuste bestaande route; vervang geen generatie in het journal om een oude proef te laten doorgaan.
