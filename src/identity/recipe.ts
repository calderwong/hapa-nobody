import { readPicks, type Picks } from '../builder/picks.ts';
import { traitsFrom, traitKeys, readGroom, type Groom, type Traits } from './traits.ts';
import { readMotion, type Motion } from './motion.ts';
import { AXES, shapeFrom, type Shape } from './shape.ts';
import { FIT_KEYS, LIMITS, PROFILE_KEYS, PROFILE_LIMITS, fit, type Reference } from './reference.ts';

export const SCHEMA = 'hapa-nobody/identity@1';
export const EDIT_SCHEMA = 'hapa-nobody/identity@2';
export const DETAIL_SCHEMA = 'hapa-nobody/detail@2';
export const POSE_SCHEMA = 'hapa-nobody/pose-sheet@1';
export const HAIR = ['natural', 'ebony', 'chestnut', 'copper', 'blond', 'silver'] as const;
export type Hair = typeof HAIR[number];
export interface DetailOptions { samples: 4 | 12 | 32; full: boolean }
export const MAX_BYTES = 16384;
export const MAX_REFERENCES = 4;
export const IRIS = ['hazel', 'brown', 'blue', 'green'] as const;
export const FINISH = ['portrait', 'clay', 'wire', 'depth', 'normals'] as const;
export const BACKDROP = ['slate', 'paper', 'clear'] as const;
export const LAYOUTS = ['turn', 'ages', 'lights', 'variants', 'matrix'] as const;
export const VIEW_LIMITS = {
  age: [8, 90], yaw: [-180, 180], pitch: [-40, 40], zoom: [75, 150],
  lens: [0, 180], light: [-180, 180], elevation: [-30, 85], fill: [0, 100],
} as const;
export type NumericView = Record<keyof typeof VIEW_LIMITS, number>;
export interface View extends NumericView {
  finish: typeof FINISH[number];
  background: typeof BACKDROP[number];
}
export interface Identity {
  seed: number;
  shape: Shape;
  pigment: number;
  flush: number;
  iris: typeof IRIS[number];
  hair?: Hair;
  motion?: Motion;
  traits?: Traits;
  groom?: Groom;
}
export interface Recipe extends Identity {
  schema: typeof SCHEMA | typeof EDIT_SCHEMA;
  detail?: DetailOptions;
  id: string;
  name: string;
  variation: number;
  references: Reference[];
  builder?: Picks;
  influence: number;
  view: View;
  sheet: {
    layout: typeof LAYOUTS[number];
    ages: number[];
    angles: number[];
    count: number;
    size: number;
    labels: boolean;
  };
}
export const newId = (): string => crypto.randomUUID();
export const BASE_SEED = 581967;
export function original(id = newId()): Recipe {
  return {
    schema: SCHEMA, id, name: 'Original', seed: BASE_SEED, variation: 0,
    shape: shapeFrom(() => 0), pigment: 0, flush: 0, iris: 'hazel',
    references: [], influence: 100,
    view: { age: 58, yaw: 0, pitch: 0, lens: 85, zoom: 100, light: -38, elevation: 32, fill: 34, finish: 'portrait', background: 'slate' },
    sheet: { layout: 'turn', ages: [8, 24, 58, 90], angles: [-90, -45, 0, 45, 90], count: 4, size: 640, labels: true },
  };
}

// Keep original recipes byte-stable for interrupted CLI exports. Promote only
// after using extended controls or capturing a resolved face at tenth precision.
export function upgrade(r: Recipe) {
  r.schema = EDIT_SCHEMA;
  r.hair ??= 'natural';
  r.detail ??= { full: false, samples: 12 };
  return r;
}

