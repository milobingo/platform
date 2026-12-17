# V5.1 — counters van de afgesloten 2D-run5

De opgeslagen waarnemingen tonen ongeveer29,75 werkelijk geëncodeerde én
gedecodeerde frames/s. De lagere28,31 is de callback-/presentatietelling van
de browserobserver. Deze counters meten verschillende stappen. Het verschil
mag niet als bewezen encoder- of netwerkcapaciteitsprobleem worden beschreven.
Een stabiele30fps-presentatie is met deze proef evenmin aangetoond.

Bronbestand op de bestaande Pod:
`/tmp/vlampie-v51-programme-full-20261216/run-attempt5-closed/media-observations.json`.
Het is2.342.765bytes met SHA-256
`1e34422202dcd3e0ffc36b2749cf2e4df65d85d466d7d70537ec73cf1fc4d5f7`.
Alle977 samples zijn2D, dezelfde ontvangen videotrack, zonder counterreset.
Het venster is16december2026 **12:28:46.988–12:44:54.342UTC**,967,354seconden.
Dit is een gepauzeerde voorbereidende2D-uitzending, geen volledige bewegende
Unreal-show, capaciteitstest, fysieke OBS- of tv-proef.

## Echte afzonderlijke tellers

| Stap | Werkelijke delta | Frames/s over967,354s |
| --- | ---: | ---: |
| Compositorcanvas `sourceState.frames` |29303 |30,292 |
| WHIP-zender `outbound-rtp.framesEncoded` |28781 |29,752 |
| Ontvanger `inbound-rtp.framesDecoded` |28779 |29,750 |
| HTMLVideo `totalVideoFrames` |28779 |29,750 |
| `requestVideoFrameCallback`-waarnemingen |27381 |28,305 |

Er waren0 RTP-pakketverliezen,0 RTP-`framesDropped`,0 NACKs en één extra PLI.
Alle977 zendersamples meldden `qualityLimitationReason:'none'`; de cumulatieve
CPU-, bandbreedte- en overige quality-limitationduren bleven0. De zender besteedde
80,602seconden aan28781 frames: gemiddeld2,801ms encodewerk per frame. De
ontvangen videojitter was p50 2ms, p95 5ms, maximaal16ms. De werkelijke gemiddelde
videobitrate was ongeveer153kbit/s; deze overwegend rustige2D-voorbereiding
kwalificeert geen druk bewegend720p-kwaliteitsprofiel.

De HTMLVideo-presentatie rapporteerde632 gedropte videoframes, terwijl de
RTP-decoder0 drops rapporteerde. Er waren10 RTC-freeze-events, samen2,968s.
Tussen decoder- en callbackdelta zit1398 frames verschil. De632 HTML-drops
verklaren niet automatisch het hele verschil: de oudere callbackobserver
bewaarde geen `metadata.presentedFrames`, zodat samengevallen of gemiste
JavaScript-callbacks niet van alle daadwerkelijke presentatiedrops kunnen
worden onderscheiden. De tellers wijzen op extra verlies of onderwaarneming
**na de decodeerstap**. De precieze bijdrage van compositing, main-threadwerk,
headlesspresentatie en meetinstrumentatie is nog niet causaal bewezen.

`framesReceived`, `encoderImplementation` en `powerEfficientEncoder` ontbreken
in alle977 historische samples. Afwezig is geen nul en identificeert geen
hardware- of software-encoder. De opvolgbundel vraagt die encodervelden op;
ook dan kan een browser ze weglaten. Er is hier geen hardware-encoderconclusie.

## Eerste vijf minuten tegenover de rest

De publisherhelper bevat een extra interne VP8/Opus-MediaRecorder die na
300000ms stopt. Onderstaande knip volgt die vijfminutengrens vanaf de eerste
waarneming. De historische samples bevatten geen apart recorder-stop-event;
de vergelijking bewijst daarom geen individuele oorzaak. De eerste reeks
bevat ook de opstartfase, die in de rest ontbreekt.

| Metriek | Eerste5min:299 samples/299,613s | Daarna:678 samples/667,001s |
| --- | ---: | ---: |
| Compositorcanvasframes/s |30,299 |30,289 |
| Werkelijk geëncodeerde frames/s |29,545 |29,846 |
| Werkelijk gedecodeerde frames/s |29,538 |29,846 |
| Callbackwaarnemingen/s |27,983 |28,448 |
| HTMLVideo-presentatiedrops |242 |390 |
| Presentatiedrops/s |0,808 |0,585 |
| RTP-pakketverlies/decoderdrops |0/0 |0/0 |
| Freeze-events/duur |3/0,905s |7/2,063s |
| Gemiddeld encodewerk/frame |2,794ms |2,803ms |

Na vijf minuten stijgt de callbackfrequentie slechts circa0,47fps; hij blijft
onder de decoderfrequentie. De interne recorder als enige oorzaak aanwijzen
wordt dus niet door deze metingen gedragen. De eerste minuut alleen had28,19
gedecodeerde frames/s; het verdwijnen van opstartkosten vertekent een eenvoudige
voor-/navergelijking eveneens.

## Nauw vervolg, zonder nu de media te wijzigen

De bruikbare onderzoekslocatie is de presentatie/observatie na de decoder.
De oude helper leest eenmaal per seconde een volledige1280×720-frame terug
om alleen de tijdcodestrook te controleren. De interne bronkleurbepaling maakt
daarnaast per observatie een nieuwe720p-canvas en kopieert de volledige frame
om slechts één markerpixel te lezen. Die synchroniserende readbacks zijn een
concrete kandidaat voor meetbelasting; deze historische counters bewijzen
niet dat ze de volledige oorzaak zijn.

Een volgende geïsoleerde helpervergelijking kan uitsluitend de benodigde
1280×1-tijdcodestrook en1×1-markerpixel teruglezen, de callbackmetadata met
`presentedFrames` bewaren en decoder-, HTML-drop-, callback- en werkelijk
opgenomen unieke-framecounters apart vergelijken. Dat verandert geen
programmapixels, resolutie, kwaliteit, codec, framerate of autorisatie. Ook
de dubbele interne opname kan pas afzonderlijk worden vergeleken wanneer de
onafhankelijke echte AV-opname aantoonbaar loopt. **Geen van deze media-aanpassingen
is tijdens deze analyse uitgevoerd.** De volle ontvanger en offline unieke
opnameanalyse blijven nodig voor30fps-presentatieacceptatie.

De dataset eindigt vóór de gemelde automatische publisherstop rond12:44:55.
Hij bewijst de stopoorzaak niet. De gelijktijdige native bron bleef vers en
had0 VSM-overflows; ook daaruit volgt geen bewezen oorzaak van de stop.
De afzonderlijke lobby/epoch-/track-/scope-diagnose blijft leidend voor herstel.

## Reproduceerbaar afleiden zonder privégegevens

```bash
python3 scripts/vlampie-v51/video-counter-separation.py \
  /tmp/vlampie-v51-programme-full-20261216/run-attempt5-closed/media-observations.json
```

De daadwerkelijke afleiding staat in
`verification/vlampie-v51/native/run5-counter-separation.json`. Het rapport
bevat bronbestandhash, afleidingsscript-hash, echte eindpunttijden, alle drie
meetvensters en expliciete ontbrekende velden. Netwerkadressen, credentials,
URL's, track-ID's en deelnemersvelden worden niet overgenomen. Het script
start geen media, gebruikt geen API en verandert geen autorisatie.
Vijf gerichte tests controleren counteronderscheid, venstergrenzen, ontbrekende
velden, privacy en resets/onjuiste chronologie.
