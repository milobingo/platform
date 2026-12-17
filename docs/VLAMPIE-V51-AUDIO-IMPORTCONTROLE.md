# V5.1: controle van ingekorte vaste belaudio

Deze controle geldt uitsluitend voor de afzonderlijke besloten R2-show. De oorspronkelijke providerbestanden en hun tekst-, stem-, versie- en bestandshashes blijven behouden. De gewone 45-secondenlimiet voor livegesprekken en de volledige duur van sterren en bubbels blijven gelden.

De geïmporteerde versie verwijdert alleen absolute digitale nullen aan de buitenzijden van PCM16-WAV-bestanden. Iedere niet-nulle oorspronkelijke sample en alle interne pauzes blijven byte voor byte behouden. Aan beide zijden blijft ten minste 300 ms marge; waar nodig bestaat extra marge uit digitale nullen. Er vindt geen hersampling, versnelling, volumewijziging of hergeneratie plaats.

`scripts/vlampie-v51/rehearsal-call-import-review.mjs` downloadt de oorspronkelijke providergecontroleerde opname én de daadwerkelijk gebonden import. Hij controleert het huidige canonieke script, de stemversie, snelheid, cachebinding, URL, bestandsgrootte en SHA-256. Daarna berekent hij de nulverwijdering opnieuw en vergelijkt alle resulterende bytes en het volledige trimbewijs. De duur komt uit dezelfde `waveDurationMs()`-functie als de server. Een willekeurige import krijgt geen toegang tot deze technische reviewroute.

De gewone browserbediening speelt vervolgens alle twaalf fragmenten per presentator volledig privé af. De controle meet daadwerkelijke media-eindegebeurtenissen, PCM-energie, volume, clipping en timing en bewaart de privéopnamen. Alleen daarna volgt per fragment de bestaande goedkeuringsaanvraag. Ten slotte leest één gewone voorbereiding alle cachebestanden opnieuw; `newTotal` moet nul zijn. Het bewijs noemt de bestanden `approved-import` met exacte providerafkomst. Het beweert geen menselijke beoordeling van verstaanbaarheid, emotie of uitspraak.

De zes lokale controles in `tests/vlampie-v51-call-import-review.test.mjs` gebruiken uitsluitend synthetische PCM. Zij bewijzen de byte- en bindingscontroles, weigering van gewijzigde spraak en de volgorde: eerst 24 volledige technische reviews, daarna één cacheherlezing. Werkelijke stagingplaybacks worden apart met hun tijdstempels, hashes en opnamen gerapporteerd.
