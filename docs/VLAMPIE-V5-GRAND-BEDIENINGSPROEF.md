# Besloten Grand-proef via bestaande regie

Dit gereedschap is voor afzonderlijk geautoriseerde checkpoints. De eerste
R3-TAKE mislukte nadat de native-heartbeat verdween; die poging blijft als
mislukt bewaard. Een later afzonderlijk geautoriseerde nieuwe beweging
`fa2c5afa-3aef-4771-8ba6-a0b3d8f3d6d9` doorliep PREPARE, TAKE, pauze,
hervatten en annuleren met vijf server- en nativebevestigingen. De ontvangen
beeld- en audiometingen en hun grenzen staan verderop. Alleen een
uitdrukkelijke opdracht van de coördinator start nieuwe checkpoints.
Het importeert geen login en claimt geen lease. Het koppelt via CDP aan het
bestaande private regievenster, op een uitsluitend lokaal debugendpoint, en
klikt de normale knoppen in de werkelijk gedeployde app.

De scope staat vast op één exact show-/marker-/eigenaarspaar uit
`scripts/vlampie-v5/private-fixture-targets.mjs` (R1, R2 of de afzonderlijke
R3-Plingo-herhaling) en de expliciete volledige main-release-SHA uit de
configuratie. Kandidaatbron `2698204966da31ed720a5552c6ac72065662e2bc` is geen
claim over de uiteindelijke merge/deploy. Een andere actuele release dan die
in de configuratie wordt geweigerd. Een native ACK is een aparte
waarneming van de serverklok en bewijst op zichzelf geen ontvangen programma-
of OBS-beeld. De eerdere isolated native actorproef vervangt deze proef niet.

Maak een eigen 0600-configuratie met de bestaande private browserdescriptor:

```json
{
  "version": 1,
  "origin": "https://milo-staging.dgwebservices.nl",
  "gameId": "e3a59cb6-f6f5-4a92-aad8-24561316915c",
  "ownerId": "23258f80-b4b4-490b-84a3-81cf5ae0416e",
  "releaseSha": "REPLACE_WITH_EXACT_DEPLOYED_MAIN_SHA_40_HEX",
  "ready": true,
  "testOnly": true,
  "realParticipants": 0,
  "fixtureMarker": "REPLACE_WITH_EXACT_PRIVATE_FIXTURE_MARKER",
  "generation": 1,
  "move": "grand-opening",
  "expiresAt": 0,
  "regieBrowserFile": "/private/private-regie-sessionbrowser.json",
  "workDirectory": "/private/grand-checkpoints"
}
```

De configuratie verloopt binnen maximaal een uur, uiterlijk bij het bestaande
regievenster. Zij bevat geen token, cookie, sleutel of wachtwoord. Het script
controleert het bestaande browserbestand, de live bedienstatus, exacte fixture,
actieve producer-generatie, native capability en publieke releasehealth.

Voor onafhankelijk nativebewijs levert de coördinator aanvullend
`nativeReceiptFile`, `nativeEngineId` en `nativeBuildSha256` aan. Het eerste
veld is een canoniek 0600-bestand op de dev-VPS; de engine-ID is die van de
echte koppeling en de module-SHA is
`a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0`.
De generieke read-only sampler van de nativehost levert het ongewijzigde
`response-v5.json` met envelope `{version:1,receiptSha256,capturedAt,
sourceModifiedAt,projectionIssuedAt,epoch,receipt}`. Root transporteert dit
uitsluitend via eigen private gereedschap. Native bron en projectie mogen bij
samplen hoogstens twee seconden oud zijn; transport hoogstens tien seconden.
De proef controleert module, show, engine, generatie, epoch, echte toegepaste
versie, programma, bevestigd bord en Grand-ID opnieuw. Geen inputbestand
betekent expliciet `directNative:false`; een server-ACK wordt dan nooit als
directe native waarneming gerapporteerd.

Begin met `inspect`, dat alleen leest:

