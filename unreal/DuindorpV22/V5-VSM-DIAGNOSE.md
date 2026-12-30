# VSM-waarschuwing in de besloten V5-proef

De ontvangen Case-uitzending bevatte op15 december2026 om19:21:36.085 UTC een gele `Non-Nanite Marking Job Queue overflow`-melding. Het latere eindbeeld was schoon. De latere, volledig afgezonderde offline window7-serie heeft1→0→1 technisch afgerond; de initiële waarschuwing bleef in alle drie fasen gelogd en er is geen cadanswinst of kandidaatgoedkeuring. Root bekeek drie gelijkgetimede middelbeelden zonder grove schaduw-/volumetrischewijziging. De oorspronkelijke drie mislukte baselinepogingen en volgende fouten blijven hieronder als historie behouden. De490 originele bestanden en gedeelde engine zijn ongewijzigd; R2/R3 zijn normaal gesloten en hun oorspronkelijke VSM-instellingen zijn niet aangepast.

## Werkelijk uitgevoerde, afgebroken baselinepogingen

De eerste A1 stopte correct op een oud koud-startframe (2073 ms tussen capture en schrijven, bij een grens van 500 ms). De tweede A1 voltooide het lokale Case-protocol, maar de laatste pakketmachtiging verliep voordat het hele extra meetvenster na het einde beschikbaar was. Beide pogingen zijn met bron-, DDC- en bestandsmanifesten bytegelijk gearchiveerd.

De derde en laatste A1 gebruikte dezelfde module, bron, Case82-export en private DDC-seed. Het native protocol bereikte frame 2459 van 2460 en bevestigde daarna 42 lege heartbeats gedurende 12,000 s met dezelfde eindstand en zonder audio. De meetoperator schreef desondanks geen volledig cadenserapport en stopte na vijf seconden zonder een verse waarneming. De concrete asynchrone beeldfout is niet bewaard en blijft onbewezen. Een afzonderlijke pure test toont wel een foutpad waarin een mislukte JPEG-job telkens opnieuw wordt afgewacht en de eindwaarneming onderbreekt. Die broncorrectie is uitsluitend offline getest; er is geen vierde uitvoering gestart.

Alleen de baselinewaarde `1`, met `LastSetBy: Constructor`, is werkelijk via de consolequery bevestigd. De kandidaatwaarde `0` is niet toegepast. De engine logde de waarschuwing ook tijdens de baseline; die logtelling bewijst niet hoe vaak de overlay zichtbaar was. Alle eigen nativeprocessen, schrijvers en shaderworkers zijn normaal gestopt; runtimes, logs en diagnosebeelden blijven bewaard. Zie de drie `verification/vlampie-v5-vervolg/2026-12-15/native/vsm-*-attempt.json`-bewijzen. Een volledige A1/B/A2-vergelijking, bijpassende beelden en programmaherhaling blijven open.

De gecontroleerde engine is Unreal 5.9 Preview 2, changelist 60738873, onder `/workspace/Vlampie/apps/UE_5.9.0-preview-2`. De eigen native module blijft `a6dc5105276b4ecc7cafbd07dda0ea223ab16b9cdbe41b3318336fcd28de5ed0`.

## Wat de aanwezige enginebron bewijst

