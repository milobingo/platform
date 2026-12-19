# Vlampie Studio on Windows

This staging preview opens the existing Vlampie control room in an isolated Electron window. It also manages a packaged DuindorpLive player, the existing platform sidecar and adapter, and OBS on loopback. The authoritative bingo engine remains on the platform. The preview installer uses its own application ID and shortcut.

## Build and test

Run from this directory on Windows x64 with Node 24 and npm. The PowerShell wrapper uses the lockfile, runs the loopback OBS contract tests, bundles the bridge, and builds the NSIS package.

```powershell
& .\Build-Desktop.ps1
```

The installer is in `dist`. NSIS creates a desktop shortcut and an uninstaller. Choose an installation drive with enough free space for the desktop runtime and install the independently packaged V22 player separately. Follow the checked-in DuindorpV22 instructions and `Build-PlatformStudio.ps1` for the exact engine. Never make a replacement project from the source overlay.

## Staging session

1. Open the existing control room from the desktop dashboard and sign in with the staged operator account.
2. Launch OBS and use a password-protected OBS WebSocket server. The desktop connects to `127.0.0.1`. When saving the password, the desktop uses Electron `safeStorage`.
3. Enable OBS Studio Mode and configure its two scenes. The dashboard opens the two OBS video mix projectors and controls local Program recording.
4. Select the packaged `DuindorpLive.exe` after verifying the Win64 build receipt. For a paired session, paste a JSON object containing `gameId`, `engineId`, `generation`, `environment`, and the short-lived `token`. The environment must be the configured staging origin. Do not place a grant in a source file or the installer.

The OBS recording and monitor controls are local. The bridge uses the platform's existing show-bound projection and snapshot recovery. From this preview, Program stays on the existing 2D path. Native 3D programme publication, observed audio isolation, packaged studio performance, and a real staging rehearsal remain acceptance milestones.
