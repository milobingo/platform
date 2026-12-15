# Administratie- en belpaneelproef

Vijf gerichte Playwright-proeven geslaagd in 10,2 seconden op de werkbron na checkpoint `231d849`. De proef bundelt de bestaande OrderAdministration, PeopleAdministration en App/V5 LiveCallDesk-componenten. Bestel- en prijsverzoeken lopen door de werkelijke Bingo-/orderserverhandlers met een geïsoleerde SQLite-database en expliciet fictieve gezinnen. Extern netwerkverkeer is geblokkeerd.

- Milo én Vlampie: een betaalde, afgehandelde bestelling zonder eerdere financiële reconciliatie opent de bestaande restitutieroute pas na bevestiging. Annuleren schrijft niets. Dubbelklikken geeft één refund-start en één historievermelding; dezelfde kaarten worden ingetrokken. Er vindt geen bank- of provideractie plaats.
- Tijdens een lopende show is de knop uitgeschakeld. Een geforceerd direct verzoek krijgt 409 en laat het opgeslagen document ongewijzigd.
- De canonieke bekendgemaakte hoofdprijs en twee afzonderlijke troostprijzen hebben ieder hun eigen uitgiftecontrole. Wijzigen en herladen behoudt uitsluitend de gekozen afhandeling. Een ongepubliceerde uitslag geeft geen uitgifteknop.
- De V5 Publiek-tab rendert de echte gedeelde LiveCallDesk. De besloten fixture toont haar gesloten externe status en houdt alle echte providerhandelingen vergrendeld.

```sh
BROWSER_BASE_URL=http://127.0.0.1:4175 node_modules/.bin/playwright test tests/browser/vlampie-v5-admin-actions.spec.mjs tests/browser/vlampie-v5.spec.mjs --grep 'fulfilled order|running show keeps|canonical main|actual shared call' --workers=1 --output=.local/vlampie-v5-admin-browser --reporter=line
```

Screenshots en JSON staan naast dit bestand. Het gedeelde belpaneel staat één niveau hoger als `shared-call-desk-closed.*`. Dit bewijs betreft echte browserbediening en lokale serverhandlers, geen echte bank, gezinslogin, telefoongesprek, GPU, OBS of tv-hardware. De bestaande delivery-route wordt hergebruikt; een afzonderlijke scan-/uitgiftecodecontrole volgt via het canonieke servercontract.
