# R3 · presentatoraudio en afgeschermde meetpoorten

Dit is bronvoorbereiding voor de afzonderlijke fictieve show
`fe57ac30-6154-4f65-8c5a-59709715438b`, marker
`b2a9ee00-4733-4992-b3c3-497dc70d7112`. Bij schrijven is er **geen uitgegeven
R3-runtimebinding**. De centrale scope bevat daarom geen R3-generatie of
vervaltijd. De nieuwe modules weigeren actieve uitvoering totdat de werkelijke
nieuwe uitgifte en gewone regieovername afzonderlijk zijn vastgelegd.

De bestaande R2-modules, oorspronkelijke audiobestanden, journals en
ontvangstbewijzen blijven behouden. De nieuwe modules gebruiken eigen
`rehearsal-r3-*`-paden, nieuwe journals en `full-runtime-r3`. Geen voltooid
R2-showmoment, gesprek, goedkeuring, opname of klokmeting wordt een R3-resultaat.

## Bestaande spraak veilig hergebruiken

De 24 oorspronkelijke R2-provider-WAV's en hun begrensde buitenstilte zijn
opnieuw volledig offline gecontroleerd. Iedere niet-nul sample bleef exact
behouden; er is geen versnelling, versterking, resampling of interne montage.
De bestaande marge van 300 ms, maximale gespreksduur van 45 seconden, volledige
visuele duur van 9/6 seconden en bedieningsreserve van 15 seconden blijven
gehandhaafd. De vier gemeten routebudgetten zijn 40,454 / 38,421 / 42,696 /
39,694 seconden. Dit is broncontrole, geen nieuwe afspeel- of luistergoedkeuring.

`rehearsal-r3-call-reuse.mjs` pinnt de onveranderde oorspronkelijke documenten:

| Document | Canonieke SHA-256 |
| --- | --- |
| R2 `original-bank.json` | `c5d24d3a5f18b02bd41514938815111acdb29d3e2b8efe42fef9928bf1ad0488` |
| R2 `trimmed-proof.json` | `50ab6aac9d34b32d5b96ceac1cdb78c545835464187503ba884ded56f2df420d` |

Na werkelijke uitgifte, beschermde appuitrol en gewone voorbereiding:

1. Maak uitsluitend de nieuwe R3-show gereed, gepauzeerd met nul ballen en
   uitslagen. Gebruik de gewone expliciete audiovoorbereiding om de ongewijzigde
   cache te lezen. Meet werkelijk hoeveel fragmenten zijn hergebruikt en nieuw
   gegenereerd; neem nul provideraanvragen niet vooraf als feit aan.
2. Maak een private importconfiguratie voor
   `rehearsal-r3-call-import.mjs <config.json> --apply`. Gebruik de daadwerkelijk
   uitgegeven R3-binding, bestaande eigenaarspagina en een nieuwe map
   `full-runtime-r3/call-audio-reuse-attempt1`. `sourceDirectory` wijst naar de
   bewaarde R2-map `full-runtime-r2/call-audio-silence-attempt1`.
3. De helper controleert eerst alle 24 bronbestanden en actuele tekst/stemtuples.
   Daarna gebruikt hij uitsluitend de gewone media-upload en `call-bind` van de
   **nieuwe R3-show**, met nieuwe duurzaam opgeslagen request-ID's. Hij keurt
   niets goed en speelt niets af. Een onzekere eerdere mutatie wordt niet
   automatisch opnieuw uitgevoerd.
4. Stel in de nieuwe volledige configuratie `trimmedCallProofFile` in op de
   nieuwe `trimmed-proof.json` en `trimmedCallOriginalBankFile` op
   `source-original-bank.json`. Het oorspronkelijke bronbankdocument wordt
   ongewijzigd bewaard, inclusief R2-herkomst; het wordt niet als R3-bank hernoemd.
5. Voer de gewone R3-presentatorvoorbereiding expliciet uit. Die downloadt
   opnieuw zowel de oorspronkelijke cachebytes als de werkelijk aan R3 gebonden
   importbytes, controleert alle samples, speelt alle 12 fragmenten per
   presentator volledig af en gebruikt de gewone nieuwe goedkeuringen. Daarna
   moet één gewone cacheherlezing werkelijk `newTotal: 0` geven.

