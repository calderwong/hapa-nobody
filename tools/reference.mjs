/** Replay the same editor model without a browser or WebGPU. Requires Node 24+. */
import { parseArgs } from 'node:util';
import { readFileSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAX_BYTES, newId, upgrade, parseRecipe, parseSetup, applySetup, shotSetup, validate, resolve } from '../src/identity/recipe.ts';
import { LINEUP, LINEUP_FILE, MAX_DOCUMENT, lineup, lineupSetup, parseDocument, planLineup } from '../src/identity/lineup.ts';
import { plan, preset, PRESETS } from '../src/identity/shots.ts';
import { poseManifest, poseRenderer } from '../src/studio/pose-print.ts';
import { layer, readLayers, reactions } from '../src/motion/repertoire.ts';
import { parseTake, takeFor } from '../src/motion/take.ts';
import { posePlan, POSE_SCHEMA, TAKE_FILE } from '../src/motion/poses.ts';
import { castFrom, castDefaults } from '../src/identity/cast.ts';
import { traitKeys, traitsFrom, trimKeys, UNCUT } from '../src/identity/traits.ts';
import { fields, readCare, record } from '../src/identity/growth.ts';
import { timeline, weekLineup } from '../src/identity/weeks.ts';
import { NATURAL, dialKeys, STYLES } from '../src/identity/motion.ts';
import { AXES } from '../src/identity/shape.ts';
import { CURVES_FILE, motionCurves } from '../src/motion/curves.ts';
import { portableCredits } from '../src/credit-text.ts';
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
  --reaction LIST          Up to two comma-separated names, e.g. spokenTo:95:3,smile:93:18:83
                           NAME[:strength[:frame[:speed]]] starts an 8 s performance.
                           ${reactions.join(', ')}
  --take FILE              Render expressions from a Studio take on one person or a lineup
  --frames LIST            Frame numbers for --take. Default finds four distinct moments.
  --cast-seed 0..999999    Generate three editable people alongside the source
  --spread 0..100          Variation across the cast (default 80)
  --keep LIST              Keep appearance,grooming,behavior from the source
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
  --traits KEY=VALUE,...   temple,arch,tip,malar,angle,chinWidth,ears (-100 to +100)
  --week N                 Groom at week 0..12
  --cut WEEK:ZONE:SETTINGS  Repeat to set a cut. E.g. --cut 3:scalp:length=60,style=fade
  --weeks LIST             Compare the same identity at 2..5 distinct weeks
  --groom KEY=VALUE,...    scalp (8..140),stubble (0..160),brows (35..135)
  --style NAME             Natural, Listening, Curious, Restless or Reserved
  --motion KEY=VALUE,...   seed,offset,activity,expression,movement,blinks,breath,attention,warmth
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
  const limit = parse === parseDocument ? MAX_DOCUMENT : parse === parseTake ? 4096 : MAX_BYTES;
  if (!s.isFile() || s.size > limit) throw Error('Choose a regular file up to ' + limit / 1024 + ' KiB.');
  return parse(readFileSync(path, 'utf8'));
}
function integer(value) {
  if (!/^[+-]?\d+$/.test(value)) throw Error('Expected a whole number, got ' + value.slice(0, 40));
  return Number(value);
}

function resumeMotion(dir) {
  const takeFile = join(dir, TAKE_FILE), metadata = join(dir,'manifest.json');
  if (!lstatSync(takeFile,{throwIfNoEntry:false})) return {};
  const s = lstatSync(metadata);
  if (!s.isFile() || s.size > MAX_DOCUMENT) throw Error('Invalid pose sheet metadata.');
  const saved = JSON.parse(readFileSync(metadata,'utf8'));
  if (saved.schema !== POSE_SCHEMA || !Array.isArray(saved.moments) || !saved.moments.every(Number.isInteger))
    throw Error('Invalid saved frame list.');
  return { take: readRecipe(takeFile,parseTake), frames:saved.moments.join(',') };
}

