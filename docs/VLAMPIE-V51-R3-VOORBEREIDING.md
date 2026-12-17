# Afzonderlijke R3 voorbereiden zonder R2 te verlengen

Deze wijziging bereidt alleen een nieuwe besloten proef voor. Er is geen R3-show aangemaakt, geen klok uitgegeven, geen producer gekozen en niets uitgerold. R2 houdt zijn oorspronkelijke afloop op 16 december 2026 om **19:11:50.363 UTC**. De R2-uitslagen, opnamen, oorspronkelijke fouten en herstelbewijzen blijven bij R2.

| Onderdeel | Afzonderlijke R3 |
| --- | --- |
| Game | `fe57ac30-6154-4f65-8c5a-59709715438b` |
| Marker | `b2a9ee00-4733-4992-b3c3-497dc70d7112` |
| Bestaande fictieve organisator | `23258f80-b4b4-490b-84a3-81cf5ae0416e` |
| Hostdossier | `/var/lib/milobingo-v51-full-show-r3-20261216` |
| Omgevingsconfiguratie | `staging-vlampie-v51-full-r3-2026-12-16` |
| Native werkmap | `/tmp/vlampie-v51-staging-full-show-r3-20261216` |
| Inhoud | Vier rondes, 3/3/3/1 prijsstappen, 15 seconden, zeven beslisspellen, vier fictieve boekjes, geen bestelling |
| Autorisatie | Nog **niet uitgegeven**; generation/client/instance/expiry blijven leeg |

De bestaande drie fictieve accounts en twee bestaande kindprofielen worden hergebruikt. Er worden geen rollen, deelnemers, bestellingen of betaalacties aangemaakt. De nieuwe fixture begint met nul getrokken ballen en nul uitslagen. De synthetische 24-balleninitialisatie van de eerste Plingo-proef blijft voor deze volledige show verboden.

## Volgorde na de R2-mijlpaal en normale afsluiting

1. Bewaar de werkelijk ontvangen R2-film, clips, RAW-hashes, resultaten, fouten en scope. Rond open meldvensters, uitslagen of gesprekken via de normale bediening af. Kies gepauzeerde, daadwerkelijk bevestigde 2D; finaliseer de ontvanger. Gebruik de vier normale afsluit-API's, sluit alleen de eigen pagina's en bewijs het natuurlijke verloop van producer- en regieleases.
2. Maak vóór iedere R3-provisionering een nieuwe vergelijking van alle **negentien** bestaande game-documenten, beide familieprofielen en drie rollen. De hoststap weigert R3 zolang R2 niet normaal gestopt/gepauzeerd is, zijn programmebron geen 2D is of engine-/compositorgrants nog bestaan. Een bestaand document of revision mag niet veranderen. De nieuwe insert schrijft alleen één game en vier codes; het totaal wordt twintig games.
3. Integreer de kandidaatwijzigingen met de **laatste** geteste V5.1-bron. Deze voorbereidingswerkboom begon op `f39da41`; latere R2-correcties voor audiometing, idempotentie, voltooiings-ACK en storingsontvangst moeten dus eerst behouden worden. Gebruik de nieuw opgebouwde hostbundle, niet een oude R2-bundle met andere targets. Lees `build.json` en vergelijk alle source- en bundlehashes vóór installatie.
4. Voer met die bundle de bestaande `inspect`, `prepare`, `create` en `verify-preservation` uit voor uitsluitend R3. De nieuwe baseline bevat ook het definitieve, gesloten R2-document. `verifyV51R3Preservation` vergelijkt die negentien documenten en revisions byte voor byte; alleen gewone tellers die bij de nieuwe R3-show horen zijn bij families uitgesloten.
5. Gebruik daarna pas `install-full-r3-staging-config.py --apply`. De installer bindt de actuele protected-policyhash `8e16b49c46c6c12db3e885091d957fc7e39b44637944b2282e065e666b079de4`, behoudt alle negen eerdere configuratiebundels en schrijft één nieuwe, maximaal vier uur geldige scope. Een gewijzigde policy weigert hij; herlees en review zo'n verandering. `--verify-only` hergebruikt dezelfde uitgifte en kan de eindtijd niet verleggen.
6. Integreer de kleine appwijziging via normale PR/CI en exacte main-CI. Rol alleen die geteste revision met de nieuwe protected `config_id` uit, na het R2-afsluitbewijs. Controleer de echte health-revision/configuratie. Er is geen productiewijziging toegestaan.
7. Vernieuw indien nodig uitsluitend de gewone login van dezelfde drie fictieve accounts. Open nieuwe browsers zonder automatische producerclaim. Verbind één keer met de gewone UI en lees de **werkelijke** client, instance en generatie. Neem geen `9`, `10` of andere verwachte generatie als bewijs over. Leg pas daarna de werkelijke tuple vast in een NIEUWE privé-bronkopie met `rehearsal-r3-pin-runtime.mjs`; de gecommitteerde repository en haar niet-uitgegeven tests blijven ongewijzigd.
8. Maak een eigen R3-journal en opnamedossier. Verifieer boekjes/PDF's, bereid de bestaande audio expliciet voor, speel de 24 vaste clips technisch volledig af, en bewijs echte afspeelactivatie bij beide fictieve gezinnen. Hergebruik ongewijzigde cachebytes met hun bronbewijzen; draag geen R2-reviewstatus of voltooide showstappen over als nieuwe meting.
9. Pair native/OBS/telemetrie met nieuwe grants en het werkelijke bindingbestand. Begin één onafhankelijke ontvanger, speel één gewoon testgeluid en leg echte PCM in de opname vast. Start de volledige show alleen als er nog **minimaal twee uur daadwerkelijke looptijd** overblijft; reserveer bovendien tijd voor normale afsluiting. Anders wordt er geen show gestart en wordt de scope niet verlengd.