// The seed describes appearance only. Never use a seed as a record identifier.
// Named streams keep existing features stable if another control is added later.
export function signedNoise(seed: number, name: string): number {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  for (const c of name) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  state = Math.imul(state ^ (state >>> 16), 0x7feb352d);
  state = Math.imul(state ^ (state >>> 15), 0x846ca68b);
  return ((state ^ (state >>> 16)) >>> 0) / 2147483648 - 1;
}
export function resolve(r: Recipe): Identity {
  const { shape: target, keys } = fit(r.references);
  const w = r.references.some(ref => ref.weight > 0) ? r.influence / 100 : 0;
  // A manual adjustment can always reach either limit. Zero leaves the
  // seed/reference blend alone. Unobserved axes retain their seeded values.
  function adjusted(key: string, manual: number, fitted?: number) {
    const random = signedNoise(r.seed, key) * r.variation;
    const base = fitted === undefined ? random : random * (1 - w) + w * fitted;
    return Math.round(10 * (manual + base * (1 - Math.abs(manual) / 100))) / 10;
  }
  return {
    seed: r.seed, iris: r.iris,
    ...(r.traits ? { traits: { ...r.traits } } : {}),
    ...(r.groom ? { groom: { ...r.groom } } : {}),
    ...(r.motion ? { motion: { ...r.motion } } : {}),
    ...(r.hair && r.hair !== 'natural' ? { hair: r.hair } : {}),
    shape: shapeFrom(k => adjusted(k, r.shape[k], keys.some(a => a === k) ? target[k] : undefined)),
    pigment: adjusted('pigment', r.pigment),
    flush: adjusted('flush', r.flush),
  };
}

