# Vlampie’s Oudejaarsbingo op één A4

Open in Show Studio een Vlampie-show met precies vier rondes en ga naar **Bingoboekjes**. Kies Vouwboekje of Nietboekje en Kleur of Zwart-wit (inktarm). Voorzijde en Achterzijde tonen hetzelfde fictieve boekje als **Proefdruk downloaden**. Deze voorbeelden hebben standaarddoelen en lot 0000. De QR bevat alleen de tekst “PROEFDRUK / ONGELDIG”. De vier voorbeelden gebruiken de normale renderer en staan met beide schermweergaven onder [public/assets/vlampie-print](../public/assets/vlampie-print).

**Nieuwe boekjes genereren** maakt één lot per boekje, met de echte rondekaarten en doelen. De bevestiging vermeldt het aantal vellen en PDF-pagina’s. Eén batch bevat maximaal 150 boekjes. Voor 500 boekjes maak je achtereenvolgens 150, 150, 150 en 50 boekjes. Afdrukken kan vanuit een batch, een los boekje of een vrijgegeven bestelling, ook via de ophaalplanning en de familie-app. **Andere uitvoering** en **Opnieuw downloaden** laten de loten en de opgeslagen batchkeuze intact.

## Afdrukken

A4 staand · 100% / ware grootte · dubbelzijdig · omslaan langs de lange zijde · één PDF-pagina per zijde. Schakel de boekjesfunctie van de printer uit. Probeer eerst één vel, eventueel op 120 g/m².

| Uitvoering | Voorzijde | Achterzijde | Afwerking |
| --- | --- | --- | --- |
| Vouwboekje | 8 1 / 6 3 | 2 7 / 4 5 | Snijd op 148,5 mm horizontaal. Vouw de helften en leg pagina 3–6 binnen het deel met de omslag. Niet eventueel in de rug. |
| Nietboekje | 1 3 / 5 7 | 4 2 / 8 6 | Halveer horizontaal en verticaal. Leg de delen met 1, 3, 5 en 7 naar boven op volgorde en niet linksboven. |

## Onderhoud en controle

- Nieuwe geschikte batches krijgen standaard `printLayout=fold` en `printMode=color`. Een herdruk met `layout=fold|staple` en `mode=color|mono` kiest tijdelijk een andere uitvoering. Zonder parameters geldt de opgeslagen afdruk. Oude links met `format=a5` of `format=a4` blijven respectievelijk A5 of twee A5’s op liggend A4. Een formaat en een bindwijze tegelijk zijn ongeldig.
- De vaste delen, fonts en illustraties worden binnen één PDF hergebruikt. Alleen de echte afdruk bevat een speelbare QR. Elke download doorloopt eerst de toegangs- en uitgiftecontrole en daarna de besloten cache. De sleutel bevat onder meer het sjabloon, de bindwijze, kleur, show, planning en een vingerafdruk van actuele spelregels en afdrukgegevens.
- Voer bij een gewijzigde opmaak `node scripts/example-vlampie-print.mjs` uit. Dit vervangt alle vier de proefdrukken en acht WebP-bestanden met één nieuwe fictieve kaartenset. De build neemt de illustraties en fonts uit [bron](../public/assets/vlampie-print/bron/README.txt) mee. Een draaiende installatie gebruikt geen externe bron voor de opmaak.
- `node --test tests/bingo-v3-*.test.mjs` controleert de PDF's, de scan vanuit gerenderde pixels, koppeling en claim met een lokale database, de toegangsrechten, herdrukken en oude links. `node scripts/check-vlampie-print-run.mjs` meet de vier oplages in geheugen. Na `pnpm build` draait `pnpm test:browser tests/browser/orders-flow.spec.mjs -g 'Vlampie V3'` de desktop-, mobiel- en bestellingstests.
- Lange ronde- en showtitels lopen over meerdere regels. Zeer lange patroonnamen kunnen bij veel doelen worden afgekort. Controleer bij de eerste fysieke proef ook de stand van de achterzijde en de marges van de gebruikte printer.
