import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
const legacyChecks=[
  'check-family-demo','check-family-extras','check-family-brand','check-player-auth','check-bingo','check-live-chat','check-chat-client',
  'check-milo-print','check-characters','check-cast-runner','check-milo-motion','check-milo-life',
  'check-milo-minigame-catalog','check-milo-minigame-server','check-milo-game-clock',
  'check-call-draw-hold','check-live-call-audio','check-live-calls','check-player-live-call',
  'check-regie-workspace','check-regie-panels','check-brand-contract','check-secrets',
  'check-youtube-player','check-startup-recovery','check-gpt-live',
  'check-show-preparation','check-studio-engine','check-show-cadence-audio','check-simple-preparation-ui','check-broadcast-preparation',
  'check-calls','check-force-cancel-calls','check-force-cancel-output','check-planner-api','check-planner-ui','check-openai','check-production','check-milo-brand-isolation','check-presentation',
  'check-claim-priority','check-family-consolation','check-bingo-orders','check-order-demo',
  'check-workspace-navigation','check-character-navigation','check-administration-ui','check-broadcast-shell','check-show-cue-ui',
  'check-magic-catalog','check-milo-studio-tour','check-milo-leg-render','check-milo-magic-render','check-milo-puppet-render','check-milo-effect-continuity',
  'check-livekit','check-live-call-output','check-live-call-runtime','check-live-call-recovery','check-mail-templates','check-mail-service','check-mail-ui','check-provider-settings-ui','check-obs-source-ui','check-obs-recovery','check-milo-ui','check-showtime','check-start-readiness','check-director-whisper-runtime','check-director-whisper-ui','check-director-whisper-server','check-live-director-whisper',
];
const checks=['tests/check-media-load.mjs','tests/check-program-broadcast.mjs','tests/check-staging-programme-fixture.mjs','tests/check-program-player.mjs','tests/check-program-claim-latency.mjs','tests/check-hosted-experience.mjs','tests/check-bunq-payment.mjs','scripts/check-livekit-media.mjs','tests/check-design-client.mjs','tests/check-official-audio.mjs','scripts/check-live-call-regie-ui.mjs','tests/check-show-design.mjs','tests/check-winner-call-results.mjs','tests/check-show-call-cues.mjs','tests/check-call-rundown.mjs','scripts/check-live-call-prepared.mjs','tests/check-magic-call-cues.mjs',...legacyChecks.map(name=>`scripts/${name}.mjs`),'tests/check-show-duplicate.mjs','tests/check-broadcast-settings.mjs','tests/check-broadcast-settings-ui.mjs','tests/check-round-editor.mjs','tests/check-rundown-moments.mjs','tests/check-premiere-plan.mjs','tests/check-show-audio.mjs','tests/check-audio-preparation-server.mjs','tests/check-prepared-show-audio.mjs','tests/check-output-preload.mjs','tests/check-output-heartbeat-pending.mjs','tests/check-output-audio-gesture.mjs','tests/check-standard-show.mjs','tests/check-force-cancel.mjs','tests/check-long-speech.mjs','tests/check-regie-resend-settings.mjs','tests/check-node-resend-mail.mjs','tests/check-protected-config.mjs','tests/check-protected-production.mjs','tests/check-node-storage.mjs','tests/check-node-game-queue.mjs','tests/check-queued-bingo-time.mjs','tests/check-node-runtime.mjs','tests/check-regie-provider-settings.mjs','tests/check-obs-access.mjs','tests/check-staging-workspace-preflight.mjs','tests/check-node-provider-fetch.mjs','tests/check-node-mail-gateway.mjs','tests/check-node-postgres-tls.mjs','tests/check-deploy-contract.mjs','tests/check-production-deploy.mjs','tests/check-deploy-database.mjs','tests/check-restore-relation-grants.mjs','tests/check-provision-runtime.mjs','tests/check-production-runtime.mjs','tests/check-production-bootstrap.mjs','tests/check-show-time.mjs','tests/check-game-invariants.mjs','tests/check-game-capacity.mjs','tests/check-family-claim-context.mjs','tests/check-live-feed.mjs','tests/check-live-feed-isolation.mjs','tests/check-v70-schema-upgrade.mjs','tests/check-show-time-audit.mjs','tests/check-account-mail.mjs','tests/check-staging-restore-relay.mjs','tests/check-staging-restore-target.mjs','tests/check-family-accessibility.mjs','tests/check-v70-restart-safety.mjs','tests/check-staging-capacity-v70.mjs'];
checks.unshift('tests/regie-game-projection.test.mjs');
checks.unshift('tests/vlampie-v51-r5-fixture-registration.test.mjs');
checks.unshift('tests/vlampie-v51-native-timeline-fixtures.test.mjs');
checks.unshift('tests/check-production-fixture.mjs','tests/check-production-media-smoke.mjs');
checks.unshift('tests/studio-3d-server.mjs','tests/check-studio-3d-control.mjs','tests/check-studio-3d-client.mjs','tests/check-output-producer-takeover.mjs','tests/check-studio-3d-obs.mjs','tests/studio-3d-sidecar.test.mjs','tests/studio-3d-native-source.test.mjs');
checks.unshift('tests/check-vlampie-v5-installer.mjs','tests/vlampie-v5-broadcast.mjs','tests/check-book-participation.mjs','tests/vlampie-v5-calls.mjs','tests/vlampie-v5-server.mjs','tests/vlampie-v5-results.mjs','tests/vlampie-v5-design.mjs','tests/check-vlampie-v5-client.mjs','tests/check-vlampie-v5-fixture.mjs','tests/check-refund-book-rights.mjs','tests/vlampie-v5-adapter.test.mjs','tests/check-vlampie-v5-media.mjs');
checks.unshift('tests/vlampie-v5-program-media.mjs','tests/vlampie-v5-prizes.mjs','tests/check-vlampie-v5-remote.mjs','tests/check-vlampie-v5-presenter.mjs','tests/check-vlampie-v5-presenter-runtime.mjs','tests/check-vlampie-v5-program-output.mjs');
checks.unshift('tests/check-vlampie-v5-panel-view.mjs','tests/check-vlampie-v5-community.mjs','tests/check-vlampie-v5-rundown-media-runtime.mjs','tests/check-vlampie-v5-announcement.mjs','tests/check-vlampie-v5-rundown-media.mjs','tests/check-vlampie-v5-operations.mjs','tests/check-vlampie-v5-media-hold-client.mjs','tests/check-vlampie-v5-bank.mjs');
checks.unshift('tests/vlampie-v5-grand-moves.mjs');
checks.unshift('tests/vlampie-v5-result-driver.mjs','tests/vlampie-v5-reused-fixture.test.mjs');
checks.unshift('tests/vlampie-v5-original-games.test.mjs');
checks.unshift('tests/vlampie-v5-clock-bounds.test.mjs');
checks.unshift('tests/vlampie-v5-preflight.mjs');
checks.unshift('tests/vlampie-v5-programme-calls.mjs');
checks.unshift('tests/vlampie-v5-call-probe.mjs','tests/vlampie-v5-call-receiver.test.mjs','tests/vlampie-v5-fixture-lifetime.test.mjs','tests/vlampie-v5-private-grand-probe.test.mjs','tests/vlampie-v5-native-generic-receipt.test.mjs');
checks.unshift('tests/vlampie-v5-orphan-auth-cleanup.test.mjs');
checks.unshift('tests/vlampie-v5-geometry-worker.test.mjs','tests/vlampie-v5-native-vervolg.test.mjs','tests/vlampie-v5-private-broadcast.mjs','tests/vlampie-v5-programme-capture.test.mjs','tests/vlampie-v5-programme-bundle.test.mjs','tests/vlampie-v5-private-receive-probe.test.mjs','tests/vlampie-v5-native-receipt.test.mjs');
checks.unshift('tests/vlampie-v5-programme-transport.test.mjs');
checks.unshift('tests/vlampie-v5-native-prefetch.test.mjs');
checks.unshift('tests/vlampie-v5-native-duplicate-operator.test.mjs');
checks.unshift('tests/vlampie-v5-native-targets.test.mjs');
checks.unshift('tests/vlampie-v5-duplicate-result-probe.test.mjs');
checks.unshift('tests/vlampie-v5-owner-context.test.mjs');
checks.unshift('tests/studio-3d-engine-error-diagnostics.test.mjs');
checks.unshift('tests/vlampie-v5-call-only-fixture.test.mjs');
checks.unshift('tests/vlampie-v51-host-fixture.test.mjs','tests/vlampie-v51-bundle-entry.test.mjs','tests/vlampie-v51-presenter.test.mjs','tests/vlampie-v51-preview.test.mjs','tests/vlampie-v51-native-call-projection.test.mjs','tests/vlampie-v51-native-preview-uploader.test.mjs','tests/vlampie-v51-rehearsal.test.mjs','tests/vlampie-v51-result-driver.test.mjs','tests/vlampie-v51-native-receipt.test.mjs','tests/vlampie-v51-soak.test.mjs');
checks.unshift('tests/vlampie-v51-video-build-bridge.test.mjs','tests/vlampie-v51-presenter-rehearsal.test.mjs');
checks.unshift('tests/vlampie-v51-programme-gpu.test.mjs','tests/vlampie-v51-result-timeline.test.mjs');
checks.unshift('tests/vlampie-v51-preservation.test.mjs');
checks.unshift('tests/check-node-family-guard.mjs');
checks.unshift('tests/check-node-output-guard.mjs','tests/check-studio-3d-output-lock.mjs');
checks.unshift('tests/vlampie-v51-frame-summary.test.mjs');
checks.unshift('tests/vlampie-v51-authority.test.mjs');
checks.unshift('tests/vlampie-v51-eighth-interruption.test.mjs','tests/vlampie-v51-eighth-file-handover.test.mjs','tests/vlampie-v51-hls-watch.test.mjs');
checks.unshift('tests/vlampie-v51-output-timing.test.mjs','tests/vlampie-v51-adapter-exit-diagnostic.test.mjs','tests/vlampie-v51-fault-soak-gate.test.mjs','tests/vlampie-v51-call-coverage.test.mjs','tests/vlampie-v51-official-ball-recovery.test.mjs','tests/vlampie-v51-auth-refresh.test.mjs','tests/vlampie-v51-encrypt-transfer.test.mjs','tests/vlampie-v51-call-silence.test.mjs','tests/vlampie-v51-call-import-review.test.mjs','tests/vlampie-v51-auth-export.test.mjs','tests/vlampie-v51-stimulus-cache.test.mjs','tests/vlampie-v51-safe-fault-handover.test.mjs','tests/vlampie-v51-first-seven-films.test.mjs');
checks.unshift('tests/vlampie-v51-r3-binding.test.mjs','tests/vlampie-v51-r3-bootstrap.test.mjs','tests/vlampie-v51-r3-call-cache.test.mjs','tests/vlampie-v51-r3-call-fault-scope.test.mjs','tests/vlampie-v51-r3-call-reuse.test.mjs','tests/vlampie-v51-r3-native-heartbeat.test.mjs','tests/vlampie-v51-r3-normal-cleanup.test.mjs','tests/vlampie-v51-r3-preparation.test.mjs','tests/vlampie-v51-r3-presenter-tools.test.mjs','tests/vlampie-v51-r3-private-pin.test.mjs','tests/vlampie-v51-r3-programme-recovery.test.mjs','tests/vlampie-v51-r3-registration-preservation.test.mjs','tests/vlampie-v51-r3-runtime-variants.test.mjs','tests/vlampie-v51-r3-runtime-closure.test.mjs','tests/vlampie-v51-r3-stimulus-duration.test.mjs','tests/vlampie-v51-r3-telemetry-bundle.test.mjs','tests/vlampie-v51-r2-registration-preservation.test.mjs');
checks.unshift('tests/vlampie-v51-native-heartbeat-timeout-recovery.test.mjs','tests/vlampie-v51-native-fallback-board-recovery.test.mjs','tests/vlampie-v51-compositor-delayed-proof.test.mjs','tests/vlampie-v51-compositor-proof-recovery.test.mjs');
checks.unshift('tests/vlampie-v51-native-heartbeat-recovery.test.mjs','tests/vlampie-v51-output-timing-attach.test.mjs','tests/vlampie-v51-observed-ball-import.test.mjs','tests/vlampie-v51-native-end.test.mjs','tests/vlampie-v51-browser-api-retry.test.mjs');
checks.unshift('tests/vlampie-v51-winner-speech.test.mjs');
checks.unshift('tests/vlampie-v51-result-recovery.test.mjs');
checks.unshift('tests/vlampie-v51-checkpoint-watch.test.mjs');
checks.unshift('tests/vlampie-v51-short-call-script.test.mjs');
checks.unshift('tests/vlampie-v51-fresh-fixture.test.mjs');
checks.unshift('tests/vlampie-v51-clock.test.mjs','tests/vlampie-v51-video-native-observation.test.mjs');
checks.unshift('tests/vlampie-v51-hls-rehearsal.test.mjs','tests/vlampie-v51-call-failure-rehearsal.test.mjs');
checks.unshift('tests/vlampie-v51-hls-control.test.mjs');
checks.unshift('tests/vlampie-v51-programme-pixel-readback.test.mjs');
checks.unshift('tests/vlampie-v51-pixel-readback-bench.test.mjs');
checks.unshift('tests/vlampie-v51-pixel-readback-file-bench.test.mjs','tests/vlampie-v51-full-native-targets.test.mjs','tests/vlampie-v51-presenter-r2-scope.test.mjs','tests/vlampie-v51-rehearsal-targets.test.mjs');
checks.unshift('tests/vlampie-v51-telemetry.test.mjs');
checks.unshift('tests/vlampie-v51-viewer-keeper.test.mjs');
checks.unshift('tests/vlampie-v51-full-clock.test.mjs');
checks.unshift('tests/vlampie-v51-ingress-delete.test.mjs');
checks.unshift('tests/vlampie-v51-network-process.test.mjs');
checks.unshift('tests/vlampie-v51-script-number-spacing.test.mjs','tests/vlampie-v51-script-diagnostic.test.mjs');
checks.unshift('tests/vlampie-v51-r3-official-ball-recovery.test.mjs','tests/vlampie-v51-r3-continued-soak.test.mjs');
checks.unshift('tests/private-publication-hold.test.mjs','tests/vlampie-v51-r4-preparation.test.mjs','tests/vlampie-v51-r4-readonly-observer.test.mjs','tests/vlampie-v51-r4-official-ball-recovery.test.mjs','tests/vlampie-v51-r4-fault-soak.test.mjs','tests/vlampie-v51-r4-continuity-order.test.mjs','tests/vlampie-v51-r4-native-heartbeat.test.mjs','tests/vlampie-v51-r4-programme-recovery.test.mjs');
checks.unshift('tests/vlampie-v51-direct-whip-probe.test.mjs','tests/vlampie-v51-direct-whip-ice.test.mjs','tests/vlampie-v51-direct-whip-consent.test.mjs');
checks.unshift('tests/vlampie-v51-r4-app-scope.test.mjs');
checks.unshift('tests/vlampie-v51-direct-whip-staging-proxy.test.mjs','tests/vlampie-v51-direct-whip-staging-probe.test.mjs','tests/vlampie-v51-direct-whip-frames.test.mjs');
checks.unshift('tests/vlampie-v51-hls-private-json.test.mjs');
checks.unshift('tests/vlampie-v51-r4-artifact-alias.test.mjs');
await mkdir('verification/local-testlogs',{recursive:true});
const results=[];
for(const path of checks){
  const name=path.split('/').at(-1).replace(/\.mjs$/,'');
  const started=Date.now();
  const result=spawnSync(process.execPath,[path],{encoding:'utf8',timeout:path==='tests/check-staging-capacity-v70.mjs'?300000:120000,env:{...process.env,CODEX_PRIMARY_RUNTIME_NODE_MODULES:new URL('../node_modules',import.meta.url).pathname}});
  await writeFile(`verification/local-testlogs/${name}.log`,(result.stdout||'')+(result.stderr||'')+(result.error?.message||''));
  results.push({name,exitCode:result.status,ms:Date.now()-started});
  console.log(`${result.status===0?'✓':'✗'} ${name} (${Date.now()-started} ms)`);
  if(result.status!==0)console.error((result.stdout||'')+(result.stderr||'')+(result.error?.message||''));
}
await writeFile('verification/local-tests.json',JSON.stringify({runtime:process.version,checks:results},null,2)+'\n');
if(results.some(r=>r.exitCode!==0))process.exitCode=1;
