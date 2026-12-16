# Vlampie V5.1 · presentator en belspraak

De V5.1-uitbreiding gebruikt de bestaande centrale OpenAI-koppeling, GPT-Live-1, LiveKit-belkamers, OBS-audio-eigenaar, showaudiocache en spelblokkade. Een nieuw model, tweede audiomix of aparte gesprekserver wordt niet aangemaakt. Genereren begint uitsluitend met **Audio voorbereiden**. Openen, verversen, status lezen, show starten en hervatten genereren geen vaste audio.

## Toegang en behoud van oudere proeven

`server/vlampie-v51-policy.js` laat exact de twee nieuw ingerichte, verborgen V5.1-fixtures toe. Vereist zijn het bestaande geldige, kortlopende private-broadcastrecht, dezelfde eigenaar en marker, `broadcastReadyVersion:51` en de exacte capabilitylijst `['presenter','gpt-live','rehearsal']`. De oude technische show en R1–R4 kunnen deze mogelijkheden niet krijgen via een browserkeuze, gekopieerd draaiboek of oud recht. Productie blijft uitgesloten.

De nieuwe oproep gebruikt profiel `vlampie-v51-presenter-v1`. De bestaande V5-oproep blijft `vlampie-v5-prepared-v1`; haar AI-verbod, eigen gezinnen, retourcontrole en gesloten providergrenzen blijven intact.

## Tien teksten, exacte binding en import

De tien bestaande `LIVE_CALL_LINES` blijven ongewijzigd. Hun sleutels zijn:

| Sleutel | Moment |
| --- | --- |
| `winnerGreeting` | Bevestigde winnaar feliciteren |
| `winnerQuestion` | Winnaar aan het woord |
| `winnerThank` | Winnaar bedanken |
| `greeting` | Toverassistent begroeten |
| `choice` | Sterren of bubbels uitleggen |
| `stars` | Sterren bevestigen |
| `bubbles` | Bubbels bevestigen |
| `countdown` | Samen aftellen |
| `thank` | Bedanken en terugkijken |
| `fallback` | Geen antwoord: voorbereide brug |

Vlampie en Milo kunnen ieder de tien teksten gebruiken. Twee afzonderlijke vaste reacties (`reactionStars`, `reactionBubbles`) geven de tweede presentator een passend antwoord na het gekozen effect. Deze reacties vervangen geen van de tien vaste teksten. De regie ziet daarom 24 beoordelingskaarten, twaalf per presentator.

Iedere kaart toont beschikbaarheid, goedkeuring, tekst, spreker, stemrevisie, duur en bron. De server bindt de goedkeuring aan callKey, scriptversie, teksthash, huidige personage-/stemcachekey, spreektempo, echte SHA-256 van het bestand, exacte duur en bestandsgrootte. Wijzigen maakt de oude goedkeuring ongeldig. Een actieve oproep blokkeert aanpassen van deze opnames. Vóór iedere vaste live-uitspraak controleert de bestaande bel-API de binding opnieuw. OBS krijgt dezelfde beperkte velden en bestaande cache, geen sleutel of privénotitie.

**Audio voorbereiden** gebruikt `engine.prepareShowAudio()` en de bestaande `/api/openai/show-audio`-/`speech`-route. De bestaande providerfunctie accepteert uitsluitend een volledig bij het Nederlandse script passende transcriptie, PCM-audio, de bevestigde afsluitende stilte en providerafsluiting. Nieuwe WAV-cacheobjecten krijgen hun echte bestandshash. De nieuwe servercontrole meet tevens RMS, piekniveau en clipping op het echte bestand.

Eigen goedgekeurde opnames kunnen via **Media** als PCM16-WAV op 16–48 kHz worden geüpload. Koppel de juiste opname aan de juiste tekst, beluister haar helemaal en keur tekst, spreker, uitspraak, volume en timing goed. Een import komt pas na de exacte goedkeuring in dezelfde gewone stemcache terecht, onder een aan deze nieuwe show en bestandshash gebonden variantkey. Een import overschrijft geen bestaande opname van een andere show. De import is geen bewijs dat een provider de tekst werkelijk heeft uitgesproken; de operator moet de inhoud beoordelen. De automatische technische proef keurt imports daarom niet goed.

## Normale bediening