function fail(where: string, reason: string): never {
  throw Error(where + ' ' + reason);
}
function object(input: unknown, keys: readonly string[], field: string): Record<string, unknown> {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) fail(field, 'must be an object.');
  for (const k of keys) if (!Object.hasOwn(input, k)) fail(field + '.' + k, 'is missing.');
  for (const k of Object.keys(input)) if (!keys.includes(k)) fail(field + '.' + k.slice(0, 40), 'is unknown.');
  return input as Record<string, unknown>;
}
function number(value: unknown, field: string, min: number, max: number, integer = true): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || (integer && !Number.isInteger(value)) || value < min || value > max)
    fail(field, 'must be ' + (integer ? 'an integer ' : '') + 'between ' + min + ' and ' + max + '.');
  return value;
}
function option<T extends string | number>(value: unknown, field: string, options: readonly T[]): T {
  if (!options.includes(value as T)) fail(field, 'must be one of ' + options.join(', ') + '.');
  return value as T;
}
function uuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value))
    fail(field, 'must be a saved UUID.');
  return value;
}
function list(x: unknown, key: string, min: number, max: number) {
  if (!Array.isArray(x) || !x.length || x.length > 5) fail(key, 'needs 1 to 5 values.');
  const values = x.map((v, i) => number(v, key + '[' + i + ']', min, max));
  if (new Set(values).size !== values.length) fail(key, 'must contain distinct values.');
  return values;
}
function readReference(value: unknown, i: number): Reference {
  const path = 'references[' + i + ']';
  const tagged = !!value && typeof value === 'object' && Object.hasOwn(value, 'kind');
  const p = object(value, ['id', 'age', 'sha256', 'weight', 'ratios', ...(tagged ? ['kind'] : [])], path);
  const kind = tagged ? option(p.kind, 'reference kind', ['profile', 'front'] as const) : 'front';
  if (typeof p.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(p.sha256)) fail(path, 'has an invalid source digest.');
  const meta = { id: uuid(p.id, path + '.id'), sha256: p.sha256, age: number(p.age, path + '.age', 8, 90),
    weight: number(p.weight, path + '.weight', 0, 100) };
  function ratios<K extends string>(keys: readonly K[], limits: Record<K, [number,number]>) {
    const data = object(p.ratios, keys, path + '.ratios');
    const values = {} as Record<K,number>;
    for (const k of keys) values[k] = number(data[k], path + '.' + k, limits[k][0], limits[k][1], false);
    return values;
  }
  if (kind === 'profile') return { ...meta, kind, ratios: ratios(PROFILE_KEYS, PROFILE_LIMITS) };
  return { ...meta, ...(tagged ? { kind } : {}), ratios: ratios(FIT_KEYS, LIMITS) };
}
const IDENTITY_KEYS = ['seed', 'shape', 'pigment', 'flush', 'iris'] as const;
function readIdentity(p: Record<string, unknown>, precise: boolean): Identity {
  const s = object(p.shape, AXES, 'shape');
  const traits = Object.hasOwn(p, 'traits') ? object(p.traits, traitKeys, 'traits') : undefined;
  function trim(value: unknown, field: string) {
    const v = number(value, field, -100, 100, !precise);
    if (!Number.isInteger(v * 10)) fail(field, 'supports one decimal place.');
    return v;
  }
  return {
    seed: number(p.seed, 'seed', 0, 999999),
    shape: shapeFrom(k => trim(s[k], k)),
    ...(traits ? { traits: traitsFrom(k => trim(traits[k], k)) } : {}),
    ...(Object.hasOwn(p, 'groom') ? { groom: readGroom(p.groom) } : {}),
    pigment: trim(p.pigment, 'pigment'),
    flush: trim(p.flush, 'flush'),
    ...(Object.hasOwn(p, 'hair') ? { hair: option(p.hair, 'hair', HAIR) } : {}),
    ...(Object.hasOwn(p, 'motion') ? { motion: readMotion(p.motion) } : {}),
    iris: option(p.iris, 'iris', IRIS),
  };
}
export function validate(input: unknown): Recipe {
  const extended = !!input && typeof input === 'object' && 'schema' in input && input.schema === EDIT_SCHEMA;
  const fields = [...IDENTITY_KEYS, 'schema', 'id', 'name', 'variation', 'references', 'influence', 'view', 'sheet'];
  if (extended) fields.push('detail', 'hair');
  if (extended) for (const field of ['motion','traits','groom','builder'])
    if (Object.hasOwn(input as object, field)) fields.push(field);
  const p = object(input, fields, 'recipe');
  if (p.schema !== SCHEMA && !extended) fail('Schema', 'is unsupported. Expected an identity recipe.');
  let detail: DetailOptions | undefined;
  if (extended) {
    const d = object(p.detail, ['samples', 'full'], 'detail');
    if (typeof d.full !== 'boolean') fail('detail.full', 'must be true or false.');
    detail = { full: d.full, samples: option(d.samples, 'samples', [4, 12, 32] as const) };
  }
  if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 48 || /[\u0000-\u001f\u007f]/.test(p.name))
    fail('Name', 'must contain 1–48 printable characters.');
  if (!Array.isArray(p.references) || p.references.length > MAX_REFERENCES) fail('References', 'can contain at most four views.');
  const references = p.references.map(readReference);
  const builder = Object.hasOwn(p,'builder') ? readPicks(p.builder) : undefined;
  if (builder) for (const ref of references) {
    const pic = builder.pictures.find(v => v.sha256===ref.sha256);
    if (pic && pic.role!==(ref.kind??'front')) fail('Reference', 'does not match its Builder orientation.');
  }
  const id = uuid(p.id, 'id');
  if (new Set([id, ...references.map(r => r.id)]).size !== 1 + references.length) fail('IDs', 'must be unique.');
  return {
    schema: extended ? EDIT_SCHEMA : SCHEMA, id, name: p.name, ...readIdentity(p, extended), ...(detail ? { detail } : {}),
    references, ...(builder ? {builder} : {}), variation: number(p.variation, 'variation', 0, 100), influence: number(p.influence, 'influence', 0, 100),
    ...readSetup(p),
  };
}

