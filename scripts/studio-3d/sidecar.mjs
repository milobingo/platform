#!/usr/bin/env node
/** A narrow native-engine relay. It neither owns programme audio nor writes game state. */
import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { open, unlink, rename } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {assertPrivateWindowsAcl,readPrivateFile} from './private-file.mjs';
export {readPrivateFile};
import {validateNativeControl,validateNativeMove} from '../vlampie-v5/native-controls.mjs';
import {V22_RESULT_GAMES} from '../vlampie-v5/result-artifacts.mjs';
import {isV51NativeBinding,validateNativeCallMagic,validateNativeResultTimeline,validateNativeResultObservation} from '../vlampie-v51/native-call-projection.mjs';

const MAX_REQUEST = 350 * 1024;
const MAX_RESPONSE = 256 * 1024;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ACTIONS = new Set(['poll', 'heartbeat', 'ack', 'presentation', 'presentation-ack', 'presentation-complete', 'preview-frame']);
const COMMANDS = new Set(['camera.prepare', 'camera.framing', 'camera.take', 'camera.move', 'camera.move.prepare', 'camera.move.take', 'camera.move.pause', 'camera.move.resume', 'camera.move.cancel', 'camera.reset', 'light.preset', 'light.intensity', 'light.pulse', 'light.mode', 'actor.action', 'actor.look', 'actor.expression', 'actor.caption', 'actor.stop', 'decor.visibility', 'guest.door', 'scene.cue', 'effect.play']);
const problem = (message, status = 400) => Object.assign(new Error(message), { status });
const ENGINE_ERROR_CODES = new Map([
  [400, new Set(['engine_request', 'capabilities', 'build'])],
  [401, new Set(['grant_required', 'grant_invalid', 'grant_expired'])],
  [403, new Set(['origin', 'environment', 'role'])],
  [409, new Set(['conflict', 'producer_control_changed', 'engine_busy', 'engine_sequence', 'applied_version', 'ack_binding', 'command_epoch', 'command_order', 'command_expired', 'command_claimed', 'command_unclaimed', 'ack_version', 'ack_final', 'transition_stale', 'native_pending', 'output_proof', 'studio_profile', 'native_instance_busy', 'native_request_inflight'])],
  [503, new Set(['storage', 'studio_environment', 'studio_unavailable'])]
]);

/** Fixed diagnostics only: never forward a platform message, body or credential. */
export function safeEngineErrorCode(value, status) {
  const code = value?.code ?? value?.error?.code;
  if (value?.code !== undefined && value?.error?.code !== undefined && value.code !== value.error.code) return 'upstream_unknown';
  return typeof code === 'string' && ENGINE_ERROR_CODES.get(status)?.has(code) ? code : 'upstream_unknown';
}
export async function readEngineErrorCode(response) {
  try {
    let size = 0; const chunks = [];
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 4096) return 'upstream_unknown';
      chunks.push(Buffer.from(chunk));
    }
    return safeEngineErrorCode(JSON.parse(Buffer.concat(chunks).toString('utf8')), response.status);
  } catch { return 'upstream_unknown'; }
}

