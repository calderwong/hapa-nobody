import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { buildMesh } from '../tools/model.mjs';
import { png } from '../tools/png.mjs';
import { options } from '../tools/reference.mjs';
import { kafaKur } from '../src/kafes/kafa.ts';
import { icYas } from '../src/yas/yas.ts';
import { decodeMesh, pose, toOBJ } from '../src/studio/model.ts';
import { surface } from '../src/studio/surface.ts';
import { camera, render } from '../src/studio/render.ts';
import { dimensions, MAX_BYTES } from '../src/studio/image.ts';
import { History } from '../src/studio/history.ts';
import { emptySheet, place, portrait, reduce2 } from '../src/studio/print.ts';
import { filename, manifest, zip } from '../src/studio/pack.ts';
import { FINISH, original, parseRecipe, resolve } from '../src/identity/recipe.ts';
import { landmarks, measure, predict, MARKS } from '../src/identity/reference.ts';
import { castDefaults, castFrom } from '../src/identity/cast.ts';
import { personFrom } from '../src/identity/person.ts';
import { plan, preset, PRESETS } from '../src/identity/shots.ts';

let shared;
const model = () => shared ??= buildMesh();

test('the shipped ray mesh tracks all sampled positions on the full head to 0.02 mm', () => {
  const mesh = model();
  assert.throws(() => decodeMesh(new ArrayBuffer(8)));
  const base = kafaKur();
  assert.deepEqual(mesh.faces, Uint16Array.from(base.vekil.ucgen));
  const lead = preset('Sen');
  const cast = castFrom(lead,{...castDefaults(lead),spread:100});
  for (const r of [...PRESETS.map(preset),...cast]) {
    const who = resolve(r), name = r.name;
    for (const age of [8,18,24,38,58,67,90]) {
      const head = kafaKur({ ...personFrom(who), yas: icYas(age) });
      const { pos, eyes } = pose(mesh, who, age);
      let worst = 0;
      for (let i = 0; i < pos.length; i++) {
        const actual = head.konum[3 * head.vekil.kose[Math.floor(i / 3)] + i % 3];
        worst = Math.max(worst, Math.abs(pos[i] - actual));
      }
      assert.ok(worst < .00002, name + ' at age ' + age + ' error ' + worst);
      [head.goz.R, head.goz.L].forEach((eye, side) =>
        eye.merkez.forEach((v, j) => assert.ok(Math.abs(v - eyes[side][j]) < .000002)));
    }
  }
});

test('reference marks and an orthographic camera agree in pixel space', () => {
  const r = preset('Sen'), who = resolve(r);
  const frame = camera({ ...r.view, lens: 0, yaw: 0 }, 640, 800);
  const p = frame.project(frame.rotate(landmarks(r.view.age, who.shape), true));
  const measured = measure(MARKS.map((_, i) => [p[3*i], p[3*i + 1]]));
  const expected = predict(r.view.age, who.shape);
  for (const k of Object.keys(expected)) assert.ok(Math.abs(expected[k] - measured[k]) < .00001);
});

test('PNG bytes replay from recipe alone and every camera and appearance dial moves pixels', () => {
  const r = preset('Rowan');
  const out = (r) => png(render(surface(model(), resolve(r), r.view.age), r.view, 128));
  const baseline = out(r);
  assert.ok(baseline.equals(out(parseRecipe(JSON.stringify(r)))));
  assert.ok(baseline.equals(out({ ...r, name: 'a different label' })));
  for (const [key, value] of Object.entries({ age: 8, yaw: 90, pitch: -26, light: 30, elevation: 2,
    fill: 67, lens: 0, zoom: 110, background: 'clear' }))
    assert.ok(!baseline.equals(out({ ...r, view: { ...r.view, [key]: value } })), key);
  for (const [key, value] of Object.entries({ seed: 0, variation: 0, iris: 'brown', hair: 'copper', pigment: -100, flush: 100 }))
    assert.ok(!baseline.equals(out({ ...r, [key]: value })), key);
  const modes = FINISH.map(finish => out({ ...r, view: { ...r.view, finish } }).toString('base64'));
  assert.equal(new Set(modes).size, FINISH.length);
  // Unlit data passes keep geometric values when lights, skin or eyes change.
  for (const finish of ['normals', 'depth']) {
    const a = { ...r, view: { ...r.view, finish } };
    assert.ok(out(a).equals(out({ ...a, pigment: 47, iris: 'hazel', view: { ...a.view, light: 90 } })));
  }
});

