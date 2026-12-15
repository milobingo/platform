# Besloten V5-belproef met echte browsers en synthetische technische audio

De tools accepteren uitsluitend de drie vaste stagingfixtures in `scripts/vlampie-v5/private-fixture-targets.mjs`: de eerste proef `e3a59cb6-f6f5-4a92-aad8-24561316915c`, de afzonderlijke herkansing `c71bcd73-bc2b-4e05-b98a-34fc8b844a40` en Plingo-herhaalfixture R3 `02704d1c-297c-473c-8765-0315e8a56f3d` met marker `c75ab121-9c3e-4c85-9d8a-7e7dc119ddc5`. Iedere show moet bij zijn eigen vastgelegde marker horen. Alle drie gebruiken dezelfde fictieve eigenaar en twee vastgelegde account-/profiel-ID's. De eigenlijke gebruikersroutes blijven in gebruik: toestemming in de gezinsapp, echte microfoon- en LiveKit-preflight, dezelfde regie, privéruimte, bewuste live-overgang en gecontroleerde terugkeer. De toonbestanden vertegenwoordigen volwassen technische testclients. Er worden geen echte deelnemers gebeld, AI-sessies gestart of mails/pushberichten verstuurd.

R3 heeft één nieuwe Plingo-vollekaartronde en vier nieuwe codes; de eerdere
show-, uitslag- en kaarthashes van R1 en R2 blijven behouden. De private hostroot
is `/var/lib/milobingo-v5-private-broadcast-r3`, de GPU-runtime
`/tmp/vlampie-v5-staging-broadcast-20261215-r3` en het beschermde configuratie-ID
`staging-vlampie-v5-broadcast-r3-2026-12-15`. Het pakket is verzegeld maar op dit
controlepunt nog niet als stagingconfiguratie gedeployd. De targetguard en
voorbereide helpers bewijzen geen R3-belproef; de bestaande R2-privé-/retourbewijzen
blijven afzonderlijk gelden. Zie [de Plingo-herhaalproef](VLAMPIE-V5-PLINGO-HERHAALPROEF.md).

De opdracht is gereed als reproduceerbaar gereedschap. Alleen daadwerkelijk opgeslagen stagingmetingen mogen als uitgevoerde mediaproef worden gerapporteerd. De lokale tests van validators, de numerieke analyser en gesimuleerde DOM-tracks zijn geen staging-, WSS-, OBS- of hardwarebewijs.

## Voorwaarden

Gebruik de echte aangemelde regiebrowser en beperkte transports uit [de uitslagdriver](/home/codex/repos/milobingo/.local/vlampie-v5-platform/docs/VLAMPIE-V5-UITSLAGDRIVER.md). Laat die browser actief publiceren; de belproef claimt geen producer, neemt geen regie over en maakt geen tweede audio-eigenaar. Start na een volledig afgehandelde technische uitslag, bij `goalWon`, handmatige pauze en een werkelijk ontvangen 2D-programma. Houd de ronde en kaarten daarna gelijk gedurende beide gesprekken.

De regiebrowser moet vanaf het starten het eigen synthetische `997 Hz`-microfoonbestand gebruiken via `private-regie-session.mjs` en `syntheticAudioFile`. De twee gezinsbrowsers krijgen automatisch hun eigen `1433 Hz`- en `1877 Hz`-bestanden. Het zijn echte Chromium-microfooncaptures via de bestaande `getUserMedia`/SDK-keten; er wordt geen `connectionChecked` of media-heartbeat vervalst. Ruisonderdrukking kan de tonen verzwakken: de proef controleert het werkelijk ontvangen spectrum en stopt bij onvoldoende positief bewijs.

Voor live zijn de bestaande vaste Vlampie-belteksten en effecten in de gewone audiobank nodig. Een ontbrekend fragment blijft een open proef en kan het gesprek veilig laten sluiten. Dit gereedschap schrijft geen cachemanifest, bereidt geen synthetische providerclip voor en opent geen alternatieve audioketen. Tijdens retourcontrole speelt de bestaande regiehandeling `bridge.testSound()` haar neutrale drieklank daadwerkelijk via de bestaande programmamix. Een stil audiotrack met een `playing`-vlag is onvoldoende voor een geslaagde retourmeting.

## Privéconfiguratie en browsers

