# Vlampie Studio Regiedeck — staging

Versie `2026.12.30.1`. Open **https://milo-staging.dgwebservices.nl/regiedeck** en kies dezelfde fictieve staging-show als op Windows. Een rechtstreekse showlink heeft de vorm `/regiedeck?game=<bestaande-show-UUID>`; er staat nooit een koppelcode in de URL.

1. Open op **Windows** de bestaande staging-regie van die show. Verbind de regie en het bestaande uitzendvenster. Behoud de bestaande Windows-/V22-adapter, OBS-bron en één programmamix.
2. Kies in de regie **Geef tablet bediening**. Meld op het **tablet** dezelfde bevoegde eigenaar aan, open **Techniek**, vul de eenmalige code in en kies **Koppel dit tablet**. De overdracht duurt maximaal twee uur. De Windows-regietab blijft open. De oorspronkelijke mobiele V5-bediening behoudt haar vijfminutenoverdracht.
3. Kies **Fullscreen** bij Techniek. Gebruik landschap. **HOME / TERUG** staat altijd linksboven; elk onderdeel is rechtstreeks bereikbaar.
4. Voor de bingo: **WACHTBEELD**, **AFTELLEN** (start, pauze of hervat) en **INTROFILM** blijven de voorfase. De teller begint op vijf minuten en start bij nul geen bingo. Reset staat bij Techniek.
5. Intro: kies INTROFILM, zet een werkelijk opgeslagen eigen video klaar bij Media, kies **INLADEN**, wacht op `ready`, kies **TAKE** en wacht op de echte `playing`-/`ended`-melding. **START BINGO** is een afzonderlijk bevestigde spelactie. Een aangevraagde, spelende of gepauzeerde intro blokkeert die start.
6. Camera: kies bij Camera’s de 2D- of toegelaten Windows-bron, kies een **PV**-shot en wacht op de bevestiging. Kies daarna **TAKE**. Native toepassing, terugmelding van de uitzendbrug en een zichtbare videofeed zijn afzonderlijke bewijzen. Zonder feed staat er eerlijk “Geen videofeed gemeld”.
7. Spelen: **VOLGENDE BAL** vraagt bevestiging en levert één officiële reservering/commit op. **BINGO / CLAIMS** toont het werkelijke meldvenster en de spelhold. De definitieve kaartcontrole, uitslagvrijgave, gesprekbediening en retourcontrole blijven op de bestaande Windows-regietafel. Een gewone hervatting verwijdert geen zelfstandige claim-, uitslag-, media- of belhold.
8. Bij twijfel: **HOLD SPEL**. **HERVAT SPEL** vraagt een bewuste bevestiging. **NOODTERUGVAL** pauzeert de officiële show en vraagt bij een actief native Program de bestaande 2D-bron op. Als het tablet geen verbinding heeft, zijn deze knoppen geblokkeerd: gebruik de bestaande Windows-regie en OBS-terugval. Windows heeft het tablet niet nodig om verder te bedienen.

Bij een onzeker antwoord staat de opdracht-ID in beeld. Controleer Bevestigingen en de officiële stand. Alleen “Controleer met dezelfde ID” herhaalt dezelfde aanvraag; reconnect of herladen voert geen nieuwe handeling uit. De opdracht is pas bevestigd na het bewijs van spelserver, Windows-adapter of uitzendvenster. Een niet bevestigde opdracht kan al gedeeltelijk zijn uitgevoerd: trek geen vervangende bal zonder de officiële stand te controleren.

Audio/jingles gebruiken opgeslagen programmacues en de bestaande uitzendmix. Het tablet maakt geen tweede audiomix. Meters, speleractivatie, cuevoorbereiding en actuele mediapositie volgen de bestaande terugmeldingen. Niet gemelde buffer- of online spelersgegevens blijven onbekend.

## Fysieke eindtest morgenochtend

De gebruiker heeft de fysieke eindtest voor morgenochtend aangegeven. Deze lijst is bewust **niet afgevinkt** op basis van softwaretests.

- [ ] Android-tablet van circa 10 inch, Chrome fullscreen, landschap: alle primaire knoppen bereikbaar en leesbaar.
- [ ] Windows-regie, V22-adapter en bestaande OBS-studio op exact dezelfde staging-show en release.
- [ ] Wachtbeeld handmatig; vijfminutenteller starten, pauzeren, hervatten en resetten; nul start geen bingo.
- [ ] Eigen introvideo inladen, echte ready-ACK, bewuste TAKE, hoorbaar programma en echt einde; geen dubbele audio.
- [ ] 2D Preview/TAKE en, alleen bij daadwerkelijk toegelaten en verbonden native studio, Windows Preview/TAKE met OBS-readback.
- [ ] START BINGO afzonderlijk; één bal na dubbele tik; ronde, bord en Windows tonen dezelfde officiële bal.
- [ ] BINGO-melding/claimhold; definitieve controle op Windows; hervatten ruimt geen onafhankelijke hold op.
- [ ] Toegelaten belmoment; hold, terugkeercontrole en expliciete vrijgave op Windows; geen automatische nieuwe bal.
- [ ] Opgeslagen jingle/audio en niveaus in echte OBS-mixer, korte proefopname en terugluisteren.
- [ ] Tablet-wifi uit tijdens idle en tijdens een opdracht; knoppen sluiten, ID blijft controleerbaar en Windows-bediening werkt door.
- [ ] Wifi terug, tablet herladen: officiële stand opnieuw lezen, geen automatische TAKE, oude audio of extra bal.
- [ ] Noodterugval bij actieve native bron; werkelijk 2D-beeld en één audio-eigenaar controleren.

Bewaar tijd, show-ID, `/api/health`-revisie, adapterbuild, echte waarneming en opnameverwijzing per test. Koppelcodes, grants, OBS-links en wachtwoorden horen niet in screenshots of dit verslag. Productie is geen onderdeel van deze proef.
