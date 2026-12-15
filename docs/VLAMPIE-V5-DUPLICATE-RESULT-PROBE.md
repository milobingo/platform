# Besloten proef: dezelfde oorspronkelijke uitslagcue tweemaal

De adapter ondersteunt uitsluitend op de afzonderlijke stagingfixture
`e3a59cb6-f6f5-4a92-aad8-24561316915c` een expliciete eenmalige
duplicaatproef. Dit is gereedschap voor de technische repetitie. De gewone app,
Unreal-module en andere shows krijgen geen extra commando of bevoegdheid.

De private adapterconfig moet vóór de eerste officiële onthulling bevatten:

```json
{
  "allowPrivatePreparation": true,
  "allowPrivateBroadcast": true,
  "allowDuplicateResultProbe": true,
  "duplicateResultRequestFile": "/private/ipc/duplicate-result-request-v5.json"
}
```

Het pad moet exact `nativeDirectory/duplicate-result-request-v5.json` zijn.
De overige bestaande show-, engine-, generatie- en grantinstellingen blijven
van kracht. De adapter start geen Unreal-proces en claimt geen regie.

Bij de eerste `mode:start` schrijft de adapter vóór aflevering
`results[presentationId].originalPlay` in zijn bestaande private journal. Dat
bevat de exacte cue `{id,resultId,mode}`, de SHA-256 van die cue, de volledige
voorbereidingsbody, het manifest, de geometrie, het frameaantal, sessie,
capture-ID en aanmaaktijd. `acceptedAt` wordt pas ingevuld nadat de normale
native toegepaste-projectionreceipt terugkomt. Een oude of uitsluitend
herstelde presentatie zonder oorspronkelijke startcue kan geen
duplicaatbewijs leveren.

De expliciete request heeft versie 1 en uitsluitend deze velden:
`id`, `gameId`, `engineId`, `generation`, `epoch`, `sessionId`, `captureId`,
`presentationId`, `resultId`, `preparationHash`, `manifestSha256`,
`originalCueSha256`, `preparedBodySha256` en `expiresAt`. De `id` is alleen de
audit-ID van de proef; het wordt geen native commando-, cue- of sessie-ID.
Gebruik een eigen regulier bestand met mode 0600 en een korte vervaltijd,
hoogstens 30 seconden. De native operatortool gebruikt vijf seconden.

De adapter weigert de aanvraag tenzij de huidige normale projectie dezelfde
officiële uitslag toont, de show op pauze staat, de programmabron 2D is en er
geen nieuwe commands, balonthulling of herstelactie in de projectie staan.
De echte native receipt moet hetzelfde proces en de vastgelegde module tonen,
met loaded/released en exact `frameCount - 1`. De canonieke voorbereiding en
alle artefacten worden opnieuw strikt gecontroleerd. De enige native writer
blijft de bestaande adapter. Hij verstuurt een verse transportenvelop met
dezelfde oorspronkelijke **startcue**, zonder de cue in `restore` te wijzigen.

Vóór deze ene aflevering wordt duurzaam `duplicateProbeIntentId` plus
`duplicateProbe.status:intent` geschreven. Na de native toepassing moet het
frame, de uitslag, geometrie en zichtbaarheid gelijk blijven. Een laatste
bronframe met nul zichtbare meshes blijft geldig. Het journal krijgt dan
`status:applied` met de voor- en natoestand. Bij een onzekere native timeout
wordt het `uncertain`; er volgt geen automatische tweede poging. Een afwijkend
antwoord krijgt `failed`. Ook een andere request-ID mag dezelfde uitslag
daarna niet opnieuw aanbieden.

De geconsumeerde request blijft als bewijs staan. De native operatortool mag
hem alleen na de exact overeenkomende `applied`-receipt archiveren voordat hij
een volgende uitslag voorbereidt. `requestSha256` is de SHA-256 van de
getrimde requesttekst, conform de bestaande private reader.
`manifestSha256` gebruikt de ongewijzigde ruwe manifestbytes.
`preparedBodySha256` is SHA-256 van
`JSON.stringify({privateResult:canonical,artifact:loadResultArtifactObject})`.
`artifactSha256` is de SHA-256 van `geometry.bin`.

De lokale tests bewijzen de guards, uitvoering door de normale adapterwriter,
het behoud van de oorspronkelijke startcue en maximaal één poging. De
hookexecutietest gebruikt een duidelijk gelabelde lokale protocolsimulatie.
Een werkelijke Unreal-/GPU-proef moet afzonderlijk met de actieve module en
de officiële staginguitslag worden vastgelegd.
