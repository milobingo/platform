# V5.1 — afzonderlijke tweede volledige repetitie

De tweede volledige repetitie gebruikt een nieuwe fixture met eigen machtiging,
regiegeneratie, enginebinding, uitzendroute en runtime. Er is geen verlenging van
de eerste fixture. De oude processen, gegevens, runtimebestanden en beschikbare
bewijsstukken worden door deze bronwijziging niet aangepast.

| Doel | Game | Marker | Podruntime |
| --- | --- | --- | --- |
| Eerste volledige voorbereiding | `25adab81-caf4-4f25-b6c0-2cc3a30ba93a` | `c5b67543-005d-42cc-9b80-1c0c36305683` | `/tmp/vlampie-v51-staging-full-show-20261216` |
| Nieuwe afzonderlijke volledige repetitie | `ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6` | `b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0` | `/tmp/vlampie-v51-staging-full-show-r2-20261216` |

Alleen `https://milo-staging.dgwebservices.nl` en de bestaande fixture-eigenaar
`23258f80-b4b4-490b-84a3-81cf5ae0416e` zijn toegestaan. JSON en Python in
`unreal/DuindorpV22/runtime-v51-full/` moeten exact dezelfde twee tuples bevatten.
De oorspronkelijke `runtime-v51/`-companion van de eerste c495-opname blijft
ongewijzigd. B5-native, oorspronkelijke A-Content en queue32-plugin/shaders
houden hun bestaande hashes; dit vereist geen nieuwe Unreal-build.

`scripts/vlampie-v51/full-native-targets.mjs` bevat dezelfde exacte tuples voor
de uitlees-, GPU- en visuele helpers. De server-/grantcontrole blijft de
autorisatiebron. De map verleent zelf geen toegang. Verkeerde markers,
gekruiste IPC-/capturepaden, andere games, productie en een verlopen machtiging
blijven geweigerd. Elke nieuwe sessie is hoogstens vier uur geldig; bestaande
metadata en expiratietijden worden niet herschreven.

De lege epoch vóór de eerste officiële ronde mag uitsluitend bij een van deze
twee exacte fullshow-fixtures worden gebruikt voor een lege 2D-lobby/interlude.
Een eerdere ronde-epoch, getrokken bal, pending ball, resultaat, resultaatklok,
3D-bron of andere show maakt die uitzondering ongeldig. Een lege epoch kan
geen native frame of 3D-TAKE bewijzen. Werkelijke native observaties vereisen
vervolgens nog steeds een overeenkomende UUID-epoch, engine, generatie,
capture-ID, actuele receipt en voltooid frame.

Voor de nieuwe read-only resource-observer moet het runtimepad expliciet zijn:

```bash
python3 /pad/naar/de/afzonderlijk-gecontroleerde/video-full-resource-sample.py \
  --runtime /tmp/vlampie-v51-staging-full-show-r2-20261216 \
  --pid <werkelijke-nieuwe-native-PID> \
  --start-ticks <werkelijke-Linux-startticks-van-die-PID>
```

Zonder `--runtime` blijft het eerste fullshow-pad de standaard, zodat bestaande
aanroepen hun betekenis behouden. De observer accepteert alleen de
overeenkomende game/marker/build in private metadata en exact één IPC-binding
van dezelfde PID. Een PID van de andere runtime, gewijzigde startticks of
dubbele IPC-flags worden geweigerd. De metadatahash blijft gedurende de hele
meting gelijk; de observer stopt bij procesverlies of eigen expiratie en
verstuurt geen signalen.

Dit document beschrijft de bron en tests. Het beweert geen start, deployment,
nieuwe videometing of geslaagde repetitie. De nieuwe helpers moeten in een
afzonderlijke kopie worden gecontroleerd voordat de nieuwe runtime wordt
gestart; de oude live tools worden niet vervangen.
