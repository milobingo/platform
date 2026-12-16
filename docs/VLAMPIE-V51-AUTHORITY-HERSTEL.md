# V5.1 · echte overname en actieve pagina herladen

De eerste R2-proef gebeurt **vóór AV-pairing en showstart**, op het nieuwe
afgeschermde concept. Dit is een echte regieovername en echte pagina-herlading,
maar bewijst geen bronherstel midden in een actieve uitzending. Beide condities
worden afzonderlijk gerapporteerd. De twee mislukte R1-pogingen blijven bewaard.

## Voorbereiding zonder uitzendonderbreking

Root verifieert de exacte beschermde apprelease, geeft de nieuwe vaste
R2-vervaltijd uit en opent alleen de drie bestaande fictieve accounts. Het
eerste regievenster kiest gewoon **Regie verbinden**. Noteer de werkelijk
toegekende client-ID, instance-ID en ownerbrede producer-generatie. Na R1-gen6
kan dit gen7 zijn; die waarde wordt nooit vooraf als succes ingevuld.

De helper [rehearsal-authority.mjs](../scripts/vlampie-v51/rehearsal-authority.mjs)
is inert bij import. Alleen na expliciete rootvrijgave wordt
`runV51PrepairAuthority(config)` aangeroepen. Configuratie bevat de vaste
R2-show/marker/eigenaar, stagingorigin, `realParticipants: 0`,
`syntheticFamilies: true`, `confirmOrdinaryUiTest: true`, de werkelijk huidige
`generation`/`clientId`/`instanceId`, de oorspronkelijke `expiresAt`,
`ownerBrowserFile`, twee `familyBrowserFiles` en een nieuwe private
`workDirectory`. Het concept moet nog vier boekjes, nul ballen/uitslagen/orders,
geen calls/holds, geen studiogrants en geen actieve OBS- of broadcastbron hebben.

De helper bewaart de drie oorspronkelijke CDP-metadatadocumenten en volledige
voorafgaande serverstand privé. Vervolgens:

1. Open een echt tweede venster. Controleer dat het alleen meekijkt.
2. Klik de gewone knoppen **Bewust overnemen** en **Regie overnemen**.
3. Controleer de werkelijk nieuwe producer/controlbinding en onveranderde
   canonieke spelstand. Een gewone oude-generatie-studioactie moet HTTP409
   `producer_required` geven, zonder opdracht of mutatie.
4. Herlaad het nu actieve venster werkelijk. De app maakt een nieuwe client en
   instance; de helper bevestigt opnieuw eerst de meekijkstand.
5. Neem uitsluitend met dezelfde twee gewone UI-knoppen bewust opnieuw over.
   Controleer weer de feitelijke generatie en weigering van de vorige binding.

Iedere intentie staat vóór uitvoering in het private journal. Er is geen
automatische herhaling. Bij een onduidelijk resultaat blijven de actuele
vensters staan voor diagnose; de helper geeft geen fictieve ACK of pairing af.

Na succes zijn alleen het oude eigen regievenster en de CDP-verbinding van de
helper gesloten. Het nieuwe actieve venster en beide fictieve gezinnen blijven
onder dezelfde oorspronkelijke browserkeeper leven. `final-clients/` bevat
drie nieuwe metadatabestanden met de **werkelijke finale generatie**, dezelfde
vervaltijd en gehashte metadataherkomst. Oude bestanden blijven ongewijzigd.

Root legt pas daarna deze feitelijke eindbinding als initiële R2-runtimepin
vast en start de normale voorbereiding, pairing en onafhankelijke ontvangst.
Er wordt geen bestaande SCOPES-pin, showjournal, audio-eigenaar, kaart,
uitslag of proefvervaltijd stilzwijgend aangepast.

## Eventuele bewuste continuatie na zeven films

Dit is een afzonderlijke voorbereidingsroute, niet nodig voor de eerste
bootstrap en niet automatisch actief. De helper
[rehearsal-continuation.mjs](../scripts/vlampie-v51/rehearsal-continuation.mjs)
kan uitsluitend een nieuw lokaal dossier voorbereiden nadat precies de eerste
zeven verschillende native spellen officieel zijn erkend, prijzen zijn
afgehandeld en volledige ontvangen films zijn opgeslagen. Dezelfde show moet
gepauzeerd in 2D staan, ronde3/prijsstap1, zonder pending bal, resultaat,
meldvenster, call of onafhankelijke hold.

Een echte latere overname/herlading, opnameflush en nieuwe pairing vereisen een
afzonderlijke rootvrijgave. De continuatiehelper voert die acties niet uit.
Hij weigert een actieve voorgangerwriter, controleert alle canonieke gegevens
vóór/na, hasht en bewaart de oorspronkelijke journalbytes en de opgegeven
filmbytes, en maakt een nieuw dossier met lineage-receipt. Uitsluitend
voltooide stappen en hun bestaande nonce-ID's worden geërfd. Oude
bewijsgeneraties blijven origineel; zij worden niet opnieuw afgespeeld of als
nieuwe ontvangst gelabeld. De nieuwe binding krijgt exact dezelfde show-expiry.

