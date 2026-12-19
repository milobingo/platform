# Vlampie Studio 6.1 on Windows

This staging preview opens the existing Vlampie control room in an isolated Electron window. It also manages a packaged DuindorpLive player, the existing platform sidecar and adapter, and OBS on loopback. The authoritative bingo engine remains on the platform. The preview installer uses its own application ID and shortcut.

## Build and test

Run from this directory on Windows x64 with Node 24 and npm. The PowerShell wrapper uses the lockfile, runs the Windows desktop tests, bundles the bridge, verifies the Shipping payload, and builds the NSIS package.

```powershell
& .\Build-Desktop.ps1 -NativePackage 'D:\Projects\VlampieStudio\artifacts\Vlampie-V22-Win64-Shipping'
```

The installer is in `dist`. NSIS uses a separate V6.1 app identity, desktop shortcut and uninstaller so the existing V6.0 preview remains installed. The packaged runtime is selected automatically. Choose an installation drive with enough free space for the desktop and studio runtime. Follow the DuindorpV22 instructions and `Build-PlatformStudio.ps1` for the exact engine. `-DesktopOnly` produces a developer package for UI verification while the native payload is unavailable.

## Staging session

1. Open the existing control room from the desktop dashboard and sign in with the staged operator account.
2. Launch OBS and use a password-protected OBS WebSocket server. The desktop connects to `127.0.0.1`. When saving the password, the desktop uses Electron `safeStorage`.
3. Enable OBS Studio Mode and configure its scenes. The dashboard can open both mix projectors, prepare an OBS scene, take the confirmed Preview, monitor audio tracks, adjust input levels, and control local Program recording.
4. Select the packaged `DuindorpLive.exe` after verifying the Win64 build receipt. For a paired session, paste a JSON object containing `gameId`, `engineId`, `generation`, `environment`, and the short-lived `token`. The environment must be the configured staging origin. Do not place a grant in a source file or the installer.

The OBS recording and monitor controls are local. In a paired session, the native frame monitors require a current engine receipt and an exact show/engine/generation binding. They do not publish their frames. The bridge uses the existing show-bound projection and snapshot recovery. Native 3D programme publication, observed audio isolation, packaged studio performance, and a real staging rehearsal are tested separately.