- `Engine/Shaders/Private/VirtualShadowMaps/VirtualShadowMapBuildPerPageDrawCommands.usf:89` definieert een grote marking-job vanaf een paginagebied groter dan acht. De gedeelde queue heeft `NUM_THREADS_PER_GROUP * 2` plekken. `InstanceCulling/InstanceCullingLoadBalancer.h:22` gebruikt 64 threads: 128 queueplekken. Dit is een shaderconstante, geen gevonden runtimebudget-CVar.
- Bij een volle queue voert de shader de paginamarkering direct per thread uit in plaats van het werk over de groep te verdelen (`.usf:342`). De bron waarschuwt daarom voor extra werk. De getoonde melding bewijst op zichzelf geen verloren beeld of gemeten GPU-frametijd.
- `VirtualShadowMapCacheManager.cpp:755` verwerkt terugmeldingen van de GPU. Per type schrijft de engine slechts de eerste waarschuwing naar het log, maar iedere volgende overflow vernieuwt de laatste tijd. De schermmelding blijft ongeveer tien seconden na de meest recente overflow zichtbaar (`:940`). Eén logregel betekent dus niet één overflow.
- De startlog van de eigen Wheel/Case-native bevestigt `r.Shadow.Virtual.Enable=1`, `r.ShadowQuality=5`, `r.Shadow.Virtual.MaxPhysicalPages=4096` en `r.Shadow.Virtual.MarkCoarsePagesLocal=1`. Andere hieronder genoemde waarden zijn brondefaults; zij zijn niet afzonderlijk uit de draaiende console opgevraagd.
- `VirtualShadowMapArray.cpp:457` biedt `r.Shadow.Virtual.NonNanite.IncludeInCoarsePages` (brondefault 1). De bijbehorende helptekst noemt de extra kosten van niet-Nanite-geometrie in grote coarse pages. `NonNanite.MaxCulledInstanceAllocationSize` en `MaxPhysicalPages` beheren andere buffers. Ze vergroten deze markingqueue niet.
- De decoder maakt beweegbare `UProceduralMeshComponent`-objecten. `V13Regie.cpp:253` laat niet-emissieve objecten schaduw werpen. Welke concrete actor de meeste schaduwpagina's raakt is nog niet gemeten; de studiokaart bevat daarnaast haar eigen authored licht- en meshinstellingen.

## Beperkte kandidaat voor een afzonderlijke A/B-proef

Maak na het veilig afsluiten van de huidige proeven een aparte private runtime met dezelfde geverifieerde bron, module, geometrie, camera, lichtcue en 720p30-capture. Bewaar de oorspronkelijke launchconfig. Vergelijk eerst de ongewijzigde baseline met uitsluitend de procesgebonden override `r.Shadow.Virtual.NonNanite.IncludeInCoarsePages=0`. Laat de schermwaarschuwingen en logs aan. Schakel geen gedeelde enginebestanden, globale configuratie of originele projectbestanden om.

Deze kandidaat verlaagt coarse-pagewerk; hij garandeert niet dat de markingqueue niet meer volloopt. Hij kan schaduwen in volumetrische mist veranderen. Controleer daarom naast waarschuwingen de oorspronkelijke studiohoeken, fog, vloer-/deurschaduwen, tekst en spelpodium. De eerste A/B-proef bewaart lokale GPU/JPEG-diagnosebeelden, zonder programmaverbinding. Werkelijk ontvangen programmaframes vereisen daarna een afzonderlijk bevoegde uitzendproef.

Meet per variant de volledige afzonderlijke Case60-export van 82 seconden (60 seconden spel plus de oorspronkelijke aanloop/afbouw) en tien seconden na de eerste werkelijke eindframewaarneming. Bewaar unieke voltooide raw-captureframes, drops, lokale diagnosebeelden, eigen CPU/RSS/VRAM en herkenbare beeldverschillen. De loop houdt daadwerkelijk waargenomen voltooide frames en het oplopende enqueuevolgnummer uit elkaar. Browser fetch/decode, werkelijk gedecodeerde programmafps en programme-freezes horen bij de latere uitzendproef. Vraag waar beschikbaar afzonderlijke GPU-passtijden; totale GPU-belasting op deze gedeelde Pod is geen toerekening aan dit proces. Herhaal de baseline na de kandidaat. Alleen afwezigheid van de melding is geen prestatiebewijs.

Als die kandidaat onvoldoende helpt, verzamel in een nieuwe geïsoleerde diagnostische proef de grootste niet-Nanite-pagina-overlap per actor (`r.Shadow.Virtual.NonNanite.NumPageAreaDiagSlots`, brondefault 0). Gebruik dat om gericht onnodige schaduwworp of de omvang van één decorobject te corrigeren in een nieuwe bronkopie. Dat vereist een nieuwe buildidentiteit en visuele repetitie. Zonder die meting is een willekeurige schaduw- of queuewijziging niet onderbouwd.