export function validateConfig(value) {
  if (!value || typeof value !== 'object') throw problem('A sidecar configuration is required.');
  const origin = new URL(value.origin);
  const local = ['127.0.0.1', '[::1]'].includes(origin.hostname);
  if (origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/' || !(origin.protocol === 'https:' || origin.protocol === 'http:' && local && value.allowLocalHttp === true)) throw problem('Use an HTTPS platform origin, or explicitly enabled loopback HTTP for isolated tests.');
  if (!UUID.test(value.gameId || '') || !UUID.test(value.engineId || '') || value.environment !== origin.origin || !Number.isSafeInteger(value.generation) || value.generation < 1) throw problem('The grant must be bound to one show, engine, environment and producer generation.');
  const port = value.port ?? 17858;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw problem('Invalid loopback port.');
  for (const key of ['grantTokenFile', 'localTokenFile']) if (typeof value[key] !== 'string' || !value[key]) throw problem('Private token file paths are required.');
  return { origin: origin.origin, gameId: value.gameId, engineId: value.engineId, environment: value.environment, generation: value.generation, port, grantTokenFile: resolve(value.grantTokenFile), localTokenFile: resolve(value.localTokenFile), sequenceFile: resolve(value.sequenceFile || value.grantTokenFile + '.sequence.json') };
}

function equalSecret(actual, expected) {
  const left = Buffer.from(actual || ''), right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function jsonBody(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || '')) throw problem('Use application/json.', 415);
  const chunks = []; let size = 0;
  for await (const chunk of request) { size += chunk.length; if (size > MAX_REQUEST) throw problem('Request too large.', 413); chunks.push(chunk); }
  try { const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(size>64*1024&&value.action!=='preview-frame')throw problem('Request too large.',413);return value; } catch(error) { if(error.status)throw error;throw problem('Invalid JSON.'); }
}

function validVersion(value) { return value && Number.isSafeInteger(value.game) && value.game >= 0 && Number.isSafeInteger(value.studio) && value.studio >= 0; }
function selected(value, keys) { return Object.fromEntries(keys.filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]])); }

export function nativeRequest(value, config) {
  if (!value || typeof value !== 'object' || !ACTIONS.has(value.action) || value.engineId !== config.engineId || !Number.isSafeInteger(value.sequence) || value.sequence < 1) throw problem('Invalid native request.');
  const allowed = value.action === 'preview-frame' ? ['frame'] : value.action === 'heartbeat' ? ['build', 'capabilities', 'appliedVersion'] : value.action === 'ack' ? ['commandId', 'status', 'error', 'appliedVersion', 'observed'] : value.action === 'presentation' ? ['resultId'] : value.action === 'presentation-complete' ? ['presentationId','resultId','observed'] : value.action === 'presentation-ack' ? ['presentationId', 'resultId', 'status', 'error','observed'] : [];
  if(value.action==='preview-frame'&&(!isV51NativeBinding(config)||!value.frame||JSON.stringify(value.frame).length>350000||value.frame.role!=='preview'||value.frame.independentCamera!==true||value.frame.width!==640||value.frame.height!==360||!UUID.test(value.frame.captureId||'')))throw problem('Invalid independent Preview frame.');
  if (value.action === 'ack' && (!UUID.test(value.commandId || '') || !['accepted', 'applied', 'failed'].includes(value.status) || value.proof)) throw problem('Invalid native acknowledgement.');
  if (value.action === 'presentation' && !UUID.test(value.resultId || '')) throw problem('An official result identity is required.');
  if (value.action === 'presentation-ack' && (!UUID.test(value.presentationId || '') || !UUID.test(value.resultId || '') || !['accepted', 'applied', 'failed'].includes(value.status) || value.proof || value.error !== undefined && (typeof value.error !== 'string' || value.error.length > 200))) throw problem('Invalid private presentation acknowledgement.');
  if(value.action==='presentation-complete'&&(!isV51NativeBinding(config)||!UUID.test(value.presentationId||'')||!UUID.test(value.resultId||'')||!value.observed))throw problem('Invalid native presentation completion.');
  if (value.appliedVersion !== undefined && !validVersion(value.appliedVersion)) throw problem('Invalid applied version.');
  if(value.observed!==undefined&&['presentation-ack','presentation-complete'].includes(value.action)){if(!isV51NativeBinding(config))throw problem('Unexpected native result observation.');try{validateNativeResultObservation(value.observed,{complete:value.action==='presentation-complete'});}catch{throw problem('Invalid native result observation.');}}
  else if (value.observed !== undefined && (!value.observed || Object.keys(value.observed).some(key => key !== 'camera') || typeof value.observed.camera !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,79}$/.test(value.observed.camera))) throw problem('Invalid native camera observation.');
  if (value.error !== undefined && (typeof value.error !== 'string' || value.error.length > 300)) throw problem('Invalid native error.');
  if (value.build !== undefined && (typeof value.build !== 'string' || value.build.length > 120)) throw problem('Invalid native build.');
  return { action: value.action, engineId: config.engineId, sequence: value.sequence, ...selected(value, allowed) };
}

