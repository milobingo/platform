# Officiële presentatiestand — leescontract v1

De regieserver blijft de enige bron voor ballen, claims en winnaars. De Windows-relay geeft Unreal uitsluitend de hieronder beschreven deelnemersvrije presentatiestand. Deze route heeft een eigen bewust vrijgegeven leesrecht; zij verleent geen V5-, native-, OBS-, spel- of uitzendbevoegdheid. De bestaande beschermde-fixturetoegang blijft gelden.

Een omgeving ondersteunt deze route na de gewone gecontroleerde release. Het uitrollen naar productie vereist afzonderlijke expliciete toestemming.

## Routes

1. `GET /api/studio-presentation/shows`: normale aangemelde eigenaar met servergecontroleerde rol `regie`; alleen eigen showmetadata en aantallen. Per show volgt `regieSession:{clientId,instanceId,generation}` uitsluitend bij een verse actuele eigen regie, anders `null`; dit zijn correlatie-ID’s en geen bediengeheim of vrijgave. De lijst pagineert op `after=uuid`, maximaal 100 items en `nextCursor` (`null` als de lijst compleet is). Geen regieclaim, geen kaarten, geen spelmutatie. Respons `{version:1,contract:"official-show-read-v1",environment,release,serverTime,shows:[{id,title,status,brandId,date,bookCounts:{issued,linked},regieSession}]}`. De bestaande beschermde-fixturetoegang blijft gelden.
2. `POST /api/studio-presentation/access`: aparte bewuste vrijgave vanuit de bestaande echte regiesessie. Bestaande eigenaarcookie, same-origin en `X-Vlampie-Presentation: 1`. Body hieronder. Dit geeft uitsluitend een kort leesrecht; geen V5-actie, producerclaim, spelstart, nummer, native/OBS-opdracht of uitzending.
3. `GET /api/studio-presentation?game={uuid}`: dezelfde aangemelde eigenaarcookie plus `X-Vlampie-Presentation-Read: {readToken}`. Geen token in URL. Iedere GET controleert eigenaar, omgeving, gekozen show, actuele regiesessie, vervaltijd en exacte release. Eén atomair gelezen game/outputbeeld; geen `settleWindow`, `mutate`, familie-/profielopvraag of provideractie.
4. `POST /api/studio-presentation/access` met `action:"revoke"`, `gameId`, `requestId`, `expectedGrantId` (huidige grant.id) en dezelfde regiesessiebinding trekt de eigen leesvrijgave in. Wisselen van omgeving/show/release/regiesessie maakt een bestaande vrijgave onbruikbaar.

Aanvraag voor leesvrijgave:

```json
{
  "action": "grant",
  "confirm": true,
  "requestId": "uuid",
  "gameId": "uuid",
  "regieSession": {"clientId":"uuid","instanceId":"uuid","generation":1},
  "expectedRelease": {"revision":"full-main-sha","releaseId":"run-attempt","configVersion":"config-id"},
  "ttlSeconds": 300
}
```

De server vergelijkt `regieSession` met de werkelijk actieve bestaande producer voor deze eigenaar/show; bij running ook met de bestaande spelregie. De leesadapter neemt die regie nooit zelf over. `ttlSeconds` standaard 300, minimaal 30, maximaal 900 en bij een beschermde fixture nooit langer dan haar huidige venster. Een token wordt eenmaal teruggegeven en alleen gehasht opgeslagen in de bestaande eigenaaruitvoer; die opslag blijft uit normale outputresponsen. Geen nieuwe tabel of aanmeldprovider nodig. Herhaling met hetzelfde requestId geeft geen tweede plaintexttoken; een onzekere uitgifte eerst beoordelen en zo nodig bewust vervangen. Het token blijft in het geheugen van de aangemelde Windows-relay; geen token/cookie naar Unreal, log of bestand.

Vrijgaverespons:

```json
{
  "version": 1,
  "contract": "official-show-read-v1",
  "readToken": "eenmalig-opaak-geheim",
  "grant": {
    "id":"uuid","gameId":"uuid","environment":"https://milo-staging.dgwebservices.nl",
    "readOnly":true,"expiresAt":1790000000000,
    "regieSession":{"clientId":"uuid","instanceId":"uuid","generation":1},
    "release":{"revision":"full-main-sha","releaseId":"run-attempt","configVersion":"config-id"}
  }
}
```

GET-respons voor Unreal via de lokale Windows-relay:

```json
{
  "version": 1,
  "contract": "official-show-read-v1",
  "readOnly": true,
  "environment": "https://milo-staging.dgwebservices.nl",
  "release": {"revision":"full-main-sha","releaseId":"run-attempt","configVersion":"config-id"},
  "readSession": {"id":"uuid","expiresAt":1790000000000},
  "gameId": "uuid",
  "gameRevision": 1,
  "serverTime": 1790000000000,
  "show": {"title":"Showtitel","status":"draft","brandId":"vlampie","date":"ISO"},
  "bookCounts": {"issued":4,"linked":2},
  "state": {
    "epoch":"","roundIndex":-1,"goalIndex":0,"phase":"lobby","paused":false,
    "hold":null,"pending":false,"drawn":[],"lastNumber":null,"officialBall":null,
    "pattern":null
  },
  "currentCue": null,
  "releasedResult": null,
  "replayEffects": false
}
```

