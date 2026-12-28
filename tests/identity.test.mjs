import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { measurementBasis } from '../tools/calibration.mjs';
import { AXES, shapeFrom, shapeField } from '../src/identity/shape.ts';
import { fit, measure, predict, FIT_KEYS } from '../src/identity/reference.ts';
import { original, resolve, parseRecipe, newId, readFace, validate, viewerPath } from '../src/identity/recipe.ts';
import { MAX_PIXELS, plan, preset, PRESETS } from '../src/identity/shots.ts';
import { personFrom } from '../src/identity/person.ts';
import { kafaKur, yasAlan } from '../src/kafes/kafa.ts';
import { ADAM } from '../src/sozlesme/kisi.ts';
import { agirlik, SIRA } from '../src/yas/yas.ts';
import { onbellekli } from '../src/cizici/onbellek.ts';

const zero = shapeFrom(() => 0);
const ref = (age, shape = zero) => ({ id: newId(), age, ratios: predict(age, shape), sha256: 'a'.repeat(64), weight: 100 });

test('stock recipe is the upstream object, including its table key', () => {
  assert.equal(personFrom(resolve(original())), ADAM);
  assert.equal(personFrom(), ADAM);
  assert.equal(readFace('#unrelated'), undefined);
  assert.equal(personFrom(resolve(preset('Sen'))).ad, 'adam');
});

test('portable recipes preserve IDs, reproduce settings and keep sources out of the link', () => {
  const r = preset('Rowan');
  r.references.push(ref(24), ref(58));
  const copy = parseRecipe(JSON.stringify(r));
  assert.deepEqual(copy, r);
  assert.deepEqual(validate(copy), r);
  assert.deepEqual(resolve(copy), resolve(r));
  const url = new URL(viewerPath(copy), 'file:///example/studio.html');
  assert.equal(url.searchParams.get('yas'), String(r.view.age));
  assert.deepEqual(readFace(url.hash), resolve(r));
  assert.equal(url.searchParams.get('isci'), '2');
  assert.equal(url.searchParams.get('hafif'), '1');
  const full = new URL(viewerPath(r, 'full'), url);
  assert.equal(full.searchParams.get('hafif'), '0');
  assert.equal(full.hash, url.hash);
  for (const secret of [r.id, r.name, r.references[0].sha256, r.references[0].id]) assert.ok(!url.hash.includes(secret));
  const other = preset('Rowan');
  assert.notEqual(other.id, r.id);
  other.name = 'An edited label';
  assert.deepEqual(resolve(other), resolve(preset('Rowan')));
});

test('malformed input is refused before it touches the renderer', () => {
  for (const change of [
    { id: undefined }, { name: ' ' }, { seed: -1 }, { seed: 1000000 }, { seed: '0' }, { schema: 'future' },
    { shape: { ...zero, jaw: 2.4 } }, { pigment: NaN }, { iris: 'unknown' }, { extra: 1 },
    { references: [{ ...ref(8), ratios: {} }] }, { references: Array(2).fill(ref(24)) },
    { view: { ...original().view, lens: 1 } }, { view: { ...original().view, age: 7 } },
    { sheet: { ...original().sheet, angles: [0, 0] } }, { sheet: { ...original().sheet, size: 4096 } },
  ]) assert.throws(() => validate({ ...original(), ...change }));
  assert.throws(() => parseRecipe(' '.repeat(16385)));
  for (const hash of ['#face1=%', '#face1={}', '#face2={}', '#face1=' + 'x'.repeat(1801)])
    assert.throws(() => readFace(hash));
});

test('landmark measurement compensates for crop, scale and roll, and detects swapped marks', () => {
  const points = [[100, 70], [160, 70], [61, 91], [199, 91], [80, 145], [180, 145],
    [112, 105], [148, 105], [106, 129], [154, 129], [128, 175]];
  const moved = points.map(([x, y]) => [x * 2 - y / 2 + 7, y * 2 + x / 2 + 11]);
  assert.deepEqual(measure(points), measure(moved));
  assert.throws(() => measure(points.slice(1)));
  const swapped = points.slice();
  [swapped[0], swapped[1]] = [points[1], points[0]];
  assert.throws(() => measure(swapped));
});

