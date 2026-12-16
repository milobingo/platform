# V5.1 · HLS-herhaling en afzonderlijke gespreksstoringen

Deze helpers werken uitsluitend met de nieuwe besloten volledige V5.1-show
`25adab81-caf4-4f25-b6c0-2cc3a30ba93a`, marker
`c5b67543-005d-42cc-9b80-1c0c36305683`, op
`https://milo-staging.dgwebservices.nl`. Ze gebruiken de bestaande fictieve
gezinnen, bestaande regiecontrole en actuele, beperkte rechten. Ze verlengen
geen machtiging, starten geen uitzending en wijzigen geen providerinstelling.

De lokale tests gebruiken uitdrukkelijk controller-, netwerk- en mediadoubles.
Een groene test hieronder is geen uitgevoerde staging-, LiveKit- of tv-proef.
Werkelijke meetresultaten worden per afzonderlijke poging bewaard.

## HLS: maximaal 90 seconden naast de volledige show

[`rehearsal-hls.mjs`](../scripts/vlampie-v51/rehearsal-hls.mjs) koppelt op de
devhost `codex-worker-01` aan het bestaande fictieve gezinsvenster. Het leest
de huidige gezinsidentiteit en deelname via de gewone app-routes, vraagt één
normale ontvangermachtiging via `/cast` en daarna één kijkerstoken via `/token`
aan. Het deelt geen regiecookies met de ontvanger. De ontvangermachtiging is
overdraagbaar en blijft daarom alleen in het private werkdossier staan.

Maak een afzonderlijke configuratiefile met modus `0600`, in een eigen
canoniek, niet-gesymlinkt dossier met modus `0700`. Neem de huidige waarden
over uit de geverifieerde volledige repetitie; gebruik geen oude R1–R4-sessie.

| Veld | Waarde |
| --- | --- |
| `version` | `1` |
| `origin` | `https://milo-staging.dgwebservices.nl` |
| `gameId` | `25adab81-caf4-4f25-b6c0-2cc3a30ba93a` |
| `marker` | `c5b67543-005d-42cc-9b80-1c0c36305683` |
| `ownerId` | `23258f80-b4b4-490b-84a3-81cf5ae0416e` |
| `generation` | De werkelijk actieve producer-generatie als getal |
| `expiresAt` | De bestaande absolute eindtijd in UTC-milliseconden; voldoende voor de hele proef |
| `realParticipants` | `0` |
| `syntheticFamilies` | `true` |
| `familyIndex` | `0` of `1`, passend bij het bestaande gezinsvenster |
| `familyBrowserFile` | Absoluut pad naar diens bestaande private CDP-metadatabestand |
| `workRoot` | Absoluut pad naar een afzonderlijk bestaand `0700`-meetdossier |
| `seconds` | `90` voor de volledige decoderherhaling |

Optioneel mogen `receiverClockFile` en `sourceClockFile` samen verwijzen naar
werkelijk verse, gevalideerde NTP-metingen met dezelfde tijdbron. Zonder deze
meetgegevens blijft de vertraging tussen hosts nadrukkelijk **ongeverifieerd**.
Een zichtbare tijdcode of een oude klokmeting is geen bewijs voor een p95-doel.

Start pas nadat de echte tv-feed actief is, 720p-beeld wordt gepubliceerd en de
gewone programmamix hoorbaar is. De bestaande ontvanger wacht maximaal circa
20 seconden op werkelijk beeld en positief PCM van zowel WebRTC als HLS,
daarna begint de meting. Plan de bestaande showaudio zo dat er ook in de
laatste twintig meetseconden werkelijk geluid is; voeg geen testtoon toe om
ontbrekend spelgeluid te maskeren. De kijkertoken wordt niet tussentijds verlengd.

```sh
/home/codex/.nvm/versions/node/v24.18.0/bin/node scripts/vlampie-v51/rehearsal-hls.mjs /private/v51/hls-config.json
```

Elke uitvoering krijgt een nieuw `hls-<tijd>-<uuid>`-dossier. Daarin blijven de
private ontvangermachtiging, `attempt.json`, het gewone ontvanger-`report.json`,
de daadwerkelijk opgenomen WebRTC-/HLS-films en `comparison.json` bewaard.
Een mislukte poging wordt niet vervangen of opnieuw als geslaagd geëtiketteerd.
De helper publiceert niets en gebruikt de bestaande decoder, HTTP-beperkingen,
DNS-controle, HLS-player en ontvanger uit de V5-meetroute.

