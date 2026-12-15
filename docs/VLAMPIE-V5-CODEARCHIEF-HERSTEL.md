# Zes oude staging-codeartefacten terugzetten

Op 15 december zijn zes oudste, niet-actieve Milo-stagingreleases naar de ontwikkel-VPS gearchiveerd. Root heeft ze pas na controle van de volledige backup onder beide bestaande deploymentlocks van de doelhost verwijderd. De app, `current`, productie, andere projecten, databaserijen en alle root-runtime- en configuratiebundels zijn bij deze ruimtehandeling ongemoeid gebleven.

De [capaciteitsmeting](../verification/vlampie-v5/2026-12-15/deploy-attempt2-capacity-diagnosis.json) en [backupreceipt](../verification/vlampie-v5/2026-12-15/staging-code-archive-backup.json) tonen de aanleiding en verificatie; het [prunereceipt](../verification/vlampie-v5/2026-12-15/staging-code-archive-prune.json) beschrijft de afzonderlijk beoordeelde verwijdering. De releasevoorraad ging op dat moment van 26 naar 20 en de beschikbare ruimte van 7.452.905.472 naar 9.245.302.784 bytes. Dit is geen database- of applicatieherstelactie.

## Backup en beschermde releases

De private map op de ontwikkel-VPS is `/home/codex/repos/milobingo/.local/v5-staging-artifact-archive-20261215` (0700). Scripts, manifests en het archief zijn 0600. De volledige entrymanifests en het archief horen niet in Git of publieke artifacts.

- Archief: `six-old-staging-releases.tar.gz`, 1.435.141.169 bytes.
- SHA256: `0cd284b3c8b5385d3a174f1f470a84fdb12151445b9faea94ce95d86ac1b354e`.
- Geverifieerd: 15.106 reguliere bestanden, 3.150 directories, 228 symlinks; samen 18.484 entries. Van ieder regulier bestand zijn SHA256 en grootte gecontroleerd, van alle entries numerieke UID/GID en mode, van symlinks het exacte doel.
- `.runtime.env` is uitsluitend als symlink opgeslagen. De root-only doelen bleven op de doelhost en zijn niet gelezen of in het archief opgenomen.

De verwijderde codeartefacten zijn:

```text
10a9c351fb9c-42074495308-1
985ed0d8aeac-42075923621-1
985ed0d8aeac-42076441650-1
16305c0d70ff-42154203480-1
f32a854b408e-42627937885-1
cb84f03d7c74-42635245053-1
```

De toen actieve `5489c0ec9da7-49445097893-1` en de drie nieuwste overige releases `498ab1411bf5-47035686929-1`, `d7d14958afe1-45056211553-1` en `2224006eafe3-45052495636-1` bleven staan. Een latere reguliere deploy kan de actieve release veranderen.

## Herstel door de beheerder

1. Controleer lokaal opnieuw de opgegeven SHA256 en `gzip -t` van het archief. Vergelijk de inhoud met `host-manifest-before.json` in de private map. Gebruik nooit een niet-geverifieerd vervangend tarbestand.
2. Controleer de doelhost `dg-nxttrack-01` en de vaste bestemming `/srv/sites/milobingo-staging/releases`. Er mag geen actieve deployment zijn. Neem de bestaande `/run/lock/dg-build.lock` en `/run/lock/milobingo-staging.deploy.lock` exclusief en nonblocking; houd ze vast gedurende alle controles en de volledige restore. Maak geen nieuwe lockfiles of runtimebestanden.
3. Controleer dat de zes exacte releasenamen afwezig zijn en dat de bestemming geen symlink of afwijkend mountpunt is. Bestaande releases mogen niet worden overschreven.
4. Stream het geverifieerde archief via de bestaande SSH-route naar GNU tar op de doelhost met `--numeric-owner --same-owner --same-permissions --keep-old-files -xzpf - -C /srv/sites/milobingo-staging/releases`, terwijl het proces dat beide locks bezit blijft leven. Volg geen symlinks. De zes opgeslagen `.runtime.env`-links verwijzen daarna weer naar hun reeds aanwezige root-runtimebundels.
5. Fsync de releasesdirectory en controleer opnieuw ieder bestand, grootte, SHA256, UID/GID, mode en symlink tegen het private manifest. Controleer daarnaast dat de actieve `current`-link en andere releases ongewijzigd zijn.

Deze procedure zet uitsluitend oude code terug. Ze wijzigt `current` niet, herstart geen service en activeert geen oude of nieuwe release. Voor een applicatierollback blijft de bestaande beschermde deployprocedure leidend. Er is bij deze overdracht geen restore uitgevoerd.