1. Open de nieuwe V5.1-show als bevoegde regie en houd de show gepauzeerd.
2. Open **Presentator → Vaste belspraak · V5.1**. Druk bewust op **Audio voorbereiden**. De gewone voorbereiding maakt/hergebruikt de volledige vaste showaudio.
3. Kies Vlampie of Milo. Beluister de juiste kaarten volledig; de goedkeuringsknop komt pas na het echte `ended`-event beschikbaar. Controleer daarnaast zelf verstaanbaarheid en passende stem. **Onderbreek** stopt privéafspelen en een lopende expliciete voorbereiding; opgeslagen fragmenten blijven behouden.
4. Keur de exacte versie per kaart goed. Voor een oproep moeten alle tien teksten van de geselecteerde presentator en, indien gekozen, de twee reacties van de tweede presentator goedgekeurd zijn.
5. Kies in de bestaande belkaart het juiste fictieve kind, gecontroleerde roepnaam en uitspraakhulp. Kies **Voorbereide belspraak** of expliciet **GPT-Live** en eventueel de tweede presentator. Een V5.1-belletje duurt 30–45 seconden.
6. Bereid voor, bel, spreek privé, controleer geluid en zet klaar. Het gezin geeft apart live-akkoord. **Live met de presentator** blijft een bewuste regiehandeling.
7. In GPT-Live wordt uitsluitend de geselecteerde live stem naar de bestaande AI-invoer gestuurd. Privé-, regie- en fluistermicrofoons blijven buiten deze verbinding. Een gesproken keuze is eerst een voorstel aan de regie; onduidelijke, ontkende of dubbele keuzes kiezen niets. Tikken of bevestigen door de regie legt één keuze duurzaam vast.
8. Voor het effect sluit de bestaande output de AI-sessie bevestigd af en neemt voorbereide spraak over: keuze, aftellen, exact het gekozen geluid/beeld en reactie van de tweede presentator. Een dubbele effectclaim levert geen tweede effect. **Neem over met voorbereide spraak** biedt dezelfde gecontroleerde overname handmatig. Een onzekere providerafsluiting houdt de trekking vast.
9. Bedank en sluit af. Controleer echte nieuwe programmaframes en hoorbaar geluid bij het gezin. Daarna bevestigt de regie de retour en hervat bewust. Geen timer, foutmelding of herladen heft deze blokkade op.

De voorbereide draaiboekteksten gebruiken dezelfde showaudiovoorbereiding, spreker en bestaande cue-/cameraconfiguratie. De V5-mediaroute voor expliciet goedgekeurde scène-opnames blijft daarnaast werken. Spelbeslissingen blijven op de officiële bingo-API. GPT-Live heeft geen speltools en mag geen nummers, prijs of uitslag bepalen.

## Lipsynchronisatie en magische presentatie

De bestaande 2D-mondanimatie leest de daadwerkelijke presentatoranalyser. Voor V5.1 brengt de outputheartbeat deze meter via dezelfde audio-eigenaar naar de native projectie. Alleen een bij de huidige spelhold passende live call, actuele producer/generatie en verse audio-output mogen tijdens `hold:'call'` de presentatormond laten bewegen. Stilte, andere hold, verlopen output en verlies sluiten de mond; de trekkingblokkade blijft bestaan.

De server maakt uitsluitend na de bestaande eenmalige effectclaim en werkelijk gestarte programmachime een beperkte `callMagic`-projectie. Die bevat keuze, effectidentiteit, speelduur en verstreken tijd, geen naam of privécontext. Herstel is geen uitnodiging om een oud effect opnieuw te starten. Native uitvoering, volledige lipsynchronisatietiming en aanwezige acteurs/effecten moeten op de gebruikte Unreal-build apart worden gemeten. Een aanwezige tweede stem bewijst nog geen tweede native acteur.

## Herhaalbare technische browserproef

`scripts/vlampie-v51/presenter-browser.mjs` bevat de uitsluitend door de testdriver geïnjecteerde helper `installV51PresenterBrowser`. Deze controleert opnieuw de twee nieuwe fixtures, eigenaar, marker, producer-generatie en actieve regie. Installeren en `read()` genereren niets. `prepare()` is een expliciete normale voorbereiding op een veilige gepauzeerde show.

