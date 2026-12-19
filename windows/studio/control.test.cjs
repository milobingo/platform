const test = require('node:test');
const assert = require('node:assert/strict');
const {STAGING, validOrigin, projectWindow, readGrant} = require('./control.cjs');

const grant = {
  gameId: '11111111-1111-4111-8111-111111111111',
  engineId: '22222222-2222-4222-8222-222222222222',
  generation: 3,
  environment: STAGING,
  token: 'fixture-grant-not-a-credential',
};

test('desktop authorization stays on the staging origin', () => {
  assert.equal(validOrigin(`${STAGING}/regie`), true);
  for (const value of [`${STAGING}.example.com`, `http://${new URL(STAGING).hostname}`, 'file:///regie']) {
    assert.equal(validOrigin(value), false);
    assert.throws(() => readGrant({...grant, environment: value}), /stagingshow/);
  }
  assert.throws(() => readGrant({...grant, generation: 0}), /stagingshow/);
  assert.deepEqual(readGrant({...grant, allowPrivateBroadcast: true}), grant);
});

test('saved windows return to the default display after a monitor is unplugged', () => {
  const primary = {workArea: {x: 0, y: 0, width: 1920, height: 1040}};
  const secondary = {workArea: {x: -1200, y: 0, width: 1200, height: 1000}};
  const bounds = {x: -1190, y: 20, width: 800, height: 620};
  assert.deepEqual(projectWindow(bounds, [primary, secondary]), bounds);
  assert.deepEqual(projectWindow(bounds, [primary]), {});
});
