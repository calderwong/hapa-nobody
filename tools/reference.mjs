/** Replay the same editor model without a browser or WebGPU. Requires Node 24+. */
import { parseArgs } from 'node:util';
import { readFileSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAX_BYTES, newId, upgrade, parseRecipe, parseSetup, applySetup, shotSetup, validate, resolve } from '../src/identity/recipe.ts';
import { LINEUP, LINEUP_FILE, MAX_DOCUMENT, lineup, lineupSetup, parseDocument, planLineup } from '../src/identity/lineup.ts';
import { plan, preset, PRESETS } from '../src/identity/shots.ts';
import { AXES } from '../src/identity/shape.ts';
import { filename, manifest, sequenceName } from '../src/studio/pack.ts';
import { portrait, emptySheet, place } from '../src/studio/print.ts';
import { toOBJ } from '../src/studio/model.ts';
import { png } from './png.mjs';

export const usage = `Hapa Nobody · reference export
  node tools/reference.mjs --preset Rowan --out exports/rowan
  node tools/reference.mjs --input rowan.nobody.json --check
  node tools/reference.mjs --input rowan.nobody.json --layout ages --ages 18,38,68 --out exports/ages
  node tools/reference.mjs --resume exports/ages

Choose one source
  --input FILE             Saved recipe, comparison lineup or detailed capture manifest
  --preset NAME            Rowan, Vale, Sen or Original
  --resume DIR             Reuse a previous output's recipe and verify existing images

Choose one action (except for --resume)
  --check                  Print the shot manifest. Does not build the mesh or write files
  --out DIR                Create a folder with settings, manifest, PNGs and a single-face OBJ

Optional overrides
  --setup FILE             Apply saved shot settings before individual overrides
  --compare FILE           Add a saved identity, up to four times, to a comparison
  --turns                  Compare the full turn sequence instead of one pose
  --own-ages               Use each person's saved age instead of the first age
  --duplicate              Issue a fresh ID for a new identity based on the input
  --name TEXT              Display label only
  --seed 0..999999         --variation 0..100         --influence 0..100
  --shape KEY=VALUE,...    Trims from -100 to +100
                           width,jaw,chin,chinDepth,cheeks,nose,bridge,mouth,brow,forehead
  --iris hazel|brown|blue|green    --pigment -100..100    --flush -100..100
  --hair natural|ebony|chestnut|copper|blond|silver
  --samples 4|12|32        --quality reduced|full    Saved for the WebGPU viewer
  --age 8..90              --yaw -180..180             --pitch -40..40
  --zoom 75..150           --lens 35..180 (0 = orthographic)
  --light -180..180        --elevation -30..85         --fill 0..100
  --finish portrait|clay|wire|normals|depth     --background slate|clear|paper
  --layout turn|ages|matrix|lights|variants
  --angles LIST            1–5 distinct angles in degrees, comma-separated
  --ages LIST              1–5 distinct ages, comma-separated
  --count 2..8             Seed count for the variants layout
  --size 384|640|1024      Target tile width, subject to sheet limits
  --labels yes|no          Sheet captions

Use --yaw=-30 or --angles=-45,0,45 for negative values. No network or browser is used.`;

function readRecipe(path, parse = parseRecipe) {
  const s = lstatSync(path);
  const limit = parse === parseDocument ? MAX_DOCUMENT : MAX_BYTES;
  if (!s.isFile() || s.size > limit) throw Error('Choose a regular file up to ' + limit / 1024 + ' KiB.');
  return parse(readFileSync(path, 'utf8'));
}
function integer(value) {
  if (!/^[+-]?\d+$/.test(value)) throw Error('Expected a whole number, got ' + value.slice(0, 40));
  return Number(value);
}