De reeds gemeten native/JPEG-doorvoer lag rond dertig frames per seconde terwijl het ontvangen programma rond tweeëntwintig à drieëntwintig lag. Er is nog geen directe GPU-passtijdmeting die de VSM-waarschuwing aan dat verschil koppelt. De programma-30fps-gate en VSM-regressie blijven afzonderlijk open. `r.Shadow.Virtual.AllowScreenOverflowMessages=0` is bewust geen oplossing: de enginebron zegt expliciet dat overflows dan blijven bestaan.

## Reproduceerbare operatorstappen voor een afzonderlijk nieuw startbesluit

`tests/prepare-vsm-ab.py --fixture-index /private/vsm-case60/fixture-index.json --output /private/nieuwe-map` maakt uitsluitend launchers, de meetoperator en een hashmanifest. De index moet exact de afgeleide geïsoleerde Case60-fixture zijn (`31c6b626…`), met fictief show-ID `872ae65a-5e20-42f2-9ece-3dbe63e1101a`, presentatie `9a7616cd-0983-4f85-9105-639d1b986747`, 2460 eind-exclusieve frames en geometriehash `ab98957d…`. De oorspronkelijke 112-secondenfixture (`dcfc4c5c…`) blijft intact. De drie launchers gebruiken nieuwe afzonderlijke `/tmp/vlampie-v5-vsm-ab-{baseline1,no-coarse,baseline2}-20261215`-mappen. Geen daarvan is een gepaarde R1-, R2- of R3-show. Alle oorspronkelijke launcherguards blijven staan. De kandidaat voegt precies één procesgebonden INI-CVar toe; de beide baselines doen dat niet.

Na een afzonderlijk startbesluit: sluit eerst de echte uitzending normaal af en beëindig uitsluitend de eigen bevestigde nativeprocessen. Maak daarna een private, bytegecontroleerde snapshot van de eigen DDC in `/tmp/vlampie-v5-vsm-ab-tools-20261215/ddc-seed`. `seed-vsm-cache.py` kopieert diezelfde snapshot voor iedere nieuwe offlinefase; het weigert andere runtimepaden, symlinks, verkeerde eigendom en een reeds aanwezige cache. De toolmap, alle directories en reguliere bestanden blijven respectievelijk 0700 en 0600. De echte R2-/R3-journals en resultaten blijven intact.

Elke fase schrijft vóór de engine start `vsm-cache-proof.json`: een gesorteerd SHA-256-/groottemanifest van de bronbestanden en de gecontroleerde gelijke hash van bron vóór, bron ná en kopie. Vergelijk ook deze bronhash tussen A1, B en A2; bij een verschil is de A/B-proef niet vergelijkbaar. Eigendom en 0700 alleen bewijzen geen onveranderde cache.

Na toestemming: installeer de voorbereide map privé onder `/tmp/vlampie-v5-vsm-ab-tools-20261215`, als UID1000. Laat `prepare-isolated-vsm-geometry.mjs` met de bestaande Node24 de vaste Case60-geometrie afzonderlijk regenereren. Het script controleert de behouden R2-workerbestanden en oorspronkelijke V22-bron op hun hashes, schrijft uitsluitend `offline-case60`, en eist exact de genoemde geometrie- en manifesthash. Het start geen renderer of sessie.

Voer de fases uitsluitend na elkaar als UID1000 uit. Voorvalidatie zonder starten:

```bash
python3 -B /tmp/vlampie-v5-vsm-ab-tools-20261215/run-isolated-vsm-phase.py --phase baseline1
```

Een expliciete start gebruikt hetzelfde commando met `--execute-isolated`. Herhaal achtereenvolgens met `--phase no-coarse` en `--phase baseline2`; de operator vereist het geslaagde vorige fasebewijs en dezelfde DDC-bronhash. Een lopende eigen fase normaal stoppen kan met dezelfde vaste `--phase` en `--stop-isolated`. De stop controleert UID, eigen operatorbronhash en exacte argv en stuurt uitsluitend SIGTERM; de operator sluit zijn eigen fixturewriter en renderer in `finally` af. Er is geen SIGKILL of automatische herhaling na een onzekere fout.

