# Vlampie V5 — uitvoering vervolgopdracht, 15 december 2026

Werkrapport bijgewerkt op 15 december 2026, 17:38 UTC. Alleen expliciet uitgevoerde proeven gelden als bewijs. De nieuwe R2-runtime is nog niet gerepeteerd.
Productie blijft op release `d7d14958afe1b000d6da4f4310c0aab02c88da36`.

## Omgevingen en bron

- Platform: PR [12](https://github.com/milobingo/platform/pull/12), stagingrelease `7b8d0ee7423c110f353c0fe479222ee0c76fae3e`, release-ID `49586743859-1`. Main-CI `49582854545` en de volledige [beschermde stagingworkflow](https://github.com/milobingo/platform/actions/runs/49586743859) zijn geslaagd. Het vervolg staat in PR [13](https://github.com/milobingo/platform/pull/13): **appwijzigingen én runtimegereedschap**. De twee tijdens R1 gevonden appfouten zijn hieronder beschreven. Deze fixes moeten na de nieuwe stagingdeploy opnieuw werkelijk worden beproefd; de native module blijft ongewijzigd.
- Staginghost: `dg-nxttrack-01`, Hetzner, bestaande Caddy/LiveKit/WHIP/HLS-infrastructuur. R1 gebruikte de aparte fixture `e3a59cb6-f6f5-4a92-aad8-24561316915c`. Voor een nieuwe volledige poging is afzonderlijk R2 aangemaakt; de beschermde configuratie kiest steeds expliciet één toegelaten show. Bestaande shows krijgen geen algemene nieuwe uitzendmachtiging.
- GPU: bestaande RunPod `4gfnut4nr5l0xr`, RTX PRO 4000 Blackwell 24 GB, Unreal 5.9 Preview 2, CL 60738873, clang 20.1.8. De oorspronkelijke V22-installatie en de andere GPU-taak blijven behouden.
- Native module SHA-256: `a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0`. De volledige bron- en buildreceipts staan onder [native bewijs](../verification/vlampie-v5-vervolg/2026-12-15/native/).
- Het oorspronkelijke project bevat 490 gecontroleerde bestanden. De veertien bronbestanden uit het diagnosepakket blijven bytegelijk; de V5-export staat apart. Node- en Unreal-validatie zijn niet versoepeld.

## Reeds uitgevoerd, zonder stagingmediaclaim

| Proef | Resultaat | Praktische grens |
| --- | --- | --- |
| Diagnose, 28 varianten | Geslaagd: 14 oorspronkelijke exports geweigerd, 14 afzonderlijke V5-exports geaccepteerd | Bestandsvalidatie, geen afspeelbewijs |
| Werkelijke geometrieworker | Acht artefacten, inclusief maximale bezetting/duur, gereproduceerd met dezelfde hashes op GPU-machine | Geen officiële serveruitslagen |
| Native build | Geslaagd, 432,58 seconden, bovenstaande modulehash | Build is geen uitzending |
| Geïsoleerde native actors | Grand-bewegingen, Plingo minimum/maximum en de andere zes spellen toegepast | Fictieve bindings; geen geïntegreerde goedkeuring |
| GPU-capture | Echte 1280×720 BGRA8-frames en zichtbare studio/winnaar-HUD | Korte meting bewijst nog geen stabiele 30 fps |
| Geïsoleerd herstel | Bord en eindframe hersteld zonder nieuwe onthulling | Werkelijke R1-nativeherstart hieronder apart gemeten; geen programmacontinuïteitsclaim |
| Bestaande browser observeren | Echte tweede CDP-verbinding ziet eigenaarspagina; sluiten observer laat eigenaar intact | Lokale Chromium-proef, geen LiveKit-bewijs |
| Fictieve show aanmaken | Zeven technische vollekaartrondes, twee gezinnen, vier boekjes; eerste ronde gepauzeerd met 24 testballen | Geen vooraf gekozen uitslag/winnaar |
| Originele gegevens | Opnieuw geslaagd na R1-proeven en R2-aanmaak: productie 1/1 en staging 11/11 oorspronkelijke shows bytehashgelijk | Verse read-only transacties op 17:37:45 UTC; uitsluitend legacy, R1 en R2 als exacte nieuwe fixtures toegestaan |

## Geïntegreerde stagingproeven

Deze tabel wordt aangevuld met werkelijke ontvangst, officiële resultaat-ID's en visueel beoordeelde GPU-frames. Een spel blijft buiten de goedgekeurde capabilitycatalogus zolang een vereiste controle ontbreekt.

| Scenario | Status | Bewijs / volgende controle |
| --- | --- | --- |
| Exacte nieuwe stagingrelease | Geslaagd | Main-CI, beschermde deploy en publieke releasecontrole op bovenstaande exacte SHA |
| 2D → V22 → 2D, één bestaande audiomix | Open | Native toepassing en werkelijk gedecodeerd programmabeeld apart |
| Plingo, officiële uitslag en herstel van winnaarbeeld | Deels geslaagd | Twee echte fictieve gezinsmeldingen, werkelijk meldvenster 30.151 ms, serverresultaat `c55d9038-a09e-4eba-9701-2be6ec9af065`; ontvangen 720p-eindbeeld toont de juiste winnaar Proefkind A. De eerste animatie werd niet toegepast; nog geen volledige spelgoedkeuring |
| Race / Toren / Rad / Koffer / Muntschuiver / Middernacht | Open | Dezelfde zeven-rondenfixture, één vaste volgorde |
| Werkelijke UE-herstart zonder heronthulling | Geslaagd voor native herstel van R1-Plingo-eindbeeld | Twee echte UE-only herstarts, dezelfde adapter/sessie, resultaat, epoch, 24 nummers en bal 66. Koud 394.956 ms, met private warme DDC 237.991 ms. Geen nieuwe startcue/audio/trekking; programmadoorvoer tijdens herstel niet bewezen |
| Exacte dubbele oorspronkelijke spelcue | Open | Een restore is geen dubbele playcue. De eerste R1-startcue was niet native bevestigd; daarom ontbreekt geldig werkelijk duplicaatbewijs. Lokale guards/tests vervangen dat niet |
| Grand voorbereiden / TAKE / pauze / hervat / annuleren | Geslaagd voor beperkte native bediening | Opening: voorbereiden, TAKE, native/serverklokken, pauze met stilstaande klok en hervatten. De annuleeractie kwam na natuurlijk einde en is niet herhaald. Intro: voorbereiden/TAKE; natuurlijk geëindigd, verdere bediening open. Finale: voorbereiden/TAKE/Stop, dezelfde beweging geannuleerd op 3.466 ms; drie exacte commandoreceipts plus native eindstatus onafhankelijk gekoppeld. De lokale receiptpomp was toen verlopen; native tussenbeelden van voorbereiden/TAKE zijn niet bewezen. Bron bleef 2D; bewegende preview en uitgezonden Grand-beweging blijven open |
| Native 720p30-capture | Geslaagd | 120,002 s met JPEG-helper/publisher: 3598 unieke frames, 29,9745 fps ondergrens, p95 interval 36 ms, twee drops; [meetbewijs](../verification/vlampie-v5-vervolg/2026-12-15/native/capture-with-jpeg-publisher-qualification.json) |
| WebRTC-programma 2D | Geslaagd voor beperkte technische proef | Werkelijk H.264 1280×720 ontvangen, testgeluid RMS 0,1133 en nul gemeten pakketverlies; [beeld](../verification/vlampie-v5-vervolg/2026-12-15/programme/actual-received-2d.jpg) en [meting](../verification/vlampie-v5-vervolg/2026-12-15/programme/actual-received-2d.json). Geen fysieke OBS- of volledige duurproef |
| V22-programma 720p30 en klokvertraging | Open | JPEG-codering haalt circa 29,9 fps; de browser nam in de eerste proef circa 19 unieke native beelden/s over. Dit is geen geslaagde 30-fps-programmaproef |
| Externe WebRTC- en HLS-decodering, segmenten van één seconde | Deels geslaagd; volledige AV-gate niet gehaald | 60,259 s werkelijk ontvangen 1280×720. WebRTC 22,95 fps, geen RTC-freezes/pakketverlies; HLS 29,29 fps. Maximaal framegat circa 150 ms; eerdere 842 ms hapering niet herhaald in deze korte proef. Tijdens de meetperiode ontbrak een hoorbare cue: positieve PCM alleen tijdens warmup, aan het eind te oud |
| WebRTC-/HLS-klokvertraging | Deels gemeten | WebRTC ruwe p50/p95 90/119 ms, maar met gemeten klokonzekerheid is de conservatieve p95-bovengrens 1.312 ms: het doel van 1 s is niet bewezen. HLS ruwe p50/p95 3.996/4.038 ms, conservatieve p95-bovengrens 5.231 ms. Eén externe ontvanger per route, geen belastingproef of fysieke tv |
| Fictief gezin A: privéverbinding | Mislukt in R1 | Werkelijk uitgenodigd en aangenomen; browserfout `Illegal invocation` vóór geslaagde privémeting. Server ging veilig naar returning/resourcesClosed met behoud van trekkingsblokkade. Privé-audio-isolatie hierdoor niet bewezen |
| Fictief gezin A: retour | Geslaagd voor echte technische retour | Gewone gezins- en regiebevestiging, 720p-video en werkelijk testgeluid: RMS gezin 0,10064, onafhankelijk programma 0,09753. Daarna bewust belblokkade vrijgegeven; 24 ballen en handmatige pauze behouden |
| Livegesprek / gezin B / vaste belspraak | Open | Niet uitgevoerd na de appfout; geen echte kinderen of kijkers gebruikt, geen voorbereide spraak nagebootst |
| Twee complete operatorrepetities | Open | Technische zeven-rondentest is geen volledige normale show; één operator zonder ontwikkelaar vereist |
| Fysieke OBS | Open | Geen fysieke uitzendcomputer beschikbaar |
| Chromecast / Google TV | Open | Geen fysieke ontvanger beschikbaar |
| AirPlay | Open | Geen fysieke ontvanger beschikbaar |

De Grand-proeven staan in [operatorcheckpoints](../verification/vlampie-v5/vervolg-2026-12-15/grand-actual-checkpoints.json) en de [onafhankelijke finale-observatie](../verification/vlampie-v5-vervolg/2026-12-15/native/grand-finale-actual-observer.json). De exacte finalecommando's voor voorbereiden, TAKE en annuleren zijn respectievelijk `c315f46b-f32f-46ea-9313-a0800316f002`, `ac8e5a89-ca3a-49ea-838b-adc2df0af5de` en `ff2c7d19-e887-4673-bb20-b52144507b36`; zij horen alle bij beweging `b86f2fda-9900-495f-8130-ecf5845cd006`.

De echte [koude](../verification/vlampie-v5-vervolg/2026-12-15/native/plingo-actual-native-restart.json) en [warme nativeherstart](../verification/vlampie-v5-vervolg/2026-12-15/native/plingo-actual-native-warm-restart.json) herstelden frame 2459 van 2460 via `mode=restore`, zonder reveal, commando's of lokale audio. De oorspronkelijke serveruitslag en voorbereidings-/geometriehash bleven gelijk. Op dit officiële eindframe zijn volgens de oorspronkelijke geometrie geen podiumobjecten meer zichtbaar; de winnaar-HUD blijft staan. Nul zichtbare meshes op dit frame is geen decoderfout.

De [externe decoderproef](../verification/vlampie-v5/vervolg-2026-12-15/external-decoder-partial.json) gebruikte een eigen cookieloze Chromium op de dev-VPS, een korte kijkmachtiging en de beveiligde HLS-feed. HLS volgde de playlist en haalde segmenten op gewoon kijktempo; nul HTTP-fouten. Beide decoders namen ontvangen beeld en geluid begrensd op. De WebM-hashes staan in het bewijs, de grote opnamen blijven privé bewaard. Testgeluid tijdens warmup bereikte RMS circa 0,1137; het ontbreken van positieve PCM tijdens de 60 seconden en bij het einde maakt de volledige AV-controle ongeslaagd. Een herhaling met gewone hoorbare showcues tijdens de meting blijft nodig. Deze proef herhaalt geen 200-kijkerbelasting of fysieke Cast/AirPlay.

Een aparte bewegende Unreal-preview is niet als beschikbaar bewezen. De interface onderscheidt voorbereiding van werkelijk ontvangen programma. Een ontbrekende gastacteur of deurfunctie blijft capabilitygestuurd zichtbaar als ontbrekend.

Bij de eerste geïntegreerde 3D-overgang werd daarnaast een concrete fout gevonden: de servermachtiging had nog ruim drie uur geldigheid, terwijl de native envelop maximaal twee uur accepteert. De adapter verkort de doorgestuurde machtiging nu tot de eigen pakketgeldigheid van tien seconden. De native controle blijft intact; er is geen recht verlengd. De mislukte eerste Plingo-start blijft in het bewijs staan. Herstel toont uitsluitend het officiële eindframe, zonder een tweede onthulling. Het ontvangen beeld staat in [Plingo-eindbeeld](../verification/vlampie-v5-vervolg/2026-12-15/programme/plingo-actual-received-end.jpg).

De eerste langdurige softwarepublisher stopte onverwacht. Daardoor verliep de echte output-heartbeat en hield de bestaande regie de show gepauzeerd; er is geen guard gewist om toch door te gaan. De transportlaag gebruikt nu begrensde retries alleen voor veilige pollfouten, met nieuwe monotone sequenties en zonder oude outputbewijzen opnieuw te dateren. ACK-acties worden niet automatisch herhaald. De browserketen kan één frame vooruit ophalen tijdens decoderen; een echte lokale Chromium-proef met herkenbaar synthetische vertraging verkortte 16 frames van circa 1.391 naar 786 ms. Dat is geen gemeten 30-fps-nativeprogrammaproef. Veilige stap-/foutcodes maken een nieuwe runtimefout concreter te onderzoeken. Eerdere korte ontvangst en een 30-fps-codecmetadatawaarde vervangen de open duur- en throughputcontrole niet.

De gedeelde Ingress meldt zijn productiehostnaam. Op de host is read-only vastgesteld dat de reeds aanwezige stagingroute `/whip/*` naar exact dezelfde lokale Ingress op `127.0.0.1:8086` wijst. Alleen de private encoderconfig gebruikt die stagingalias met zijn eigen showgebonden streamkey; er is niets aan productie of de gedeelde dienst gewijzigd.

## Appfouten uit R1 en herhaalpoging R2

De echte belproef ontdekte dat `LiveKitMedia` een opgeslagen native `window.setInterval` met het mediaobject als ontvanger aanriep. Chromium weigert dat met `Illegal invocation`. Commit `898389d` bindt de timerfuncties via wrappers aan `globalThis`; een echte Chromium-regressie reproduceert de oude fout en controleert de oplossing. De [R1-belproef en hoorbare retour](../verification/vlampie-v5-vervolg/2026-12-15/calls/staging-call-a-recovery.json) blijven afzonderlijk vastgelegd. De werkelijk ontvangen programmaopname is ook [offline gedecodeerd](../verification/vlampie-v5-vervolg/2026-12-15/calls/received-a-recording-decoder.json): 1280×720, 83,543 s, maximale gedecodeerde RMS 0,11417. Dat bewijst de hoorbare retour, niet een geslaagd privé- of livegesprek.

Daarnaast bleef afgeronde belhistorie aan het oude outputdocument gekoppeld. Een nieuw geopend OBS-document kreeg hierdoor op de gewone read-only belstatusroute 403, waarna de OBS-client de gehele verbinding als ingetrokken behandelde. Commit `111bee1` laat uitsluitend bij volledig afgeronde, gesloten historie zonder bel-/trekkingsblokkade een lege belstatus teruggeven. Actieve gesprekken, schrijfhandelingen en werkelijk ingetrokken uitzendlinks behouden hun bestaande weigering. Gerichte handler- en OBS-clientregressies zijn groen. **Beide appfixes moeten op de nieuwe stagingrelease opnieuw via de echte gezins-/OBS-route worden getest.** PR13 is daarom geen wijziging van uitsluitend scripts.

Voor een nieuwe volledige spelproef is op expliciete toestemming **R2 als een aparte show** aangemaakt: `c71bcd73-bc2b-4e05-b98a-34fc8b844a40`, marker `3b70dfde-5f99-4001-a3eb-9bc5b91137d6`. De bestaande drie fictieve Auth-accounts en twee bestaande kindprofielen zijn hergebruikt; alleen een nieuwe show en vier nieuwe boekjescodes zijn toegevoegd. Er is geen Auth-account, gezinsdocument, rol, oude kaart, toestemming of eerdere uitslag gewijzigd. Nieuwe toestemming en technische readiness volgen opnieuw de gewone gezinsflow. R1 en zijn officiële Plingoresultaat blijven volledig in hun oorspronkelijke show staan; er is geen resultaat verwijderd of naar een archief verplaatst.

De [aanmaakcontrole](../verification/vlampie-v5/vervolg-2026-12-15/reused-fixture-created.json) bewaart dezelfde oude show- en resultaathashes vóór en na aanmaak. De aparte beschermde configuratie is ingericht zonder wijziging van providers, deploybroker of productie. **R2-runtime, nieuwe volledige animaties, duplicaatproeven, AV-decodering, privé/livegesprekken en volledige repetitie staan op dit rapportmoment open.** Eerst de nieuwe exacte stagingrelease verifiëren, daarna opnieuw de bestaande normale bediening gebruiken. Werkwijze: [tweede besloten fixture](VLAMPIE-V5-SECOND-FIXTURE.md).

Na deze aanmaak zijn ook de oorspronkelijke gegevens opnieuw live gecontroleerd: [verse readonly controle](../verification/vlampie-v5/vervolg-2026-12-15/original-games-after-r2.json), 17:37:45 UTC, productie 1/1 en staging 11/11 oorspronkelijke shows ongewijzigd. Staging telt precies drie nieuwe fixtures: legacy, R1 en R2. De checker leest alleen de vaste manifestpaden, toetst de centrale exacte game-/marker-/accountlijst en R2-bronhashes, en weigert onbekende extra shows. Beide databaseverbindingen gebruikten read-only repeatable-read en geverifieerde TLS 1.3; nul database- of hostbestandswijzigingen.

Voor de volgende ontvangstproef is ook een [nieuwe read-only NTP-klokcontrole](../verification/vlampie-v5/vervolg-2026-12-15/ntp-clock-preflight.json) uitgevoerd op dev-VPS en RunPod. Zes protocolmatig gecontroleerde replies van dezelfde publieke tijdbron geven, inclusief rootafstand en driftmarge, een relatieve bron-minus-dev-grens van circa −37 tot +34 ms. De systeemklokken zijn niet gewijzigd. Deze ongeauthenticeerde NTP-meting wordt vlak vóór R2 opnieuw uitgevoerd; zij vervangt **niet achteraf** de brede klokmarge van de R1-decoderproef.

## Toegang, opruimen en hervatten

De oude fixture `a85974aa-534f-4598-9509-1de85e7e272f` blijft gepauzeerd op 2D met haar oorspronkelijke bal 29. Iedere nieuwe actieve fixture krijgt eigen, intrekbare engine-, compositor-, output-, WHIP- en ontvangrechten. R2 hergebruikt geen R1-uitzendmachtiging. Alleen die beperkte rechten gaan versleuteld naar de GPU-machine. Eigenaar-/gezinscookies blijven op host of dev-VPS; providersleutels verlaten de beschermde host niet.

Bij de eerdere mislukte provisioning zijn drie eigen, nooit ingelogde Auth-testaccounts zonder show achtergebleven. De strikte read-only [opruimcontrole](VLAMPIE-V5-ORPHAN-AUTH-CLEANUP.md) vond nul bekende verwijzingen, maar kon 45 beheerde relaties niet volledig bewijzen. Daarom is niets verwijderd. Het stagingproject ontbreekt in alle negen beschikbare Supabase-koppelingen; er zijn geen rechten verruimd of onbekende tabellen overgeslagen.

Start-, stop-, herstel- en intrekstappen: [besloten uitzending](VLAMPIE-V5-BESLOTEN-UITZENDPROEF.md), [native runtime](../unreal/DuindorpV22/V5-VERVOLG.md), [uitslagdriver](VLAMPIE-V5-UITSLAGDRIVER.md), [externe decoder](VLAMPIE-V5-EXTERNE-DECODERPROEF.md), [belproef](VLAMPIE-V5-BELPROEF.md).