`bookCounts.issued` telt bestaande niet-ingetrokken boekjes; `linked` daarvan de aan een account gekoppelde boekjes. Het zijn aggregaten uit precies deze oorspronkelijke show. De originele kaarten en claimcontrole blijven uitsluitend op de spelserver; geen kopie tussen omgevingen, geen kaarten-/gezinnenlijst naar Unreal.

`hold`: `null|cancelled|ended|call|bingo-window|result|minigame|pause`; een afgelopen maar nog niet officieel afgehandeld claimvenster blijft `bingo-window`. Nulgebaseerde ronde/doel. `pending` uitsluitend boolean. `pattern`: `{id,title,cells:[0..24],freeCenter,variant}` of `null`. `currentCue`: uitsluitend `{id,type}` of `null`. `officialBall`: bestaande serverbinding `{gameId,roundIndex,epoch,commitId,index,number,at,policyVersion}` of `null`; nooit een reservering of gereserveerd nummer. `commitId` is de bestaande unieke officiële commitidentiteit; niet een nieuw lokaal ID. `drawn` bevat alleen reeds officieel zichtbare nummers. `releasedResult`: uitsluitend reeds bevestigde `{id,type,roundIndex,goalIndex,acknowledgedAt}` of `null`; geen winnaar-/finalist-/boekjesidentiteiten. Geen namen, accounts, e-mails, leeftijden, QR-codes, tokens, toekomstige nummers of verborgen uitslagen.

## Foutcodes en clientgedrag

Respons `{error:{code,message},serverTime}` met `Cache-Control: private, no-store` en `Referrer-Policy: no-referrer`.

| HTTP | code | Gedrag Windows |
| --- | --- | --- |
|401|`sign_in`|Opnieuw aanmelden via de gewone omgeving.|
|401|`read_grant_required` / `read_grant_invalid`|Leesstand stoppen; geen automatisch nieuw recht.|
|403|`owner_only` / `origin`|Stoppen; geen alternatieve origin of lokale login.|
|404|`show_unavailable`|Niet eigen/beschermde/ontbrekende show; vorige show volledig wissen.|
|409|`regie_session_required` / `regie_session_changed`|Bestaande echte regie controleren; geen overname vanuit de leesadapter.|
|409|`release_changed` / `request_conflict` / `read_grant_changed`|Nieuwe versie/uitgifte eerst bewust afstemmen.|
|410|`read_grant_expired` / `read_grant_revoked`|Leesstand beëindigen; nieuwe bewuste vrijgave nodig.|
|408|`request_timeout`|Aanvraag gestopt; geen automatische nieuwe vrijgave.|
|400|`invalid_request` / `invalid_game`|Geen fallback naar een andere show.|
|405|`method`|Geen actie-/game-POST als alternatief.|
|503|`release_unavailable` / `storage_unavailable`|Onbeschikbaar tonen; laatst geziene stand niet als actueel presenteren.|

Bij verbindingverlies, timeout of enige fout: stop lokale effecten/audio/verdere voorstelling; toon laatste succesvolle leestijd als historisch. Controleer bij ieder antwoord contractversie, origin, show-ID, release, grantID/expiry en monotone gameRevision binnen epoch. Maximaal 1 Hz pollen, één aanvraag tegelijk; na reconnect geen effecten opnieuw afspelen. Wijziging van epoch mag alleen uit een nieuw bevestigd serverantwoord komen.

## Aanmelding, release en werkverdeling

Windows gebruikt de gewone aanmelding in de gekozen HTTPS-omgeving. De server verifieert de sessie met de bestaande `getUser`-route en de private `app_user_roles`-rol; geen zelfgekozen user-/roleheaders of service-rolekey in Windows. De cookie blijft in de aangemelde WebView/relay. Unreal krijgt alleen bovenstaande opgeschoonde payload. Zie [Supabase getUser](https://supabase.com/docs/reference/javascript/auth-getuser).

De gewone Node-authrouter verifieert de eigenaar voordat de aparte handler de leesvrijgave en releasebinding controleert. De expliciete projectie geeft alleen de beschreven velden terug. Tests met fictieve records bewijzen onder meer dat het lezen van een verlopen claimvenster geen writes uitvoert. De exacte main-commit moet de normale CI doorlopen voordat staging deze kan activeren. Een ondersteunde route wordt per concrete release gecontroleerd.

Een nieuwe leesvrijgave vereist de actuele regie; intrekken van de eigen bestaande leesvrijgave vereist die oude actuele lease niet opnieuw. Replays geven nooit opnieuw de geheime tokenwaarde, ook niet na vervanging door een nieuwe vrijgave. De privéhistorie is begrensd tot 100 handelingen per regiesessie/release; bij de grens worden nieuwe vrijgaven geweigerd. Intrekken blijft mogelijk. Een nieuwe regiesessie/release is een nieuwe binding, geen stille verlenging.

`readToken` heeft uitsluitend formaat `PR1.<uuid>.<64 kleine hextekens>`. Een syntactisch testvoorbeeld is `PR1.11111111-1111-4111-8111-111111111111.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`; dit verleent geen toegang. De historie en tokenhash blijven uit alle normale outputresponsen.

Implementatie: `server/official-show-read.js`; normale geverifieerde Node-router in `server/node-runtime.js`; afscherming privéleesvelden in `server/output.js`. Gerichte tests: `tests/official-show-read.test.mjs`. Geen nieuwe tabel, provider of runtimecredential nodig. De actieve releasebinding komt uit de bestaande verzegelde `RELEASE_SHA`, `RELEASE_ID` en `CONFIG_VERSION`.