```sh
node scripts/vlampie-v5/private-grand-probe.mjs /private/grand.json inspect
```

De coördinator schakelt Automatisch via de gewone bediening uit en controleert
de bordstand. Deze tool verandert Automatisch, showpauze, spelstaat en lease
nooit. Voorbereiden mag tijdens de bestaande showpauze. Vóór TAKE en hervatten
moet de coördinator bewust de normale showpauze opheffen, zonder andere hold,
melding, resultaat of trekking. Het bord en de epoch moeten ongewijzigd blijven.

Voer ieder checkpoint bewust afzonderlijk uit:

```sh
node scripts/vlampie-v5/private-grand-probe.mjs /private/grand.json prepare
node scripts/vlampie-v5/private-grand-probe.mjs /private/grand.json take
node scripts/vlampie-v5/private-grand-probe.mjs /private/grand.json clock
node scripts/vlampie-v5/private-grand-probe.mjs /private/grand.json pause
node scripts/vlampie-v5/private-grand-probe.mjs /private/grand.json paused-clock
node scripts/vlampie-v5/private-grand-probe.mjs /private/grand.json resume
node scripts/vlampie-v5/private-grand-probe.mjs /private/grand.json clock
node scripts/vlampie-v5/private-grand-probe.mjs /private/grand.json cancel
```

`prepare` opent Studio en klikt de Grand-bank. De gecontroleerde nieuwe
bewegings-ID wordt uit de toegepaste serveropdracht overgenomen. Preview mag
veranderen; programma, nativecamera en bestaande klok mogen niet resetten.
`take` klikt de centrale TAKE in Regie. Deze neemt de voorbereide beweging,
zonder zelfstandig de gekozen 2D/3D-programmabron te wisselen. Pauze, hervat en
stop richten zich steeds op diezelfde ID. De twee klokmetingen wachten 1,5 s
en vergelijken echte serverposities; een lokale timer geldt niet als native-
of programmabewijs. De serveropdracht moet afzonderlijk `applied` zijn.
Met een nativebestand vergelijkt de proef daarnaast twee werkelijk nieuwere
native receipts en hun bronbestandtijden. Een gekopieerd oud receipt is geen
tweede klokmeting. `pauseReason` komt uitsluitend van de server; de native
receipt meldt alleen de werkelijk effectieve status en heeft geen redenveld.

Voor `grand-intro` (45 s) en `grand-finale` (20 s) verandert alleen `move` in
dezelfde eigen configuratie. `grand-opening` duurt 30 s. Alle drie blijven in
één journal gekoppeld aan dezelfde officiële bordstand. Een extern bewust
gewijzigde showpauze tussen checkpoints is toegestaan; het gereedschap mag haar
tijdens een checkpoint niet veranderen. De coördinator zet na de proef de
show met de gewone knop weer op pauze.

Het eigen 0700-werkpad bevat een 0600-checkpointjournal, intentie vóór elke
klik, gescheiden native ACK/serververdict en screenshots met SHA-256. Een
onzekere actie laat `pending` staan en wordt nooit automatisch herhaald.
Herstellen vereist eerst afzonderlijke review van journal en serverstand.
Een tweede gelijktijdige CLI blokkeert op een eigen lock. Het loskoppelen van
de CDP-observer sluit de bestaande eigenaarspagina niet.

De eerste native command-ACK kan de servermetadata `nativeCamera:null` invullen
met de reeds toegepaste `wide`-camera. Dat geldt alleen als ongewijzigd wanneer
twee directe receipts dezelfde engine/module, cameranaam, fov en x/z bevestigen,
met uitsluitend de bestaande wide-idledrift van y binnen −38 tot +38. Het is
geen algemene toestemming voor onbekende camera's of gewijzigde poses. De
gewone programme-, bord- en bewegingsklokcontroles blijven vereist. Er wordt
geen identieke fysieke transform geclaimd: die bestaande idlebeweging loopt door.