## Nog te materialiseren runtimebindingen

De voorbereiding registreert de exacte identiteit, maar laat de R3-runtime bewust dicht. De volgende bestaande R2-hulpmiddelen bevatten tijd-, generatie-, PID-, pad- of eenmalige incidentbindingen die niet door een globale vervanging mogen worden vernieuwd:

- Native procesmanifest, build-/projectpaden, sidecar/adapter/JPEG- en telemetrieconfiguratie en vier proces-/eindafsluithulpmiddelen: nieuwe werkmappen en **werkelijke** processen vastleggen; R2-bestanden behouden.
- Auth-refresh/authority/continuation, call-importprovenance, HLS-watch, eerste zeven films en achtste-storing: exact R3-target plus de werkelijk uitgegeven scope toelaten, met gerichte tests; geen R2-ACK of episode overnemen.
- `rehearsal-eighth-interruption.mjs` en `result-fallback-release`: een nieuwe, expliciete R3-binding nodig. Dezelfde zeven volledig ontvangen films en een nieuwe werkelijke achtste onderbreking blijven verplicht.
- De specifieke R2-ball38-herstel- en ball8-archiefimporttools zijn historische bewijzen. **Niet omzetten naar R3** en niet opnieuw uitvoeren. Een nieuwe onverwachte fout vraagt eigen concrete diagnose en gemeten bewijs.
- Camera-, licht-, audio- en spelerstatus blijven door dezelfde officiële server en bestaande uitzendmix beheerd. Geen nieuw audiosysteem, geen vooraf ingevulde uitslag en geen gewijzigde 15-/30-secondenregels.

## Lokale controles in de voorbereidingswerkboom

```sh
node --test tests/vlampie-v51-r3-preparation.test.mjs tests/vlampie-v51-rehearsal-targets.test.mjs tests/vlampie-v51-fresh-fixture.test.mjs
python3 -B -m unittest discover -s tests -p test_vlampie_v51_full_r3_config.py
node scripts/vlampie-v51/build-tools.mjs /absoluut/nieuw/prive/r3-unissued-tools
```

De gerichte controles bewijzen registratie, vier rondes/tien stappen, verboden synthetische initialisatie, ontbrekende runtime-uitgifte, normale R2-afsluitvoorwaarden, behoud van negentien documenten en weigering van een verlopen of gewijzigde uitgifte. Ze zijn geen bewijs dat R3 al is uitgevoerd.

De aparte werkboom is `/home/codex/.codex/worktrees/vlampie-v51-r3-preparation/milobingo`, branch `codex/vlampie-v51-r3-preparation`. Alleen deze nieuwe werkboom is sparse: zware `public/assets`, `legacy/assets` en verificatiebinaries ontbreken; broncode, documentatie en de bestaande modules blijven beschikbaar. De primaire werkboom en alle eerdere opnamen zijn onaangeraakt.