De operator weigert een andere actieve eigen V5-renderer en controleert minimaal 8 GiB beschikbaar RAM en 4 GiB vrije VRAM. Hij controleert module-/bronidentiteit, een nieuwe runtime en alle voorbereide toolhashes, kopieert alleen het afgeleide artifact en start de begrensde fictieve protocolproef. Alleen de lege fictieve startsnapshot wordt maximaal 600 seconden tijdens opstart herhaald; spelcommando's en onthullingen worden niet na een onzeker antwoord herhaald. De fixture verandert uitsluitend de eigen lokale bestands-IPC, zonder server-API, grant, WHIP of audio. De uitkomst blijft expliciet `officialServerResult:false`.

De offline bron en de gerichte preparer-, fase- en eindheartbeatgroepen hebben 23 pure tests doorstaan. De bovenstaande drie mislukte A1-uitvoeringen bewijzen geen volledige cadans of verbetering. Alleen een later volledig en afzonderlijk toegestaan `vsm-phase-proof.json` kan de volledige Case- en overall-cadans, bron-/cache-/resultaathashes, eerste einde, tien seconden waarschuwingvenster, eigen resources en lokale JPEG-verwijzingen vastleggen. De bestaande mappen mogen niet opnieuw worden gebruikt of overschreven. Schermwaarschuwingen blijven zichtbaar. De engine logt slechts de eerste overflow per type, dus het aantal logregels geldt niet als incidententeller. Visuele A1/B/A2-beoordeling en eventuele passtijden blijven open; `candidateVerified` blijft false.

De bestaande, aan de echte show gebonden native samplers blijven ongewijzigd en mogen deze offlinebinding niet accepteren. Geen voorbereiding of lokale fixture-uitkomst geldt als een R3-uitzendbevestiging. De gemeten bestaande renderer gebruikte circa 4,50 GiB RAM (piek 4,94 GiB) en 2639 MiB eigen VRAM. Reken met ongeveer vier minuten warme start plus anderhalve minuut Case-proef per fase, samen circa 17–18 minuten; de harde volledige grens is minder dan vijftig minuten inclusief drie maximaal tien minuten koude starts. Deze schatting is geen uitgevoerd A/B-resultaat.

## Besluit voor het resterende R3-venster op 15 december

Er start geen vierde GPU-uitvoering in dit venster. De machtiging eindigt
ongewijzigd om **22:54:31.978 UTC**. De GPU is beschikbaar; een ontbrekende
GPU is geen reden voor dit besluit. De normale appactivatie en fictieve
belproef rond 22:28–22:33 moeten ongestoord kunnen plaatsvinden. De
A/B-operator weigert bovendien terecht een tweede eigen V5-renderer: de
gepaarde R3-renderer moet eerst bewust worden gestopt. Een volledige nieuwe
serie na de belproef heeft met voorbereiding en normale afsluiting te weinig
reserve. Drie warme starts plus volledige metingen vragen naar verwachting
17–18 minuten; alleen de toegestane koude-startwachttijden kosten samen al
30 minuten. Met de drie volledige Case- en eindvensters, voorbereiding en
cleanup ligt de conservatieve bovengrens boven 35 minuten. De operator
behoudt daarnaast zijn afzonderlijke fasegrens van 1000 seconden. Deze
grenzen worden niet voor het huidige venster verruimd of stilzwijgend ingekort.

De huidige bron bevat de correctie uit `92b5eca`: een afgeronde mislukte
beeldjob wordt eenmaal geconsumeerd en een verwachte snapshotsrace wordt
afzonderlijk geregistreerd. De drie oorspronkelijke fouten en hun runtimes,
DDC-, bron- en beeldbewijzen blijven intact. De 23 lokale tests zijn opnieuw
geslaagd (5 preparer-, 12 fase- en 6 eindheartbeat-tests). Dat rechtvaardigt
een afzonderlijk gecontroleerd herhaalonderzoek naar de meetcode; het
bewijst geen nieuwe GPU-uitvoering, verdwenen waarschuwing of kandidaatwinst.
De precieze beeldjob-exceptie van de derde uitvoering blijft onbekend.