De technische afspeelopnames bewijzen afspelen en gemeten audio. Ze zijn geen
menselijke beoordeling van verstaanbaarheid of stemkwaliteit. Bij gewijzigde
tekst, stemrevisie, snelheid, cachekey, SHA, bronbewijs of sample weigert de
hergebruikroute. Een legitieme nieuwe voorbereiding blijft dan nodig; de
controle wordt niet versoepeld.

## Klok, kijkrechten, HLS en telemetrie

De R3-varianten gebruiken dezelfde bestaande normale kijk- en broadcast-API's.
De kijkertokenkeeper gebruikt alleen het vaste fictieve gezin A en houdt
publicatierechten uit. Tokens, cookies en streamkeys blijven privé.

De klokcollector schrijft uitsluitend nieuwe echte NTP-pakketparen naar de
nieuwe R3-map. Oud bewijs blijft offline controleerbaar na verval, maar wordt
nooit als verse R3-klok aangeboden. De HLS-coördinator wacht op de echte
kwalificerende officiële bal en gebruikt diens eenmalige bestaande uitspraak
voor het meten van PCM. Er komt geen vervangende toon of herhaalde onthulling.
Elke decoderproef blijft maximaal 90 seconden; het tweede venster volgt de
werkelijke TAKE. Een niet gestart of niet volledig gedecodeerd venster is geen
geslaagde proef.

`build-r3-telemetry.mjs` maakt de R3-bundel met één expliciete CLI en inerte
bibliotheek-CLI's. De telemetrie gebruikt uitsluitend de bestaande TLS-proxy op
poort 19123, een nieuw privé geheim, de werkelijk eigen uitvoerpagina en
`video-native-observation-r3.mjs`. De native configuratie bevat ook de echte
`ownerId`. De route blijft alleen-lezen, verloopt op de oorspronkelijke
R3-deadline en geeft geen CDP- of besturingsroute. Start haar pas nadat de
voorgaande eigen dienst is beëindigd en de nieuwe pagina/native configuratie
daadwerkelijk bestaan.

Er zijn geen R3-auth-exportslots of eenmalige providerdiagnoses uitgegeven.
Die twee compatibiliteitsmodules weigeren uitvoering. Gewone automatische
sessievernieuwing kan onafhankelijk worden gemeten zonder een extra
handmatige verversingsronde te verzinnen.

## Uitgevoerd en open

Uitgevoerd zijn 35 eigen lokale Node-controles plus zes gedeelde bindingchecks.
Daaronder vallen synthetische PCM-regressies, onzeker-effectherstel, weigering
van een onuitgegeven scope, echte lokale HTTP-handlers met SQLite en werkelijke
subprocesscontroles van de nieuwe bundels. Twee aanvullende lokale
Chromiumproeven controleren volledig WebAudio-afspelen en JPEG-decodering met
beeldpacing. Hun peer-, capture- en HTTP-bronnen zijn expliciet synthetisch; zij
bewijzen geen staginggesprek of RTP-ontvangst. Daarnaast zijn de bewaarde 24
R2-bronparen (48 WAV-bestanden) offline opnieuw geverifieerd. Er zijn geen
provider- of stagingacties uitgevoerd.

R3-upload, nieuwe goedkeuringen, gesprekken, beeldontvangst, HLS, fysieke OBS,
Chromecast en AirPlay zijn hiermee **niet uitgevoerd**. Die worden pas op basis
van afzonderlijke werkelijke ontvangsten en opnames afgetekend.

## Afzonderlijke native-heartbeatvariant

`video-build-bridge-r3.mjs` bouwt de nieuwe `adapter-r3.mjs` in een nieuwe map.
De adapter vereist de werkelijk uitgegeven eigenaar, marker, engine, generatie
en oorspronkelijke vervaltijd vóór het lezen van een token of een aanvraag.
Een bestaande outputmap wordt niet overschreven. De Python-voorbereiding geeft
deze metadatavelden door vanuit de latere echte pairing; null-templates blijven
onuitvoerbaar.

