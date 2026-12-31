# Windows-belbrug op staging

De bestaande geautoriseerde weboutput blijft de enige eigenaar van LiveKit en de AI-verbinding. Deze optionele brug stuurt alleen de reeds vrijgegeven beller en Vlampie-spraak naar de lokale Windows-ontvanger. Hij opent geen extra microfoon of cloudgesprek. PR1 blijft een leesverbinding.

De bediening verschijnt uitsluitend op https://milo-staging.dgwebservices.nl, na Ctrl+Alt+V in het bestaande uitzendvenster. Voer daar de tijdelijke code uit de lokale Studio31-ontvanger in. Toegang tot het lokale netwerk moet de browser zelf bevestigen. De ontvangst luistert alleen op 127.0.0.1:31731; de Windows-ontvanger en zijn code/cancel/watchdog-controles worden afzonderlijk geleverd.

Voor gewone shows blijft callProfile afwezig. Elke outputpoll controleert serverzijdig de huidige show, eigenaar, producent, uitvoerlease, hold, boekjesbinding, speler en actuele gezinstoestemming. Voornaamtoestemming staat daar los van. De brug wordt stil bij intrekken, een verkeerde bron, een verlopen poll of een verbroken verbinding. Heartbeats verlengen de gezinstoestemming niet.

Koppel eerst terwijl het gesprek privé staat. Alleen na het bestaande expliciete live-moment en bevestigde media kan vrijgegeven geluid de brug in. De lokale decoder kan voordien een stille stream opwarmen. STOP blijft tijdens verbinden beschikbaar; de poging wordt geannuleerd en een laat teruggekomen ontvangstbewijs wordt ingetrokken. De serverhold wordt hierdoor niet vrijgegeven.

Gebruik één hoorbare Program-route. De brug tapt de bestaande webmix af; die blijft bestaan. Controleer daarom daadwerkelijk in een OBS-opname dat weboutput en lokale Windows-ontvangst niet tegelijk hoorbaar zijn. Kies de geluidsbron bewust bij native ontvangst en bij 2D-terugval. Een lokale animatie of hoorbaar hoofdtelefoongeluid is geen complete online Program-proef.

De suite check-windows-presenter-mouth test bronisolatie, actuele toestemming, intrekken, spraak versus chime en annuleren tijdens een vertraagd offer. check-windows-call-permission oefent de echte handler met expliciete in-memory identiteiten en providerfixtures: rollen, verkeerde eigenaar, actuele boekjes- en oudertoestemming, naamintrekking, verlopen/onjuiste uitvoerleases en productieafwijzing. Beide suites draaien in de normale testtaak.

Deze wijziging is geen productieactivering. De bestaande releasebescherming blijft gelden. Een echte browser-/Windows-proef met cancel/watchdog, één hoorbare mix, online oproep en actuele terugkeer blijft afzonderlijk nodig. De gemelde incidentele uitval na overschakeling is nog een open praktijkfout.