Maak een eigen configuratiebestand met modus `0600`. Alle bestanden blijven eigendom van de uitvoerende gebruiker. Gebruik een nieuwe eigen werkmap met modus `0700`. Neem de marker, generatie, profiel- en account-ID's over uit uitsluitend het bestaande rootjournal en de eigen fixture. De oorspronkelijke 2D-fixture `a85974aa-534f-4598-9509-1de85e7e272f` en alle gewone shows worden geweigerd. De herkansing wijzigt of verwijdert geen eerdere uitslag, callhistorie of kaarten. Geef per gezin opnieuw normale toestemming voor de nieuwe show en herhaal de technische controle in de nieuwe browsercontext; kopieer geen eerdere showtoestemming.

```json
{
  "version": 1,
  "origin": "https://milo-staging.dgwebservices.nl",
  "gameId": "c71bcd73-bc2b-4e05-b98a-34fc8b844a40",
  "ownerId": "23258f80-b4b4-490b-84a3-81cf5ae0416e",
  "fixtureMarker": "<marker uit eigen rootjournal>",
  "generation": 1,
  "expiresAt": 0,
  "workDirectory": "/private/v5-calls",
  "regieBrowserFile": "/private/v5-regie/browser.json",
  "receiverMetricsFile": "/private/v5-receiver-metrics.json",
  "families": [
    {"accountId":"<fictief account A>","profileId":"<profiel A>","name":"Proefkind A","storageStateFile":"/private/browser-state-gezin-1.json"},
    {"accountId":"<fictief account B>","profileId":"<profiel B>","name":"Proefkind B","storageStateFile":"/private/browser-state-gezin-2.json"}
  ]
}
```

Stel de actuele echte generatie in en kies `expiresAt` hoogstens één uur vooruit en binnen de bestaande machtigingen. Alleen de afzonderlijke regiebrowser en lokale Auth-cookie-export van de exacte private fixtures kunnen voor de koude Unreal-herstarts maximaal twee uur blijven bestaan. Dit wijzigt geen Auth-JWT, serververval, producerlease of enginegrant. Normale serververificatie en SSR-refresh blijven bepalend; de oorspronkelijke 2D-fixture behoudt dertig minuten. De voorbeeldwaarden met haakjes, generatie `1` en verloop `0` geven geen toegang. Maak gezinsstatussen uitsluitend via de bestaande `auth-browsers`-helper. Houd eigenaarssessies en gezinscookies op de ontwikkel-VPS. Kopieer deze nooit naar de GPU-machine.

Bouw en controleer vanuit de lockfileomgeving:

```sh
node --test tests/vlampie-v5-call-probe.mjs
node_modules/.bin/esbuild scripts/vlampie-v5/private-call-probe-cli.mjs --bundle --platform=node --format=esm --packages=external --outfile=/private/v5-call-probe.mjs
node /private/v5-call-probe.mjs clients /private/call-config.json
```

De oorspronkelijke fixturefactory had de twee fictieve gezinsdocumenten zonder `onboardingComplete` aangemaakt. Voor uitsluitend deze exacte fixture kan root vóór de eerste clientstart de beoordeelde helper `fixture.mjs prepare-families` uitvoeren. Deze valideert de twee bestaande profielen en vier boeklinks en zet alleen `onboardingComplete` en een fictieve `ownerName`. Zij verandert geen profiel, leeftijd, kaart, spelstand of beltoestemming en roept geen mailpad aan. De gewone onboardingroute wordt voor deze no-mail-proef niet gebruikt, omdat die wel een welkomste-mail voorbereidt. Andere shows en de oude fixture worden door deze actie geweigerd.

Laat `clients` op de ontwikkel-VPS actief. Deze opent echte desktop- en mobiele gezinsweergaven, controleert hun eigen account en gekoppelde boekje en schrijft alleen private browserendpoints. Een herstart gebruikt een nieuwe werkmap; bestaande toonbestanden of actieve locks worden niet overschreven.

Voor de belproef draait op de ontwikkel-VPS één extra gewone LiveKit-kijker. De bestaande ontvanger op de GPU-machine blijft eigenaar van zijn eigen native/compositor-ontvangstbewijs. Er is geen tunnel of nieuwe netwerkroute nodig en geen eigenaarssessie gaat naar de GPU-machine. De kijker gebruikt de bestaande `ProgramBroadcastController`, dezelfde twee serverbenoemde programmatracks en een vooraf via de normale serverroute uitgegeven kijkertoken. Hij publiceert geen track of data, voert geen compositor-ACK uit en kan geen token maken of vernieuwen.

