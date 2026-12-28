import assert from 'node:assert/strict';
import { test } from 'node:test';
import { preset } from '../src/identity/shots.ts';
import { captureRecipe, detailedPath, readDetailed } from '../src/identity/detail.ts';
import { readFace, parseRecipe, resolve, validate, shotSetup, upgrade, newId, DETAIL_SCHEMA, HAIR } from '../src/identity/recipe.ts';
import { hairConstant } from '../src/identity/hair.ts';
import { predict } from '../src/identity/reference.ts';
import { options } from '../tools/reference.mjs';

test('detailed exports can be reopened, without recomputing the fit or copying original IDs', () => {
  const source = upgrade(preset('Rowan'));
  source.references.push({ id: newId(), age: 49, sha256: '8'.repeat(64), weight: 83, ratios: predict(49, source.shape) });
  source.hair = 'copper';
  source.detail = { full: true, samples: 32 };
  source.sheet.layout = 'lights';
  source.view.background = 'paper';
  const face = resolve(source);
  const url = new URL(detailedPath(source, true, 32), 'file:///studio.html');
  const config = readDetailed(url.searchParams.get('views1'));
  const capture = captureRecipe(readFace(url.hash), config.setup, true, config.samples);
  const saved = JSON.stringify({ schema: DETAIL_SCHEMA, renderer: 'WebGPU', replay: capture });
  const restored = parseRecipe(saved);
  for (const k of [source.name, source.id, source.references[0].id, source.references[0].sha256]) assert.equal(saved.includes(k), false);
  assert.deepEqual(shotSetup(restored), config.setup);
  assert.deepEqual(resolve(restored), face);
  assert.deepEqual(parseRecipe(JSON.stringify(restored)), restored);
  assert.deepEqual(restored.detail, source.detail);
  assert.equal(restored.id, capture.id);
  assert.equal(restored.references.length, 0);
  assert.equal(restored.variation, 0);
  assert.ok(Object.values(restored.shape).some(n => !Number.isInteger(n)));
  assert.equal(detailedPath(restored, restored.detail.full, restored.detail.samples), detailedPath(source, true, 32));
  for (const change of [r => r.detail.samples = 0, r => r.detail.full = 'yes', r => r.variation = 12, r => r.hair = 'unknown',
    r => r.shape.jaw = 23.56, r => r.references = source.references, r => r.extra = { path: 'forbidden' }]) {
    const bad = JSON.parse(saved);
    change(bad.replay);
    assert.throws(() => parseRecipe(JSON.stringify(bad)));
  }
});

test('hair is independent of shape and lighting, with closed palettes and full worker handoff', () => {
  const r = preset('Original');
  const legacy = resolve(r);
  assert.deepEqual(resolve(upgrade(r)), legacy);
  assert.equal(new Set(HAIR.map(hairConstant)).size, HAIR.length);
  for (const hair of HAIR) {
    r.hair = hair;
    const url = new URL(detailedPath(validate(r), false, 4), 'file:///studio.html');
    assert.deepEqual(readFace(url.hash), resolve(r));
    assert.deepEqual(resolve(r).shape, legacy.shape);
    assert.equal(hairConstant(hair).includes('undefined'), false);
    assert.equal(shotSetup(r).hair, undefined);
  }
  assert.throws(() => readFace('#face1=' + encodeURIComponent(JSON.stringify({ ...legacy, hair: 'custom' }))));
  assert.throws(() => validate({ ...r, detail: { samples: 4, full: true, secret: '' } }));
});

test('the CLI stores the heavy renderer choices without invoking it', () => {
  const args = ['--preset','Sen','--check'];
  const { r } = options([...args, '--hair','silver','--samples','32','--quality','full']);
  assert.equal(resolve(r).hair,'silver');
  assert.deepEqual(r.detail, { full:true, samples:32 });
  for (const extra of [['--hair',''], ['--quality','other'], ['--samples','99999']]) assert.throws(() => options([...args,...extra]));
});