Alleen een daadwerkelijk geobserveerde zes-seconden-timeout van een reeds
bevestigde heartbeat mag maximaal drie keer wachten: 1, 2 en 4 seconden, binnen
30 seconden en de oorspronkelijke grant. De aanvraagtermijn blijft zes
seconden. Een ACK, intrekking, vreemde generatie of onzekere eerste verbinding
wordt daarmee niet herhaald. Ook een later succesvol antwoord buiten het
30-secondenvenster wordt geweigerd vóór toepassing. Herstel gebruikt alleen een nieuw geauthenticeerd
snapshot, zonder oude bal, spraak of effect te herhalen. De gerichte controles
gebruiken geïnjecteerde tijd en lokale bundels; een werkelijke R3-netwerkstoring
is nog niet uitgevoerd.


## Volledige proefmicrofoon en afzonderlijke programmabundel

De expliciete synthetische microfoonbron speelt de **volledige** goedgekeurde
WAV af binnen de bestaande 12-secondenlimiet. De gedeclareerde bankduur moet
met de werkelijk gedecodeerde duur overeenkomen; `onended` en herstel van de
oorspronkelijke sender moeten werkelijk optreden. De eerdere technische
1,8-secondenuitsnede zou de 2,752-secondenopname voor bubbels afkappen en wordt
nu afgewezen. De grens van 45 seconden voor een livegesprek is niet veranderd.

`build-r3-programme.mjs` bouwt uitsluitend in een nieuwe map de drie aparte
programmabestanden. De nieuwe Node-ingang vereist de later echt uitgegeven
R3-scope en de exacte eigenaar, marker, build en JPEG-map. De browser gebruikt
per gedecodeerd native frame één nieuw uitzendframe, met dezelfde bestaande
uitzendmix. De bundel bevat één expliciete CLI; geïmporteerde CLI's starten niet.

Een expliciete `409 / output_proof` op een observerende poll mag maximaal drie
keer binnen vijftien seconden opnieuw de gewone autoriteit controleren en een
nieuw werkelijk ontvangen frame meten. De originele grant begrenst dit venster.
Opdrachten blijven via hun gewone pad lopen; een onzekere ACK, balcue, audio of
TAKE wordt niet herhaald. Ook na een ontvangen antwoord worden generatie,
vervaltijd en hersteltermijn gecontroleerd vóór toepassing. De echte lokale
handlerproef toont dat de spelstand, hold en huidige bron behouden blijven.

De native IPC-map staat afzonderlijk op
`/dev/shm/vlampie-v51-staging-full-show-r3-20261216/ipc`; private configuraties,
capture-ringen en JPEG's blijven in de nieuwe bestaande `/tmp`-map. De
Preview-lezer gebruikt daarom expliciet de `/tmp`-Preview-map en neemt geen
siblingpad naast de IPC aan. De afgewezen NFS-route is geen runtimepad.

De actuele bronpinnen staan in
`verification/rehearsal/r3-presenter-programme-preparation-2026-12-16-final.json`.
De eerdere voorbereidingsrapporten blijven historische, onveranderde bewijzen.


## Laatste uitvoeringscontrole

De extra handmatige netwerkproeven importeren nu afzonderlijke R3-controller- en
netwerkmodules. Zij gebruiken dezelfde origin-gebonden presentatorjournal en de
juiste R3-browserinstallatie. Oude R2-functies worden niet als R3-belroute gebruikt.
Dit is lokaal gecontroleerd; een daadwerkelijke storing is nog niet uitgevoerd.

De nieuwe expliciete `rehearsal-r3-call-cache.mjs` weigert een ontbrekende
manifestclip vóór de gewone voorbereiding. Alleen bestaande `cacheOnly`
spraakaanvragen mogen tijdens die actie door. Zij meet de werkelijke aantallen,
keurt niets goed en herhaalt geen onzekere actie. De concrete volgorde staat in
`docs/VLAMPIE-V51-R3-AUDIO-UITVOERMATRIX.md`; de laatste aanvullende bronpinnen staan
in `verification/rehearsal/r3-presenter-readiness-amendment-2026-12-16.json`.