Een vers kijkertoken kan expliciet via de gewone toegestane route worden aangevraagd met `node scripts/vlampie-v5/private-call-probe-cli.mjs viewer-token /private/call-config.json`. De helper gebruikt alleen het bestaande fictieve A-account, controleert de normale sessie en subscribe-only roomrechten en schrijft de volledige response naar `workDirectory/viewer-session.json` met modus `0600`. Hij claimt geen producer, krijgt geen providerkey en voert geen automatische vernieuwing uit. Laat root alleen dit beperkte credential versleuteld overdragen wanneer de bestaande GPU-ontvanger een nieuw token nodig heeft; eigenaarssessies blijven op DEV.

Maak een afzonderlijke configuratie met modus `0600`; `workDirectory` bestaat met modus `0700`. Neem de gewone volledige kijkertokenresponse over als `viewer` en vul uitsluitend het fictieve kijkersaccount in. Gebruik `expiresAt = min(exp uit JWT × 1000, nu + 110.000)`. Het credential mag maximaal 125 seconden geldig zijn; het proces is voor elke belproef aanvullend op maximaal 110 seconden begrensd en stopt altijd uiterlijk op zijn ingestelde tokenverloop.

```json
{
  "format": "vlampie-v5-call-receiver-v1",
  "origin": "https://milo-staging.dgwebservices.nl",
  "ready": true,
  "testOnly": true,
  "realParticipants": 0,
  "gameId": "e3a59cb6-f6f5-4a92-aad8-24561316915c",
  "generation": 1,
  "fixtureMarker": "<marker uit eigen rootjournal>",
  "viewerAccountId": "<fictief kijkersaccount>",
  "expiresAt": 0,
  "workDirectory": "/private/v5-call-receiver",
  "metricsFile": "/private/v5-call-receiver/metrics.json",
  "viewer": "<volledige normale kijkertokenresponse als object>"
}
```

```sh
node scripts/vlampie-v5/private-call-receiver.mjs /private/receiver-config.json
```

De kijker schrijft werkelijke afspelende programmatracks, hun RMS en spectrum en de gedecodeerde videovoortgang iedere 200 ms rechtstreeks naar het lokale meetbestand. Wijs `receiverMetricsFile` van de belproef naar deze `metrics.json`; bestanden ouder dan twee seconden worden geweigerd. Hij controleert het ontvangstrecht, de exacte room en tracknamen en blokkeert cookies, publicatierechten, HTTP-schrijfacties, andere showrooms, HLS en andere servicepaden. Er is geen fysieke OBS-claim. Zodra echt gedecodeerd beeld en afspelende audio beschikbaar zijn, bewaart de kijker een afzonderlijk gecodeerde WebM van uitsluitend de twee ontvangen programmatracks. De originelen veranderen niet; alleen opnameklonen worden na afloop gesloten. Geserialiseerde chunks gaan naar een eigen bestand met modus `0600`, met een grens van 20 MiB en maximaal 110 seconden. Het private `report.json` vermeldt pad, werkelijke bytes, SHA-256 en duur; de opname bewijst geen ontbrekende beltekst. Bij afloop wordt alleen zijn eigen browser gesloten en het actuele meetbestand verwijderd. Vraag voor een volgende meetfase via de gewone toegestane route een nieuw kort kijkertoken aan en start opnieuw; bijvoorbeeld één vers token voor A en één voor B. Een verlopen ontvanger mag nooit als actuele ontvangst gelden.

De regie-, programma- en gezinshelpers gebruiken Chromium met `--remote-debugging-address=127.0.0.1 --remote-debugging-port=0`. De private `browser.json` bevat `cdpEndpoint`, uitsluitend een eigen loopbackadres met de werkelijk toegewezen poort. De helper leest die poort uit `DevToolsActivePort` binnen de eigen afgeschermde Chromium-tempmap, met begrensde controles. De proef verbindt via CDP: een tweede gewone Playwright-WebSocketverbinding krijgt een lege, geïsoleerde context en kan deze bestaande documenten niet observeren. Een ontbrekend CDP-veld wordt geweigerd. De echte lokale Chromium-regressie bevestigt dat het sluiten van de CDP-observer de oorspronkelijke pagina en eigenaar niet sluit.