`reviewProviderClips({characterId:'vlampie',includeReactions:false,approve:true})` speelt tien daadwerkelijk beschikbare, door het providerscript gecontroleerde WAV-opnames privé af. De proef vereist identieke tekst-/stem-/bestandshash en duur vóór afspelen, echte volledige media-afsluiting, positieve PCM, voldoende volume, clipping ≤0,001 en passende afspeelduur. Ze registreert de werkelijke audio als WebM. Met `approve:true` gaat de exacte technische beoordeling via de gewone regie-API; imports worden geweigerd. `humanIntelligibilityReview:false` blijft expliciet: automatische transcript-/PCM-controle is geen menselijke beoordeling van verstaanbaarheid, karakter of naamuitspraak. `recordingBytes()` moet uitsluitend naar de besloten bewijsmap worden geschreven, nooit naar Git of tooluitvoer.

De echte GPT-Live-belproef en hoorbare naamuitspraak zijn afzonderlijke controles. Lokale providerstubs, synthetische WAV's en een testtoon tellen daar niet voor mee.

## Uitgevoerde lokale controles

- `node --test tests/vlampie-v51-presenter.test.mjs`: negen gerichte controles, waaronder werkelijke serverhandlers en SQL-CAS met expliciet fictieve providerstubs. Exacte V5.1-grenzen, tien plus twee tekstbindingen, gewijzigde stem/bestanden, geïmporteerde WAV, expliciete voorbereiding, onduidelijke gesproken keuze, dubbele AI-start, gescheiden LiveKit-identiteiten, familieakkoord, gecontroleerde fallback, één effect en behouden hold.
- `BROWSER_BASE_URL=http://127.0.0.1:4175 node_modules/.bin/playwright test tests/browser/vlampie-v51-presenter.spec.mjs --reporter=line --workers=2`: zes geslaagde echte Chromium-componentproeven op 320, 390 en 1920 pixels, met operator en alleen-lezen gebruiker. Werkelijk afgespeelde synthetische WAV, volledige `ended` vóór goedkeuring, geen automatische API-aanvraag, geblokkeerde mutaties bij alleen-lezen, geen overflow of externe verzoeken. Bewijs onder `verification/vlampie-v51/presenter-browser/`.
- De gerichte bestaande V5-bel-, presentator-, gezins-, voorbereidings-, outputpreload- en OBS-regressies zijn eveneens uitgevoerd. De volledige app-CI en echte staging-provider-/audio-/native-resultaten horen bij het gezamenlijke V5.1-meetrapport.

## Officiële API-bronnen

De bestaande implementatie is gecontroleerd tegen de [officiële serverbesturing voor GPT-Live](https://developers.openai.com/api/docs/guides/voice-server-controls) en de [Realtime-gespreksdocumentatie](https://developers.openai.com/api/docs/guides/realtime-conversations). De huidige app gebruikt al GPT-Live-1 en `/v1/live/sessions`; er is geen ongeteste modelmigratie toegevoegd. Centrale sleutels en providerrechten blijven op de server. Deze broncontrole bewijst geen actuele accounttoegang; die wordt apart op staging gecontroleerd.

## Integratiecontrole en herstelpunten

De V5.1-uitzendprojectie bewaart uitsluitend de openbare live-marker (oproep-ID, show-ID en fase) wanneer die bij de bestaande serverblokkade hoort. Naam, regienotitie, gastcontext en audiotracks gaan hiermee niet naar Unreal. De native mond- en magiecues gebruiken daarna dezelfde bestaande outputmeter; privé, oude oproepen en andere shows blijven neutraal.

Elk volgend GPT-Live-gesprek wacht opnieuw op zijn eigen werkelijke presentatorgeluid en aansluitende stilte vóór de magiekeuze vrijkomt. De gereedmelding van een vorige gast kan een nieuwe gast niet activeren.

V5.1 weigert een nieuwe voorbereiding, live-overgang of GPT-Live-start wanneer de beschermde stagingmachtiging nog hoogstens 135 seconden geldig is: maximaal 45 seconden gesprek en 90 seconden marge voor de bestaande bevestigde afsluiting. Begin in die laatste marge geen nieuwe oproep. Rond de bestaande retourcontrole veilig af; gebruik voor een latere repetitie een nieuwe besloten proef met een verse, begrensde machtiging. Rek de vaste eindtijd van een lopende V5.1-proef niet op. Een verlopen fixture wordt niet opnieuw toegankelijk en een spelblokkade wordt niet vrijgegeven.

De spellencatalogus benoemt een beschikbare `rehearsalMinigames`-capability als ‘Native repetitie-uitvoering gemeld · uitzendbewijs apart controleren’. Deze status wordt niet omgezet in goedgekeurde native ondersteuning.
