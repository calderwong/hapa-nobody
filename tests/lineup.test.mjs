import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PIXELS, MAX_SIDE, preset } from '../src/identity/shots.ts';
import { lineup, LINEUP, LINEUP_FILE, lineupSetup, parseDocument, planLineup } from '../src/identity/lineup.ts';
import { resolve, upgrade } from '../src/identity/recipe.ts';
import { manifest } from '../src/studio/pack.ts';
import { options } from '../tools/reference.mjs';

test('compare faces under matched framing with per-identity age as an explicit choice', () => {
  const rows = [preset('Rowan'), upgrade(preset('Sen')), preset('Vale')];
  rows[0].view.yaw = 23;
  rows[1].hair = 'silver';
  rows[1].view.finish = 'wire';
  const group = lineup(rows);
  assert.deepEqual(parseDocument(JSON.stringify(group)), group);
  assert.deepEqual(parseDocument(JSON.stringify(rows[1])), rows[1]);
  assert.equal(lineupSetup(group).sheet.angles.join(','), '23');
  const out = planLineup(group);
  assert.equal(out.layout, 'lineup');
  assert.equal(out.columns, 3);
  assert.equal(out.rows, 1);
  out.shots.forEach((shot, i) => {
    assert.equal(shot.title.includes(rows[i].name), false);
    assert.deepEqual(shot.person, resolve(rows[i]));
    assert.deepEqual(shot.view, rows[0].view);
  });
  const turns = lineup(rows, true, true);
  const matrix = planLineup(turns);
  assert.equal(matrix.columns, 5);
  assert.equal(matrix.rows, 3);
  assert.equal(matrix.shots[6].view.age, rows[1].view.age);
  assert.equal(matrix.shots[6].view.yaw, -45);
  assert.equal(matrix.shots[6].view.finish, 'portrait');
  assert.equal(matrix.shots[6].member, 2);
  const m = manifest(rows[0], matrix, turns);
  assert.equal(m.recipe, LINEUP_FILE);
  assert.deepEqual(m.members.map(o => o.id), rows.map(r => r.id));
  assert.equal(m.frames[6].x, matrix.scale);
  assert.equal(m.frames[6].y, matrix.scale * 1.25 + matrix.labelHeight);
  assert.equal(rows[1].view.finish,'wire');
});

test('limit total space including captions, reject oversized or incomplete comparisons', () => {
  const r = preset('Rowan');
  r.sheet.size = 1024;
  const group = lineup(Array(5).fill(r), true, true);
  const out = planLineup(group);
  assert.equal(out.shots.length,25);
  assert.ok(out.width <= MAX_SIDE && out.height <= MAX_SIDE && out.width * out.height <= MAX_PIXELS);
  for (const change of [{ members: [r] }, { members: [r, r, r, r, r, r] },
    { members: [r, { ...r, seed: -1 }] }, { turns: 1 }, { ownAges: 'false' }, { file: '../foo' }])
    assert.throws(() => parseDocument(JSON.stringify({ ...group, ...change })));
  assert.throws(() => parseDocument(JSON.stringify({ schema: LINEUP, members: [r,r] })));
  assert.throws(() => parseDocument(' '.repeat(100000)));
  assert.throws(() => options(['--preset','Sen','--check','--turns']));
  assert.throws(() => options(['--preset','Sen','--check',...Array(5).fill(['--compare','unused']).flat()]));
});