## Uitvoeren per veilige checkpoint

Voer de onderstaande acties vanuit dezelfde ontwikkelomgeving uit. Iedere aanroep gebruikt dezelfde browserdocumenten en normale UI-controller; de app bewaart alle serverstatus. De lokale `call-probe.json` is alleen een meetjournal. Fouten veroorzaken geen automatische herstart, handmatige retourbevestiging of vrijgave.

```sh
node /private/v5-call-probe.mjs inspect /private/call-config.json
node /private/v5-call-probe.mjs setup /private/call-config.json
node /private/v5-call-probe.mjs baseline /private/call-config.json
node /private/v5-call-probe.mjs prepare-a /private/call-config.json
node /private/v5-call-probe.mjs ring /private/call-config.json
node /private/v5-call-probe.mjs answer /private/call-config.json
node /private/v5-call-probe.mjs private /private/call-config.json
node /private/v5-call-probe.mjs stage /private/call-config.json
node /private/v5-call-probe.mjs agree /private/call-config.json
node /private/v5-call-probe.mjs live /private/call-config.json
node /private/v5-call-probe.mjs choice /private/call-config.json
node /private/v5-call-probe.mjs thank /private/call-config.json
node /private/v5-call-probe.mjs return /private/call-config.json
node /private/v5-call-probe.mjs confirm-return /private/call-config.json
node /private/v5-call-probe.mjs release-hold /private/call-config.json
```

Herhaal daarna vanaf `prepare-b` dezelfde reeks. Er is hoogstens één voorbereidingspoging per vast gezin in het journal; opnieuw uitvoeren kiest geen ander profiel. `private` vereist dat de regie de geselecteerde gezinstoon ontvangt en het gezin de regietoon ontvangt, terwijl de werkelijke programmaontvanger beide tonen mist. Pas na die meting wordt `stage` toegestaan. `live` vereist de gekozen gezinstoon in de werkelijke programmaontvanger, afwezigheid van de regietoon en van de andere familie en geen eigen toon in het retourgeluid van de beller. De tweede beller mag nooit de eerste gezinstoon meekrijgen.

Wanneer de vaste belspraak ontbreekt, is uitsluitend voor A één begrensde technische poging toegestaan: vervang `live` door `live-muted`. Het meetjournal legt die poging vóór de eerste serveractie vast. De helper voert alleen de gewone `go-live` uit en daarna één gewone `ai-mute {muted:true}` als de livefase werkelijk bevestigd is. Hij verandert geen poll-, gereedheids-, audio- of fallbackregel. Alleen acht seconden echte livefase met op iedere meting `aiMuted=true`, behouden belblokkade en juiste ontvangen spectra gelden als gedempte transportproef. Bij een gewone cachefout die de oproep afsluit wordt niet opnieuw geprobeerd. Presentatortekst, naamuitspraak, keuze en afsluitspraak blijven expliciet open; gebruik daarna de gewone `finish` indien nog nodig en de gemeten retourroute. B doorloopt uitsluitend privé → `finish` → retour en krijgt geen geforceerde livepoging.

`choice` gebruikt de normale gezinskeuze voor sterren en wacht op de bestaande voorbereide begroeting. `thank` wacht op de voorbereide afsluiting en gesloten resources. Ontbrekende clips of mislukte media houden die controle open. `finish` of `cancel` kan als bewuste gewone veilige afsluiting worden uitgevoerd; dat bewijst geen geslaagde voorbereide afsluittekst.

`return` wacht op gesloten gespreksbronnen en nieuw gedecodeerd beeld na het gesprek. Alleen wanneer de normale snapshot geen livegesprek meer bevat, voert de bestaande regie `bridge.testSound()` uit. De uitvoer moet zelf haar bestaande test-ACK `played` geven, terwijl gezin én externe ontvanger nieuwe videoframes, echt afspelende programmatracks en positieve audio-energie meten. Pas daarna gebruikt de proef de expliciete technische gezinsbevestiging dat de gewone programmaweergave weer zichtbaar en hoorbaar is. De regie bevestigt afzonderlijk met `confirm-return`; de blokkade blijft tot `release-hold`. Die laatste actie mag alleen bij de vooraf afgeronde prijsstap en handmatige pauze, met ongewijzigde getrokken nummers. De proef vraagt nergens een nieuwe bal.