export function options(args) {
  const names = ['input','preset','resume','setup','out','name','seed','variation','influence','shape','iris','pigment','flush','hair','samples','quality',
    'age','yaw','pitch','zoom','lens','light','elevation','fill','finish','background','layout','angles','ages','count','size','labels'];
  const { values: v } = parseArgs({ args, options: { ...Object.fromEntries(names.map(k => [k, { type: 'string' }])),
    compare: { type: 'string', multiple: true }, turns: { type: 'boolean' }, 'own-ages': { type: 'boolean' },
    duplicate: { type: 'boolean' }, check: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  if (v.help || !args.length) return;
  if (v.resume) {
    if (Object.keys(v).length > 1 || !lstatSync(v.resume).isDirectory())
      throw Error('Use --resume alone with an existing export directory.');
    const file = join(v.resume, LINEUP_FILE);
    if (lstatSync(file, { throwIfNoEntry: false })) {
      const group = readRecipe(file, parseDocument);
      if (group.schema !== LINEUP || lstatSync(join(v.resume,'identity.nobody.json'), { throwIfNoEntry: false }))
        throw Error('Ambiguous comparison directory.');
      return { r: group.members[0], group, dir: v.resume, resume: true };
    }
    return { r: readRecipe(join(v.resume, 'identity.nobody.json')), dir: v.resume, resume: true };
  }
  if (Boolean(v.input) === Boolean(v.preset)) throw Error('Choose one --input or --preset.');
  if (Boolean(v.check) === Boolean(v.out)) throw Error('Choose --out DIR or --check.');
  if (v.preset && !PRESETS.includes(v.preset)) throw Error('Unknown preset. Choose ' + PRESETS.join(', ') + '.');
  const source = v.input ? readRecipe(v.input, parseDocument) : preset(v.preset);
  const existing = source.schema === LINEUP ? source : null;
  if ((v.turns || v['own-ages']) && !v.compare && !existing) throw Error('Choose --compare or a saved lineup first.');
  if (v.compare && (v.compare.length > 4 || existing)) throw Error('Compare one identity with up to four other individual recipes.');
  if ((v.compare || existing) && ['ages','layout','count'].some(k => v[k] !== undefined))
    throw Error('Choose --turns and --angles for a lineup. Other sheet layouts apply to single identities.');
  let r = existing ? existing.members[0] : source;
  if (v.setup !== undefined) r = applySetup(r, readRecipe(v.setup, parseSetup));
  if (v.duplicate) r.id = newId();
  for (const k of ['name','iris']) if (v[k] !== undefined) r[k] = v[k];
  for (const k of ['seed','variation','influence','pigment','flush']) if (v[k] !== undefined) r[k] = integer(v[k]);
  if (v.hair !== undefined) upgrade(r).hair = v.hair;
  if (v.samples !== undefined) upgrade(r).detail.samples = integer(v.samples);
  if (v.quality !== undefined) {
    if (!['reduced', 'full'].includes(v.quality)) throw Error('Use --quality reduced or full.');
    upgrade(r).detail.full = v.quality === 'full';
  }
  if (v.shape !== undefined) {
    const seen = new Set();
    for (const item of v.shape.split(',')) {
      const [key, value, ...extra] = item.split('=');
      if (!AXES.includes(key) || seen.has(key) || value === undefined || extra.length) throw Error('Invalid trim ' + item);
      seen.add(key);
      r.shape[key] = integer(value);
    }
  }
  for (const k of ['age','yaw','pitch','zoom','lens','light','elevation','fill']) if (v[k] !== undefined) r.view[k] = integer(v[k]);
  for (const k of ['finish','background']) if (v[k] !== undefined) r.view[k] = v[k];
  for (const k of ['ages','angles']) if (v[k] !== undefined) r.sheet[k] = v[k].split(',').map(integer);
  for (const k of ['count','size']) if (v[k] !== undefined) r.sheet[k] = integer(v[k]);
  if (v.layout !== undefined) r.sheet.layout = v.layout;
  if (v.labels !== undefined) {
    if (!['yes', 'no'].includes(v.labels)) throw Error('Labels must be yes or no.');
    r.sheet.labels = v.labels === 'yes';
  }
  r = validate(r);
  const others = existing ? existing.members.slice(1) : v.compare?.map(file => readRecipe(file));
  const group = others ? lineup([r, ...others], v.turns ?? existing?.turns, v['own-ages'] ?? existing?.ownAges) : undefined;
  return { r, group, dir: v.out, check: v.check, resume: false };
}

export async function exportFiles({ r, group, dir, resume }, log = console.log) {
  const out = group ? planLineup(group) : plan(r), sheet = emptySheet(out);
  const json = data => JSON.stringify(data, null, 2) + '\n';
  if (!resume) {
    const parent = join(dir,'..');
    mkdirSync(parent, { recursive: true });
    mkdirSync(dir, { mode: 0o700 });
  }
  const write = (name, data) => {
    const file = join(dir, name);
    const known = resume && lstatSync(file, { throwIfNoEntry: false });
    if (known) {
      if (!known.isFile() || known.size !== Buffer.byteLength(data) || !readFileSync(file).equals(Buffer.from(data)))
        throw Error('Refusing to overwrite a different ' + name + '. Select a new directory.');
      log('Verified ' + name);
      return;
    }
    writeFileSync(file, data, { flag: 'wx', mode: 0o600 });
    log('Wrote ' + name);
  };
  if (!resume) write(group ? LINEUP_FILE : 'identity.nobody.json', json(group ?? r));
  write('manifest.json', json(manifest(r, out, group)));
  write('setup.nobody-shots.json', json(group ? lineupSetup(group) : shotSetup(r)));
  const { buildMesh } = await import('./model.mjs');
  const mesh = buildMesh();
  const current = { title: r.name, person: resolve(r), view: r.view };
  let portraitWritten = false;
  for (let i = 0; i < out.shots.length; i++) {
    const shot = out.shots[i], tile = portrait(mesh, shot, out.scale);
    const pngBytes = png(tile);
    write(sequenceName(i), pngBytes);
    place(sheet, out, i, tile);
    if (!group && r.sheet.size === out.scale && shot.person.seed === r.seed && JSON.stringify(shot.view) === JSON.stringify(r.view)) {
      write('portrait.png', pngBytes);
      portraitWritten = true;
    }
  }
  if (!group && !portraitWritten) write('portrait.png', png(portrait(mesh, current, r.sheet.size)));
  write('sheet.png', png(sheet));
  if (!group) write('surface.obj', toOBJ(mesh, current.person, r.view.age));
  log((group ? 'nobody-lineup' : filename(r.name)) + ' · ' + out.shots.length + ' views · ' + out.width + ' × ' + out.height + ' · ' + dir);
}

if (import.meta.main) {
  try {
    const parsed = options(process.argv.slice(2));
    if (!parsed) console.log(usage);
    else if (parsed.check) console.log(JSON.stringify(manifest(parsed.r, parsed.group ? planLineup(parsed.group) : plan(parsed.r), parsed.group), null, 2));
    else await exportFiles(parsed);
  } catch (e) {
    console.error('Reference export failed. ' + e.message);
    process.exitCode = 1;
  }
}
