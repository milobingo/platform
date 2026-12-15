# PR9: aanvullende regieroutes

Alle vijftien V5-browserproeven slagen op de definitieve bevroren werkbron in 1,3 minuut, na de strikte fixture-/profielcontrole van bank, remote en presenter. `playwright-pr9-final.log` bevat deze exacte run. De aanvullende proeven toetsen gedelegeerde mobiele bediening en rolvensters, versiegebonden presenterreview met werkelijk gedecodeerde WAV, canonieke hoofd-/troostprijsbewijzen, autocue op 1024 en 390 px en de echte meegeleverde V22-mediabank. De eerdere negen proeven blijven groen. De drie bank-/autocueproeven zijn in deze volledige run inbegrepen; zie ook `BANK-AUTOCUE-README.md`.

De browser gebruikt echte App-/enginecomponenten, de gewone hashrouter, lokale handlertransporten, geïsoleerde SQLite en private objectopslag. Alle deelnemers en bestellingen zijn expliciet fictief. Extern netwerkverkeer en betaalde provideracties zijn geblokkeerd. `mobile-and-private-roles.json`, `presenter-version-review.json` en `canonical-prize-scan.json` bevatten verzoek- en gebeurtenisbewijs zonder overdrachtscode of prijsbewijstoken. De drie rolvensters zijn op 390 px gecontroleerd op horizontale overflow. QR-weergave en plakken/scannen zijn getest; een fysieke camerascanner niet.

De presenter-WAV is een expliciete lokale 440 Hz toon. Dit bewijst upload/integriteit, browserdecodering, afspeeleinde en de versiegebonden reviewflow; de opname zegt geen echte tekst. Verstaanbaarheid, betaalde AI-generatie, fysieke luidsprekers en de echte OBS/tv-keten zijn niet als uitgevoerd aangemerkt. Automatische servervoorbereiding/ready-ACK/TAKE en de engineadapter hebben afzonderlijke gerichte tests; zie de server- en outputbewijzen in het bovenliggende rapport.

Aanvullend geslaagd: vijf remote-servergevallen, vier presenter-servergevallen, drie presenter-runtimegevallen, acht bestaande V5-clientgevallen en alle 73 bestaande StudioEngine-regressies. Nieuwe test-/node-routerbestanden zijn met ESLint gecontroleerd en `git diff --check` is schoon.

```sh
node tests/check-vlampie-v5-remote.mjs
node tests/check-vlampie-v5-presenter.mjs
node tests/check-vlampie-v5-presenter-runtime.mjs
node tests/check-vlampie-v5-client.mjs
node scripts/check-studio-engine.mjs
BROWSER_BASE_URL=http://127.0.0.1:4175 node_modules/.bin/playwright test tests/browser/vlampie-v5.spec.mjs --workers=1 --output=.local/vlampie-v5-browser-final --reporter=line
```