## Beoordeling van de bestaande neutrale bankbestanden

Studiomuziek en Pauzemuziek zijn echte meegeleverde MP3-bestanden van elk 145.196 bytes. Hun SHA-256 is respectievelijk `f967067665e18a65bdde4df1cd7156aa3d82314b3d5f975b3e5dbe4624939996` en `06f855587d49a04550d1394256d1addcffb90c603837af3da81bf314a3293bcc`. Een lokale Chromium-decodercontrole op 15 december 2026 bevestigde bij beide 12,00 seconden, stereo, 44.100 Hz, met RMS respectievelijk 0,06571 en 0,06351. De oorspronkelijke catalogusduur is circa 12,06 seconden; gebruik bij afspelen altijd de echte decoderinformatie. Deze lokale controle is geen stagingprogramma- of ontvangstbewijs.

De normale import- en afspeelroute is Media → bankbestand → Importeer privé → bestemming Programma → Klaarzetten → Inladen in uitzendvenster → TAKE media. Importeren controleert bytes en SHA-256 en gebruikt de bestaande beveiligde upload. De bestaande mediaregels houden TAKE echter tegen bij een handmatige pauze én tijdens elke belblokkade, inclusief retour. Een van deze bankbestanden gebruiken voor retour-RMS zou dus het bestaande beleid moeten veranderen of een hold onterecht moeten verwijderen. Daarom doet deze proef dat niet. De gewone drieklanktest mag pas na sluiting van de call-audio en gebruikt dezelfde bestaande programma-gain, analyser en uitgang; zij vervangt nooit een ontbrekende beltekst.

## Bewijs en grenzen

Het meetjournal vermeldt per gesprek de call-ID, stappen, meetduur, werkelijk ontvangen track-ID's, video-voortgang, RMS en windowed-DFT-amplitudes van de drie bekende tonen. Minimaal acht waarnemingen gedurende drie seconden en aantoonbare positieve kalibratie zijn nodig. Een ontbrekende of verouderde externe ontvanger stopt de meting. Gepubliceerde tracks, native ACK's en alleen verstreken tijd zijn geen ontvangstbewijs.

Bewaar daarnaast een echte programma-opname voor de verstaanbaarheid van de voorbereide presentator, naamoverdracht en gekozen effect. De spectra bewijzen audiotransport en isolatie, geen verstaanbare uitspraak of fysieke luisterbeleving. Deze softwareproef bewijst evenmin fysieke OBS, Chromecast, AirPlay, een echte microfoon/koptelefoon of twee volledige showrepetities. Rapporteer die onderdelen afzonderlijk als open zolang ze niet daadwerkelijk zijn uitgevoerd.

Sluit bij afronden uitsluitend de eigen gezinsbrowserkeeper en observer. De bestaande regiebrowser, compositor en game blijven van hun oorspronkelijke operator. Bij een procescrash blijft de serverblokkade bestaan. Controleer het normale regiescherm en volg de bestaande retour-/herstelroute; een lockbestand verwijderen is geen retourbewijs.

## Uitgevoerde stagingproef op 15 december 2026

Release `49586743859-1` (`7b8d0ee`) is met twee fictieve gezinnen via de normale microfoon- en echte LiveKit-preflight gecontroleerd. De eerste A-oproep is daarna normaal voorbereid en aangenomen. De speler publiceerde zijn technische microfoon in de besloten kamer, maar de client sloot die verbinding meteen veilig af met `Illegal invocation`. Er is daarom geen geslaagde privé- of live-audio-isolatiemeting; B en de voorbereide belspraak blijven open.

De fout zat in de standaardtimers van `LiveKitMedia`: een bewaarde `window.setInterval` werd als methode van het mediaobject aangeroepen. Chromium weigert die receiver. De wrapper behoudt nu de juiste globale receiver, ook bij `clearInterval`. De regressie `node --test tests/livekit-native-timers.test.mjs` gebruikt echte Chromium-timers en een lokale SDK-stub om verbinden, microfoon, herhaalde heartbeats, afsluiten en opnieuw verbinden te controleren. Deze test draait in CI na de Chromium-installatie. De lokale SDK-stub is geen bewijs van een gerepareerd staginggesprek; dat vereist een nieuwe release en herhaling.

