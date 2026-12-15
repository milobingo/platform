# Vlampie V5: lokale browserverificatie

Uitgevoerd op 15 december 2026 in werkboom `codex/vlampie-studio-v5`, begonnen vanaf `ec67da38b45593809a6a1cf7644a522015c9fbb3`. De wijzigingen waren tijdens deze proef nog niet gecommit. De definitieve releasecommit wordt in het bovenliggende opleverrapport vastgelegd.

## Resultaat

Acht Playwright-proeven opnieuw geslaagd in 44,5 seconden na de gerichte security- en belcontractcorrecties vanaf checkpoint `231d849`, met Chromium 156.0.8078.4. De bron was bevroren tijdens de definitieve run. De drie screenshots tonen de daadwerkelijke App, navigatie, StudioEngine en bestaande 2D-renderer op 1920, 1024 en 390 pixels breed. De JSON-bestanden beschrijven de gebruikte componenten en de verzoeken naar de geïsoleerde proefomgeving.

| Proef | Resultaat |
| --- | --- |
| Desktop, tablet en mobiel: hetzelfde showdossier en officiële nummers; read-only in twee tabs; terug naar 2D; geen horizontale documentoverflow | Geslaagd, drie proeven |
| Standaard gesloten V5-poort: geen V5-navigatie, mutatie of bronwissel | Geslaagd |
| Expliciete producerverbinding, 2D-camera voorbereiden en TAKE zonder verzonnen OBS-bevestiging | Geslaagd |
| Bestaande dossierpanelen, vaste showfilter bij bestellingen, privéleesscherm, herstel en noodstop met dezelfde nummers | Geslaagd |
| Echte WAV-upload, duurzame wachtrij, daadwerkelijk browserafspelen en playing/ended-ACK; geen herhaling na herladen | Geslaagd |
| Eén lokale Vlampie-ontwerpversie, bestaande review en selectief samenvoegvoorbeeld, zonder AI-verzoek of tweede show | Geslaagd |

## Reproduceren

```sh
node tests/check-vlampie-v5-client.mjs
BROWSER_BASE_URL=http://127.0.0.1:4175 node_modules/.bin/playwright test tests/browser/vlampie-v5.spec.mjs --workers=1 --output=.local/vlampie-v5-browser-final --reporter=line
```

De browserproef bundelt de echte frontendcomponenten met esbuild en handelt dezelfde-originverzoeken af via de werkelijke Bingo-, Output-, V5-, media- en ontwerpserverhandlers. De database is een afzonderlijke tijdelijke SQLite-database; assets staan in een tijdelijke private objectopslag. Alle gezinnen, orders en beheerders in deze proef zijn expliciete fictieve fixtures. Externe netwerkverzoeken zijn geblokkeerd. Er wordt geen publieke uitzending gestart en er worden geen providerbetalingen, AI-aanroepen of berichten aan deelnemers uitgevoerd.

De proef gebruikt een expliciete fictieve `AUTH_IDENTITY` voor de handleraanroep. Dit is geen bewijs van een echte Supabase-aanmelding. De productie-Next-entry, GPU-machine, native V22-studio, fysieke OBS-installatie, hoorbare luidsprekeruitvoer, Chromecast en AirPlay zijn niet gebruikt. De referentiebeelden bij V22-camera's zijn gelabelde stills; het weergegeven 2D-programma gebruikt de bestaande renderer. De gemeten WAV-gebeurtenissen bewijzen browserdecodering, een lopende afspeelklok en server-ACK, geen fysieke hoorbaarheid of tv-weergave.

Gerichte aanvullende controles: acht V5 client/engine-contracttests en de bestaande 73 engine-regressies geslaagd. Na het checkpoint slagen bovendien zeven nieuwe deelname-/legacyrefund-proeven, drie restitutierechtenproeven, zeventien spelers-belcontrollerproeven, dertien FamilyExtras-proeven, dertien officiële-audioproeven, acht LiveKit-proeven, twaalf broadcastproeven en de call-cuegroep (31 geslaagd, één bestaande skip). De prepared Vlampie-handlergroep slaagt in zes proeven met expliciete providerstubs. De afzonderlijke gezinsbrowsergroep slaagt in zes proeven; zie `calls/README.md`. Bestaande officiële-audio-, werkruimtenavigatie-, regiewerkruimte-, ontwerpclient- en draaiboekcontroles zijn afzonderlijk uitgevoerd. De volledige kwaliteitsrunner en besloten stagingrepetitie vallen onder het bovenliggende opleverrapport.