export const SETUP_SCHEMA = 'hapa-nobody/shots@1';
export type Setup = Pick<Recipe, 'view' | 'sheet'> & { schema: typeof SETUP_SCHEMA };
function readSetup(p: Record<string, unknown>): Pick<Recipe, 'view' | 'sheet'> {
  const view = object(p.view, [...Object.keys(VIEW_LIMITS), 'finish', 'background'], 'view');
  const numeric = {} as NumericView;
  for (const key of Object.keys(VIEW_LIMITS) as (keyof NumericView)[]) {
    const [lo, hi] = VIEW_LIMITS[key];
    numeric[key] = number(view[key], key, lo, hi);
  }
  if (numeric.lens > 0 && numeric.lens < 35) fail('Lens', 'must be 0 for orthographic, or 35–180 mm.');
  const sheet = object(p.sheet, ['angles', 'ages', 'layout', 'count', 'size', 'labels'], 'sheet');
  if (typeof sheet.labels !== 'boolean') fail('Labels', 'must be true or false.');
  return {
    view: { ...numeric, finish: option(view.finish, 'finish', FINISH), background: option(view.background, 'background', BACKDROP) },
    sheet: { layout: option(sheet.layout, 'layout', LAYOUTS), angles: list(sheet.angles, 'angles', -180, 180),
      ages: list(sheet.ages, 'ages', 8, 90), count: number(sheet.count, 'count', 2, 8),
      size: option(sheet.size, 'size', [384, 640, 1024]), labels: sheet.labels },
  };
}

export function shotSetup(recipe: Recipe): Setup {
  return { schema: SETUP_SCHEMA, ...readSetup({ view: recipe.view, sheet: recipe.sheet }) };
}
function boundedJSON(text: string): unknown {
  if (text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) fail('File', 'exceeds 16 KiB.');
  return JSON.parse(text);
}
export function parseSetup(text: string): Setup {
  const p = object(boundedJSON(text), ['schema', 'view', 'sheet'], 'setup');
  if (p.schema !== SETUP_SCHEMA) fail('Setup', 'is unsupported. Expected ' + SETUP_SCHEMA + '.');
  return { schema: SETUP_SCHEMA, ...readSetup(p) };
}
export function applySetup(recipe: Recipe, setup: Setup): Recipe {
  return validate({ ...recipe, view: setup.view, sheet: setup.sheet });
}
export function parseRecipe(text: string): Recipe {
  const saved = boundedJSON(text);
  // The embedded recipe is the sole editable source in a detailed manifest.
  // File names and shot reports in the envelope are never evaluated or fetched.
  if (saved && typeof saved === 'object' && 'schema' in saved &&
      (saved.schema === DETAIL_SCHEMA || (saved.schema === POSE_SCHEMA && 'replay' in saved))) {
    if (!('replay' in saved && 'renderer' in saved)) fail('Detailed manifest', 'is incomplete.');
    const r = validate(saved.replay);
    if (saved.renderer !== 'WebGPU' || r.schema !== EDIT_SCHEMA || r.references.length || r.builder || r.variation ||
        r.view.finish !== 'portrait' || !['turn', 'lights'].includes(r.sheet.layout))
      fail('Detailed manifest', 'requires a resolved reference-free capture.');
    return r;
  }
  return validate(saved);
}

// Only resolved, bounded renderer numbers cross to the simulation. Never pass a
// source, label or record ID to a URL, a compute worker or an IndexedDB entry.
export function viewerPath(recipe: Recipe, quality: 'reduced' | 'full' = 'reduced'): string {
  const r = validate(recipe);
  const viewer = quality === 'reduced' ? '&hafif=1&isci=2' : '&hafif=0';
  return './index.html?yas=' + r.view.age + viewer + '#face1=' + encodeURIComponent(JSON.stringify(resolve(r)));
}
export function readFace(hash: string): Identity | undefined {
  if (!/^#face/i.test(hash)) return;
  if (!hash.startsWith('#face1=') || hash.length > 8192) fail('Face link', 'is invalid.');
  const data = JSON.parse(decodeURIComponent(hash.slice(7)));
  const fields: string[] = [...IDENTITY_KEYS];
  if (data && Object.hasOwn(data, 'hair')) fields.push('hair');
  if (data) for (const field of ['motion','traits','groom'])
    if (Object.hasOwn(data, field)) fields.push(field);
  return readIdentity(object(data, fields, 'face'), true);
}