/** Explicit presentation projection; no producer sessions, call guests, claims or reserved numbers. */
export function nativePacket(value, config, { requestAction = 'poll' } = {}) {
  if (!value || value.version !== 1 || value.gameId !== config.gameId || value.environment !== config.environment || value.generation !== config.generation || !Number.isFinite(value.serverTime) || value.grant?.role !== 'engine' || value.grant.expiresAt <= value.serverTime) throw problem('The platform returned an invalid or expired engine binding.', 502);
  const input = value.snapshot;
  if (!input || input.schemaVersion !== 1 || input.gameId !== config.gameId || input.environment !== config.environment || input.generation !== config.generation || !validVersion(input.version) || !Array.isArray(input.drawn) || input.drawn.length > 75 || new Set(input.drawn).size !== input.drawn.length || input.drawn.some(n => !Number.isInteger(n) || n < 1 || n > 75) || input.lastNumber !== null && (!Number.isInteger(input.lastNumber) || !input.drawn.includes(input.lastNumber))) throw problem('The platform returned an invalid official-state snapshot.', 502);
  const snapshot = selected(input, ['schemaVersion', 'gameId', 'environment', 'generation', 'version', 'roundIndex', 'goalIndex', 'epoch', 'drawn', 'lastNumber', 'commitId', 'phase', 'hold', 'scene', 'pattern', 'replayEffects']);
  if (input.profile !== undefined || input.brandId !== undefined) {
    if (input.profile !== 'duindorp-v22' || input.brandId !== 'vlampie') throw problem('The platform returned an unsupported native studio profile.', 502);
    snapshot.profile = input.profile; snapshot.brandId = input.brandId;
    if(['opening','intro','prize','gallery','beach','caller','finale','wait','bingo'].includes(input.presentationScene))snapshot.presentationScene=input.presentationScene;
    if(input.prize)snapshot.prize=selected(input.prize,['title','sponsor','model']);
  }
  snapshot.programme = selected(input.programme || {}, ['source','camera','framing']);
  snapshot.preview = selected(input.preview || {}, ['camera','framing']);
  if(input.resultTimeline!==undefined){if(input.resultTimeline?.gameId!==undefined&&input.resultTimeline.gameId!==config.gameId)throw problem('Foreign native result timeline.',502);snapshot.resultTimeline=validateNativeResultTimeline(input.resultTimeline===null?null:selected(input.resultTimeline,['version','presentationId','resultId','epoch','clockId','positionMs','durationMs','playing','sampledAt']),{binding:config,now:value.serverTime});}
  if(input.preview?.move!==undefined){if(snapshot.profile!=='duindorp-v22')throw problem('Grand preview requires the explicit V22 profile.',502);snapshot.preview.move=validateNativeMove(input.preview.move,{preview:true});}
  if(input.cameraMove!==undefined){if(snapshot.profile!=='duindorp-v22')throw problem('Grand state requires the explicit V22 profile.',502);snapshot.cameraMove=validateNativeMove(input.cameraMove);}
  if(input.privateBroadcast!==undefined){
    const b=input.privateBroadcast,keys=['version','id','gameId','engineId','generation','mode','expiresAt'];
    if(snapshot.profile!=='duindorp-v22'||!b||Object.keys(b).some(k=>!keys.includes(k))||b.version!==1||!UUID.test(b.id||'')||b.gameId!==config.gameId||b.engineId!==config.engineId||b.generation!==config.generation||b.mode!=='private-rehearsal'||!Number.isSafeInteger(b.expiresAt)||b.expiresAt<=value.serverTime||b.expiresAt>value.grant.expiresAt)throw problem('The private broadcast permission does not fit this engine binding.',502);
    snapshot.privateBroadcast=selected(b,keys);
  }
  if (input.result&&(!snapshot.profile||input.result.acknowledged===true||isV51NativeBinding(config)&&input.result.presentationAuthorized===true)) snapshot.result = { ...selected(input.result, ['id', 'type', 'roundIndex', 'goalIndex', 'minigame', 'acknowledged', 'acknowledgedAt', 'presenting', ...(isV51NativeBinding(config)?['presentationAuthorized']:[])]), pattern: selected(input.result.pattern || {}, ['id', 'title']), prize: selected(input.result.prize || {}, ['title']), winner: selected(input.result.winner || {}, ['name', 'ticket']), entrants: (input.result.entrants || []).map(entry => selected(entry, ['name', 'ticket'])) };
  if (input.pattern) snapshot.pattern = selected(input.pattern, ['id', 'title', 'cells', 'freeCenter', 'variant']);
  if (input.studio) snapshot.studio = { light: selected(input.studio.light || {}, ['mode', 'preset', 'intensity', 'overrideCueId']), actors: Object.fromEntries(Object.entries(input.studio.actors || {}).map(([id, state]) => [id, selected(state, ['look', 'expression', 'caption'])])), decor: Object.fromEntries(Object.entries(input.studio.decor || {}).filter(([, visible]) => typeof visible === 'boolean')), door: input.studio.door };
  if (input.currentCue) snapshot.currentCue = { ...selected(input.currentCue, ['id', 'type']), ...(input.currentCue.studio3d ? { studio3d: selected(input.currentCue.studio3d, ['camera', 'light', 'action', 'expression', 'effect', 'transition', 'transitionMs']) } : {}) };
  if(input.callMagic!==undefined)snapshot.callMagic=validateNativeCallMagic(input.callMagic,{binding:config,hold:input.hold,now:value.serverTime});
  snapshot.audio = { owner: 'existing-output', speaking: input.audio?.speaking === true, mouth: Math.max(0, Math.min(1, Number(input.audio?.mouth) || 0)) };
  const commands = (value.commands || []).filter(command => COMMANDS.has(command.type)).map(command => {
    if (!UUID.test(command.id || '') || command.gameId !== config.gameId || command.generation !== config.generation || !Number.isSafeInteger(command.sequence) || !validVersion(command.version) || !Number.isFinite(command.expiresAt) || command.expiresAt <= value.serverTime || !command.payload || typeof command.payload !== 'object' || Array.isArray(command.payload)) throw problem('The platform returned an invalid native command.', 502);
    if(command.type.startsWith('camera.move.')){if(snapshot.profile!=='duindorp-v22')throw problem('Grand commands require the explicit V22 profile.',502);validateNativeControl(command.type,command.payload);}
    return selected(command, ['id', 'sequence', 'type', 'payload', 'gameId', 'generation', 'version', 'createdAt', 'expiresAt', 'cueId']);
  });
  if (commands.length > 64) throw problem('Too many queued native commands.', 502);
  let privatePresentation;
  if (value.privatePresentation !== undefined) {
    if (requestAction !== 'presentation') throw problem('Private outcomes are permitted only on the dedicated preparation request.', 502);
    const p = value.privatePresentation;
    if (snapshot.profile !== 'duindorp-v22' || !p || p.version !== 1 || p.profile !== 'duindorp-v22' || p.gameId !== config.gameId || !UUID.test(p.id || '') || !UUID.test(p.resultId || '') || p.roundIndex !== snapshot.roundIndex || p.goalIndex !== snapshot.goalIndex || p.epoch !== snapshot.epoch || !['native', 'announcement'].includes(p.mode) || !Number.isSafeInteger(p.seed) || p.seed < 0 || p.seed > 4294967295 || !Array.isArray(p.entrants) || p.entrants.length < 1 || p.entrants.length > 128 || p.entrants.some(e => !UUID.test(e?.id || '') || typeof e.label !== 'string' || e.label.length > 100 || typeof e.ticket !== 'string' || e.ticket.length > 100) || new Set(p.entrants.map(e => e.id)).size !== p.entrants.length || !p.entrants.some(e => e.id === p.winnerId)) throw problem('Invalid private Vlampie presentation binding.', 502);
    const spec=V22_RESULT_GAMES.find(g=>g.id===p.gameCode);
    if(p.mode==='native'&&(!spec||!Number.isInteger(p.durationSeconds)||p.durationSeconds<spec.minSeconds||p.durationSeconds>spec.maxSeconds))throw problem('The private native duration is outside its canonical game bounds.',502);
    privatePresentation = { ...selected(p, ['version', 'id', 'profile', 'gameId', 'resultId', 'roundIndex', 'goalIndex', 'epoch', 'gameCode', 'mode', 'fallbackReason', 'winnerId', 'seed', 'preparedAt','durationSeconds','rehearsalOnly']), entrants: p.entrants.map(e => selected(e, ['id', 'label', 'ticket'])) };
  }
  let presentationRequest;
  if(value.presentationRequest!==undefined){const p=value.presentationRequest;if(snapshot.profile!=='duindorp-v22'||!p||!UUID.test(p.id||'')||!UUID.test(p.resultId||''))throw problem('Invalid V22 preparation request.',502);presentationRequest=selected(p,['id','resultId']);}
  return { version: 1, gameId: config.gameId, environment: config.environment, generation: config.generation, serverTime: value.serverTime, snapshot, commands, grant: selected(value.grant, ['role', 'expiresAt']), ...(privatePresentation ? { privatePresentation } : {}),...(presentationRequest?{presentationRequest}:{}) };
}

