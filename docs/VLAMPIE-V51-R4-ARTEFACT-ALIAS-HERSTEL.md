# R4 artefactpad: gecontroleerde adaptercorrectie

Dit plan herstelt uitsluitend de adapter na de echte mislukte voorbereiding. Het is geen uitgevoerde storingsproef en levert geen bewijs voor een volledige Plingo, 7200 seconden continuïteit of 30 fps.

De bestaande ongeopenbaarde uitslag is `aff6d720-cef3-4919-a9f8-17e0a75a7339`; de definitief mislukte presentatie is `12bafec0-f2dc-4fbb-9ab7-e00599175a4f`. Er was geen TAKE of release. De adapterconfiguratie, het bestaande journal en alle zeven andere processen blijven gelijk. De app moet later via een expliciet bevestigde gewone herstelactie een nieuwe presentatie-ID voor dezelfde uitslag maken. De oude failed-poging blijft bewaard.

De bestaande B5-loader vergelijkt een lexicaal `/tmp/.../ipc/results/`-pad. Het gevalideerde artefact stond onder de exacte eigen `/dev/shm/.../ipc/results/`-doelmap van die symlink. De nieuwe helper verandert alleen het geserialiseerde `artifact.path` naar de overeenkomstige lexicale alias en controleert daarbij dezelfde daadwerkelijke inode. Geometrie, winnaar, voorbereidinghash en native binary wijzigen niet.

## Beoordeelde bron

- `scripts/vlampie-v51/native-artifact-alias-r4.mjs`: `c6d91478d8f9bb3f55668b63da27ea4148ee5789c4fe20590767163eb9ea7e2c`.
- `scripts/vlampie-v51/video-r4-build-artifact-alias.py` levert kandidaatadapter `e2ea44d6f85563d19045d95a76eeac1a7120b4a19bbbc4d8d4617c2c2eb0b9d5` vanuit de byte-exacte oorspronkelijke adapter `bf0025e61614c7260ee95b69c31638a071e2fae54df0dbcd3184a7e5a18e6474`.
- `scripts/vlampie-v51/video-r4-repair-artifact-alias.py`: finale strikt-gepauzeerde afleiding `f575a4a4ad0a3d4aef6045b1f25e508c757c4869af214f56e1270759be0f324b`. De eerdere `a1f1abe3674e32c006511700549c5f57413b536b3728a0bcfe55d4310527ee51` blijft afzonderlijk bewaard en is nooit voor herstel uitgevoerd.

De eerste installatie schreef uitsluitend drie nieuwe wx/0600-bestanden in de nieuwe eigen 0700-map `/tmp/vlampie-v51-r4-artifact-alias-adapter-20261217` weg: `adapter.mjs`, `native-artifact-alias-r4.mjs` en `repair-artifact-alias.py`. De eerste controller a1f1 vereiste exact paused false. De echte alleen-lezen collector weigerde vervolgens vóór checkpoint/Podcall/signaal omdat server en owner inmiddels paused true rapporteerden (observatie 1797470088322). Die weigering blijft als mislukte poging bewaard. Een vierde wx/0600-bestand `repair-artifact-alias-paused.py` bevat daarom uitsluitend de beoordeelde checkpointliteral False→True-afleiding f575; de drie eerder geïnstalleerde bestanden blijven bytegelijk. De bestaande 202-bundel wordt niet aangepast. De nieuwe bestanden moeten na fsync opnieuw tegen bovenstaande hashes worden gelezen.

Zonder `--execute-once` is de controller alleen-lezen:

```sh
python3 -B /tmp/vlampie-v51-r4-artifact-alias-adapter-20261217/repair-artifact-alias-paused.py --self-sha256 f575a4a4ad0a3d4aef6045b1f25e508c757c4869af214f56e1270759be0f324b
```

De uitvoering vereist daarnaast `--execute-once --checkpoint <echt privaat Podbestand> --checkpoint-sha256 <werkelijke SHA256>`. De controller controleert zijn eigen bron en verlaagt bij een root-exec eerst uid/gid/groups naar 1000. Geen secret gaat in argv of stdout.

## Verse alleen-lezen checkpoint

Root verzamelt de werkelijke waarden via de bestaande geautoriseerde owner/serverobservatie en schrijft ze als nieuw privaat 0600-bestand. De controller accepteert uitsluitend:

```json
{
  "version": 1,
  "profile": "vlampie-v51-r4-artifact-alias-repair-checkpoint",
  "gameId": "6927c706-5b2c-4170-8499-9d9a90af449e",
  "generation": 15,
  "expiresAt": 1797477672196,
  "at": "WERKELIJKE OBSERVATIETIJD ALS GEHEEL GETAL",
  "source": "2d",
  "paused": true,
  "resultId": "aff6d720-cef3-4919-a9f8-17e0a75a7339",
  "presentationId": "12bafec0-f2dc-4fbb-9ab7-e00599175a4f",
  "released": false,
  "nativeStatus": "failed",
  "appliedAt": null,
  "presenting": false,
  "voiceIdle": true,
  "noPendingBall": true,
  "programmeConnected": true,
  "fullRunnerInactive": true,
  "canonicalSha256": "WERKELIJKE CANONIEKE SHA256"
}
```

Dit is een schema, geen werkelijk uitgegeven checkpoint. De nieuwe echte server- en ownerobservatie is paused true; de bestaande result-hold met scene checking blokkeert eveneens nieuwe spelacties. Er wordt geen gewone pause-mutatie toegevoegd. Het moet bij signaleren én vlak voor starten maximaal vijf seconden oud zijn. De oorspronkelijke deadline blijft 03:21:12.196 UTC. Verlopen of afwijkend bewijs stopt de procedure zonder escalatie of tweede start.

## Eenmalige uitvoering en bewijs

De controller controleert alle acht bekende PID/UID/startticks/cmd/exe-identiteiten en bron/configbytes tegen het bestaande `be5e0dce55c646d459f7f8075050e05d701dd1189c2f0608e26b7e7e208341db`-manifest. Hij controleert het kleine originele 490-bestandenmanifest en de ongewijzigde B5-module; hij verricht tijdens de opname geen nieuwe volledige NFS-sweep over de 490 bestanden.

Daarna schrijft hij de intent duurzaam, opent alleen PID 258954 via pidfd, hercontroleert dezelfde identiteit en stuurt uitsluitend SIGTERM. Bij geen kernel-exit binnen acht seconden volgt geen start en geen SIGKILL. Na echte exit archiveert hij de bestaande 4225-byte journalinhoud en failed native input/receipt zonder de oorspronkelijke bestanden te wijzigen. Exacte kandidaat-, helper-, Node- en configpins worden vóór de ene spawn opnieuw gecontroleerd.

De waarnemer loopt vóór spawn. Het eerste packet met een gewijzigde sessie-ID wordt onherroepelijk bewaard: een onjuist eerste packet kan nooit door een later geldig packet in PASS veranderen. Vereist zijn recovery true, geen reveal, geen replayAudio, uitsluitend recovered commands, dezelfde 53-ballentelling en epoch, hold result/scene checking, geen native result, geen magie, mond nul en spreken false. De passende verse native ACK moet exact dezelfde sequence/version/board en ongewijzigde capture-ID hebben en geen geladen, zichtbare of vrijgegeven uitslag tonen. De procedure wacht maximaal 90 seconden en nooit voorbij de oorspronkelijke scope.

Echte receipts komen onder `private/artifact-alias-repair-20261217/`. Pas na bewezen herstel ontstaat `private/actual-eight-role-processes-after-artifact-alias.json`: de zeven overige rollen blijven bytegelijk aan de oude ledger. De nieuwe adapterrol bevat de werkelijk gestarte identiteit en drie werkelijke bron/configpins. Het oude manifest en alle mislukte voorbereidingsbewijzen blijven behouden. De controller bewaart de werkelijk laatst gelezen oude ACK na de bewezen adapter-exit en de eerste nieuwe neutrale ACK. Hij meldt beide capturedAt-tijden en hun verschil als gemeten ACK-steekproefverschil; dit is geen onbewezen continue analyse van alle tussenliggende frames.

De oorspronkelijke ontvangeropname blijft doorlopen. De drie werkelijke receiver-stalled-meldingen op 00:48:26–28 UTC blijven fouten; dit herstel kent daaraan geen nieuw continuïteitsvenster of uurcredit toe.

## Pure validatie

```sh
node --test tests/vlampie-v51-r4-artifact-alias.test.mjs
python3 -B tests/vlampie-v51-r4-artifact-alias-builder.test.py
python3 -B tests/vlampie-v51-r4-repair-artifact-alias.test.py
```

De controllergevallen controleren verkeerde/versleten authority, gewijzigde officiële result/presentatie, invalide eerste recovery, cue/audio/board-replay, verkeerde native ACK, PID-reuse, SIGTERM-timeout zonder escalatie, wx+directory-fsync en afwijkende bron vóór spawn. De tests voeren geen echte signalen, native-start, browser- of GPU-proef uit.
