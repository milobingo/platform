# V5: aanvullende schermen, mobiele bediening en voorbereide presentator

Deze uitbreiding werkt uitsluitend achter de bestaande standaard gesloten poort voor één Vlampie-show, eigenaar en niet-productieomgeving. Ze maakt geen tweede spelserver, producer of audiomix. Het eerste proefprogramma blijft 2D. Normale Milo- en Vlampie-shows gebruiken hun bestaande routes.

## Bediening

Open in Vlampie Studio V5 **Schermen**. Meldingen toont het officiële meldvenster, ingediende loten en de gemodereerde chatwachtrij. Deelnemers toont toegelaten boekjes met zoeken op naam of lot en filters voor blokkades en afkoeling. Deze vensters lezen alleen. Kaartcodes, gezinsaccounts, gereserveerde nummers, machtigingen en nog niet bekendgemaakte uitslagen staan niet in hun serverprojecties.

**Mobiele regie** begint met meekijken. De regietafel moet de huidige gamelease én producerinstantie bezitten. Kies **Geef bediening** en neem de eenmalige code over op één aangemeld toestel. De code staat uitsluitend in het wachtwoordveld, klembord en korte sessieopslag; nooit in een URL. De server bewaart alleen de hash. Het toestel moet dezelfde bevoegde eigenaar aanmelden. De overdracht verloopt na vijf minuten en vernieuwt niet automatisch. **Neem terug** op de tafel en **Geef terug** op het toestel trekken haar in.

De mobiele knoppen plaatsen beperkte opdrachten in de showadministratie. De actieve regietafel claimt ze en gebruikt dezelfde engine voor camera, TAKE, pauze/hervatten, trekking, herhaling en effecten. De telefoon heeft geen eigen engine of audio-uitgang. De server controleert eigenaar, show, producer-ID/instantie/generatie, geldigheid, recente aanwezigheid en spelversie opnieuw. Opslagheartbeats veranderen de spelrevisie, maar geven geen onnodige weigering als de aanvullende hash van de officiële bedienstand gelijk bleef. Een gewijzigde ronde, hold, uitslag of nieuwe bal maakt een eerdere opdracht ongeldig.

Een mobiele reserve/commit heeft stabiele verzoek-ID's. De bestaande bingo-API valideert haar extra grant en de actuele outputrevisie in dezelfde CAS-transactie. Intrekken tussen reserveren en commit bevestigt geen bal. Een geaccepteerde opdracht is geen uitgevoerde opdracht: het scherm toont `queued`, `applying`, `applied` of een concrete fout. Verlopen opdrachten worden niet ingehaald. Na verbindingsverlies of een andere show wordt eerst opnieuw gelezen. De primaire regie blijft beschikbaar om een onafgemaakte bestaande reservering veilig te beoordelen.

## Voorbereide presentator

Open **Presentatie**. Selecteer een bestaande draaiboekscène en schrijf maximaal 10.000 tekens of kies **Lokaal tekstvoorbeeld**. Dit is een herkenbare lokale tekstsjabloon; er wordt geen GPT-verzoek gestuurd. De huidige context is beperkt tot shownaam, actuele cue, ronde en de laatste vijf bevestigde nummers. Er worden geen deelnemers, privéchat, microfoons of verborgen resultaten als providercontext verzonden.

Upload de echte, bijbehorende opname bij **Media**. Kies haar bij de spreekkaart en sla op. Beluister het volledige fragment privé, controleer de inhoud en kies **Stem goedkeuren**. De server bindt goedkeuring aan scène, tekst, stem, tempo, expressie, bronversie en SHA256 van de onveranderlijke opname. Het audiobestand kan nooit stilzwijgend worden vervangen. Een tekst-, stem-, tempo-, expressie-, scène- of assetwijziging trekt de goedkeuring in en breekt gekoppelde oude cues in dezelfde schrijftransactie af. Een bestaande wachtrij verleent geen blijvend speelrecht: de media- en native-uitvoer toetsen de actuele goedkeuring opnieuw.

