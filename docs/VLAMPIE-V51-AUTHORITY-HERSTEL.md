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

## Lokaal bewijs

[vlampie-v51-authority.test.mjs](../tests/vlampie-v51-authority.test.mjs)
controleert vijf gerichte scenario's: scope-/AV-weigeringen, de lokale
UI-protocolvolgorde, canonieke lineage, weigering van een actieve oude writer
en feitelijke private bestandshashes/kopieën. De browserpoort in deze tests is
een uitdrukkelijke lokale double. Opaque `.mp4`-testbytes bewijzen alleen
hashcontrole, geen decodeerbaar spel. Echte stagingovername, werkelijke reload
en mediaherstel worden pas na uitvoering apart afgetekend.
