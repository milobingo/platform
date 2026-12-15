# V5: adapter behouden bij een Unreal-herstart

Deze wijziging raakt uitsluitend de Node-adapter en tests. Apprelease en native
module blijven gelijk. De lokale protocol- en CLI-proeven zijn uitgevoerd;
een echte UE-only herstart in de besloten staginguitzending blijft een aparte
runtimeproef. De gesimuleerde zes minuten gebruiken een verschoven testklok en
bewijzen geen werkelijk gemeten Unreal-opstarttijd.

Een ontbrekend native IPC-antwoord is een wachtstatus, geen bewijs van een
toegepast shot en geen definitieve presentatie-afwijzing. De adapter blijft
onder dezelfde bestaande grant werken, met backoff van 0,5 tot maximaal 4 s
tussen de begrensde nativepogingen. Hij stopt bij verlopen, ingetrokken of
onjuiste grant, onjuiste native inhoud en ongeldige artifactbinding. Hij maakt
geen nieuwe producerlease en neemt geen regie over. Een backoff-check vóór de
volgende poging doet geen netwerkrequest. Alle uitgegeven pakketvervaltijden
blijven binnen de huidige grant.

Tijdens wachten bevat de private adapterstatus `applied:false`,
`waitingNative:true`, `recoveryRequired:true` en `retryAfterMs`. De volgende
heartbeat adverteert geen native functies of spellen. De bestaande serverroute
legt ook bij poll/heartbeat `lastSeen` vast; er is in deze bevroren app geen
afzonderlijke native-offlinestatus. Een adapterverbinding mag daarom nooit
worden gelezen als bewijs van bewegend beeld. De bestaande compositor verlangt
afzonderlijk een vers GPU-frame en echte ontvangst. De operator controleert de
gekozen bron en kan bewust de bestaande terugweg naar 2D gebruiken. De adapter
verandert die bronkeuze niet zelf.

Bij terugkeer wordt uitsluitend de actuele bevestigde serverprojectie
hersteld. Balonthulling blijft uit, audio blijft eigendom van de bestaande
uitvoer en eerder of onzeker afgeleverde opdrachten zijn `recovered`. Oude
effecten, spraak en Grand-take/hervatacties starten niet opnieuw. Native zet
een herstelde lopende Grand-beweging zelf op effectieve pauze. Controleer
showpauze en overige holds in de normale regie; hervat uitsluitend bewust.
Het sticky `recoveryRequired`-journalveld legt vast dat deze handmatige
controle nog afzonderlijk moet worden aangetoond en geeft haar nooit zelf vrij.

De native `captureId` is uniek per UE-proces. Zowel een gewijzigde capture-ID,
een gewijzigde adaptersessie als een expliciet niet geladen resultstate maakt
herladen van dezelfde private voorbereiding noodzakelijk. De adapter leest
uitsluitend het bestaande private packet terug, controleert canonieke ronde,
doelstap, epoch, winnaar, seed, duur en fingerprint, en valideert het bestaande
artifact met SHA-256 en exact aantal frames. Er wordt geen generator opnieuw
gestart en geen winnaar geloot.

Een nog verborgen voorbereiding wordt bovendien via de bestaande private
presentation-route opnieuw door de server bevestigd. Bij gewijzigde inhoud
stopt het herstel. Een reeds officieel vrijgegeven resultaat gebruikt zijn
behouden canonieke voorbereiding en de huidige publieke resultaatprojectie.
Na laden krijgt de volgende presentatiecue expliciet `mode:restore`, waarmee
Unreal het eindbeeld toont. `mode:start` en een tweede winnaaranimatie blijven
uit. Zonder officiële vrijgave blijft de geometrie verborgen. Het eindframe
mag volgens het originele podiumscript nul zichtbare meshes hebben; controleer
ook de juiste winnaarcaption, frame-index en geometriehash.

Als meerdere behouden voorbereidingen bij dezelfde epoch ambigu zijn, kiest
de adapter niet automatisch een resultaat. Dan is afzonderlijke operatorreview
nodig. Bij veranderde manifests, corrupte geometrie of een onjuiste native
receipt wordt evenmin een tolerantere fallback bedacht. Een echte inhoudsfout
blijft fataal; alleen ontbrekende native ontvangst is herstelbaar.

Herhaalbare lokale controles:

```sh
node --test tests/vlampie-v5-adapter.test.mjs
pnpm exec eslint scripts/vlampie-v5/adapter.mjs tests/vlampie-v5-adapter.test.mjs
```

De adaptergroep bevat een daadwerkelijk gestart Node-CLI-kindproces met echte
private IPC-bestanden en een expliciet gesimuleerde ontvanger. Geen UDP,
LiveKit, echte deelnemers of providers zijn bij deze hersteltests gebruikt.
Voor de echte stagingproef: leg vooraf serverstand, bron, holds, huidige
`captureId`, native modulehash en resultaatfingerprint vast; herstart alleen
het aangewezen UE-proces na Go; controleer de nieuwe capture-ID, dezelfde
voorbereiding, `restore`, nul herhaalde audio/animaties en afzonderlijk opnieuw
ontvangen beeld. Een geslaagde protocoltest vervangt dat bewijs niet.