- **Handmatig**: zet een goedgekeurde opname voor privé luisteren of voor de bestaande uitzendmix klaar. Media blijft de route voor werkelijk inladen en bewuste TAKE.
- **Assistent**: een nieuwe officiële cue geeft een voorstel ter beoordeling. Geen automatisch opslaan, generatie of spelactie.
- **Automatisch**: gebruikt alleen een vooraf goedgekeurde opname met exact dezelfde tekst als de nieuwe officiële draaiboekcue. De altijd aanwezige engineadapter onderschept uitsluitend die geplande uitspraak; officiële ballen en meldvensters blijven op hun bestaande aparte pad. De server bereidt de bestaande programmacue voor, wacht op echte audio-ready-ACK van het huidige uitzendvenster en voert daarna één veilige TAKE uit. De bestaande output/mixer speelt het bestand. De engine wacht op de waargenomen playing/ended-status en start geen tweede stem. Een ontbrekend uitzendvenster, ongeldige goedkeuring of hold geeft een concrete stop; bij herstel wordt de cue niet opnieuw uitgesproken.

Een automatische kans is duurzaam eenmalig per canonieke scène, ronde-epoch en draftrevisie, ook met twee tabs of verschillende client-event-ID's. Pauze, stop, oude producer, andere scène of een gewijzigde goedkeuring ontwapent haar. **Onderbreek & handmatig** beëindigt gekoppelde intents en zet de modus terug. Er is geen betaalde generatie bij TAKE. De centrale OpenAI-/livegesprekprovider blijft voor deze besloten fixture geblokkeerd; echte providerkwaliteit en kosten zijn hiermee niet getest.

## Prijsbewijs en afhalen

De V5 Prijzen-tab toont de bestaande canonieke hoofd- en troostprijsuitgifte en daarnaast **Prijsbewijs & afhalen**. Alleen aangekondigde uitslagen leveren een bewijs op. Het persoonlijke QR-bewijs is een opaque, servergebonden capability en staat niet in een URL of log. Het gezinscontract geeft alleen de eigen prijzen; de eigenaar ziet de aangekondigde prijzen van deze show.

**Controleer prijsbewijs** of de optionele camera scant eerst zonder uitgifte. Naam, lot, prijs en hoofd-/troostsoort zijn zichtbaar. **Bevestig overhandiging van deze prijs** bevestigt uitsluitend die award met haar actuele deliveryRevision. Een tweede scan of bevestiging bewaart de eerste uitgiftetijd en audit. Een ongeldige code, andere show of teruggedraaide prijsafhandeling vraagt een nieuwe controle. De gewone delivery-route gebruikt dezelfde canonieke helper. Camera's zonder BarcodeDetector krijgen de plakroute; er is geen anonieme scan of automatische camera-autorisatie.

## Contracts

| Route | Autorisatie en betekenis |
| --- | --- |
| `GET /api/vlampie-v5/screens?game=…&role=messages|participants` | Geauthenticeerde eigenaar, exacte showgate, expliciete rolprojectie; geen mutatie. |
| `GET/POST /api/vlampie-v5/remote?game=…` | Lezen als eigenaar; eigenaaracties grant/revoke/claim/ack met actuele producerbinding; toestelacties redeem/heartbeat/command/return bovendien met korte grant en device-ID. |
| `GET/POST /api/vlampie-v5/presenter?game=…` | Eigenaar; writes met huidige game-/producerlease en presenterrevisie. Alleen lokale save/review/mode/queue/interrupt/proposal. |
| `GET/POST /api/vlampie-v5/prizes?game=…` | Exacte besloten fixture; eigenaar of eigen fictief gezin voor bewijs; alleen eigenaar voor scan en bevestiging. |

Alle writes gebruiken same-origin, expliciete V5-header, begrensde body, stabiel request-ID en servercontrole. Private routes geven `no-store` en `no-referrer`. Clientknoppen zijn geen autorisatiegrens. De presenter gebruikt uitsluitend de bestaande immutable mediaopslag, cuewachtrij, programma-outputlease en afspeel-ACK's.

## Uitgevoerde proeven

De nieuwe `check-vlampie-v5-remote.mjs` bevat vijf gerichte serverproeven met de echte Bingo-reserve/commit en outputhandler; `check-vlampie-v5-presenter.mjs` bevat vier versie-/privacy-/approvalproeven. `check-vlampie-v5-presenter-runtime.mjs` toetst drie adaptergevallen met herkenbare lokale serverstubs en nul providers. De afzonderlijke servermedia-/auto-/prijsgroep wordt in het bovenliggende acceptatierapport opgenomen.