## Voorbereid uitvoerpad na integratie van de herstelcorrecties

De eigen R3-kernvoorbereiding is vastgelegd in `5708d4e`; de geteste primaire herstelwijziging `210c47a` is zonder conflicten overgenomen als `7f86e0e`. De R2-werkboom is daarbij niet gewijzigd. De afzonderlijke R3-modules behouden de gewone functies en controllers. Hun directe imports wijzen naar de R3-varianten; de R2-modules en historische ball38-/ball8-bewijzen blijven bytegelijk. `rehearsal-r3-core-variants.json` legt beide bronhashes vast.

`rehearsal-r3-binding.mjs` controleert drie nieuwe werkelijke bronnen: het volledige `installed.json` van de installer, de gewone definitieve producer-/regieovername en de vergelijking van negentien behouden game-documenten. De generatie wordt uit die gewone producerontvangst gelezen. De eindtijd moet exact `installedAt + 14400000` zijn en dezelfde blijven in alle ontvangstbewijzen. Registratie van de R3-identiteit geeft nog geen runtimebevoegdheid: de centrale R3-scope is tijdens deze voorbereiding afwezig.

Bewaar toekomstige hostuitvoer als `installer-result.json` en het volledige installatierecord als `installed-record.json`. Laat de nieuwe `issued-scope.json` vrij totdat de werkelijk gekozen producer bekend is. De lokale materialisatiestap schrijft die flat scope één keer, samen met de nieuwe configuraties. Zij bewaart de bronhashes en weigert bestaande configuratiebestanden of een onzeker eerdere poging. Een native `session-metadata.json` kan pas volgen op de echte engine-adopt, met diens engine-ID en exact dezelfde generatie en eindtijd.

De nieuwe gewone entrypoints zijn `rehearsal-r3-full.mjs`, `rehearsal-r3-file-faults.mjs`, `rehearsal-r3-authority.mjs`, `rehearsal-r3-auth-refresh.mjs`, `rehearsal-r3-first-seven-films.mjs` en `rehearsal-r3-local-receiver.mjs`. De nieuwe presentator-, audio-import-, telemetrie-, HLS- en klokmodules hebben eveneens een `r3`-naam. Voorbereiden, kaartgeneratie, starten, pauze, audio en gezinscontroles gebruiken de bestaande app-controllers en server-API's. De lokale bouwstap voert geen van deze handelingen uit.

`build-r3-runtime.mjs` controleert de volledige importgraaf met esbuild en verpakt alleen broncode en de noodzakelijke browser-/klokbestanden. Hierdoor blijven de bestaande dynamische browserbundels op hun juiste relatieve pad beschikbaar. De bestaande, gepinde `node_modules` worden expliciet gekoppeld; er wordt geen pakket geïnstalleerd. Een eerdere, nog ongeautoriseerde deelproef bevatte 93 bronbestanden en 803.466 bytes; de finale bouw bevat ook de nieuwe native-, programme-, browser-, afsluit- en pinbronnen. Gebruik uitsluitend de finale `build.json` voor aantallen en hashes. Een echte subprocessproef stopte vóór browser- of API-toegang met `v51_r3_scope_not_pinned`. Dit is bouw- en afwijzingsbewijs, geen uitgevoerde R3-uitzending. Bouw na de definitieve schone broncommit. Na echte uitgifte maakt de expliciete pinstap een nieuwe privé-bronkopie en legt alleen daarin de werkelijke generatie/eindtijd vast. Bouw native/programme/telemetrie vanuit diezelfde kopie. `provenance.helpers` blijft de echte broncommit; `runtimeManifestSha256` bewaart de afzonderlijke bindende hash van de privé-runtime.

```sh
node scripts/vlampie-v51/build-r3-runtime.mjs /absoluut/nieuw/prive/r3-runtime-unissued
node --test tests/vlampie-v51-r3-binding.test.mjs tests/vlampie-v51-r3-runtime-variants.test.mjs
```

