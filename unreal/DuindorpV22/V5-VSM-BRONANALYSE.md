# VSM: bronverklaring na de offline proeven

Deze controle leest de werkelijk aanwezige UE 5.9.0 Preview 2-bron (CL60738873) en de bevroren V22-bron/module `a6dc5105…`. Zij verandert geen renderer, instelling of liveconfiguratie en geldt niet als een nieuwe GPU-proef. De vierde offline poging logde daadwerkelijk `IncludeInCoarsePages=0` met `LastSetBy:SystemSettingsIni` én de waarschuwing; haar late meetparser faalde, dus die poging levert geen gekwalificeerde B-cadans. De vijfde poging stopte al in A1 op de eindheartbeatwacht. B en A2 zijn daar niet gestart. Alle eerdere fouten blijven behouden.

De latere volledige offline window7-serie is technisch wel afgerond:1→0→1, dezelfde immutable seed/geometrie/module, telkens Case82 plus10s-eindmeting en12s echte legeACKs. De conservatieve completed-frameondergrenzen zijn29,909/29,907/29,870fps. De initiële queue-overflow is in alle drie fasen gelogd; hij verdween dus niet door0. In de werkelijk bekeken gelijkgetimede45s-beelden zijn geen grove schaduw-/mistuitval en geen warningtekst zichtbaar. Er volgt geen automatische kandidaatkeuze of liveclaim uit deze lokale vergelijking.

## Wat de enginebron wel bewijst

De exacte waarschuwing is **Non-Nanite Marking Job Queue overflow**. In de aanwezige engine staat zij in `Engine/Source/Runtime/Renderer/Private/VirtualShadowMaps/VirtualShadowMapCacheManager.cpp:1082`, gekoppeld aan `VSM_STAT_OVERFLOW_FLAG_MARKING_JOB_QUEUE`. Zij verschilt van de afzonderlijke page-pool-, max-lights- en visible-instances-overflows op1083–1085. De tekst waarschuwt voor extra werk wanneer veel non-Nanite meshes een groot schaduwkaartgebied bedekken; hij bewijst op zichzelf geen ontbrekende schaduw.

`VirtualShadowMapArray.cpp:457–462` definieert `r.Shadow.Virtual.NonNanite.IncludeInCoarsePages` uitdrukkelijk voor **coarse pages**. Bij0 zet de engine `bExcludeNonNaniteFromCoarsePages`. In `Engine/Shaders/Private/VirtualShadowMaps/VirtualShadowMapPageOverlap.ush:370–375` wordt non-Nanite geometrie dan als detailgeometrie behandeld. De detailpagina’s blijven dus beschikbaar;0 schakelt non-Nanite schaduwen niet volledig uit.

De overblijvende route is concreet zichtbaar in `Engine/Shaders/Private/VirtualShadowMaps/VirtualShadowMapBuildPerPageDrawCommands.usf:292–309`: per shadowview/mip wordt `IsDetailGeometry(...,false,...)` toegepast en vervolgens op geldige overlappende pagina’s getest. Op330–343 bepaalt de shader of een dirty-job meer dan acht pagina’s beslaat en reserveert hij een plaats in de gedeelde queue. De queue is `NUM_THREADS_PER_GROUP*2` groot (89–90). Bij overschrijding blijft de overflowflag staan en wordt het werk op346–354 rechtstreeks afgehandeld. Deze detailpagina-route kan daarom ook met de coarse-page-uitzondering0 dezelfde waarschuwing veroorzaken. Welke specifieke mesh/lichtcombinatie hem in onze beelden veroorzaakte, is zonder per-instance GPU-instrumentatie niet vastgesteld.

De daadwerkelijke eerste logwaarschuwing ging bovendien aan de Case-start vooraf. Bij window4-B (opgeloste0) stond zij op23:07:49.191 UTC, tegenover de Case-startACK23:07:55.663; bij window5-A1 op23:22:27.636 tegenover23:22:34.430. Daarmee is de spelgeometrie niet aangetoond als noodzakelijke oorzaak van die eerste overflow. De aanwezige studio en andere non-Nanite onderdelen moeten afzonderlijk onderzocht worden. Deze tijdstempels bewijzen geen volledige actor-/lighttoerekening en het eenmalige logbericht telt geen herhaling.