De aanvullende browserproeven gebruiken echte App-/enginecomponenten, geïsoleerde SQLite, private objectopslag, echte browserdecodering en lokale handlertransporten. De mobiele twee-tabproef test pauze, hervatten, intrekken en rolvensters op 390 px. Presenterreview gebruikt expliciet een 440 Hz WAV-toon als providerstub; dat bewijst decodering/einde/goedkeuring, geen verstaanbare gegenereerde spraak. De prijsproef test QR tonen, scan zonder uitgifte, expliciete troostprijsbevestiging en herhaalde scan met dezelfde tijd. Screenshots, verzoeklijsten en logs staan onder `verification/vlampie-v5/browser/`.

Een fysieke telefoon/QR-camera, echte gezinsaanmelding, verstaanbare provideropname, native GPU-weergave en fysieke OBS/tv-keten vallen buiten deze lokale browserproeven. De verplichte praktijkrepetities blijven afzonderlijk in de hoofdacceptatiematrix staan. Automatische server-TAKE en clientwaarneming zijn gericht getest; een volledige hardware-uitzending met de nieuwe automatische presentator is hiermee niet als uitgevoerd aangemerkt.

## Autocue en de vaste V22-bank

De autocue heeft lokale, showgebonden voorkeuren voor tekstgrootte (20–96 px), spiegelen van uitsluitend de spreektekst en schuifsnelheid (5–120 px/sec). Automatisch schuiven gebruikt de echte browser-scrollpositie en stopt bij een verouderde verbinding, verborgen tabblad, handmatige scroll of het einde van de tekst. Een nieuwe officiële cue begint bovenaan; herladen onthoudt de leesvoorkeuren maar start nooit automatisch met schuiven. Deze bediening schrijft geen spelstand of programma.

De vaste bank bestaat uit exact de meegeleverde 155 bestanden: 108 stemfragmenten, 14 muziekbestanden, 14 effecten, 18 WebP-beelden en één WebM-video, samen 6.753.294 bytes. Alle 75 nummerfragmenten zijn aanwezig als vaste voorbeelden; privé afspelen/importeren bevestigt nooit een officiële bal. De catalogus noemt SHA256, soort, bestandsgrootte en expliciet de bron van duurmetadata. De beelden zijn bestaande bestanden, geen bewijs van een bewegende native studio of beschikbare geometrie.

`GET /api/vlampie-v5/bank?game=…` gebruikt dezelfde eigenaar/show/omgevinggate en doet geen mutatie. In Media kan de regisseur zoeken, categorieën filteren, lokale favorieten bewaren en één of meerdere gekozen bestanden importeren. De browser vergelijkt bytes en SHA met de vaste servercatalogus en gebruikt vervolgens uitsluitend de bestaande beschermde media-PUT. De server herhaalt de inhouds-, lease-, capaciteit- en opslagcontrole. De 50-bestandenlimiet per show blijft gelden; de bank wordt niet blind in iedere show gekopieerd. Importeren zet geen cue klaar en start niets. Reeds ingevoerde inhoud blijft immutable en wordt niet dubbel opgeslagen. Daarna werken dezelfde privéproef, cuewachtrij, outputvoorbereiding en TAKE.

De bank is reproduceerbaar met:

```sh
node scripts/vlampie-v5/import-media-bank.mjs /pad/naar/Vlampie-Studio-V5/public/regie
node scripts/vlampie-v5/import-media-bank.mjs /pad/naar/Vlampie-Studio-V5/public/regie --verify
node tests/check-vlampie-v5-bank.mjs
```

De generator vergelijkt/kopieert de werkelijke meegeleverde bytes en maakt `server/vlampie-v5-bank-catalog.js`; de bankbestanden staan onder `public/assets/vlampie-v5/bank/` en gaan via de gewone standalone-publicverpakking mee. Op deze werkbron zijn alle 155 bytesets, SHA's en ondersteunde bestandsheaders gecontroleerd. De browserproef bevestigt daarnaast daadwerkelijke MP3-decodering van het meegeleverde Welkom-fragment, private import en favorieten na herladen. Zij claimt geen fysieke hoorbaarheid. Autocue is op 1024 en 390 px met een expliciete lokale HTTP503-proef getest; schuiven stopte en er vond geen spelmutatie plaats.