Het kortste conditionele plan voor een later, afzonderlijk toegestaan ruim
venster is één vaste **1 → 0 → 1**-serie:

1. Sluit de echte proeven en calls normaal af, bevestig 2D en stop alleen de
   eigen gepaarde renderer. Controleer de eigen shaderworkers. Archiveer de
   drie eerdere pogingen bytegelijk; overschrijf geen runtime of bewijs.
2. Pin één nieuwe operator-/fixturewriterbundel met groene 23 tests,
   dezelfde native module `a6dc5105…`, Case82-geometrie,
   camera, licht en drie aantoonbaar gelijke private DDC-seeds. Controleer
   module-, bron-, exporter-, geometry-, manifest- en seedhashes vóór elke fase.
   Er blijven minimaal 8 GiB RAM en 4 GiB vrije VRAM vereist. Eén eigen
   renderer tegelijk; geen API, echte grants, WHIP, audio of browserwijzigingen.
3. Draai uitsluitend A1, B en A2, na elkaar. A1 en A2 gebruiken baseline 1;
   alleen B zet procesgebonden `IncludeInCoarsePages=0`. Bewaar per fase de
   laatste echte consolequery met opgeloste waarde en `LastSetBy`. Een
   ontvangen opdracht of vroegere configregel geldt niet als toepasbewijs.
4. Meet iedere volledige Case van 82 seconden plus tien seconden na de
   eerste werkelijk bevestigde eindframewaarneming. De schrijver blijft twaalf
   seconden dezelfde eindstand heartbeaten met lege opdrachten. Alleen echt
   voltooide frames van maximaal **500 ms** oud tellen; verwachte races blijven
   ongetelde races. Houd 600 seconden opstartwacht, vijf seconden verlies van
   verse frames tijdens de actieve Case en de bestaande fasegrens intact.
5. Bij één nieuwe fout: bewaar alles, stop alleen eigen processen normaal en
   start geen volgende fase of automatische herhaling. Een absolute sluiting
   vóór de afzonderlijk toegestane eindtijd krijgt voorrang op de serie.
6. Bewaar drie werkelijk vergelijkbare begin-, midden- en eindbeelden per
   fase met bronframes/tijden/hashes. Beoordeel waarschuwingen, schaduwen en
   mist afzonderlijk, naast unieke GPU-framecadans en eigen CPU/RSS/VRAM.
   Lokale beelden zijn geen programme- of browserontvangstbewijs. Pas na
   volledige 1/0/1-beoordeling volgt een afzonderlijk besluit over een nieuwe
   echte uitzendproef; R3 en productie nemen de kandidaat niet automatisch over.

Dit is een hypothesetoets met één vooraf gekozen engine-CVar en een
terugkerende baseline. Het is geen browser-GPU-flagzoeklus: browserflags,
native module, driver en gedeelde engine blijven voor alle drie fasen gelijk.

## Afzonderlijke offline vensters na normale R3-sluiting

De oude R3-machtiging is niet verlengd of hergebruikt. Na bewezen normale
sluiting van de eigen R3-processen zijn uitsluitend afzonderlijke lokale
file-IPC-vensters toegestaan, ieder met een eigen absolute veertigminutengrens,
een vooraf bevroren plan en dezelfde fictieve binding/Case82/a6-module. Ze
roepen geen staging-API, provider, audio of echte grants aan. De drie eerdere
mislukte pogingen en alle volgende foutbewijzen blijven bytegelijk bewaard.