De echte retour van A is wel geslaagd: na gesloten gespreksbronnen ontving het gezin nieuw 720p-beeld en het echte programma-testgeluid. Een afzonderlijke gewone LiveKit-kijker op de ontwikkel-VPS bevestigde tegelijk nieuwe frames en positieve audio-energie. Beide technische gezins- en regiebevestigingen volgden vóór de bewuste vrijgave van de belblokkade; de 24 nummers en handmatige pauze bleven behouden. De afzonderlijk gecodeerde opname bevat circa 84 seconden werkelijk ontvangen programma. Het sanitaire rapport staat in `verification/vlampie-v5-vervolg/2026-12-15/calls/staging-call-a-recovery.json`.

Twee meettoolproblemen zijn eveneens opgelost: Playwright moet de esbuild-module als `Buffer` ontvangen, en een bestaande incognito pagina wordt via haar normale `fetch` gebruikt omdat de CDP-defaultcontext geen betrouwbare gezinscookiejar biedt. Dit verandert geen appauthenticatie, mediarechten, spelregels of serverstatus. De opname en retour bewijzen geen fysieke OBS, tv, voorbereide spraak of succesvol privé-/livegesprek.

Na het volledig afronden van A kwam bij een nieuw uitzenddocument een tweede appfout aan het licht: de opgeslagen afgeronde oproep verwees nog naar het vorige outputclient-ID. De belstatus-GET antwoordde daarop met 403, waarna de OBS-client de volledige machtiging introk en het uitzendbeeld verloor. Een nieuwe, normaal bevoegde uitvoer krijgt nu uitsluitend voor volledig afgesloten historie `call:null`. Hiervoor moeten `completed`, gesloten resources, vrijgegeven callhold en afwezigheid van spelblokkades vaststaan. Schrijfhandelingen, een actieve of ongesloten oproep en bestaande holds blijven beschermd door de oorspronkelijke outputbinding. `node --test tests/check-obs-access.mjs` controleert de echte capability-handler samen met `obsFetch`: deze historische leesactie houdt de link geldig en wijzigt geen spel, call of output; een echte intrekking blijft de uitvoer meteen blokkeren. De wijziging vereist nog uitrol en een echte stagingherhaling voordat herstel van het uitzendvenster als geslaagd mag worden gemeld.

De afzonderlijke R2-show is op 15 december met generatie 2 alleen op bestaande audiovoorbereiding gecontroleerd. De gewone regie-POST naar `show-audio` blijft terecht onder de private providerblokkade vallen. De normale read-only OBS-GET in het bestaande, beperkt gemachtigde uitzenddocument antwoordde met 200 en toonde 105 vaste fragmenten, waarvan geen gereed. Alle tien `LIVE_CALL_LINES` bestaan als Vlampie-items met hun huidige cliphash, maar hebben `ready:false` en geen opgeslagen duur. Er zijn geen aangepaste beltekstbindings. Het exacte rapport staat in `verification/vlampie-v5-vervolg/2026-12-15/calls/r2-fixed-call-speech-readiness.json`.

Deze controle heeft geen fragment aangevraagd of gegenereerd, geen cache geschreven en geen toestemming of oproep gewijzigd. Begroeting, winnaarstekst, keuze, aftellen, bedanken en fallbackspraak blijven open voor een echte voorbereide liveproef. De bestaande bankbestanden krijgen geen andere tekstidentiteit om die controle te passeren. Een volgende technische proef kan wel de echte privéverbinding, gescheiden audiotracks, verbindingsverlies en normale bevestigde terugkeer testen; die resultaten moeten afzonderlijk worden vastgelegd.


## Werkelijke R2-herhaling en afsluiting

De afzonderlijke R2-show `c71bcd73-bc2b-4e05-b98a-34fc8b844a40`, generatie 2, is op 15 december 2026 tussen 19:53 en 19:58 UTC opnieuw via de normale bestaande belbediening getest. Beide fictieve gezinnen hadden daarvoor de echte microfoon- en LiveKit-WSS-controle uitgevoerd en hun eigen toestemming voor deze show gegeven. De twee technische microfoons gebruikten 1433 en 1877 Hz, de regiemicrofoon 997 Hz. Er zijn geen echte kinderen, berichten, OpenAI-aanvragen of gewijzigde speluitslagen gebruikt.

