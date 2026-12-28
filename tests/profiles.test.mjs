import { test } from 'node:test';
import assert from 'node:assert/strict';
import { landmarks, fit, appliedError, measureProfile, predictProfile, predict, PROFILE_MARKS } from '../src/identity/reference.ts';
import { parseRecipe, newId, resolve, original, parseSetup, shotSetup, applySetup } from '../src/identity/recipe.ts';
import { shapeFrom } from '../src/identity/shape.ts';
import { preset, shotPreset } from '../src/identity/shots.ts';
import { camera } from '../src/studio/render.ts';

const target = { ...shapeFrom(() => 0), width: 51, jaw: -25, nose: -42, mouth: 12,
  chin: 38, chinDepth: 62, bridge: -38, forehead: -32 };
const source = (age, kind, shape = target) => ({
  id: newId(), kind, age, sha256: 'f'.repeat(64), weight: 75,
  ratios: kind === 'profile' ? predictProfile(age, shape) : predict(age, shape),
});

test('left, right, rotated and scaled profiles share the same three ratios', () => {
  const age = 37;
  for (const yaw of [-90,90]) {
    const f = camera({ ...original().view, yaw, lens: 0 }, 512, 640);
    const q = f.project(f.rotate(landmarks(age, target, true), true));
    const points = PROFILE_MARKS.map((_, i) => [q[i*3], q[i*3+1]]);
    const actual = measureProfile(points.map(([x,y]) => [2*x - y*.22 + 12, 2*y + x*.22]));
    const expected = predictProfile(age, target);
    for (const k of Object.keys(expected)) assert.ok(Math.abs(actual[k] - expected[k]) < .0001);
    assert.throws(() => measureProfile(points.slice(0,-1)));
    assert.throws(() => measureProfile([points[1],points[0],...points.slice(2)]));
  }
});

test('front and profile solve eight axes together and unobserved axes retain their seed', () => {
  const refs = [source(8, 'front'), source(24, 'profile'), source(57, 'front'), source(90, 'profile')];
  const fitResult = fit(refs);
  assert.equal(fitResult.keys.length, 8);
  assert.deepEqual(fitResult.shape, target);
  assert.ok(appliedError(refs, fitResult.shape) < .00001);
  const r = preset('Vale'), before = resolve(r);
  r.references = [refs[1]];
  assert.equal(resolve(r).shape.width, before.shape.width);
  assert.equal(resolve(r).shape.chin, before.shape.chin);
  r.references = refs;
  const roundtrip = parseRecipe(JSON.stringify(r));
  assert.deepEqual(roundtrip, r);
  const edited = resolve(roundtrip);
  assert.ok(appliedError(refs, edited.shape) > .001);
  assert.equal(edited.shape.brow, before.shape.brow);
  assert.equal(edited.shape.cheeks, before.shape.cheeks);
  r.references.forEach(v => v.weight = 0);
  assert.deepEqual(resolve(r), before);
  assert.equal(appliedError(r.references, before.shape), null);
  r.references[1].kind = 'front';
  assert.throws(() => parseRecipe(JSON.stringify(r)));
});

test('a shot setup is reusable across a cast and contains no subject or measurement metadata', () => {
  const a = preset('Sen'), b = preset('Rowan');
  a.references.push(source(58, 'front'));
  b.references.push(source(58, 'profile'));
  for (const key of ['portrait','sculpt','progression','relight','technical']) {
    const aShot = applySetup(a, shotPreset(key, a.view.age));
    const text = JSON.stringify(shotSetup(aShot));
    for (const value of [a.name,a.id,a.references[0].sha256,a.references[0].id,'iris','seed','shape'])
      assert.equal(text.includes(value), false);
    const other = applySetup(b, parseSetup(text));
    assert.deepEqual(shotSetup(other), shotSetup(aShot));
    assert.deepEqual(resolve(other), resolve(b));
    assert.deepEqual(other.references, b.references);
    assert.equal(other.id, b.id);
    other.sheet.ages[0] = 31;
    assert.equal(aShot.sheet.ages[0],8);
  }
  assert.throws(() => parseSetup(JSON.stringify(a)));
  assert.throws(() => parseSetup(JSON.stringify({ ...shotSetup(a), id: b.id })));
  assert.throws(() => parseRecipe(JSON.stringify(shotSetup(a))));
});
