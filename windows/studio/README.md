# Vlampie Studio 6.1 on Windows

This staging preview opens the existing Vlampie control room in an isolated Electron window. It also manages a packaged DuindorpLive player, the existing platform sidecar and adapter, and OBS on loopback. The authoritative bingo engine remains on the platform. The preview installer uses its own application ID and shortcut.

## Build and test

Run from this directory on Windows x64 with Node 24 and npm. The PowerShell wrapper uses the lockfile, runs the Windows desktop tests, bundles the bridge, verifies the Shipping payload, and builds the NSIS package.

```powershell
& .\Build-Desktop.ps1 `
  -NativePackage 'D:\Projects\VlampieStudio\artifacts\Vlampie-V22-Win64-Shipping' `
  -ObsArchive 'D:\Projects\VlampieStudio\.cache\obs-studio-release\OBS-Studio-32.0.4-Windows-x64.zip' `
  -GeometryNodeArchive 'D:\Projects\VlampieStudio\.cache\node-geometry-release\node-v26.15.1-win-x64.zip'
```

The installer is in `dist`. NSIS uses a separate V6.1 app identity, desktop shortcut and uninstaller so the existing V6.0 preview remains installed. It automatically selects the packaged Unreal player and the portable OBS copy. Choose an installation drive with enough free space and a writable per-user install location. Follow the DuindorpV22 instructions and `Build-PlatformStudio.ps1` for the exact engine. `-DesktopOnly` produces a developer package for UI verification while the native payload is unavailable. The build checks the OBS ZIP against the versioned release digest. [OBS Studio 32.0.4 release](https://github.com/obsproject/obs-studio/releases/tag/32.0.4)

## Local picture and sound check

With the packaged OBS selected and no show connected, choose **Zet testbeeld klaar**.
The desktop starts its own OBS if necessary, adds two local 720p30 test scenes and prepares one in Preview.
The check requires idle outputs and disabled global audio devices. It leaves Program unchanged.
Use **Open OBS Preview** to check motion, then **TAKE** to put the first signal on Program.
Prepare the other signal before starting a local recording. During recording, press **TAKE**
to change the picture and tone. Stop and play back the file shown by the desktop.
The gold signal uses 440 Hz, the turquoise signal 660 Hz. Monitoring is disabled
on the test sources, so check the recording for sound.

The two clips are bundled. To recreate them in a separate directory, run
`New-TestSignals.ps1 -FFmpeg <path-to-ffmpeg.exe> -Destination <new-directory>`
on Windows with the Segoe UI fonts. The unpacked DesktopOnly build keeps its
own settings and recordings in `StudioData` beside its executable unless a
test harness supplies a separate user data directory.

## Staging session

1. Open the existing control room from the desktop dashboard and sign in with the staged operator account.
2. The desktop starts the bundled OBS when pairing Unreal or when selecting **Start**. This copy uses its own portable configuration and generates a new password for its OBS WebSocket. The desktop connects to `127.0.0.1`. If you select an external OBS installation, configure its WebSocket password first. The desktop can store an external password with Electron `safeStorage`.
3. Wait for Program and Preview. On first launch the desktop waits for an actual Program scene in its own idle portable OBS before enabling Studio Mode. Enable Studio Mode manually when using an external OBS installation. The dashboard can open both mix projectors, prepare a scene, take the confirmed Preview, monitor audio tracks, adjust input levels, and control local Program recording. It checks OBS recording status after a start or stop request. If confirmation times out, check the OBS status before issuing another command.
4. Select the packaged `DuindorpLive.exe` after verifying the Win64 build receipt. For a paired session, paste a JSON object containing `gameId`, `engineId`, `generation`, `environment`, and the short-lived `token`. The environment must be the configured staging origin. Do not place a grant in a source file or the installer.

The OBS recording and monitor controls are local. In a paired session, the native frame monitors require a current engine receipt and an exact show/engine/generation binding. They do not publish their frames. The bridge uses the existing show-bound projection and snapshot recovery. Native 3D programme publication, observed audio isolation, packaged studio performance, and a real staging rehearsal are tested separately.

The Windows packaging overlay targets D3D12/SM6 and the BGRA8 back buffer required by the V22 capture code. It limits rendering to 30 fps. A paired launch supplies the three private IPC and capture directories and enables Unreal's private broadcast checks. Each 3D projection still requires the separate server permission bound to the active show, engine, generation and expiry. The startup command contains no grant token. An unpaired launch omits the platform and private broadcast switches.

## Authoritative OBS TAKE

Use a separate compositor grant for the same staging show and generation as the running Unreal grant. Open **OBS koppelen aan de online regie** and paste the compositor grant with the additional settings below. Use only a private staging output link from the control room. `unrealWindow` is the exact Game Capture selector for the running DuindorpLive window. Use an isolated staging OBS collection with global audio inputs disabled.

| Field | Value |
| --- | --- |
| `gameId`, `engineId`, `generation`, `environment`, `token` | The separate OBS compositor grant issued by staging. |
| `obsLink` | The show-bound private `/uitzending#obs=…` link. |
| `audioInput` | The name of the one browser source supplying programme audio. |
| `unrealWindow` | The OBS game-capture selector `title:UnrealWindow:DuindorpLive-Win64-Shipping.exe`. |
| `scenes` | `{"2d":{"scene":"Vlampie 2D","videoInput":"Vlampie audio en 2D"},"3d":{"scene":"Vlampie 3D","videoInput":"Vlampie Unreal"}}`. `audioInput` matches the 2D `videoInput`. |

Select **Bereid besloten scènes voor** to set up those sources, then manually select 2D Program and check its sound and picture. Select **Koppel OBS aan staging** and use TAKE in the existing staging control room. The compositor permits source changes only with an accepted server reservation and a matching OBS Preview. It verifies the active OBS scene and keeps a private recovery journal. The desktop keeps the show grant and link in memory for the pairing. In OBS, the browser source stores its own show link in the selected scene collection.

## Native games and LiveKit

The paired desktop starts the V22 geometry worker with the original SHA-pinned source. The bundled Node 26 process reads that source and writes geometry to the private show directory. Staging remains responsible for the official result, winner, release and programme authority. The isolated renderer prepares geometry without audio or a locally selected winner.

With a confirmed 2D staging Program in the bundled OBS, use the existing control room to prepare an own broadcast. Paste its `whip` object containing `url` and `bearerToken` into **Besloten LiveKit-uitzending**. The desktop only accepts the established staging WHIP endpoint. Confirm the receiving image and sound from the existing observer before testing TAKE. At the end, stop the OBS output in the desktop and use the control room to stop the platform session. The desktop clears the local OBS WHIP credentials when it confirms the output has stopped.
