# Vlampie · volledige spreekteksten en showpersonage

De volledige teksten voor de Oudejaarsbingo van 31 december 2026 om 11:00 Europe/Amsterdam worden als voorbereiding van de bestaande show opgeslagen. Het plan wordt niet opnieuw opgebouwd. Korte varianten en extra gespreksregels zijn niet aangeleverd en worden niet toegevoegd.

## Gedrag en gegevensgrenzen

- `plan.presenterProfile` bevat uitsluitend redactionele `persona`, `knowledge`, `conversationStyle` en `examples`. Het profiel geldt alleen voor een Vlampie-show met Vlampie als hoofdpresentator. De bestaande eigenaarinstellingen, technische stemkeuze en veiligheidsregels blijven behouden.
- De moderne en oude gespreksroute gebruiken de showcontext. De oude route bewaart daarvoor het volledige gevalideerde personageprofiel privé bij de voorbereiding. Publieke belgegevens en de gezinsapp ontvangen dit profiel niet.
- Vaste scripts blijven woordelijk aan de bestaande stem en cacheversie gekoppeld. Het gespreksprofiel verandert de 75 nummerteksten of hun cachesleutels niet. De stille personagekaart staat voor de regie bij de spreekkaarten.
- Alleen een ochtendshow met het bestaande `v31-outro` gebruikt bij de losse generieke finale “bingo-ochtend”. Manifest, audiobibliotheek en afspeelroute gebruiken dezelfde context. Andere Vlampie-shows en Milo blijven ongewijzigd.
- Gepubliceerde spelregels worden op inhoud vergeleken. JSON-objectveldvolgorde kan na opslag verschillen; rondevolgorde, doelvolgorde, patronen en regelwaarden blijven bindend. Een geldige tekstwijziging publiceert de regels niet opnieuw.

## Voorbereiden, controleren en herstellen

Controleer de eenduidige show-ID, merk, datum/tijd, status `draft`, actuele voorbereiding en eventuele handmatige wijzigingen. Bewaar een privéherstelkopie vóór opslaan. Gebruik alleen `PUT /api/bingo/games/:id` met actuele `expectedPreparationRevision` en een unieke `requestId`. Een identieke retry gebruikt hetzelfde ID; een gewijzigde aanvraag krijgt een nieuw ID. Lees de opgeslagen show onafhankelijk terug en controleer plan, kaarten, QR-index, spelregels en YouTube-instelling. Bij een conflict eerst opnieuw vergelijken.

Herstel uitsluitend de gewijzigde velden uit de herstelkopie in de nieuwste voorbereiding. Schrijf niet blind een oude show of een volledig oud document terug. Gebruik de normale PUT met de nieuwe revisie en een nieuw herstelverzoek-ID. Herstel een apprelease via de bestaande goedgekeurde rollbackprocedure; publiceer geen regels om een technische tekstfout te omzeilen.

## Korte bedieningskaart

1. **Voor 11:00:** controleer de juiste show en de status **Opgeslagen**. Lees de volledige tekst bij **Draaiboek bewerken**. Laat blok 01 stil; de eerste woorden staan in blok 02. Publiceer of start de officiële show pas op het afgesproken moment.
2. **Tekst en reserves:** open **Voorbereide spreekkaarten** en kies **Voorbereide tekst**. Lees de volledige spreektekst. De regienotitie en **Personage voor deze show** blijven stil. Pauzeer en controleer de werkelijke voorwaarde vóór **Afspelen**. Er is geen knop voor een niet aangeleverde korte variant.
3. **Audio:** de huidige gewone Vlampie-route gebruikt de opgeslagen personagestem en kan bij een cue ontbrekende spraak genereren. Start daarom geen luistercue zonder toestemming voor API-gebruik. Onder **Showelementen → Geluid → Het stemarchief** controleert **Controleer archief** alleen getallen en vaste zinnen; dit genereert niets. **Ontbrekende fragmenten voorbereiden** gebruikt betaalde generatie en dekt niet alle draaiboekteksten. De knoppen **Audio voorbereiden** en **Gewijzigde audio voorbereiden** uit de Milo-route zijn in deze gewone Vlampie-route niet zichtbaar. Controleer bestaande Windows-opnames apart op tekst, stem en versie; volledige showaudio vereist afzonderlijke voorbereiding en beluistering.
4. **Bellen en terugkeer:** volg de belkaart en de actuele toestemming. Gebruik **Belmoment annuleren** om veilig af te breken. Controleer de werkelijk gehoorde terugkeercue, kies **Terugkeer naar de uitzending bevestigen** en pas daarna **Nummertrekking hervatten**. Een gesproken tekst start geen trekking.
5. **Uitloop:** kies een bewust over te slaan cue in de bestaande regieflow; verzin geen korte tekst. Gebruik R05/R06/R07/R17 pas na controle van beller, lijnsluiting en terugkeer. De algemene reservevoorwaarde controleert deze stappen niet allemaal. Gelijkspelreserves vereisen ook het passende bevestigde beslisspel.

Geautomatiseerde tests en een stille browsercontrole bewijzen geen hoorbare uitzending. Beluisteren in Windows, een echte tablet en telefoons, terugkeer, volledige opname en studio-tot-telefoonvertraging blijven afzonderlijke eindcontroles.
