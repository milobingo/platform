# Private Vulkan-runtimeafhankelijkheden
De gebruikte Ubuntu 24.04.3-container miste de GLVND-dispatcher `libEGL.so.1`. Een dynamische loadertrace toonde de mislukte `dlopen` vanuit NVIDIA's Vulkan-ICD. De twee officiële Ubuntu Noble-pakketten hieronder herstelden de minimale `vkCreateInstance`-proef van -9 naar 0, uitsluitend via een eigen procesomgeving. Er is geen pakket geïnstalleerd en de NVIDIA-driver, globale loader en originele V22-bronnen zijn niet gewijzigd.

`dependency-manifest.json` legt versies, officiële HTTPS-URL's, SHA256 en de gecontroleerde Ubuntu Release/index-bronketen vast. De volledige uitgevoerde voor-/nameting staat in het genoemde verification-bestand. De .debs horen niet in Git; de gecontroleerde blijvende eigen nativebundle bevat ze als herstelcache.

Voer op de bestaande pod uit als uid1000, met een nieuwe eigen private tijdelijke map:

```bash
python3 restore-private-glvnd.py /tmp/vlampie-v5-runtime-deps-UNIEK
bash start-private-vulkan.sh \
 /workspace/Vlampie/Codex-V5-Rehearsal-20261215/full-v22-773d0d76 \
 /tmp/vlampie-v5-gpu-UNIEK \
 /tmp/vlampie-v5-runtime-deps-UNIEK/deps/usr/lib/x86_64-linux-gnu
```

De launcher verifieert de nativebundle, alle 490 originele projectbestanden en modulehash 773d0d76 vóór starten. Een vierde argument `--verify-only` toetst alleen deze controles. Hij gebruikt dezelfde geïntegreerde V5-modus, Vulkan offscreen, 1280×720 en NoSound als de vastgelegde runtimeproef. Houd stdout in de eigen private runtime/logdirectory. Een koude shaderstart kan enkele minuten duren.

Start nooit twee engines of readers op dezelfde IPC-directory. De launcher start geen reader, OBS of tv-feed en wijzigt geen spelstand of programmabron. De server houdt het programma tijdens deze proef op 2D. Enginegrant, private sleutel en sidecarconfiguratie blijven buiten de blijvende volumemap, in eigen /tmp met mode0700/0600. Gebruik uitsluitend een verse versleutelde enginegrant via de bestaande serverflow. Een native ACK bewijst nog geen ontvangen OBS-beeld.

Het originele complete V22-project blijft alleen-lezen. Deze GLVND-prefix is een beperkte runtimeherstelproef voor de vastgelegde Ubuntu/driver/enginecombinatie; geen algemene systeeminstallatie.
