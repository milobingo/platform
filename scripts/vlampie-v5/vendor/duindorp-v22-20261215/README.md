# V22-bronselectie voor private V5-geometrie

De veertien bestanden in `SHA256-original.txt` komen bytegelijk uit de door de
opdrachtgever aangeleverde `Vlampie-V5-Codex-Diagnose-en-Vervolg.zip`. De daarin
vastgelegde oorspronkelijke projectbron is `Vlampie-V22-Studioproject.zip`,
SHA-256 `16ac8b2544570f1590b194e2ab6cb33f39a3cdd09b763cf70d092dbff27909ea`.
Het volledige Unreal-project en de zelfstandige audiobank staan hier niet.

`show/export.cjs` blijft ongewijzigd. `show/export-v5.cjs` is een afzonderlijke,
versiegebonden variant: de kop bevat `cue.total*F`, de lus gebruikt
`fr<cue.total*F`. Daarmee bevat het bestand exact dertig beelden per seconde in
het interval vanaf nul tot vlak vóór het einde. De validator is niet versoepeld.

De V5-worker voert uitsluitend deze JavaScript-exporter en zijn lokale
JS/JSON-afhankelijkheden uit. `regie.py`, `regie22.py`, `control22.py` en
`media22.py` zijn bronreferenties en worden niet gestart of geïmporteerd.
Voorbereiden genereert geen audio en kiest geen winnaar.

De originele derdepartijlicenties blijven bij hun bestanden:

- `show/THREE-LICENSE.txt`: THREE.js, MIT.
- `show/fonts/montserrat-OFL.txt`: Montserrat-lettercontouren, SIL OFL 1.1.

`source-v22.json` bindt alle originele hashes en de afzonderlijke V5-export.
Een gecontroleerde bronselectie levert geen native beschikbaarheidsgoedkeuring.
Daarvoor is per spel een echte geïntegreerde proef en een expliciet vastgelegde,
aan de geteste native build gebonden goedkeuring nodig.