Gecontroleerde enginebestandshashes:

| Bestand | SHA-256 |
| --- | --- |
| VirtualShadowMapCacheManager.cpp | `a73b9953a051ebbf65afa581c86cf8d4fb4130f617e9dbb111be13e8b8f95c41` |
| VirtualShadowMapPageOverlap.ush | `fbc1a07c143d6039e3c4d95e76be85c28f530eebfd744fc77dda695e896d221b` |
| VirtualShadowMapBuildPerPageDrawCommands.usf | `c32c74a2786f2632edf80387792f66631265415bdc6af44b407092cac4ffe432` |

## Concrete workload in de bevroren studio

`Source/DuindorpLive/V13Regie.cpp:250–261` maakt voor ieder geïmporteerd object een afzonderlijke bewegende `UProceduralMeshComponent`. De regel op253 zet shadowcasting aan wanneer de drie emissieve kleurkanalen samen kleiner dan0,4 zijn. Dat is een materiaalheuristiek; het exportcontract bevat geen afzonderlijke artistieke schaduwprioriteit. Op285 worden de objecttransformaties toegepast. De originele procedural componenten worden hier niet naar Nanite omgezet.

Een read-only decode van de vaste Case82-binary met SHA `ab98957d8983cc0d866dd58d9b8cdf7af0632b1f1eba7f33865cb06a34387875` levert622 objecten, waarvan261 onder die exacte shadowregel vallen. Op15 en30 seconden zijn252 daarvan gelijktijdig zichtbaar (20.096 driehoeken); op45 seconden254 en op70 seconden261. Dit telt mogelijke shadowcasters, geen daadwerkelijk geraakte lichtviews of GPU-jobaantallen. De geldige laatste geometrieframe2459 bevat0 zichtbare meshes; het native winnaar-HUD blijft daarvan gescheiden.

`Source/DuindorpLive/V22Licht.h:299–347` bindt de bestaande studio-lightactors:8 vloerspots,12 rigspots,24 vaste warmspots en minimaal36 soft-rectgroepen. De C++-rig verandert hun poses/intensiteiten, maar zet hier geen nieuwe cast-shadowvlag. De daadwerkelijke shadowvlag en overlap van iedere bestaande level-light zijn daarmee niet bewezen; aantallen mogen niet simpelweg met261 worden vermenigvuldigd. Sommige toegevoegde decorlichten en schermen zetten shadows juist expliciet uit, bijvoorbeeld `V14Sign.h:113`, `V22Gala.h:208,221` en `V22Wand.h:84,324,397,498,581`; die mogen niet zonder bewijs als veroorzaker worden aangewezen.

## Gerichte vervolgmogelijkheid, nog niet toegepast

Een zinvolle kleine kwaliteitsvariant zou alleen niet-essentiële dunne decor-/trimonderdelen van de dynamische spelgeometrie als niet-schaduwcastend markeren, terwijl hoofdvormen, bewegende koffers en relevante contactschaduwen behouden blijven. Daarvoor is een expliciete, versiegebonden per-object schaduwkeuze beter dan de huidige emissiekleurheuristiek. Ook beperking van overlappende shadowcastende studio-lichten is pas verantwoord na inventarisatie van hun echte levelwaarden. Beide zijn voorstellen voor afzonderlijke bron- en beeldbeoordeling; geen daarvan is nu ingesteld, gecompileerd of getest. Een globale shadowschakelaar, grotere queue of verborgen waarschuwing zou deze kwaliteitsvraag niet beantwoorden.

Ook de volledige offline window7-reeks rechtvaardigt geen kandidaatkeuze: de initiële waarschuwing blijft en de gemeten cadanswinst ontbreekt. Alle originele490 projectbestanden,36 persistente opleverbestanden,26 nativebronbestanden en zowel de `a6dc…`- als `773d…`-module zijn na window7 opnieuw onveranderd gecontroleerd; eigen rendererprocessen waren weg. Zie `verification/vlampie-v5-vervolg/2026-12-15/native/vsm-ab-window7.json` en `originals-after-vsm-window7.json`.