test('five fitted controls reproduce known input and ignore zero-weight additions', () => {
  const target = { ...zero, width: 61, jaw: -47, nose: -70, mouth: 44, chin: 33 };
  const sources = [ref(8, target), ref(47, target), ref(90, target)];
  const solved = fit(sources);
  for (const key of FIT_KEYS) assert.ok(Math.abs(solved.shape[key] - target[key]) < 0.2, key);
  assert.ok(solved.error < 0.001);
  assert.equal(solved.shape.bridge, 0);
  assert.deepEqual(fit([...sources, { ...ref(58), weight: 0 }]), solved);
  assert.equal(fit([]).error, null);
  assert.ok(fit([{ ...ref(24), ratios: { ...predict(24, zero), width: 3 } }]).limited.includes('width'));
  const r = original();
  r.references = sources;
  assert.deepEqual(resolve(r).shape, target);
  r.influence = 0;
  assert.deepEqual(resolve(r).shape, zero);
});

test('view edits do not change identity and the sheet stays within its memory bounds', () => {
  const r = preset('Vale');
  const first = resolve(r);
  r.view.age = 85; r.view.light = 126; r.view.finish = 'wire';
  assert.deepEqual(resolve(r), first);
  r.sheet.size = 1024; r.sheet.ages.push(70);
  for (const [layout, count] of [['turn',5],['ages',5],['matrix',25],['lights',5],['variants',4]]) {
    r.sheet.layout = layout;
    const p = plan(r);
    assert.equal(p.shots.length, count);
    assert.ok(p.width * p.height <= MAX_PIXELS && Math.max(p.width, p.height) <= 4096);
    assert.deepEqual(p.shots[0].person, first);
    if (layout === 'variants') assert.notDeepEqual(p.shots[1].person.shape, first.shape);
    else for (const shot of p.shots) assert.deepEqual(shot.person, first);
  }
});

test('measurement basis is generated from the actual four heads', () => {
  assert.equal(measurementBasis(), readFileSync(new URL('../src/identity/basis.ts', import.meta.url), 'utf8'));
});

test('every control affects the real mesh and preserves the neck, eyes and seam copies', () => {
  const k = kafaKur(ADAM);
  for (const key of AXES) {
    const field = shapeField(k.konum, { ...zero, [key]: 100 });
    let peak = 0;
    for (let i = 0; i < field.length; i += 3) {
      const d = Math.hypot(field[i], field[i+1], field[i+2]);
      if (k.konum[i+1] < -0.122) assert.equal(d, 0);
      peak = Math.max(peak, d);
    }
    assert.ok(peak > 0.001 && peak < 0.011, key + ': ' + peak);
  }
  for (const name of PRESETS.slice(0,3)) {
    const q = kafaKur(personFrom(resolve(preset(name))));
    assert.ok(q.konum.every(Number.isFinite));
    assert.equal(q.ucgen, k.ucgen);
    assert.equal(q.uv, k.uv);
    assert.notDeepEqual(q.konum, k.konum);
    for (const [key, indices] of Object.entries(q.egri)) if (key.startsWith('kapak_'))
      for (const i of indices) for (let j = i*3; j < i*3+3; j++) assert.equal(q.konum[j], k.konum[j]);
    for (let i = 0; i < q.asil.length; i++) if (q.asil[i] !== i) {
      for (let a = 0; a < 3; a++) assert.equal(q.konum[i*3+a], q.konum[q.asil[i]*3+a]);
    }
  }
});

test('GPU input and direct CPU heads agree for anchors and intermediate ages', () => {
  const person = personFrom(resolve(preset('Rowan')));
  const rest = kafaKur(person).konum, deltas = yasAlan(person);
  for (const yas of [8, 19.7, 24, 39, 58, 74, 90]) {
    const w = agirlik(yas);
    const actual = kafaKur({ ...person, yas }).konum;
    let worst = 0;
    for (let i = 0; i < rest.length; i++) {
      let v = rest[i];
      for (let j = 0; j < SIRA.length; j++) v += w[SIRA[j]] * deltas[j * rest.length + i];
      worst = Math.max(worst, Math.abs(v - actual[i]));
    }
    assert.ok(worst < 1e-7, 'age ' + yas + ' worst error in m: ' + worst);
  }
});

test('transient compute jobs bypass cache reads and deferred writes', async () => {
  let calls = 0;
  for (let i = 1; i <= 2; i++) {
    const q = await onbellekli('', 'kafa', {}, () => ++calls, () => assert.fail('write scheduled'));
    assert.deepEqual(q, { v: i, okundu: false });
  }
});