Controleer decoderframes en echte framerate, framegaten boven 100 ms,
`bufferStalledError`, herstel met een nieuw gedecodeerd beeld én positief PCM,
ongeldige tijdcodes en de status van de klokmeting. Deze ene ontvanger bewijst
geen 200-kijkerscapaciteit. Hij is evenmin een fysieke Chromecast-, AirPlay-
of OBS-proef.

De V5.1-opdracht noemt een eerdere hapering van **533 ms**. Daarvoor is in de
aanwezige historische meetbestanden nog geen oorspronkelijk bewijs gevonden.
Het wel aanwezige [firewall-hertestrapport](LIVEKIT-FIREWALL-HERTEST-2026-11-22.md)
beschrijft **842 ms** in `mixed-one-second-r4`. `comparison.json` houdt beide
waarden en de ontbrekende referentie expliciet apart. Een enkele herhaling
naast de show heeft bovendien andere belasting dan die eerdere gemengde proef.

## Extra handmatige gespreksstoringen

[`rehearsal-call-failure.mjs`](../scripts/vlampie-v51/rehearsal-call-failure.mjs)
levert `createV51CallFailureRehearsal`. De normale volledige browserrunner kan
de volgende expliciete hooks na de tiende afgehandelde prijsstap uitvoeren:

```json
{
  "afterGoal": [
    {
      "roundIndex": 3,
      "goalIndex": 0,
      "incidents": ["call-live-network-loss", "call-backstage-network-loss"]
    }
  ]
}
```

De twee geplande belmomenten blijven precies twee. Deze extra proeven zijn
handmatige technische calls: live-netwerkverlies met fictief gezin A, daarna
optioneel privé-netwerkverlies met gezin B. Beide gebruiken voorbereide
spraak; er wordt geen GPT-Live-sessie aangevraagd. De bestaande goedgekeurde
audiobank en microfoon-/verbindingstesten moeten vooraf gereed zijn.

De poort gebruikt dezelfde normale regie- en gezinsbediening: voorbereiden,
uitnodigen, aannemen, privécheck en alleen voor de live-proef expliciet live
zetten. Een onafhankelijke ontvanger meet beeld en PCM. Afzonderlijke bekende
technische microfoonsignalen controleren dat privéregie en het andere gezin
niet in de programmamix belanden en dat de beller zijn eigen stem niet terughoort.

De proef schakelt daarna **de bestaande gezinsbrowsercontext daadwerkelijk
offline**. Dit is geen aanname dat WebRTC-UDP daarmee vanzelf stopt. Alleen
een werkelijk waargenomen normale gespreksfout met `outcome: failed` en
gesloten resources geldt als geslaagde foutafhandeling. Een normale
45-secondenafsluiting telt niet. Trekkingen blijven geblokkeerd en de bestaande
ronde, epoch, getrokken nummers, tien resultaten en twee belcues blijven gelijk.

Na netwerkherstel moet het gezin een nieuw programmabeeld en werkelijk geluid
ontvangen. Het normale testgeluid wordt uitsluitend voor die retourcontrole
gebruikt. Zowel gezin als regie bevestigen de retour via afzonderlijke duurzame
request-ID's. Pas daarna vraagt de regie de gewone vrijgave aan; de handmatige
pauze blijft staan. Een timer wordt nooit als retourbewijs geaccepteerd.

Het journaal `manual-call-failure` legt elke intentie vóór verzending vast.
Bij een onderbroken, onzekere offlinefase wordt de eigen context online gezet,
maar de helper vraagt expliciete technische controle en herhaalt de ingreep
niet. Mislukking laat de gespreksblokkade staan; de helper wist geen andere hold.

## Gerichte lokale regressie

```sh
/home/codex/.nvm/versions/node/v24.18.0/bin/node --test tests/vlampie-v51-hls-rehearsal.test.mjs tests/vlampie-v5-private-receive-probe.test.mjs tests/vlampie-v51-call-failure-rehearsal.test.mjs
```

Leg bij echte uitvoering per poging appcommit, native modulehash, generatie,
begin/eind, netwerksoort, originele meetbestanden en opname-SHA-256 vast.
Menselijke beoordeling van verstaanbaarheid, fysieke tv-apparaten en de twee
generale repetities houden hun eigen aftekening.