test('captioned sheets match the individual PNG pixels and manifest coordinates', () => {
  const r = preset('Vale');
  r.sheet.angles = [-35,0,35]; r.sheet.size = 384; r.view.background = 'clear';
  const out = plan(r), sheet = emptySheet(out), meta = manifest(r, out);
  const tile = portrait(model(), out.shots[2], out.scale);
  place(sheet, out, 2, tile);
  const f = meta.frames[2];
  assert.equal(f.file, 'view-03.png');
  assert.equal(f.x, 768);
  assert.equal(f.y, 0);
  assert.equal(f.view.yaw, 35);
  for (let i = 0; i < tile.height; i++) {
    const offset = (sheet.width * (f.y + i) + f.x) * 4;
    assert.deepEqual(sheet.data.subarray(offset, offset + f.width * 4), tile.data.subarray(i * f.width * 4, (i + 1) * f.width * 4));
  }
  assert.equal(tile.data[3], 0);
  assert.equal(tile.data[(tile.width * tile.height / 2 + tile.width / 2) * 4 + 3], 255);
  assert.equal(sheet.data.at(-1), 255);
  const bytes = png(tile), info = dimensions(Uint8Array.from(bytes).buffer);
  assert.deepEqual(info, { width: tile.width, height: tile.height });
  const uncompressed = inflateSync(bytes.subarray(41, 41 + bytes.readUInt32BE(33)));
  assert.equal(uncompressed.length, tile.height * (tile.width * 4 + 1));
  assert.throws(() => place(sheet, out, 3, tile));
  const reduced = reduce2({ width: 2, height: 2, data: Uint8ClampedArray.of(4,6,8,255,0,0,0,0,0,0,0,0,0,0,0,0) });
  assert.deepEqual([...reduced.data], [4,6,8,64]);
});

test('the OBJ uses the same vertex and face order in metres', () => {
  const r = original(), m = model(), obj = toOBJ(m, resolve(r), 58);
  const lines = obj.split('\n');
  assert.equal(lines.filter(line => line.startsWith('v ')).length, m.rest.length / 3);
  assert.equal(lines.filter(line => line.startsWith('f ')).length, m.faces.length / 3);
  assert.equal(lines[3], 'v ' + Array.from(m.rest.slice(0,3), x => x.toFixed(6)).join(' '));
  assert.equal(lines[3 + m.rest.length / 3], 'f ' + Array.from(m.faces.slice(0,3), x => x + 1).join(' '));
});

test('one gesture is one undo and malformed imports leave the session intact', () => {
  const r = original(), h = new History(r);
  for (const seed of [1,2,3]) h.apply({ ...r, seed }, 'seed');
  h.apply(h.value);
  assert.throws(() => h.apply({ ...r, name: '' }));
  assert.equal(h.value.seed, 3);
  h.undo();
  assert.deepEqual(h.value, r);
  assert.equal(h.canUndo, false);
  h.redo();
  assert.equal(h.value.seed, 3);
  h.undo(); h.apply(preset('Vale'));
  assert.equal(h.canRedo, false);
});

test('invalid, oversized and unsupported image files are rejected before decode', () => {
  assert.throws(() => dimensions(new ArrayBuffer(MAX_BYTES + 1)));
  assert.throws(() => dimensions(new TextEncoder().encode('<svg width="1000" height="1000"></svg>').buffer));
  const png = new DataView(new ArrayBuffer(24));
  png.setUint32(0, 0x89504e47); png.setUint32(4, 0x0d0a1a0a); png.setUint32(12, 0x49484452);
  png.setUint32(16, 8000); png.setUint32(20, 8000);
  assert.throws(() => dimensions(png.buffer));
  const jpeg = new Uint8Array(32);
  jpeg.set([255,216,255,224,0,4,0,0,255,192,0,17,8,1,44,1,144]);
  assert.deepEqual(dimensions(jpeg.buffer),{width:400,height:300});
  const webp = new Uint8Array(32);
  webp.set(Buffer.from('RIFF0000WEBPVP8X')); webp.set([143,1,0,43,1,0],24);
  assert.deepEqual(dimensions(webp.buffer),{width:400,height:300});
});

test('archive names are fixed and CLI arguments go through recipe validation', async () => {
  assert.equal(filename('../../My face'),'nobody-my-face');
  await assert.rejects(zip(new Map([['../unsafe',new Blob()]])));
  const result = await zip(new Map([['manifest.json',new Blob(['{}'])]]));
  const data = Buffer.from(await result.arrayBuffer());
  assert.equal(data.readUInt32LE(0),0x04034b50);
  assert.equal(data.readUInt32LE(data.length - 22),0x06054b50);
  const parsed = options(['--preset','Rowan','--check','--shape','width=-45,jaw=20','--angles=-90,0,90','--lens','0']);
  assert.deepEqual(parsed.r.sheet.angles,[-90,0,90]);
  assert.equal(parsed.r.view.lens,0);
  assert.equal(parsed.r.shape.width,-45);
  for (const args of [['--seed','-1'],['--shape','cheek=100'],['--angles','0,0'],['--angles',''],['--size','8192'],['--labels','bad']])
    assert.throws(() => options(['--preset','Sen','--check',...args]));
});
