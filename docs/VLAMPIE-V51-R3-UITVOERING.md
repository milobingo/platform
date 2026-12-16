# V5.1 — werkelijke R3-uitvoering op besloten staging

Dit is een voortgangsregistratie, geen vrijgave. `approvedGames=[]`, productie,
de 490 originele Unreal-bestanden en oudere proefresultaten blijven behouden.
De volledige show, ontvangen films en storingsproeven worden pas als geslaagd
vermeld nadat hun afzonderlijke daadwerkelijke bewijzen beschikbaar zijn.

## Versies en oorspronkelijke machtiging

- Appcommit `9004aca299109d60c0a6a27adf0bc91600a889ad`;
  [beschermde staginguitrol 49880277507](https://github.com/milobingo/platform/actions/runs/49880277507),
  release `49880277507-1`, configuratie `staging-vlampie-v51-full-r3-2026-12-16`.
- Private R3-helpers zijn één keer gebouwd vanaf
  `00a359f423c6de93b6824679ca8e5b39fd0c4645`; de 177 oorspronkelijke bestanden
  en runtime-manifest zijn daarna niet opnieuw gepind of overschreven.
  Vier ontbrekende CLI-/browserafhankelijkheden zijn afzonderlijk toegevoegd
  uit dezelfde revisie, met eigen hashes en een bewijs dat de bestaande bytes
  gelijk bleven. Latere broncorrecties gelden voor volgende builds.
- Nieuwe besloten show `fe57ac30-6154-4f65-8c5a-59709715438b`, generatie 12.
  Oorspronkelijke machtiging: **16 december 2026, 19:06:36.789 tot
  23:06:36.789 UTC**. Geen verlenging of vervanging van de scope.
- RunPod `4gfnut4nr5l0xr`, Unreal 5.9 Preview 2 CL60738873,
  dezelfde B5-module `08493698fa0ea027a2f06af5f3bd62bec4d536e008f2a47ddd000bb2bd3b46a6`.
  Productie blijft op `d7d1495` / release `45229874387-1`.

## Daadwerkelijk afgeronde voorbereiding

| Controle | Status en feitelijk resultaat |
| --- | --- |
| Beginsituatie en fixture | Geslaagd: 19 bestaande spelstukken en hun revisies gelijk gebleven; één nieuwe besloten show en vier proefboekjes. Geen nieuwe accounts, rollen of bestellingen. |
| Regiehouder | Geslaagd: gewone claim, expliciete overname en herstel naar generatie 12. Oude generaties kunnen niet muteren. |
| Kaartuitgifte | Geslaagd: vier gewone registratieverzoeken en vier echte PDF-downloads. |
| Start en pauze | Geslaagd: gewone start; de eerste pauzeaanroep vanuit verouderde lokale draftcache deed geen HTTP-mutatie en is als onzekere stap bewaard. Eén expliciete gewone herlezing en daarna pauze leverden één HTTP200-pauzeactie op. Server gepauzeerd, nul ballen en uitslagen. |
| Bestaande spraakcache | Geslaagd: 127/127 gereed en hergebruikt; nul nieuwe providerfragmenten. |
| Nieuwe belclipbindingen | Geslaagd: 24 nieuwe imports/bindingen voor twaalf clips per spreker, met opnieuw gecontroleerde oorspronkelijke PCM en uitsluitend aantoonbare buitenstilte verwijderd. Geen oude goedkeuring overgenomen. |
| Nieuwe technische afspeelcontrole | Geslaagd: 24 volledige playbacks, twee private opnames, nieuwe gewone goedkeuringen en cacheherlezing; nul providerverzoeken. Dit is geen menselijke luisteraftekening. |
| Smalle regie | Geslaagd voor de uitgevoerde read-only browsercontrole op 320, 390 en 1920 pixels: geen documentoverloop of showmutatie. Geen fysieke tablet-/aanraakproef. |
| Native voorbereiding | Geslaagd: eerste werkelijke toepassing om 19:33:45.152 UTC, programma 1280×720 en onafhankelijke preview 640×360. Alleen deze voorbereiding bewijst nog geen ontvangen 720p30-uitzending. |

## Bewaarde fouten vóór de uitzending

De VPS-projectopslag kon geen 4KiB-proefbestand schrijven. Daarom staan private
IPC en metadata in een eigen 0700-map in `/dev/shm`; captures, JPEGs en DDC staan
in de bestaande eigen `/tmp`-werkmap. De oorspronkelijke B5-code verwacht dat
IPC en capture lexicaal naast elkaar liggen. De eerste native start na de
opslagaanpassing leverde daardoor geen platform-ACK of capture. Dat proces is
normaal en uitsluitend via zijn geverifieerde pidfd gestopt. Een exact
gecontroleerde symlink naar de eigen IPC-map herstelt het oorspronkelijke
B5-padcontract zonder nieuw native binary of wijzigingen aan het origineel.
Een afzonderlijke broncorrectie en negatieve tests maken dit reproduceerbaar.

De eerste softwarepublisher stopte vóór media bij het verkrijgen van de
bestaande programmamix. Alle 42 gemeten uitvoerverzoeken waren HTTP200 en de
publicatie/producer waren vers. Een afzonderlijke gewone herlezing bevestigde
`routing=false` terwijl de bestaande captureguard `routing=true` vereist.
De geplande volgorde was dus circulair: eerst publisher-ready afwachten,
daarna pas routing toestaan. De volgende poging gebruikt eerst de gewone
routingwachtactie en vervolgens de nieuwe sole publisher. Alle eerste logs en
configuraties blijven bewaard; er wordt geen guard uitgeschakeld.

## Nog afzonderlijk te bewijzen

Nieuwe volledige Plingo-film met programmamix; alle zeven ontvangen spellen;
vier rondes/tien prijzen; echte GPT-Live- en gespreksproeven; de ononderbroken
uurmeting én volledige showduur; HLS-ontvangst; afzonderlijke processtoringen,
herstel, finale en definitieve opruiming/preservatie. Fysieke OBS, Chromecast,
AirPlay en twee menselijke generales blijven apart in
[het operatordraaiboek](VLAMPIE-V51-OPERATORREPETITIES.md).
