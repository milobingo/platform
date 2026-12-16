# R3 · uitvoermatrix voor de bestaande spraakcache

Dit is een uitvoerhandleiding voor een **later werkelijk uitgegeven** R3-binding.
Op het moment van schrijven is die niet uitgegeven. De onderstaande commando's
zijn niet uitgevoerd en zetten geen nieuwe accounts, rollen of grants klaar.
Gebruik de vastgelegde Node 24.18.0 en de door root uit de definitieve bronnen
gebouwde, afzonderlijk gepinde private runtimebronmap.

De nieuwe show is `fe57ac30-6154-4f65-8c5a-59709715438b`, marker
`b2a9ee00-4733-4992-b3c3-497dc70d7112`, eigenaar
`23258f80-b4b4-490b-84a3-81cf5ae0416e`. Generatie, client, instance en absolute
vervaltijd komen uitsluitend uit de **nieuwe werkelijke** installatie en
`full-runtime-r3/bootstrap-authority/final-binding.json`. Gebruik geen R2-waarden.

| Volgorde | Normale route / commando vanaf private runtimebronmap | Vereist werkelijk bewijs |
| --- | --- | --- |
| 1 | `node scripts/vlampie-v51/rehearsal-r3-full.mjs <full-config.json> cards` | Gewone kaartactie; nieuwe journal, uitsluitend de vier fictieve boekjes. |
| 2 | `node scripts/vlampie-v51/rehearsal-r3-full.mjs <full-config.json> start`, gevolgd door de gewone bevoegde knop **Pauze**. | Start voert alleen de gewone startactie uit; controleer daarna daadwerkelijk `paused: true`, nul ballen en uitslagen vóór stap 3. |
| 3 | `node scripts/vlampie-v51/rehearsal-r3-call-cache.mjs <raw-cache-config.json> --prepare-existing-cache` | Eerst werkelijk all-ready manifest. Daarna gewone expliciete `prepareShowAudio`, gemeten `newTotal: 0`, `reusedTotal === total`, 24 ruwe canonieke belclips gereed. Geen playback/goedkeuring. |
| 4 | `node scripts/vlampie-v51/rehearsal-r3-call-import.mjs <call-import-config.json> --apply` | Alle 48 oorspronkelijke/afgeleide bronbestanden opnieuw gecontroleerd; 24 nieuwe gewone R3-uploads en bindingen; nul overgenomen goedkeuringen. |
| 5 | Maak een **nieuwe** private full-configvariant met de twee hieronder vermelde bewijspaden. | Zelfde werkelijke scope en showjournal; geen nieuwe generatie, grant of verlengde deadline. Bewaar de vorige configuratie. |
| 6 | `node scripts/vlampie-v51/rehearsal-r3-full.mjs <full-config-with-imports.json> prepare-audio` | 24 volledige nieuwe technische playbacks, twaalf per presentator; twee nieuwe privéopnames; gewone nieuwe goedkeuringen. Daarna één cacheherlezing met werkelijk `newTotal: 0`, volledige bank en dezelfde fingerprint. |
| 7 | `node scripts/vlampie-v51/rehearsal-r3-full.mjs <full-config-with-imports.json> prepare-families` | Gewone microfoon-/LiveKit-test en opt-in van uitsluitend de twee vaste fictieve gezinnen. Nog geen uitnodiging. |
| 8 | Root start pas na werkelijke programma-, gezins- en ontvangermetingen de gewone `run`. | Verse native- en decoderbewijzen, één hoorbare mix, echte klokparen en twee vooraf geplande belmomenten. |

**Gebruik stap 6 niet vóór stap 4.** De ruwe provider-WAV's bevatten nog de
bewaarde buitenstilte en zouden de bestaande 45-secondenbudgetcontrole terecht
laten weigeren. De voorbereiding van stap 3 doet daarom uitsluitend de gewone
cache-inlading, zonder de volledige technische reviewroute aan te roepen.

De cachehelper controleert de all-ready manifest vóór de voorbereidingsactie.
Een ontbrekend fragment stopt vóór voorbereiding. Tijdens de gewone actie wordt
een onverhoopte niet-`cacheOnly` spraakaanvraag geblokkeerd en bewaard als fout;
de helper kan geen providerbatch starten. Bij zo'n afwijking volgt een aparte
bewuste beslissing over legitieme voorbereiding; nul nieuwe fragmenten wordt
niet aangenomen of afgedwongen door een fictieve teller. De helper bewaart een
onzekere actie en voert die niet automatisch opnieuw uit.

## Private configuraties

Beide configuraties bevatten `version: 1`, de exacte R3-identiteit,
`ownerId`, `origin`, de **werkelijke** `generation`, `clientId`, `instanceId`,
`expiresAt`, `realParticipants: 0`, `syntheticFamilies: true` en
`ownerBrowserFile` uit de nieuwe `authority/final-clients/owner-browser.json`.
Directories zijn 0700, bestanden 0600. De concrete waarden blijven privé.

De cacheconfig bevat daarnaast:

```json
{
  "confirmExistingCacheOnly": true,
  "workDirectory": "<private-base>/full-runtime-r3/raw-cache-attempt1"
}
```

De importconfig bevat daarnaast:

```json
{
  "sourceDirectory": "/home/codex/repos/milobingo/.local/v51-broadcast-private-20261216/full-runtime-r2/call-audio-silence-attempt1",
  "workDirectory": "<private-base>/full-runtime-r3/call-audio-reuse-attempt1"
}
```

Maak de importwerkmap één keer privé aan vóór de import; de helper bewaart zijn
journal en nieuwe lokale bewijzen daarin. Gebruik uitsluitend de oorspronkelijke
R2-`original/` en `trimmed/` WAV's uit deze bronmap. De canonieke brondocumenten
blijven ongewijzigd:

| Bron | Canonieke SHA-256 |
| --- | --- |
| `original-bank.json` | `c5d24d3a5f18b02bd41514938815111acdb29d3e2b8efe42fef9928bf1ad0488` |
| `trimmed-proof.json` | `50ab6aac9d34b32d5b96ceac1cdb78c545835464187503ba884ded56f2df420d` |

De nieuwe full-config krijgt:

```json
{
  "trimmedCallProofFile": "<private-base>/full-runtime-r3/call-audio-reuse-attempt1/trimmed-proof.json",
  "trimmedCallOriginalBankFile": "<private-base>/full-runtime-r3/call-audio-reuse-attempt1/source-original-bank.json"
}
```

De bronbank blijft daarin eerlijk R2 heten. De nieuwe bindingen en alle 24
nieuwe afspeel-/goedkeuringsreceipts horen werkelijk bij R3. Geen R2-`completed`
status of goedkeuring wordt gekopieerd. De bekende routebudgetten zijn
40,454 / 38,421 / 42,696 / 39,694 seconden inclusief visueel effect en de
bestaande vijftien seconden reserve. De nieuwe uitvoering controleert deze
opnieuw op de werkelijke tekst-/stemtuples en bytes.

Deze technische reviews bewijzen volledige playback en audio-opname. Zij zijn
geen menselijke luisterbeoordeling van naamuitspraak of verstaanbaarheid.