Vóór de oproepen is het werkelijk laatste nummer 72 via de normale Media-bank geïmporteerd, op SHA-256 gecontroleerd, in de bestaande uitvoer voorbereid en bewust met TAKE afgespeeld. De uitvoer bevestigde `ready`, daarna daadwerkelijk `ended` op 1,076208 seconden. Een gezinsplayer en een onafhankelijke gewone LiveKit-ontvanger maten positieve programma-audio. Dit is een bestaande nummerclip; hij is niet als ontbrekende beltekst aangemerkt. Een eerste gewone import kreeg CAS-409 en wijzigde geen uitzending; één normale UI-herhaling slaagde. De handmatige pauze werd na afspelen hersteld met dezelfde 24 nummers, laatste nummer 72 en zonder mediahold. Het bewijs staat in `calls/r2-last-number72-programme-before-calls.json` onder de verificatiemap.

A en B hebben daarna allebei een echte besloten verbinding met tweerichtingsaudio doorlopen. Regie ontving alleen de gekozen gezinstoon; het gezin ontving de regietoon zonder eigen of andere gezinstoon. De onafhankelijke ontvanger van de programmamix bleef nieuw beeld ontvangen en ontving geen van de drie privétonen. Per richting en gesprek zijn zeventien spectra over circa vijf seconden beoordeeld. De gerichte meetrapporten zijn `calls/r2-call-a-actual-private-return.json` en `calls/r2-call-b-actual-private-return.json`.

Na gewone `finish` werden de resources gesloten. Nieuw ontvangen programma-beeld en het echte neutrale testgeluid zijn vervolgens bij zowel het terugkerende gezin als de onafhankelijke ontvanger gemeten. Pas daarna volgden de expliciete technische gezinsbevestiging, de aparte regiebevestiging en de bewuste vrijgave van de belhold. Bij A liep de eerste retourpoging één gezins-poll voor: regie had al `returning`, terwijl het gezin nog `backstage` zag. `resumeVideo` weigerde terecht. De hold bleef staan; de gewone retour is na ontvangst van de echte nieuwe fase alsnog met volledige meting geslaagd. Er is geen guard aangepast.

Een begrensde CDP-pakketverliesopdracht bij uitsluitend het fictieve gezin B werd door Chromium geaccepteerd, maar onderbrak het werkelijke LiveKit-verkeer niet: de tonen bleven aantoonbaar ontvangen en de media bleven verbonden. Dit is daarom **geen geslaagde netwerkverlies-/herstelproef**. De regel is verwijderd en B is normaal veilig afgesloten. Een echte onderbreking en herstel blijven open. Er is in deze herhaling geen live- of live-muted poging gedaan; alle tien ontbrekende voorbereide belteksten, live-uitzendgeluid, keuze en voorbereide afsluitspraak blijven afzonderlijk open.

Om 19:58:49 UTC waren beide oproepen `completed`, resources gesloten en holds bewust vrijgegeven. De canonieke status bleef 2D, handmatig gepauzeerd, `goalWon`, dezelfde 24 nummers en geen pending bal, meldvenster of resultaatblokkade. Alle eigen gezins- en ontvangstbrowserprocessen zijn normaal gestopt; hun CDP-metadata is verwijderd. Er bleef geen gezins-presencekeeper achter. De bestaande regiebrowser en publisher zijn daarbij niet gewijzigd. `calls/r2-calls-safe-closed.json` bewaart de eindstatus. De afzonderlijke werkelijk ontvangen programma-opnamen zijn met SHA-256 vastgelegd in beide belrapporten; het zijn softwareopnamen van ontvangen tracks, geen fysieke OBS- of tv-proeven.


De normale R2-`close-broadcast` is om 20:03:12 UTC bevestigd: uitzending gestopt, compositor-, OBS- en enginemachtiging ingetrokken, programma op 2D. De eigen Pod-publisher was om 20:03:21 UTC vanzelf schoon beëindigd en had geen browsermetadata of publisherlock meer. De geplande nieuwe uitvoer op dezelfde R2-historie is niet gestart: deploy `49633851146` was mislukt en de vereiste nieuwe releasegezondheid was niet bevestigd. Die runtime-regressie blijft daarom open; de gerichte geautomatiseerde handler-/clienttests zijn geen vervanging. `calls/r2-private-broadcast-shutdown.json` legt afsluiting en die beperking vast. Regie- en nativeprocessen worden afzonderlijk door hun oorspronkelijke operator gesloten.