De receipt vermeldt expliciet
`activation: blocked-until-explicit-root-pairing-and-runtime-scope`.
Deze voorbereidingshelper wijzigt geen runtime-allowlist en autoriseert geen
publisher, token, opname of nieuwe spelhandeling. Hij vormt daarom geen
bewijs van een uitgevoerde overname tijdens de uitzending.

## Vernieuwen van bestaande gezins- en regiesessies

De gewone nieuwe aanmelding van dezelfde drie fictieve accounts staat los van
showmachtigingen. Bewaar de oude exports en breng de drie verse exports naar
een nieuwe private map. [rehearsal-auth-refresh.mjs](../scripts/vlampie-v51/rehearsal-auth-refresh.mjs)
maakt zelf geen login, account, rol, grant of scopeverlenging. De helper vereist
dezelfde daadwerkelijk gepinde R2-binding en een werkelijk gepauzeerd
checkpoint zonder reservering, open meldvenster of gesprek.

Bij een CDP-verbinding kan `page.context()` bestaande incognitotabs tonen terwijl
`newPage()` of `addCookies()` feitelijk de cookielege Chrome-defaultcontext
gebruikt. Een nieuwe tweede regietab wordt daarom met `Target.createTarget`
expliciet in de bestaande `Target.browserContextId` geopend. Cookieverversing
gebruikt `Storage.setCookies` met diezelfde werkelijk gecontroleerde
incognitocontext. Er worden geen cookies naar een andere context gekopieerd.
Vervallen chunknamen van uitsluitend dezelfde Supabase-authcookie worden
verwijderd; overige cookies blijven behouden.

Vóór en na het toepassen moeten alle drie echte `/api/auth/session`- en
`/api/player/session`-antwoorden dezelfde accountrol en kindprofielen bevestigen.
De bestaande pagina's blijven geopend. Er is geen reload of producerclaim;
controle-ID, instance, generatie, epoch, spelinhoud en proefvervaltijd blijven
behouden. Normale heartbeatverlenging van dezelfde lease mag doorgaan. De
private receipt bewaart inputhashes, cookiehashes zonder waarden, echte
doelcontext, identiteit en canonieke voor/na-controle. Een fout wordt bewaard
zonder automatische herhaling.

## Bewijs en grenzen

[vlampie-v51-authority.test.mjs](../tests/vlampie-v51-authority.test.mjs)
controleert zes gerichte scenario's: vijf lokale protocol- en bestandstests,
plus een echte geïsoleerde Chromium-proef die de defaultcontextfout reproduceert
en herstel via de oorspronkelijke incognitocontext aantoont. Opaque
`.mp4`-testbytes bewijzen alleen hashcontrole, geen decodeerbaar spel.
[vlampie-v51-auth-refresh.test.mjs](../tests/vlampie-v51-auth-refresh.test.mjs)
voegt drie controles toe, waaronder feitelijk toepassen en verifiëren van
synthetische cookies in een echte geïsoleerde Chromecontext zonder reload of
wijziging van de defaultcontext.

De echte R2-overname en herlading vóór AV-pairing zijn afzonderlijk uitgevoerd
op het nieuwe concept: gewone claim naar generatie7, bewuste tweede-tabovername
naar8, echte herlading en bewuste herstelovername naar9. Beide oude generaties
kregen aantoonbaar `409 producer_required` zonder canonieke mutatie. Dit is een
werkelijke autoriteitsproef vóór de uitzending; het bewijst geen overname of
beeld-/audioherstel midden in een actieve spelronde. De eerste mislukte
cookielege tweede-tabpoging blijft apart bewaard. De echte latere
sessieverversing wordt pas na uitvoering apart afgetekend.

## Werkelijke gewone sessievernieuwing tijdens R2

Op 16 december 2026 om 18:08:57–58 UTC zijn de drie bestaande fictieve
identiteiten opnieuw met zes gewone sessieaanvragen gecontroleerd. De
sessiemetadata was al vóór deze controle vernieuwd: regie om 18:08:43 en beide
gezinnen om 18:08:44, met respectievelijk 19:08:43 en 19:08:44 als vervaltijd.
De metadata veranderde tijdens de controle niet. Welke eerdere gewone
appaanvraag de vernieuwing veroorzaakte, is niet afzonderlijk geïnstrumenteerd.

Deze controle deed geen aanmelding, export, cookie-installatie of herlading.
Er kwam geen derde handmatige verversingsronde. De bestaande generatie9 en de
oorspronkelijke showmachtiging tot **19:11:50.363 UTC** bleven behouden.
Het [geschoonde meetrapport](../verification/rehearsal/r2-normal-session-renewal-2026-12-16.json)
bevat alleen rollen, tijdstippen, controle-uitkomsten en herkomsthashes; de
oorspronkelijke ontvangstbewijzen blijven privé.
