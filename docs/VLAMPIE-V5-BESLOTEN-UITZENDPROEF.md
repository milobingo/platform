# V5: besloten bewegend programmabeeld

Deze route is uitsluitend bedoeld voor de afzonderlijke stagingfixture met `VLAMPIE_V5_BROADCAST_REHEARSAL`. De oorspronkelijke 2D-repetitie en productie krijgen hiermee geen uitzendmachtiging. De configuratie bindt eigenaar, show, fixturemarker en vervaldatum; intrekken en een volgende producer-generatie maken de beperkte studiogrants ongeldig.

## Operator

Open het besloten showdossier → V5 → Studio voor Grand-bewegingen. Voorbereiden verandert alleen Preview; centrale TAKE neemt de voorbereide beweging. Pauze, hervat en stop richten zich op de bevestigde bewegings-ID. Een showblokkade of verbroken studiokoppeling pauzeert de beweging; herstellen hervat haar niet vanzelf.

Onder Techniek staat **Besloten uitzendproef · rechtstreeks & tv**. Deze gebruikt dezelfde voorbereiding, WHIP-ingang en tv-feed als het bestaande platform. Zet eerst de bestaande 2D-bron klaar, activeer het bestaande uitzendvenster en controleer de programmamix. Een 3D-bronwissel blijft wachten op native toepassing én werkelijk ontvangen programmabeeld. Gebruik **Terug naar 2D-regie** om bewust terug te schakelen; spelstand en blokkades blijven behouden.

## Technische softwareproef

De native runtime schrijft uitsluitend met expliciete opt-in een begrensde GPU-framefeed: drie raw-slots, één asynchrone schrijver, 1280×720 met een doeltempo van 30 fps. Geen netwerk of audio op de renderthread. Elk frame draagt de werkelijk toegepaste show-/engine-/generatie-/epochbinding, modulehash, capture-ID en UTC-tijd. Een oude of verkeerde binding is geen bruikbare bron.

Bouw de tijdelijke browsermodules vanaf de repositoryroot:

```sh
node scripts/vlampie-v5/build-private-programme.mjs /private/v5-programme
```

Gebruik de bestaande Node24-runtime en de vastgezette Playwright-versie uit package.json. Installeer op een studiomachine zo nodig Playwright alleen in een eigen tijdelijke map, met een eigen `PLAYWRIGHT_BROWSERS_PATH`. Verander geen globale GPU-drivers of andere applicaties.

Kopieer `scripts/vlampie-v5/private-programme.example.json` naar een 0600-bestand in een 0700-map. Vervang uitsluitend met de beperkte grants uit de eigen root-only fixtureprocedure: outputlink, compositorgrant, korte receive-only kijkertoken en showgebonden WHIP-sleutel. Geen eigenaarssessie, providerkey of serviceaccount gaat naar de GPU-machine. Vul de werkelijk gebouwde modulehash en de afzonderlijke native-/compositor-engine-ID's in.

```sh
node /private/v5-programme/run.mjs /private/publisher.json
```

De softwarecompositor leest de bestaande geautoriseerde `/uitzending`-canvas en één bestaande LiveCallAudio-programmamix. Achter-de-schermenaudio kan niet aan die exportbus worden toegevoegd. Een externe LiveKit-ontvanger decodeert het gepubliceerde beeld. De compositor bevestigt de nieuwe bron pas als die ontvanger de bronmarkering en een actuele tijdcode daadwerkelijk ziet. Bij onzekere TAKE wordt de opdracht niet opnieuw uitgevoerd. Controleer het private journal en kies een nieuwe bewuste handeling.

Stop met SIGTERM, stop daarna de tv-feed en de eigen uitzending via de bestaande regie, en trek alleen de eigen grants in. Een achtergebleven `publisher.lock` wordt nooit automatisch gestolen: controleer eerst dat de eigen geregistreerde PID niet meer draait. Bewaar een onzeker commandologboek voor diagnose. Verwijder eigen tijdelijke credentials en media na het bewaren van geschoond bewijs.

## Bewijsgrenzen

`private-whip-rehearsal` betekent daadwerkelijk gedecodeerde technische ontvangst, geen fysieke OBS-bevestiging. De softwareproef maakt een maximaal vijf minuten durende WebM-opname uit de ontvangen tracks, meet echte frames, RTC-statistieken, gedecodeerde tijdcode en PCM-audio. Het ingestelde profiel is 720p30, H.264 circa 1186 kbit/s plus Opus 64 kbit/s; de bestaande HLS-route vraagt segmenten van één seconde; het werkelijk gemeten tempo en eventuele haperingen horen in het proefrapport.

Positieve audio-energie tijdens een gepland testgeluid is apart nodig voor een geslaagde audioproef. Een aanwezige maar stille audiotrack is daarvoor onvoldoende. Chromecast, AirPlay, een werkelijke OBS-uitzendcomputer en de twee volledige operatorrepetities vereisen hun eigen bewijs; softwareontvangst vervangt die controles niet.
