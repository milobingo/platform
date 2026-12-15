# Eenmalige orphancontrole, uitsluitend staging

De read-only preview is op 15 december 2026 op de bevestigde staginghost uitgevoerd;
apply is niet uitgevoerd. De preview vond exact drie doelaccounts en nul bekende
verwijzingen, maar blokkeerde terecht op 45 onbewezen relaties (42 zonder bewezen
volledige leesrechten, drie views die afzonderlijke review vereisen). Er zijn geen
Authaccounts verwijderd en geen databasemutaties gedaan. Het gereedschap verwijdert nooit een show,
familie, rol, bestelling, opslagobject of tabel. De enige mogelijke mutatie is
een expliciete Auth-adminverwijdering van exact de drie eigen orphanaccounts van
fixture `130b1617-f5fd-4723-80ef-6ad13199df8b`. De vaste regie-ID is
`35b2afe1-2583-46cf-ac0d-fa88277a0b60`. Hun e-mails zijn uitsluitend
`vlampie-v5-{regie,gezin-a,gezin-b}-130b1617@example.invalid`, aangemaakt op
15 december 2026, zonder login, met de exacte technische fixturemetadata.

De actieve fixture `e3a59cb6-f6f5-4a92-aad8-24561316915c` en de oude `a859…`
worden via hun private manifests gecontroleerd en behouden. Scripts importeren
opent geen verbinding; alleen de expliciete CLI voert een controle uit.

Gebruik op de bevestigde host als root, eerst alleen preview:

```sh
node orphan-auth-cleanup.mjs preview 130b1617-f5fd-4723-80ef-6ad13199df8b /var/lib/milobingo-v5-orphan-cleanup/orphan-20261215.preview.json
```

De samenvatting bevat geen echte gebruikersgegevens of credentials. Het private
0600-journal bevat de drie exacte IDs, hun vaste testmails en metadatahashes,
schema-/kolom-/FK-/delete-triggerinventaris, aantallen gevonden verwijzingen en
behouden showhashes. Alle DB-verbindingen en transacties zijn read-only met
geverifieerde TLS. Alle niet-systeemrelaties worden geïnventariseerd; alle
leesbare basistabellen worden als JSON op de doel-UUIDs, fixture en testmails
gescand. Zo worden ook documentreferenties en OBS-toegang gevonden.

Een onbekende publieke tabel, onleesbare tabel, onbewezen RLS-volledigheid,
custom DELETE-trigger op Auth of andere onbeoordeelde relatie blokkeert apply.
De beperkte runtime-DBrol kan daarom terecht een geblokkeerde preview opleveren
voor managed Auth-/Storage-tabellen. Verbreden van rechten of deze schema's
overslaan is geen onderdeel van dit hulpmiddel. Laat die blokkade eerst
beoordelen; een ontbrekende meting geldt nooit als nul verwijzingen.

De aanvullende connectorcontrole op 15 december vond project
`lfsdgxcpdyghidzkzzvn` in geen van de negen op dat moment gekoppelde Supabase-
accounts. Daarom is geen SQL op een ander project uitgevoerd en kon de
privileged inventaris via die route niet worden bewezen. De drie eigen
orphanaccounts blijven behouden tot een volledige, bevoegde read-only controle
en afzonderlijke review mogelijk zijn. De bestaande geblokkeerde preview blijft
ongewijzigd; er is geen import van gedeeltelijk bewijs die de blokkade opheft.

Pas na beoordeling van een `eligible:true`-preview kan de coördinator expliciet
apply starten met de exacte teruggegeven SHA-256:

```sh
node orphan-auth-cleanup.mjs apply 130b1617-f5fd-4723-80ef-6ad13199df8b /var/lib/milobingo-v5-orphan-cleanup/orphan-20261215.preview.json PREVIEW_SHA256 DELETE-EXACT-3-ORPHAN-AUTH-USERS
```

Apply controleert script- en previewhash, verloop (30 minuten), alle Authdoelen
en de volledige actuele inventaris opnieuw vóór de eerste verwijdering. Voor
iedere afzonderlijke delete controleert het nog bestaande account en nul
verwijzingen opnieuw. Een apart 0600-journal legt intentie en resultaat vast.
Bij gedeeltelijke of onzekere fout wordt niets automatisch herhaald: het
bestaande apply-journal blokkeert een nieuwe poging tot afzonderlijke review.

Een preview is geen toestemming om andere accounts te verwijderen. De
Supabase-adminmethoden zijn gecontroleerd tegen de officiële
[listUsers](https://supabase.com/docs/reference/javascript/auth-admin-listusers)
en [deleteUser](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser)
documentatie; de bestaande gepinde SDK wordt gebruikt. Omdat nooit ingelogde
testaccounts vereist zijn, hoort er geen geldige gezins- of regiesessie bij.