Een reeds toegepaste voorbereiding met onzekere lokale afronding kan na
afzonderlijke beoordeling uitsluitend worden gereconcilieerd met de originele
intentie-ID:

```sh
node scripts/vlampie-v5/private-grand-probe.mjs /private/grand.json review-prepare ORIGINAL_INTENT_UUID
```

Deze actie leest opnieuw de werkelijke serverstand en een verse native receipt.
Zij vereist exact één nieuwe toegepaste prepare-opdracht en het behouden
voorafgaande bewijs; andere camera-/bronopdrachten blokkeren review. Zij bewaart
de originele intentie in het audit-event en werkt alleen het private journal
bij. Er volgt geen UI-klik of herhaalde opdracht. Ontbrekende of verlopen native
ontvangst blijft geblokkeerd, ook wanneer de eerdere serveropdracht `applied` is.

Combineer dit bewijs later met de bestaande echte GPU-capture, onafhankelijke
WebRTC/HLS-decodering en bewuste 2D–3D–2D-bronwissel. Er is geen fysieke OBS-,
Chromecast- of AirPlayclaim. De externe decoderproef krijgt voorrang zodra haar
verse beperkte configuratie klaarstaat.

Voor de korte finale is er één expliciete `quick-cancel`-route: voorbereiden,
de toegepaste server-ACK afwachten, TAKE, de toegepaste ACK afwachten, twee
seconden wachten en bewust Stop beweging. Alle drie POSTs blijven strikt aan
dezelfde show, producer en move-ID gebonden. De totale actieroute heeft een
grens van 18 seconden. De onafhankelijke native ontvangstcontrole wordt pas
na het stoppen gekoppeld; een trage bestandskopie kan het annuleren daardoor
niet tot het natuurlijke einde uitstellen. Ontbrekend direct nativebewijs
blijft zichtbaar open en is geen toestemming om de opdrachten te herhalen.
De oorspronkelijke onzekere intents blijven in hun eigen journal staan.

Na een gewone toegepaste actie leest de controletool opnieuw de actuele
serverstatus voordat die met de verse native receipt wordt vergeleken. Dit
houdt de bestaande spel-, bron-, versie-, preview- en autorisatieguards in
stand terwijl een oude eerste ACK-snapshot niet onterecht als actuele preview
wordt gebruikt. Een nieuwe serverlezing verstuurt geen tweede UIactie.

## Werkelijke R3-uitval en normale terugval

Op release `b20c23a785c144cc70b06c87796078d62de621ab` is de R3-intro van exact
45 s bewust voorbereid, zonder wijziging van programmabron, camera of klok.
De TAKE van die eerste poging (`a8ab1c0d-8fe4-4782-bab0-c25101fa6f46`, move
`0c63963c-2b90-45a9-a5de-9605884668ee`) kreeg status `failed`; de laatste native
heartbeat lag vóór het aanmaken van die opdracht. De directe receipt bevatte
geen lopende Grand-move. De CLI stopte met `grand_live_binding`, liet het intent
staan en verstuurde geen tweede TAKE, pause, resume of cancel. Zie
[de ene mislukte poging](../verification/vlampie-v5/vervolg-2026-12-15/r3-grand-single-attempt-failed.json).
De eerste adapterlog bewijst upstream HTTP 409, maar zijn responsebody werd
weggegooid. Alleen een later incident is expliciet als 409/conflict/heartbeat
vastgesteld. De tijdsvolgorde bewijst geen door Grand veroorzaakte native crash.

Behandel een ontbrekende native verbinding als een incident. Lees eerst de
bestaande commandstatus en verse ontvangst; herhaal geen onzekere TAKE. Gebruik
voor herstel de gewone knop **Naar 2D-uitzending**, die ook zonder Unreal moet
werken. Wacht op werkelijk bevestigd 2D-programma en behoud dezelfde
audio-eigenaar. Zet daarna de show via de gewone bediening op handmatige pauze,
met Automatisch uit en alle onafhankelijke holds intact. De Grand-meethulp zelf
blijft juist weigeren zonder native verbinding; verruim die meetguard niet om een
uitval tot een geslaagde cyclus te maken.