Het vierde venster bereikte een gekwalificeerde A1, maar zijn B-observer faalde
bij late loganalyse: een lange queryregel werd vóór het herlezen van de regex
op500 tekens geknipt. De native B-driver had wel de hele Case/eindheartbeat
uitgevoerd en de echte querywaarde0 met `LastSetBy:SystemSettingsIni` gelogd;
de overflowwaarschuwing bleef staan. De B-meetarray was nog niet duurzaam
opgeslagen en wordt niet gereconstrueerd. A2 startte niet. De gerichte bronfix
parseert de volledige regel vóór diagnostisch clippen, beoordeelt alleen de
laatste werkelijk opgeloste query en bewaart de echte meetarray vóór late
loginterpretatie. Hij verandert geen GPU- of duurcriterium.

Het vijfde venster stopte na340,20 seconden in A1. Native bereikte echt
frame2459/2460; het laatste packet416 en de nativeACK416 kwamen overeen,
zonder opdrachten/audio. De ACK-file was5ms na het packet geschreven.
Toch liep de eindheartbeatwacht af: de wachtlus gebruikte steeds25ms sleep,
ook wanneer het resterende deel van het twaalfsecondenvenster korter was.
Dit is een reproduceerbaar bronrisico; de precieze monotone sub-calltiming van
die uitvoering is niet gelogd. Er kwam geen geldige A1-phaseproof of duurzame
volledige meetarray; B/A2 startten niet. Geen cadans wordt achteraf afgeleid.
Alle3853 bestanden zijn gefsynct en gehasht (preservation `be4de4be…`), eigen
processen waren weg en490/36/26/a6/773d zijn opnieuw onveranderd gecontroleerd.
De publieke feitelijke uitkomst staat in
`verification/vlampie-v5-vervolg/2026-12-15/native/vsm-ab-window5.json`.

De daaropvolgende gerichte wachtfix kapt sleeps op het oorspronkelijke
deadlinebudget en accepteert uitsluitend een werkelijk gelezen matchingACK
uiterlijk op diezelfde deadline. In een resterend staartje kleiner dan25ms
wordt geen nieuwe IPC-intent gemaakt; de helper wacht dat restant uit en
vereist een laatste echte ongewijzigde eindACK na minimaal tien seconden.
De twaalfseconden-eindduur, tienseconden-observermeting,500ms-freshness en
alle bindings-/hashchecks blijven intact. De31 gerichte pure tests bevatten
een5ms-ACK met12ms-budget, te late ACK, verkeerde sessie/volgorde en het
eenmalige sub-pollstaartje. Een nativefout wordt niet herhaald of genegeerd.

Een zesde, volledig nieuw lokaal venster is afzonderlijk toegestaan met
broncommit `fbf4824`: operator `58975bf9…`, driver `501285fc…`, pakket
`a2e3e8e9…`, plan `31f18a47…`. Zijn manifest is gemaakt op15 december
23:29:42.750 UTC; de absolute grens is16 december **00:09:42.750 UTC**.
De onafhankelijke bewaker startte om23:29:56.623 UTC. Alle drie fasen krijgen
nieuwe runtime-/capturebewijzen en nieuwe kopieën van uitsluitend de
onveranderde oorspronkelijke DDC-seed `c7cb1a9b…`; geen oud A1-bewijs of
veranderde fasecache wordt als baseline gebruikt. De wrapper weigerde echter
na1,54 seconden al vóór rendererstart: bij het opnieuw verpakken was de
gepinde `offline-case60`-geometrie nog niet gegenereerd. Dit was een
voorbereidingsfout; de strikte operator maakte geen runtime aan. Het
weigerbewijs blijft intact. De bestaande preparer heeft vervolgens dezelfde
vaste geometry-/manifesthashes opnieuw geproduceerd en de volledige
operatorpreflight slaagde zonder rendererstart. Er is daarmee nog geen zesde
GPU-reeks uitgevoerd en de A/B/A2-beoordeling blijft **open**. Een nieuwe
wrapperstart vereist een afzonderlijk bewuste intent; de oude expiry wordt
niet achteraf aangepast. Een kandidaat wordt niet
automatisch geactiveerd. Zie `native/vsm-ab-window6.json` in dezelfde
verificatiemap. De afzonderlijke bronverklaring van de overblijvende
detail-page-route staat in `V5-VSM-BRONANALYSE.md`.