async function limitedJson(response) {
  let size = 0; const chunks = [];
  for await (const chunk of response.body) { size += chunk.length; if (size > MAX_RESPONSE) { throw problem('Platform response too large.', 502); } chunks.push(Buffer.from(chunk)); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw problem('Invalid platform response.', 502); }
}

export async function startSidecar(rawConfig, { fetchImpl = fetch, grantToken: suppliedToken, localToken: suppliedLocalToken, now = Date.now } = {}) {
  const config = validateConfig(rawConfig);
  const grantToken = suppliedToken || await readPrivateFile(config.grantTokenFile);
  if (!/^[\x21-\x7e]{24,4096}$/.test(grantToken)) throw problem('Invalid private engine grant.', 500);
  const localToken = suppliedLocalToken || randomBytes(32).toString('hex');
  if (process.platform === 'win32') {
    // Both output files inherit from these directories. Check before any secret is written.
    for (const directory of new Set([dirname(config.localTokenFile), dirname(config.sequenceFile)])) {
      await assertPrivateWindowsAcl(directory);
    }
  }
  // Refuse to overwrite another sidecar's credentials; a stale file needs an explicit operator cleanup.
  const tokenFile = await open(config.localTokenFile, 'wx', 0o600);
  try {
    try { await assertPrivateWindowsAcl(config.localTokenFile); await tokenFile.writeFile(localToken + '\n'); }
    finally { await tokenFile.close(); }
  } catch (error) { await unlink(config.localTokenFile).catch(() => {}); throw error; }
  let remoteSequence = 0, pending = false, closed = false, nativeInstance = null, nativeLastSeen = 0;
  try { const saved = JSON.parse(await readPrivateFile(config.sequenceFile)); if (saved.engineId !== config.engineId || saved.gameId !== config.gameId || saved.generation !== config.generation || !Number.isSafeInteger(saved.sequence) || saved.sequence < 0) throw problem('The sequence journal belongs to another pairing.', 500); remoteSequence = saved.sequence; }
  catch (error) { if (error.code !== 'ENOENT') { await unlink(config.localTokenFile).catch(() => {}); throw error; } }
  const server = createServer(async (request, response) => {
    const reply = (status, data) => { response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }); response.end(JSON.stringify(data)); };
    try {
      if (request.method !== 'POST' || request.url !== '/bridge') throw problem('Not found.', 404);
      if (request.headers.origin || request.headers.cookie || !equalSecret(request.headers.authorization, 'Bearer ' + localToken)) throw problem('Native authorization required.', 401);
      const input = await jsonBody(request);
      if (!UUID.test(input.nativeInstance || '')) throw problem('A native process identity is required.');
      if (nativeInstance && nativeInstance !== input.nativeInstance && now() - nativeLastSeen < 10000) throw Object.assign(problem('Another native process currently owns this sidecar. Wait for its ten-second connection lease after stopping it.', 409), { safeCode: 'native_instance_busy' });
      const body = nativeRequest(input, config);
      if (pending) throw Object.assign(problem('A native request is still in flight.', 409), { safeCode: 'native_request_inflight' });
      nativeInstance = input.nativeInstance; nativeLastSeen = now();
      pending = true;
      try {
        // Persist before sending: neither a dropped response nor a process restart can reuse a sequence.
        body.sequence = ++remoteSequence;
        const temporaryJournal = config.sequenceFile + '.tmp-' + process.pid;
        const journal = await open(temporaryJournal, 'wx', 0o600);
        try { await journal.writeFile(JSON.stringify({ engineId: config.engineId, gameId: config.gameId, generation: config.generation, sequence: remoteSequence })); await journal.sync(); } finally { await journal.close(); }
        await rename(temporaryJournal, config.sequenceFile);
        const upstream = await fetchImpl(config.origin + '/api/studio-3d/engine'+(body.action==='preview-frame'?'?preview=1':''), { method: 'POST', redirect: 'error', headers: { Authorization: 'Bearer ' + grantToken, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(body.action==='preview-frame'?250:6000) });
        if (!upstream.ok) {
          const safeCode = await readEngineErrorCode(upstream);
          throw Object.assign(problem(upstream.status === 401 || upstream.status === 403 ? 'Engine grant expired or revoked. Pair this show again.' : 'The platform did not confirm the native request.', upstream.status >= 400 && upstream.status <= 599 ? upstream.status : 502), { safeCode });
        }
        const value=await limitedJson(upstream);
        if(body.action==='preview-frame'){if(value?.ok!==true||value.captureId!==body.frame.captureId||value.sequence!==body.frame.sequence)throw problem('Independent Preview was not confirmed.',502);reply(200,{ok:true,captureId:value.captureId,sequence:value.sequence});}
        else reply(200, nativePacket(value, config, { requestAction: body.action }));
      } finally { pending = false; }
    } catch (error) { reply(error.status || 502, { error: error.status ? error.message : 'The platform connection is unavailable. The official show state is unchanged.', ...(error.safeCode ? { code: error.safeCode } : {}) }); }
  });
  server.requestTimeout = 8000; server.headersTimeout = 5000;
  try { await new Promise((ok, reject) => { server.once('error', reject); server.listen(config.port, '127.0.0.1', ok); }); }
  catch (error) { await unlink(config.localTokenFile).catch(() => {}); throw error; }
  return { config, server, port: server.address().port, close: async () => { if (closed) return; closed = true; server.closeAllConnections(); await new Promise(ok => server.close(ok)); await unlink(config.localTokenFile).catch(() => {}); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw problem('Usage: node scripts/studio-3d/sidecar.mjs /private/sidecar.json');
    const config = JSON.parse(await readPrivateFile(resolve(process.argv[2])));
    const sidecar = await startSidecar(config);
    process.stdout.write(`Milo native sidecar listening on 127.0.0.1:${sidecar.port}; programme audio remains with the existing output.\n`);
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void sidecar.close().then(() => process.exit(0)); });
  } catch (error) { process.stderr.write((error.status ? error.message : 'Sidecar startup failed. Check the private configuration and file permissions.') + '\n'); process.exitCode = 1; }
}
