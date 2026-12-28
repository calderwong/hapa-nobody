import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detailedPath, detailShots, readDetailed } from '../src/identity/detail.ts';
import { readFace, resolve, newId } from '../src/identity/recipe.ts';
import { preset } from '../src/identity/shots.ts';
import { predictProfile } from '../src/identity/reference.ts';

test('the detailed link shares only the resolved face and bounded numeric shot settings', () => {
  const r = preset('Vale');
  r.references.push({ id: newId(), kind: 'profile', sha256: '2'.repeat(64), age: 42, weight: 60, ratios: predictProfile(42, r.shape) });
  r.view.finish = 'clay';
  r.view.background = 'clear';
  const url = new URL(detailedPath(r, false, 12), 'file:///example/studio.html');
  assert.deepEqual(readFace(url.hash), resolve(r));
  for (const secret of [r.id, r.name, r.references[0].id, r.references[0].sha256]) assert.equal(url.href.includes(secret), false);
  const setup = readDetailed(url.searchParams.get('views1'));
  assert.equal(setup.samples, 12);
  assert.equal(setup.setup.view.finish, 'portrait');
  assert.deepEqual(detailShots(setup).map(s => s.yaw), r.sheet.angles);
  assert.ok(detailShots(setup).every(s => s.light === r.view.light && s.pitch === r.view.pitch));
  r.sheet.layout = 'lights';
  const lights = new URL(detailedPath(r, true, 4), url);
  const spec = readDetailed(lights.searchParams.get('views1'));
  assert.deepEqual(detailShots(spec).map(s => s.light), r.sheet.angles);
  assert.ok(detailShots(spec).every(s => s.yaw === r.view.yaw));
  assert.equal(lights.searchParams.get('hafif'), '0');
});

test('reject unbounded, malformed or unsupported detailed jobs', () => {
  const r = preset('Rowan');
  const url = new URL(detailedPath(r, false, 32), 'file:///a');
  const text = url.searchParams.get('views1');
  for (const change of [
    v => v.samples = 5000, v => v.setup.sheet.layout = 'variants', v => v.setup.sheet.angles.push(101),
    v => v.setup.sheet.size = 10000, v => v.setup.view.yaw = -181, v => v.extra = 'data',
  ]) {
    const x = JSON.parse(text);
    change(x);
    assert.throws(() => readDetailed(JSON.stringify(x)));
  }
  assert.throws(() => readDetailed(text + ' '.repeat(1500)));
});
