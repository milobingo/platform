# R3: begrensde procesherstelbediening

De aparte `video-r3-recover-role.py` is een nog niet uitgevoerde herstelcontroller. Hij verandert geen spelstatus, uitslag, bron, toestemming, providersleutel of geldigheidsduur. De actieve R3-runtime en zijn oorspronkelijke bestanden blijven intact.

De controller accepteert uitsluitend de werkelijk uitgegeven R3-binding en een door de afzonderlijke stopbediening opgeslagen, gehashte `private/fault-transfers/<stoprequestId>/actual-stop.json`. De stilgelegde PID moet werkelijk verdwenen zijn. Bron-, configuratie-, stop-, rollen-, B5-, Node- en oorspronkelijke uitgiftehashes worden opnieuw gecontroleerd. Het recoververzoek behoudt zijn oorspronkelijke deadline: adapter 90 seconden, programme 180 seconden, native 450 seconden. De gepauzeerde 2D-checkpoint moet bij begin/spawn hoogstens vijf seconden oud zijn. Een onzekere uitkomst wordt nooit opnieuw gestart.

`--begin` schrijft een exclusief intentiebestand en start één eigen controller. `--poll` leest hoogstens vijftien seconden en kan niets starten. De hoofdprocessen en logs worden met echte PID/starttijd/commandoregel vastgelegd. Een controller of nog startende shell krijgt `identity:null`, `controllerIdentity`, `targetLaunchPending` en `targetPendingExec`; dit is geen native bevestiging. Alle nieuwe privébestanden zijn 0600.

Voor adapter/native wordt vóór het starten de eerste werkelijk neutrale herstelprojectie opgeslagen: `recovery:true`, `reveal:null`, `replayAudio:false`, alle commando's recovered, dezelfde gepauzeerde kaart en gesloten mond. Succes vereist daarna een werkelijk bijpassend, vers native ACK en frame. Native vereist een nieuwe capture-ID en geen vrijgegeven historisch resultaat. De oorspronkelijke B5-binary en de exact gecontroleerde lexicale IPC-alias blijven behouden.

Vóór native opnieuw start worden het werkelijk gestopte oude log en de laatste IPC-projectie, native ACK en framebeschrijving exclusief gekopieerd en gehasht. De bronnen worden niet verwijderd. De adapter mag zijn projectiebestand blijven verversen; de opgeslagen kopie draagt zijn eigen werkelijke hash. Het succesantwoord verwijst naar de daadwerkelijke nieuwe proces- en ACK-bestanden en hun hashes, zodat een volgende rolmanifest op echte procesgegevens kan worden gebouwd.

Programmeherstel controleert eerst de nieuwe eindige `config-after-planned-loss.json`-configuraties. Alleen de werkmap, de gewone korte subscribe-token en de verwijzing naar de nieuwe CDP-browser mogen veranderen. De oorspronkelijke compositorjournal wordt pas na bewezen procesuitgang bytegelijk naar de nieuwe exclusieve werkmap gekopieerd; de oplopende sequence wordt behouden. De oude eigen telemetry wordt uitsluitend via gecontroleerde pidfd/SIGTERM gestopt, zonder escalatie. Na nieuwe media moeten verse, geauthenticeerde native- en outputmetingen uit de nieuwe telemetry terugkomen. Het resultaat heet bewust `programmeRecovery` met `needsOrdinaryTestAudio:true`. Alleen de DEV-bediening mag vervolgens een echte gewone geluidstest uitvoeren; de externe ontvanger moet de nieuwe PCM onafhankelijk bevestigen.

De reviewbare CLI is:

```text
python3 -B recover-role-r3.py --begin
  --request-part <base64 chunks van maximaal 3000 tekens>
  --request-sha256 <werkelijke JSON.stringify-SHA>
  --role-manifest <werkelijk rollenbestand> --role-manifest-sha256 <SHA>
  --stop-receipt <werkelijk stopartifact> --stop-receipt-sha256 <raw-SHA>
  --fault-tools-manifest-sha256 <werkelijke aparte faultbundel-SHA>
  --native-tools-manifest-sha256 <werkelijke nativebundel-SHA>
  --self-sha256 <gereviewde bron-SHA>

python3 -B recover-role-r3.py --poll <requestId> --self-sha256 <dezelfde SHA>
```

De bron mag pas na review op een nieuw eigen pad worden toegevoegd. Een signaal of herstelactie vereist afzonderlijk de werkelijk toegelaten checkpoint en operatoropdracht. De gerichte Python-tests gebruiken uitsluitend fictieve gegevens, gemockte processen en geauthenticeerde meetfixtures. Dit document rapporteert geen uitgevoerde storing of geslaagd herstel.
