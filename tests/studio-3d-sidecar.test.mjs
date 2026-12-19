import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { link, mkdir, readFile, writeFile, symlink, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { nativePacket, nativeRequest, readPrivateFile, startSidecar, validateConfig } from '../scripts/studio-3d/sidecar.mjs';
import {grantFixtureEveryoneRead,makeStudioPrivateFixture} from './helpers/studio-private-fixture.mjs';

const gameId = 'c0a32145-e27b-4b1f-ad7e-c9f01aedec63', engineId = '15dc2e79-b8a0-4d47-870f-a2dfb6fe10ca', nativeInstance = 'bd6bf639-530c-4da5-8e88-345e73397868';
const base = { origin: 'https://milo-staging.dgwebservices.nl', environment: 'https://milo-staging.dgwebservices.nl', gameId, engineId, generation: 4, grantTokenFile: '/private/grant', localTokenFile: '/private/native', port: 0 };
function packet(config = base) { const serverTime = Date.now(); return { version: 1, gameId, environment: config.environment, generation: 4, serverTime, snapshot: { schemaVersion: 1, gameId, environment: config.environment, generation: 4, version: { game: 12, studio: 8 }, roundIndex: 1, goalIndex: 0, epoch: 'isolated-rehearsal', drawn: [11, 45], lastNumber: 45, phase: 'round', hold: 'pause', scene: 'pause', programme: { source: '2d', camera: 'Wide' }, preview: { camera: 'Machine' }, audio: { owner: 'existing-output', speaking: false, mouth: 0 } }, commands: [], grant: { role: 'engine', expiresAt: serverTime + 60000 } }; }
function request(sequence = 1) { return { action: 'poll', engineId, sequence, nativeInstance }; }

test('native projection strips reserved draws, producer identities and call guests', () => {
  const value = packet(); value.snapshot.pending = { number: 69 }; value.snapshot.liveCall = { childName: 'PRIVATE' }; value.snapshot.producer = { session: 'PRIVATE' }; value.secret = 'PRIVATE';
  value.commands = [{ id: crypto.randomUUID(), sequence: 1, type: 'source.take', payload: { source: '3d' } }];
  const result = nativePacket(value, base);
  assert.deepEqual(result.snapshot.drawn, [11, 45]); assert.equal(result.snapshot.lastNumber, 45); assert.equal(result.commands.length, 0);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|pending|"number":69/);
});
test('foreign, expired, malformed and stale-binding snapshots fail closed', () => {
  for (const change of [p => { p.gameId = crypto.randomUUID(); }, p => { p.environment = 'https://other.invalid'; }, p => { p.generation--; }, p => { p.grant.expiresAt = p.serverTime; }, p => { p.grant.role = 'compositor'; }, p => { p.snapshot.drawn.push(11); }, p => { p.snapshot.lastNumber = 69; }, p => { p.snapshot.drawn = [76]; }]) { const p = packet(); change(p); assert.throws(() => nativePacket(p, base)); }
});
test('sidecar origin and native request cannot publish, draw or prove OBS output', () => {
  for (const origin of ['http://milo-staging.dgwebservices.nl', 'https://user:pass@example.com', 'https://example.com/path', 'https://example.com?token=hidden']) assert.throws(() => validateConfig({ ...base, origin }));
  for (const action of ['draw', 'publish', 'producer-claim']) assert.throws(() => nativeRequest({ ...request(), action }, base));
  assert.throws(() => nativeRequest({ ...request(), engineId: crypto.randomUUID() }, base));
  assert.throws(() => nativeRequest({ ...request(), action: 'ack', commandId: crypto.randomUUID(), status: 'applied', proof: { videoActive: true } }, base));
});
test('private token files reject broad permissions and filesystem links', async t => {
  const dir = await makeStudioPrivateFixture('milo-sidecar-permissions-');
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'secret'), broad = join(dir,'broad'), alias = join(dir,'alias');
  await writeFile(file, 'PRIVATE', {mode:0o600});
  await writeFile(broad, 'BROAD FIXTURE', {mode:0o600});
  assert.equal(await readPrivateFile(file), 'PRIVATE');
  await grantFixtureEveryoneRead(broad);
  await assert.rejects(readPrivateFile(broad), process.platform === 'win32' ? /Windows ACL/ : /mode 0600/);
  if (process.platform === 'win32') {
    await link(file, alias);
    await assert.rejects(readPrivateFile(alias), /regular file/);
    const junction = join(dir, 'junction');
    await symlink(dir, junction, 'junction');
    await assert.rejects(readPrivateFile(junction), /regular file/);
    await rm(junction);
  } else {
    await symlink(file, alias);
    await assert.rejects(readPrivateFile(alias), /regular file/);
  }
});
test('Windows sidecar rejects an unsafe output ACL before creating a loopback token', {skip: process.platform !== 'win32'}, async t => {
  const dir = await makeStudioPrivateFixture('milo-sidecar-broad-output-');
  t.after(() => rm(dir, {recursive:true, force:true}));
  const broad = join(dir, 'broad');
  await mkdir(broad);
  await grantFixtureEveryoneRead(broad);
  const localTokenFile = join(broad, 'local');
  await assert.rejects(startSidecar({...base, localTokenFile, sequenceFile:join(dir,'journal')}, {
    grantToken:'isolated-fake-grant-token-1234567890',
  }), /broad or untrusted Windows ACL/);
  await assert.rejects(readFile(localTokenFile), {code:'ENOENT'});
});
test('real loopback HTTP relay authenticates both hops and recovers durable ordering after restart', async () => {
  const dir = await makeStudioPrivateFixture('milo-sidecar-integration-'); const seen = []; const grant = 'isolated-rehearsal-grant-' + crypto.randomUUID();
  let config, sidecar, time = Date.now();
  const upstream = createServer(async (req, res) => {
    assert.equal(req.url, '/api/studio-3d/engine'); assert.equal(req.headers.authorization, 'Bearer ' + grant); assert.equal(req.headers.cookie, undefined);
    let body = ''; for await (const chunk of req) body += chunk; const parsed = JSON.parse(body); seen.push(parsed);
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(packet(config)));
  });
  await new Promise(ok => upstream.listen(0, '127.0.0.1', ok));
  try {
    const origin = 'http://127.0.0.1:' + upstream.address().port;
    config = { ...base, origin, environment: origin, allowLocalHttp: true, grantTokenFile: join(dir, 'grant'), localTokenFile: join(dir, 'local'), sequenceFile: join(dir, 'sequence.json') };
    await writeFile(config.grantTokenFile, grant, { mode: 0o600 }); sidecar = await startSidecar(config, { now: () => time }); const local = (await readFile(config.localTokenFile, 'utf8')).trim();
    const send = (body, headers = {}) => fetch('http://127.0.0.1:' + sidecar.port + '/bridge', { method: 'POST', headers: { Authorization: 'Bearer ' + local, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    assert.equal((await send(request(), { Authorization: 'Bearer wrong' })).status, 401);
    assert.equal((await send(request(), { Origin: 'https://malicious.invalid' })).status, 401);
    assert.equal((await send(request(), { Cookie: 'owner=hidden' })).status, 401);
    assert.equal((await send(request(998))).status, 200); assert.equal((await send(request(999))).status, 200);
    assert.deepEqual(seen.map(r => r.sequence), [1, 2]); assert.equal(seen[0].nativeInstance, undefined);
    assert.equal((await send({ ...request(), nativeInstance: crypto.randomUUID() })).status, 409);
    time += 10001;
    const replacement = crypto.randomUUID();
    assert.equal((await send({ ...request(1), nativeInstance: replacement })).status, 200);
    assert.equal((await send(request(1000))).status, 409);
    await sidecar.close(); sidecar = await startSidecar(config); const nextLocal = (await readFile(config.localTokenFile, 'utf8')).trim(); assert.notEqual(nextLocal, local);
    const response = await fetch('http://127.0.0.1:' + sidecar.port + '/bridge', { method: 'POST', headers: { Authorization: 'Bearer ' + nextLocal, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...request(1), nativeInstance: crypto.randomUUID() }) }); assert.equal(response.status, 200);
    assert.deepEqual(seen.map(r => r.sequence), [1, 2, 3, 4]); const journal = JSON.parse(await readFile(config.sequenceFile)); assert.equal(journal.sequence, 4); assert.equal(journal.engineId, engineId);
    assert.doesNotMatch(JSON.stringify(journal), new RegExp(grant));
  } finally { if (sidecar) await sidecar.close(); upstream.closeAllConnections(); await new Promise(ok => upstream.close(ok)); await rm(dir, { recursive: true, force: true }); }
});
test('relay fails safely on revoked grant and never reflects credentials', async () => {
  const dir = await makeStudioPrivateFixture('milo-sidecar-expired-'); let sidecar;
  try {
    const config = { ...base, grantTokenFile: join(dir, 'grant'), localTokenFile: join(dir, 'local') }; const grant = 'isolated-rehearsal-grant-' + crypto.randomUUID();
    sidecar = await startSidecar(config, { grantToken: grant, fetchImpl: async () => new Response(grant, { status: 401 }) });
    const local = (await readFile(config.localTokenFile, 'utf8')).trim(); const response = await fetch('http://127.0.0.1:' + sidecar.port + '/bridge', { method: 'POST', headers: { Authorization: 'Bearer ' + local, 'Content-Type': 'application/json' }, body: JSON.stringify(request()) });
    assert.equal(response.status, 401); assert.doesNotMatch(await response.text(), new RegExp(grant));
  } finally { if (sidecar) await sidecar.close(); await rm(dir, { recursive: true, force: true }); }
});

test('explicit V22 Grand commands and snapshot positions survive the narrow relay',()=>{
 const p=packet(),moveId=crypto.randomUUID();Object.assign(p.snapshot,{profile:'duindorp-v22',brandId:'vlampie',cameraMove:{id:moveId,move:'grand-opening',status:'paused',positionMs:9000,durationMs:30000,pauseReason:'show-hold'}});p.snapshot.preview.move={id:moveId,move:'grand-opening',positionMs:0,durationMs:30000};
 const command=(type,payload)=>({id:crypto.randomUUID(),sequence:1,type,payload,gameId,generation:4,version:p.snapshot.version,expiresAt:p.serverTime+10000});
 p.commands=[command('camera.move.prepare',{moveId,move:'grand-opening'}),command('camera.move.take',{moveId,move:'grand-opening',durationMs:30000}),...['pause','resume','cancel'].map(verb=>command('camera.move.'+verb,{moveId}))];
 const relayed=nativePacket(p,base);assert.equal(relayed.commands.length,5);assert.deepEqual(relayed.snapshot.cameraMove,p.snapshot.cameraMove);assert.deepEqual(relayed.snapshot.preview.move,p.snapshot.preview.move);assert.equal(relayed.snapshot.programme.source,'2d');
 const bad=structuredClone(p);bad.commands[1].payload.durationMs=30001;assert.throws(()=>nativePacket(bad,base));
 const legacy=structuredClone(p);delete legacy.snapshot.profile;delete legacy.snapshot.brandId;assert.throws(()=>nativePacket(legacy,base));
});

test('private broadcast scope and preparation duration survive without leaking unreleased winners',()=>{
 const p=packet(),winnerId=crypto.randomUUID();Object.assign(p.snapshot,{profile:'duindorp-v22',brandId:'vlampie',privateBroadcast:{version:1,id:crypto.randomUUID(),gameId,engineId,generation:4,mode:'private-rehearsal',expiresAt:p.serverTime+30000},result:{id:crypto.randomUUID(),acknowledged:false,winner:{name:'PRIVATE-WINNER'},entrants:[]}});
 const first=nativePacket(p,base);assert.deepEqual(first.snapshot.privateBroadcast,p.snapshot.privateBroadcast);assert.equal(first.snapshot.result,undefined);assert.equal(JSON.stringify(first).includes('PRIVATE-WINNER'),false);
 for(const change of [x=>x.engineId=crypto.randomUUID(),x=>x.gameId=crypto.randomUUID(),x=>x.generation=3,x=>x.mode='public',x=>x.expiresAt=p.serverTime-1,x=>x.expiresAt=p.grant.expiresAt+1,x=>x.providerKey='never-copy']){const bad=structuredClone(p);change(bad.snapshot.privateBroadcast);assert.throws(()=>nativePacket(bad,base));}
 p.privatePresentation={version:1,id:crypto.randomUUID(),profile:'duindorp-v22',gameId,resultId:crypto.randomUUID(),roundIndex:p.snapshot.roundIndex,goalIndex:p.snapshot.goalIndex,epoch:p.snapshot.epoch,gameCode:'plingo',mode:'native',winnerId,seed:1234,preparedAt:p.serverTime,durationSeconds:60,rehearsalOnly:true,entrants:[{id:crypto.randomUUID(),label:'Fictief A',ticket:'TEST-A'},{id:winnerId,label:'Fictief B',ticket:'TEST-B'}]};
 assert.throws(()=>nativePacket(p,base));const result=nativePacket(p,base,{requestAction:'presentation'});assert.equal(result.privatePresentation.durationSeconds,60);assert.equal(result.privatePresentation.rehearsalOnly,true);assert.equal(result.snapshot.result,undefined);
 p.privatePresentation.durationSeconds=91;assert.throws(()=>nativePacket(p,base,{requestAction:'presentation'}));
});
