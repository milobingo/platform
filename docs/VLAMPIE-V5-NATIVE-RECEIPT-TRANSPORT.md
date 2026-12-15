# Besloten native receipt overbrengen

`scripts/vlampie-v5/private-native-receipt.mjs` start geen sessie, uitzending,
netwerkverbinding of spelactie. `sample` leest op de RunPod alleen de bestaande
private `platform-v5.json` en `response-v5.json`. `import` schrijft op staging
atomair één bestaand driverbestand. De oorspronkelijke receipt blijft byte voor
byte qua JSON-inhoud behouden; er wordt geen nieuwe native bevestiging verzonnen.

De 0600-configuratie bevat `version:1`, de vaste staging-`origin`, `gameId`
`e3a59cb6-f6f5-4a92-aad8-24561316915c`, de gekoppelde `engineId`, `generation`,
actuele `epoch`, gecontroleerde `nativeBuildSha256`, beperkte `expiresAt` en
`nativeDirectory:/tmp/vlampie-v5-vervolg-20261215/ipc`. Dit is de echte
stagingbinding, nooit de eerdere geïsoleerde 872ae-testbinding.

Op de native machine:

```sh
node private-native-receipt.mjs sample /private/native-receipt-config.json
```

Bewaar het resultaat direct in privé-toolgeheugen. Druk de response niet af in
de chat of een openbaar log. Er is geen RunPod-SSH-alias beschikbaar; de
coördinator gebruikt de bestaande geautoriseerde RunPod-exec en daarna de
bestaande SSH-toegang naar staging. Die overdracht mag alleen het samplerobject
verplaatsen. Verander `capturedAt`, `sourceModifiedAt`, `projectionIssuedAt` of
de receipt niet. Herhalen van een oude overdracht is geen nieuwe waarneming.

Importeer via stdin op de geverifieerde staginghost als root:

```sh
node private-native-receipt.mjs import /private/native-receipt-config.json
```

De importer kiest uitsluitend
`/var/lib/milobingo-v5-private-broadcast/result-native-receipt-GAME.json`, mode
0600. De directory moet root-eigendom en mode 0700 hebben. Hij controleert
show, engine, generatie, epoch, modulehash, de actuele projection/session/sequence,
publieke resultaatstatus en maximaal tien seconden transporttijd. De bronreceipt
en de toegepaste projectie mogen bij het samplen hoogstens twee seconden oud
zijn. Een oud bestand krijgt dus ook bij een nieuwe toolaanroep geen nieuw bewijs.

Sample gedurende de daadwerkelijke animatie bijvoorbeeld iedere twee à drie
seconden, minstens rond D+13 voor het zichtbare podium en bij de exacte eindframe.
De eindframe heeft volgens de originele geometrie nul zichtbare tijdelijke
meshes; dit verandert de officiële uitslag niet. De tool vervangt geen visuele
controle van de winnaar, gedecodeerd programmabeeld, hoorbare audio of fysieke
OBS-/Cast-/AirPlay-proef.
