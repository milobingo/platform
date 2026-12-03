import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { overlayRoot, verifyManifest, verifyOverlay } from '../scripts/studio-3d/prepare-project.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
test('native overlay has a separate checksum manifest and preserves original four-part identity', async () => {
  const original = JSON.parse(await readFile(join(overlayRoot, 'Original-Package-SHA256.json')));
  assert.equal(original.schema, 'milo-grand-studio-full-v20-sha256-v1'); assert.equal(original.file_count, 283); assert.equal(original.part_count, 4); assert.equal(original.combined_size_bytes, 373360966);
  const manifest = await verifyOverlay(); assert.equal(manifest.engineRequired, '5.8'); assert.ok(manifest.files.some(f => f.path.endsWith('/MiloPlatformStudioSubsystem.cpp')));
  assert.ok(manifest.files.every(file => !/\.(?:fbx|blend|uasset|umap)$/i.test(file.path)));
});
test('project verifier rejects missing ZIP parts, path substitution and modified native source', async () => {
  const root = await mkdtemp(join(tmpdir(), 'milo-native-package-'));
  try {
    await mkdir(join(root, 'Source')); await writeFile(join(root, 'Source', 'native.cpp'), 'original native source');
    const entry = { path: 'Source/native.cpp', size_bytes: 22, sha256: hash('original native source'), part: 1 };
    const manifest = { schema: 'milo-grand-studio-full-v20-sha256-v1', version: '2.0', file_count: 1, part_count: 4, files: [entry], combined_size_bytes: 22 };
    assert.deepEqual(await verifyManifest(root, manifest), { files: 1, bytes: 22 });
    await assert.rejects(verifyManifest(root, { ...manifest, files: [...manifest.files, { ...entry, path: 'Source/missing-part.cpp', part: 4 }], file_count: 2 }));
    await assert.rejects(verifyManifest(root, { ...manifest, files: [{ ...entry, path: '../escape' }] }));
    await writeFile(join(root, 'Source', 'native.cpp'), 'modified native source'); await assert.rejects(verifyManifest(root, manifest));
    await rm(join(root, 'Source', 'native.cpp')); await writeFile(join(root, 'elsewhere'), 'original native source'); await symlink(join(root, 'elsewhere'), join(root, 'Source', 'native.cpp')); await assert.rejects(verifyManifest(root, manifest));
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('native security audit covers every original game write entry and disables competing standalone bridge', async () => {
  // Source audit, explicitly not a UE compilation or actor/runtime test.
  const source = await readFile(join(overlayRoot, 'Source/MiloCinematicStudio/MiloShowDirector.cpp'), 'utf8');
  for (const name of ['StartShow', 'TogglePause', 'EmergencyStop', 'Rehearse', 'ApplyCue', 'NextCue', 'DrawNumber', 'UndoNumber', 'ResetRound', 'NextRound']) {
    const start = source.indexOf('AMiloShowDirector::' + name + '('); assert.ok(start >= 0, name);
    assert.match(source.slice(start, source.indexOf('}', start) + 1), /CanUseStandaloneGameControls\(\)/, name + ' must not be a standalone game writer in integrated mode');
  }
  const bridge = await readFile(join(overlayRoot, 'Source/MiloCinematicStudio/MiloPlatformStudioSubsystem.cpp'), 'utf8');
  assert.match(bridge, /CompleteOnGameThread/); assert.doesNotMatch(bridge, /->DrawNumber\(|->UndoNumber\(|->ResetRound\(|->NextRound\(|->ApplyCue\(/);
  assert.match(bridge, /Only after the server has confirmed the accepted ACK/);
  assert.match(bridge, /Renderer restarted before application was confirmed; the cue was not replayed/);
  assert.match(bridge, /No monitor URL is advertised without an actual secured video/);
});


test('native reveal is separate from state restoration and only follows a fresh canonical commit', async () => {
  // This checks the source-level contract; the visual actor/animation proof still requires UE5.8.
  const bridge = await readFile(join(overlayRoot, 'Source/MiloCinematicStudio/MiloPlatformStudioSubsystem.cpp'), 'utf8');
  assert.match(bridge, /if \(!bRecovery && !CanonicalCommit\.IsEmpty\(\) && CanonicalCommit != LastSeenCommit &&\s*Hold\.IsEmpty\(\) && Last >= 1 && Last <= 75 && Numbers\.Contains\(int32\(Last\)\)\)\s*Director->PlatformReveal\(int32\(Last\)\);/);
  assert.match(bridge, /LastSeenCommit = CanonicalCommit;/);
  const source = await readFile(join(overlayRoot, 'Source/MiloCinematicStudio/MiloShowDirector.cpp'), 'utf8');
  const reveal = source.slice(source.indexOf('bool AMiloShowDirector::PlatformReveal'), source.indexOf('void AMiloShowDirector::PlatformDisconnect'));
  assert.match(reveal, /OfficialNumber != CurrentNumber \|\| !DrawnNumbers\.Contains\(OfficialNumber\)/);
  assert.doesNotMatch(reveal, /(?:->|\.)?(?:DrawNumber|OnNumberDrawn|ApplyCue)\s*\(/);
  assert.doesNotMatch(reveal, /CurrentNumber\s*=|DrawnNumbers\.(?:Add|Pop|Reset)|RandRange/);
});

test('native review guards light overrides, explicit route results and selective facial restoration', async () => {
  const bridge = await readFile(join(overlayRoot, 'Source/MiloCinematicStudio/MiloPlatformStudioSubsystem.cpp'), 'utf8');
  const grand = await readFile(join(overlayRoot, 'Source/MiloCinematicStudio/MiloGrandStudioDirector.cpp'), 'utf8');
  assert.match(bridge, /if \(bModeChanged\) Rig->SetAuto\(bAuto\)/);
  assert.match(bridge, /if \(EffectivePreset\.IsNone\(\) && bAuto\) EffectivePreset = SceneLight\(NewScene\)/);
  assert.match(bridge, /MiloPlatformPolicy::NeedsLightApplication\(bRecovery,bModeChanged,bIntentChanged\)/);
  assert.match(bridge, /ApplyMiloLook\(Look\.IsEmpty\(\) \? TEXT\("audience"\) : Look\)/);
  assert.match(bridge, /SetMiloMorphWeight\(AppliedExpression,0\.f\)/);
  assert.doesNotMatch(bridge, /->ResetMiloMorphs\(|->ClearMorphTargets\(/);
  assert.match(bridge, /GuestRouteSucceeded\(Grand->bGuestMoving,Grand->GuestRouteOutcome == EMiloGuestRouteOutcome::Completed\)/);
  assert.match(grand, /GuestRouteOutcome = EMiloGuestRouteOutcome::Completed;[\s\S]*?OnGuestRouteFinished\.Broadcast\(true\)/);
  assert.match(grand, /GuestRouteOutcome = EMiloGuestRouteOutcome::Blocked/);
  assert.match(grand, /GuestRouteOutcome = EMiloGuestRouteOutcome::Failed/);
  assert.match(bridge, /MiloPlatformPolicy::MotionDeadline\(Now,RequestStarted,Expires,ServerTime/);
  assert.match(bridge, /CancelVisualMotions\(Failed \? Reason/);
  assert.match(bridge, /Motion\.CueId != SnapshotCueId/);
  assert.match(bridge, /The server superseded the previous pending native command/);
  assert.match(bridge, /if \(Type == TEXT\("actor.stop"\)\) CancelVisualMotions\(/);
  assert.match(bridge, /if \(\(Hold == TEXT\("pause"\) \|\| NewScene == TEXT\("end"\)\) && \(bRecovery \|\| NewScene != Scene\)\) CancelVisualMotions/);
});

test('pure native policy compiles and executes independently of the unavailable UE runtime', async (t) => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const run = promisify(execFile);
  try { await run('c++', ['--version']); } catch { t.skip('No C++ compiler: pure policy execution remains open on this runner. UE actor compilation is separately open.'); return; }
  const root = await mkdtemp(join(tmpdir(), 'milo-native-policy-'));
  try {
    const source = `#include "MiloPlatformPolicies.h"
#include <cassert>
int main() {
  using namespace MiloPlatformPolicy;
  // Repeated snapshots cannot replay auto mode or overwrite a temporary preset; a real change can.
  assert(!NeedsLightApplication(false,false,false));
  assert(NeedsLightApplication(true,false,false));
  assert(NeedsLightApplication(false,true,false));
  assert(NeedsLightApplication(false,false,true));
  // A stopped/blocked/missing/aborted route is not successful, even though bMoving is false.
  assert(!GuestRouteSucceeded(false,false));
  assert(!GuestRouteSucceeded(true,true));
  assert(GuestRouteSucceeded(false,true));
  // Native camera/guest deadlines cannot outlive a short server grant; transport delay consumes the budget.
  assert(MotionDeadline(100,100,150000,100000,40)==140);
  assert(MotionDeadline(100,100,120000,100000,40)==119.75);
  assert(MotionDeadline(106,100,105000,100000,40)<106);
  assert(MotionTimedOut(119.75,119.75));
  assert(!MotionTimedOut(119,119.75));
}
`;
    const input = join(root, 'policy.cpp'), executable = join(root, 'policy');
    await writeFile(input, source);
    await run('c++', ['-std=c++17', '-Wall', '-Wextra', '-Werror', '-I', join(overlayRoot, 'Source/MiloCinematicStudio'), input, '-o', executable]);
    await run(executable);
  } finally { await rm(root, { recursive: true, force: true }); }
});
