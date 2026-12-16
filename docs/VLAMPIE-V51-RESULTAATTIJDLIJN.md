# V5.1: native beslisspel en dezelfde uitzendmix

Alleen de twee nieuwe, exact toegelaten V5.1-fixtures gebruiken dit pad. Bestaande V5-, R1–R4-, Milo- en productieshows behouden hun eerdere resultaatpad.

1. Bereid de officiële serveruitslag voor. De bestaande engine-machtiging laadt de geometrie verborgen en bevestigt het werkelijk geladen frameaantal, 30 fps en geometrie-/modulehash. Plingo heeft 2460 frames en duurt dus 82 seconden; de historische `durationSeconds:60` bepaalt deze uitvoering niet.
2. Neem de 3D-bron, controleer de onafhankelijke programmaontvangst en kies **Start native beslisspel**. De gewone `engine.resultNext` gebruikt nu `native-result-start`. Dit publiceert geen winnaar, maakt geen prijs aan en verwijdert `state.resultId` niet. Alle trekkingspaden blijven geblokkeerd.
3. Hervat bewust. De bestaande duurzame `programMediaClock` loopt tijdens uitsluitend deze gebonden resultaatpresentatie. Pauze, bellen, meldvenster, annuleren en andere spelholds blijven voorgaan. Native beeld en de bestaande show-audiobus volgen dezelfde positie; native extrapoleert maximaal 500 ms en bevriest daarna. Audio haalt geen gemiste effecten in, ook niet bij herladen.
4. Het bestaande uitzendvenster maakt de publieke countdown, spelgeluiden, spanning en onthulling. Er is geen tweede audio-outputclient, Unreal-audio of providerverzoek voor deze geluiden. Het regievenster speelt deze extra tijdlijn niet zelf af.
5. De engine meldt de werkelijk toegepaste laatste geometrieframe afzonderlijk met `presentation-complete`. Deze melding bevat resultaat-/voorbereidings-ID, capture-ID, frameaantal, laatste frame, geometrie-/modulehash en actuele native waarnemingstijd. Dit is nog geen bewijs van ontvangen uitzending.
6. Na de volledige serverklok én een verse onafhankelijke programmaontvangst bevestigt de regisseur het ontvangen eindbeeld en geluid. Pas de tweede gewone `engine.resultNext` voert `finish-result` uit en speelt de bestaande winnaaruitspraak/jingle af. De keuze is steeds de oorspronkelijke officiële serverwinnaar.

De UI kent een expliciete `operator-confirmation` met checkbox. De geautomatiseerde besloten proef gebruikt `receiver-measurement` met werkelijk gedecodeerde 1280×720-frames, tijdcode na de native eindwaarneming, actuele ontvangsttijd, capture-ID, framecounter, echte audio-RMS met `audioMeasuredAt` en video-/audiotrack-ID. Zonder deze meting mag de runner geen succes rapporteren. Beide routes vereisen bovendien het bestaande verse compositorbewijs voor 3D en de bestaande audio-eigenaar. Een verse eindframewaarneming mag de laatste echt hoorbare spel-PCM van maximaal zes seconden eerder meenemen, uitsluitend vanaf de start van dezelfde scène. Het revealgeluid hoeft dus niet kunstmatig tot na de native eind-ACK door te lopen. Een ontbrekende/oude PCM-meting of een kunstmatige vervangende testtoon voldoet niet. Een native ACK, wall-clocktimer, CI-test of stilstaand referentieplaatje volstaat niet.

Controle en exclusief producerbezit blijven vereist. De normale BingoStore-CAS koppelt starten en afronden aan de actuele outputrevisie, producerinstantie en generatie. Een andere generatie krijgt geen actieve engineprojectie van de oude tijdlijn. Bij een mislukte bron of ontbrekend eindbewijs blijft de officiële uitslag open; bewust terugvallen op de bestaande 2D-bekendmaking blijft beschikbaar.

Bij een bewuste regieovername midden in een native spel mag uitsluitend de nieuwe actuele producer diezelfde officiële uitslag via de normale 2D-terugval afronden. Daarvoor moet `fallback-result` de exact passende voorbereiding op `announcement` hebben gezet, 2D moet de gekozen programmabron zijn en de regie bevestigt zowel onthullen als de 2D-bekendmaking. Resultaat, voorbereiding en epoch blijven exact gekoppeld. Pending bal, gesprek, andere drawhold of open meldvenster verhinderen ook deze route. De oude producer blijft geweigerd; de nieuwe producer mag de oude native tijdlijn niet opnieuw starten of aan zijn generatie verbinden. De gewone resultaat- en outputrevisiecontroles blijven actief.

Gerichte lokale controles:

```sh
node --test tests/vlampie-v51-result-timeline.test.mjs tests/vlampie-v5-results.mjs scripts/check-live-call-output.mjs
```

Deze tests gebruiken lokale fixtures en gecontroleerde audionodes. De daadwerkelijke GPU-, ontvangende videobrowser-, hoorbare mix-, OBS-, Chromecast- en AirPlay-proeven moeten afzonderlijk bij de release worden vastgelegd. Deze documentatie claimt daarvan geen uitgevoerd resultaat.
