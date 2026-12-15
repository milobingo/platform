# VSM-waarschuwing in de besloten V5-proef

De ontvangen Case-uitzending bevatte op 15 december 2026 om 19:21:36.085 UTC een gele `Non-Nanite Marking Job Queue overflow`-melding. Het latere eindbeeld was schoon. Dit is een open renderprobleem; de hieronder beschreven kandidaat is nog niet toegepast of gerepeteerd. De oorspronkelijke 490 bestanden, gedeelde engine en actieve R2-runtime blijven ongewijzigd.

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

Deze kandidaat verlaagt coarse-pagewerk; hij garandeert niet dat de markingqueue niet meer volloopt. Hij kan schaduwen in volumetrische mist veranderen. Controleer daarom naast waarschuwingen de oorspronkelijke studiohoeken, fog, vloer-/deurschaduwen, tekst en spelpodium. Bewaar de volledig ontvangen programmaframes van beide varianten.

Meet per variant minimaal dezelfde zestig seconden met bewegende Case-geometrie: unieke voltooide raw-captureframes en drops, JPEG-doorvoer en encodepercentielen, browser fetch/decode, werkelijk gedecodeerde programmafps, freezes en herkenbare beeldverschillen. Vraag waar beschikbaar afzonderlijke GPU-passtijden en proces-CPU aan; totale GPU-belasting op deze gedeelde Pod is geen toerekening aan dit proces. Herhaal de baseline na de kandidaat. Alleen afwezigheid van de melding is geen prestatiebewijs.

Als die kandidaat onvoldoende helpt, verzamel in een nieuwe geïsoleerde diagnostische proef de grootste niet-Nanite-pagina-overlap per actor (`r.Shadow.Virtual.NonNanite.NumPageAreaDiagSlots`, brondefault 0). Gebruik dat om gericht onnodige schaduwworp of de omvang van één decorobject te corrigeren in een nieuwe bronkopie. Dat vereist een nieuwe buildidentiteit en visuele repetitie. Zonder die meting is een willekeurige schaduw- of queuewijziging niet onderbouwd.

De reeds gemeten native/JPEG-doorvoer lag rond dertig frames per seconde terwijl het ontvangen programma rond tweeëntwintig à drieëntwintig lag. Er is nog geen directe GPU-passtijdmeting die de VSM-waarschuwing aan dat verschil koppelt. De programma-30fps-gate en VSM-regressie blijven afzonderlijk open. `r.Shadow.Virtual.AllowScreenOverflowMessages=0` is bewust geen oplossing: de enginebron zegt expliciet dat overflows dan blijven bestaan.