Die normale [R3-uitval/2D-terugval](../verification/vlampie-v5/vervolg-2026-12-15/r3-native-loss-2d-fallback-actual.json)
is werkelijk uitgevoerd met één bronklik en een aparte handmatige pauze:
command `b6f792f8-fd38-45a1-a371-0227a9f76f10`, 2D-uitvoer `verified`, dezelfde
epoch, officiële 24 nummers, laatste 62 en bestaande audiobron. Een herstelde
2D-uitzending bewijst geen geslaagde Grand-animatie of nieuwe toestemming voor
een tweede cyclus.


## Nieuwe bewuste R3-poging na transportherstel

De oude mislukte TAKE blijft definitief met zijn oorspronkelijke intent en
move-ID bewaard. Zijn eerste upstream 409-responsebody was niet opgeslagen;
het exacte foutcodeveld daarvan blijft onbekend. Een later afzonderlijk
incident bewees 409/conflict/heartbeat. Na geteste begrensde afhandeling is op
15 december 2026 om 22:14–22:16 UTC één nieuw bewust venster gestart, binnen de
bestaande eigenaar-/enginebevoegdheid. De verlopen attempt2-configbestanden zijn
bytegelijk behouden; de nieuwe config had deadline 22:45 UTC en appSHA
`b20c23a785c144cc70b06c87796078d62de621ab`.

[Het nieuwe normale UI-/nativebewijs](../verification/vlampie-v5/vervolg-2026-12-15/r3-grand-new-bounded-attempt-actual.json)
bindt PREPARE, TAKE, pauze, hervat en annuleren aan één nieuw move-ID
`fa2c5afa-3aef-4771-8ba6-a0b3d8f3d6d9`. De twee bewegende nativeklokvensters
vorderden 2109/2099 en 2861/2866 ms; tijdens 2031 ms bleef de gepauzeerde klok exact
stil. Annuleren gebeurde vóór natuurlijke afloop: server 20318 ms en afzonderlijke
nativewaarneming 19688 ms van de vaste 45000 ms. De [onafhankelijke native-observer](../verification/vlampie-v5-vervolg/2026-12-15/native/r3-grand-native-observer.json) koppelt dezelfde vijf command-ACKs en bevestigt ook werkelijk stilstaande en hervatte cameraposes. Officiële epoch, 24 nummers,
laatste 62 en één audio-eigenaar bleven gelijk. Daarna volgden normale
manualpause en geverifieerde 2D-terugkeer.

[De onafhankelijke ontvangen RTC/HLS-proef](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/r3-grand-cycle-av60.json)
registreerde 60 s inclusief statische intervallen en de daadwerkelijke cyclus,
met recente positieve PCM op beide routes en NTP-gecontroleerde latentie.
Een 195 ms RTC-freeze en herstelde 533 ms HLS-hapering blijven vermeld. De geplande
+45-testcue overlapte de annulering; beide kregen een echte ACK, zonder retry.
Dit is geen volledige 45 s beweging, geen 60 s onafgebroken beweging, geen fysieke
OBS-/Cast-/AirPlay-proef en geen integrale vrijgave.


De coördinator heeft [drie echte ontvangen Grand-beelden](../verification/vlampie-v5-vervolg/2026-12-15/programme-receivers/r3-grand-received-visual-review.json)
werkelijk bekeken: framing, Proefkind A en bal 62 kloppen, maar op opnameframes
33 en 40 s is de native VSM-overflowwaarschuwing zichtbaar. Dit actuele
renderprobleem blijft onopgelost. De geslaagde command-/klok-/transportproef
betekent daarom geen visuele kwaliteitsvrijgave; er is geen waarschuwing
verborgen en geen extra A/B-oplossing geclaimd.