export function options(args) {
  const names = ['input','preset','resume','setup','out','name','seed','variation','influence','shape','iris','pigment','flush','hair','traits','groom','week','weeks','motion','style','reaction','take','frames','cast-seed','spread','keep','samples','quality',
    'age','yaw','pitch','zoom','lens','light','elevation','fill','finish','background','layout','angles','ages','count','size','labels'];
  const { values: v } = parseArgs({ args, options: { ...Object.fromEntries(names.map(k => [k, { type: 'string' }])),
    cut: { type: 'string', multiple: true }, compare: { type: 'string', multiple: true }, turns: { type: 'boolean' }, 'own-ages': { type: 'boolean' },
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
      return { r: group.members[0], group, dir: v.resume, resume: true, ...resumeMotion(v.resume) };
    }
    return { r: readRecipe(join(v.resume, 'identity.nobody.json')), dir: v.resume, resume: true, ...resumeMotion(v.resume) };
  }
  if (Boolean(v.input) === Boolean(v.preset)) throw Error('Choose one --input or --preset.');
  if (Boolean(v.check) === Boolean(v.out)) throw Error('Choose --out DIR or --check.');
  if (v.preset && !PRESETS.includes(v.preset)) throw Error('Unknown preset. Choose ' + PRESETS.join(', ') + '.');
  const source = v.input ? readRecipe(v.input, parseDocument) : preset(v.preset);
  const existing = source.schema === LINEUP ? source : null;
  let take = v.take === undefined ? undefined : readRecipe(v.take,parseTake);
  if (!take && v.reaction===undefined && v.frames !== undefined) throw Error('Choose a --take or --reaction before selecting --frames.');
  if (v.reaction!==undefined && (take || ['ages','layout','angles','turns','own-ages','count'].some(k=>v[k]!==undefined)))
    throw Error('Use --reaction separately from a take or static sheet settings.');
  if (take && ['age','ages','layout','angles','turns','own-ages','count','motion','style'].some(k=>v[k]!==undefined))
    throw Error('A take supplies the age and performance. Use --frames to choose poses.');
  const cast = v['cast-seed'] !== undefined;
  if (cast && (v.compare || existing)) throw Error('Choose one input person for a generated cast.');
  if (!cast && (v.spread !== undefined || v.keep !== undefined)) throw Error('Use --spread and --keep with --cast-seed.');
  if ((v.turns || v['own-ages']) && !v.compare && !existing && !cast) throw Error('Choose a comparison, a cast or a saved lineup first.');
  if (v.compare && (v.compare.length > 4 || existing)) throw Error('Compare one identity with up to four other individual recipes.');
  if ((v.compare || existing || cast) && ['ages','layout','count'].some(k => v[k] !== undefined))
    throw Error('Choose --turns and --angles for a lineup. Other sheet layouts apply to single identities.');
  if (v.weeks!==undefined && (existing || v.week!==undefined || v.compare || cast || v.turns || v['own-ages'] || v.layout || v.ages || v.count))
    throw Error('Choose --weeks with one identity and no other lineup or layout.');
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
  if (v.style !== undefined) {
    if (!Object.hasOwn(STYLES, v.style)) throw Error('Unknown motion style.');
    upgrade(r).motion = { ...NATURAL, ...STYLES[v.style], seed: r.motion?.seed ?? -1,
      ...(r.motion?.reactions ? {reactions:r.motion.reactions} : {}),
      ...(r.motion?.offset ? {offset:r.motion.offset} : {}) };
  }
  for (const [section, keys, defaults] of [
    ['shape', AXES], ['traits', traitKeys, traitsFrom(() => 0)],
    ['groom', trimKeys, UNCUT], ['motion', ['seed', 'offset', ...dialKeys], NATURAL],
  ]) {
    if (v[section] === undefined) continue;
    if (section !== 'shape') upgrade(r)[section] ??= { ...defaults };
    const seen = new Set();
    for (const item of v[section].split(',')) {
      const [key, value, ...extra] = item.split('=');
      if (!keys.includes(key) || seen.has(key) || value === undefined || extra.length) throw Error('Invalid trim ' + item);
      seen.add(key);
      r[section][key] = integer(value);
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
  if (v.cut || v.week!==undefined) {
    let plan = timeline(r);
    for (const spec of v.cut ?? []) {
      const [at,zone,settings,...rest]=spec.split(':');
      if (rest.length || !settings) throw Error('Use --cut WEEK:ZONE:SETTINGS.');
      const patch={};
      for (const term of settings.split(',')) {
        const [key,x,...extra] = term.split('=');
        if (!x || extra.length || Object.hasOwn(patch,key) || !(fields.includes(key) || key==='style'))
          throw Error('Invalid grooming change.');
        patch[key] = key==='style' ? x : integer(x);
      }
      plan = record({...plan,week:integer(at)},zone,patch);
    }
    r.groom.care=readCare({...plan,week:v.week!==undefined?integer(v.week):plan.week});
  }
  if (v.reaction!==undefined) {
    const layers = v.reaction.split(',').map((item,i)=>{
      const [name,power,frame,speed,...extra] = item.split(':');
      if (extra.length) throw Error('Too many fields in reaction.');
      return layer(name,power===undefined?88:integer(power),frame===undefined?(i?18:6):integer(frame),
        speed===undefined?100:integer(speed));
    });
    upgrade(r).motion = { ...(r.motion ?? NATURAL), reactions:readLayers(layers) };
  }
  r = validate(r);
  if (v.reaction!==undefined) take = takeFor(r);
  let others = existing ? existing.members.slice(1) : v.compare?.map(file => readRecipe(file));
  if (cast) {
    const settings = { ...castDefaults(r), seed: integer(v['cast-seed']) };
    if (v.spread !== undefined) settings.spread = integer(v.spread);
    for (const key of v.keep?.split(',') ?? []) {
      if (!['appearance','grooming','behavior'].includes(key)) throw Error('Unknown cast lock ' + key);
      settings[key] = false;
    }
    others = castFrom(r, settings);
  }
  const group = v.weeks!==undefined ? weekLineup(r,v.weeks.split(',').map(integer)) :
    others ? lineup([r, ...others], v.turns ?? existing?.turns, v['own-ages'] ?? existing?.ownAges) : undefined;
  if (group) r = group.members[0];
  return { r, group, dir: v.out, check: v.check, resume: false, ...(take ? {take,frames:v.frames} : {}) };
}

export function referencePlan({r,group,take,frames}) {
  const out = take ? posePlan(r,take,group,frames) : group ? planLineup(group) : plan(r);
  return {out, metadata:take ? poseManifest(r,out,group) : manifest(r,out,group)};
}

export async function exportFiles({ r, group, dir, resume, take, frames }, log = console.log) {
  const { out, metadata } = referencePlan({r,group,take,frames}), sheet = emptySheet(out);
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
  write('manifest.json', json(metadata));
  const source = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
  write('credits.md',portableCredits(source('NOTICE.md'),source('LICENSE'),source('THIRD_PARTY_NOTICES.md')));
  if (take) {
    write(TAKE_FILE,json(take));
    write(CURVES_FILE,json(motionCurves(resolve(r),take)));
  }
  write('setup.nobody-shots.json', json(group && !take ? lineupSetup(group) : shotSetup(r)));
  const { buildMesh } = await import('./model.mjs');
  const mesh = buildMesh();
  const pose = take ? poseRenderer(mesh,await (await import('../src/studio/rig.ts')).decodeRig(mesh),r,out) : null;
  const current = { title: r.name, person: resolve(r), view: r.view };
  let portraitWritten = false;
  for (let i = 0; i < out.shots.length; i++) {
    const shot = out.shots[i], tile = pose ? pose(i) : portrait(mesh, shot, out.scale);
    const pngBytes = png(tile);
    write(sequenceName(i), pngBytes);
    place(sheet, out, i, tile);
    if (!take && !group && r.sheet.size === out.scale && shot.person.seed === r.seed && JSON.stringify(shot.view) === JSON.stringify(r.view)) {
      write('portrait.png', pngBytes);
      portraitWritten = true;
    }
  }
  if (!take && !group && !portraitWritten) write('portrait.png', png(portrait(mesh, current, r.sheet.size)));
  write('sheet.png', png(sheet));
  if (!take && !group) write('surface.obj', toOBJ(mesh, current.person, r.view.age));
  log((group ? 'nobody-lineup' : filename(r.name)) + ' · ' + out.shots.length + ' views · ' + out.width + ' × ' + out.height + ' · ' + dir);
}

if (import.meta.main) {
  try {
    const parsed = options(process.argv.slice(2));
    if (!parsed) console.log(usage);
    else if (parsed.check) console.log(JSON.stringify(referencePlan(parsed).metadata, null, 2));
    else await exportFiles(parsed);
  } catch (e) {
    console.error('Reference export failed. ' + e.message);
    process.exitCode = 1;
  }
}