De bestaande 24 ongewijzigde audiobestanden mogen als bron worden hergebruikt via de strikte R3-provenanceadapter. Die controleert de oorspronkelijke R2-providerbron, de exacte PCM-deelreeks en de complete spreek-/effectbudgetten. Daarna volgen nieuwe gewone upload-/bindverzoeken, 24 volledig uitgevoerde R3-afspeelcontroles en nieuwe technische goedkeuringen. R2-goedkeuringen of voltooide showstappen worden niet overgenomen. Controleer het werkelijke cacheantwoord op nul nieuwe providerfragmenten; dat is geen vooraf aangenomen uitkomst. De technische controle is geen menselijke beoordeling van verstaanbaarheid. Zie `VLAMPIE-V51-R3-AUDIO-EN-MONITOREN.md`.

De eerste zeven volledig ontvangen films en de echte uurmeting blijven voorwaarden voor de latere processtoringen. De ontvanger blijft na de uurmeting tot de daadwerkelijke afsluiting opnemen en legt een nieuw hoofdstuk vast als de uitgezonden tracks werkelijk veranderen. Een mislukte uurmeting wordt niet gewist of als geslaagd voortgezet. Bij de achtste onderbreking blijven de oorspronkelijke uitslag, hold en audio-ontvangst leidend; er wordt geen oude onthulling herhaald.


De laatste primaire herstelbron `c362c00` is zonder conflicten overgenomen als `37e153f`. De nieuwe native IPC staat na een werkelijk geslaagde tmpfs-proef op `/dev/shm/vlampie-v51-staging-full-show-r3-20261216/ipc`; private configuraties, JPEG en preview blijven onder de eigen `/tmp`-werkmap. De afgewezen NFS-kandidaat blijft als mislukt IO-bewijs bewaard.

De gewone nieuwe bootstrap gebruikt uitsluitend `rehearsal-r3-clients.mjs` en `rehearsal-r3-bootstrap.mjs`; die mogen vóór AV-pairing de bestaande fictieve login gebruiken en gewone expliciete UI-regie verkrijgen. Een scopepin wordt pas uit die werkelijke ontvangst afgeleid. `rehearsal-r3-pin-runtime.mjs` controleert de schone bronmanifesten en maakt een nieuwe privé-kopie; het overschrijft geen bestaande kopie of repositorybestand. De materializer weigert een gewijzigde runtime-manifesthash of andere authoritytuple.

De expliciete R3-variant van de browserbediening behoudt de oorspronkelijke guards en kan ook het achtste, bewust onderbroken spel via de gewone actuele 2D-afhandeling afronden. De R3-gespreksstoring verwijst uitsluitend naar de R3-presentator en -gezinsbrowser, inclusief dezelfde origin in de journalbinding. Deze concrete koppelingen zijn lokaal met echte Chromium-installatie en gewone controllerdoubles getoetst; ze zijn nog geen staging- of serverresultaatbewijs.

`rehearsal-r3-normal-cleanup.mjs` vereist vóór de vier gewone afsluit-API's een verse werkelijke 2D-ontvangst, de kernel-bevestigde normale stop van de eigen ontvanger, de ongewijzigde RAW-hashes en een gebonden `receiver-finalization.json`. De bijbehorende `video-r3-end-cleanup.py` controleert daarna de actuele API-afsluiting, scope, exacte eigen rollen/processen en alle 490 originele projectbestanden plus de B5-binary vóór en na normale SIGTERM. Er is geen algemene toestemming om een ontbrekend beeld als hersteld te bevestigen. Een onverwachte storing vraagt een aparte, concrete gesloten-media-afsluitverklaring met echte oorspronkelijke fout, deelspraak en RAW-bewijs.

Gewone kaartregistratie vernieuwt bij verlopen timers `codeAttempts.until` met tien minuten. De originele strikte behoudchecker blijft staan. `rehearsal-r3-registration-preservation.mjs` kan aan het einde uitsluitend de twee bestaande fictieve families verklaren met hun nieuwe, voltooide R3-registerverzoeken (code, profiel, boekje, UUID en begrensd werkelijk requestinterval), count nul en een afgeleide uitvoertijd binnen dat interval. Andere profiel-, rol-, teller-, game- of bestelwijzigingen blijven falen. De afgeleide tijd is geen onafhankelijk vastgelegde servertimestamp.