Pas na afzonderlijke rootreview van de volledige actuele
`vsm-ab-window7-preflight.json` is één nieuw zevende harnasvenster gestart.
Het behoudt exact hetzelfde bronpakket, alle drie afwezige/nieuwe
faseruntimes, dezelfde immutable seed en dezelfde criteria. Het nieuwe
manifest `72489ad2…` is gemaakt op15 december23:32:20.342 UTC, de
onafhankelijke bewaker startte om23:32:31.315 UTC en de harde absolute
sluiting is16 december **00:12:20.342 UTC**. Dit is een afzonderlijke lokale
proeftijd, geen verlenging van het mislukte venster of een showmachtiging.
De volledige nieuwe1→0→1-serie eindigde op15 december23:47:30.392 UTC
na899,038 seconden en is technisch geslaagd. Ieder proces rondde de volledige
Case82, ten minste tien seconden gemeten eindvenster en twaalf seconden
lege eindheartbeat met echte matchingACKs af. Er zijn geen criteria verruimd.

| Fase | Laatste werkelijk opgeloste query | Capturevenster | Unieke completedframes | Conservatieve FPS-ondergrens | Logwaarschuwing |
| --- | --- | --- | --- | --- | --- |
| A1 |1, Constructor |92,380s |2764 |29,909 |queue-overflow |
| B |0, SystemSettingsIni |92,520s |2768 |29,907 |queue-overflow |
| A2 |1, Constructor |92,534s |2765 |29,870 |queue-overflow |

De intervallen zijn gebaseerd op echt geobserveerde voltooide GPU-frames,
niet op het30fps-profiel of enqueue-volgnummers. Alle drie DDC-bron- en
kopiehashes zijn gelijk aan de oorspronkelijke `c7cb1a9b…`. Alle drie
eindheartbeats hebben42 echte legeACKs,12,000s totale duur en een laatste
geverifieerde eindACK na11,80–11,88s. Er zijn geen nieuwe commands/audio
of oude fasebewijzen gebruikt. De ongetelde snapshotsraces blijven apart.

De queue-waarschuwing is bij alle drie waarden opnieuw bij het opstarten
gelogd. De engine logt slechts de eerste per type; dit is geen incidententeller
of bewijs van voortdurend zichtbare waarschuwing. In de drie daadwerkelijk
bekeken middelbeelden(44,703/44,773/44,782s vanaf startACK) is de frontale
framing gelijkwaardig en geen grove schaduw-/mistuitval zichtbaar; daar staat
geen warningtekst. Ook de ongewijzigde15s- en70s-beelden per fase zijn
bewaard. Root heeft daadwerkelijk uitsluitend de drie middelbeelden bekeken
en overeenkomstige frontale framing zonder grove schaduw-/volumetrische
wijziging bevestigd. De negen beeldhashes en begrenzing tot drie bekeken
beelden staan apart in `native/vsm-ab-window7-root-visual-review.json`.
De B-instelling
heeft de initiële overflow niet verholpen en toont hier geen cadanswinst;
`candidateVerified` en `candidateAppliedToCurrent` blijven false.

Alle5886 venster-/fasebestanden zijn gefsynct/gehasht(preservation
`ba35af20…`). De afsluitcontrole bevestigt nul eigen renderer/controller-
processen en ongewijzigde490 originele projectbestanden,36 persistente
opleverbestanden,26 nativebronbestanden en beide a6-/773d-modules.
`vsm-ab-window7.json` bevat de daadwerkelijke drie protocol-/meetproofhashes,
beelden met metadata-/raw-/JPEG-hashes en de integriteitsaudit. Dit is een
offline-renderproef, geen bewijs van browser-/programme30fps, audio,
officiële serveruitslag of een nieuwe live-uitzending. Er start geen extra
GPU- of kwaliteitsvariant zonder afzonderlijke beoordeling.
