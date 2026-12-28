import { original, resolve, validate, shotSetup, type Recipe, type View, type Identity } from './recipe.ts';

export interface Shot {
  title: string;
  view: View;
  person: Identity;
  member?: number;
  frame?: number;
}
export interface Plan {
  layout: Recipe['sheet']['layout'] | 'lineup' | 'poses';
  columns: number;
  rows: number;
  shots: Shot[];
  width: number;
  height: number;
  scale: number;
  labelHeight: number;
}
export const MAX_PIXELS = 12_000_000;
export const MAX_SIDE = 4096;
export function degrees(n: number): string {
  return (n > 0 ? '+' : '') + n + '°';
}

export function plan(recipe: Recipe): Plan {
  const r = validate(recipe), { view, sheet } = r;
  const { ages, angles, count, layout } = sheet;
  const person = resolve(r), shots: Shot[] = [];
  const add = (title: string, delta: Partial<View>, p = person) =>
    shots.push({ title, view: { ...view, ...delta }, person: p });
  switch (layout) {
    case 'turn':
      for (const yaw of angles) add(degrees(yaw), { yaw });
      break;
    case 'ages':
      for (const age of ages) add('Age ' + age, { age });
      break;
    case 'matrix':
      for (const age of ages) for (const yaw of angles) add('Age ' + age + '  /  ' + degrees(yaw), { age, yaw });
      break;
    case 'lights':
      for (const light of angles) add('Key ' + degrees(light), { light });
      break;
    case 'variants':
      for (let i = 0; i < count; i++) {
        const seed = (r.seed + i) % 1_000_000;
        add('Seed ' + seed, {}, resolve({ ...r, seed }));
      }
  }
  const columns = layout === 'matrix' ? angles.length : shots.length <= 5 ? shots.length : Math.ceil(count / 2);
  return arrange(layout, shots, columns, sheet);
}

export function arrange(layout: Plan['layout'], shots: Shot[], columns: number, sheet: Recipe['sheet']): Plan {
  const { labels } = sheet;
  const rows = Math.ceil(shots.length / columns);
  const heightFactor = labels ? 1.34 : 1.25;
  const limit = Math.min(MAX_SIDE / columns, MAX_SIDE / (rows * heightFactor),
    Math.sqrt(MAX_PIXELS / (rows * columns * heightFactor)));
  // Multiples of four give integral 4:5 tiles. Account for the caption strip
  // before allocating the output, including partially filled rows.
  const scale = 4 * Math.floor(Math.min(sheet.size, limit) / 4);
  const labelHeight = labels ? Math.floor(scale * 0.09) : 0;
  return { layout, rows, columns, width: columns * scale, height: rows * (scale * 1.25 + labelHeight), labelHeight, scale, shots };
}

export const PRESETS = ['Rowan', 'Vale', 'Sen', 'Original'] as const;
export function preset(name: typeof PRESETS[number]): Recipe {
  const r = original();
  r.name = name;
  if (name === 'Original') return r;
  r.view.yaw = -24;
  if (name === 'Rowan') {
    r.seed = 48372; r.variation = 52; r.iris = 'green'; r.view.age = 38;
    Object.assign(r.shape, { width: -26, chin: 20, jaw: 32, cheeks: 38, bridge: 22 });
    r.pigment = 12;
  } else if (name === 'Vale') {
    r.seed = 87321; r.variation = 43; r.iris = 'blue'; r.view.age = 26;
    Object.assign(r.shape, { jaw: -62, chin: -20, width: -17, nose: -30, brow: -51, cheeks: 55, bridge: -46 });
    r.pigment = -38;
  } else {
    r.seed = 723177; r.variation = 61; r.iris = 'brown'; r.view.age = 67;
    Object.assign(r.shape, { width: 52, jaw: 38, mouth: 40, nose: 48, chinDepth: -37, brow: 38 });
    r.pigment = 73;
  }
  return r;
}

/** Starting points for the same production task across a cast. No identity
 * data is read or returned. Only an explicit setup file overrides the age. */
export function shotPreset(key: string, age: number) {
  const setup = shotSetup(original()), { view, sheet } = setup;
  view.age = age;
  switch (key) {
    case 'portrait': break;
    case 'sculpt':
      Object.assign(view, { lens: 0, finish: 'clay', background: 'paper', light: -30, fill: 46 });
      sheet.angles = [-90, 0, 90, 180];
      break;
    case 'progression':
      Object.assign(view, { yaw: -18, lens: 105, fill: 54 });
      sheet.layout = 'ages';
      break;
    case 'relight':
      Object.assign(view, { yaw: 15, elevation: 20, fill: 13 });
      sheet.layout = 'lights';
      sheet.angles = [-115, -60, 0, 60, 115];
      break;
    case 'technical':
      Object.assign(view, { lens: 0, finish: 'normals', background: 'clear' });
      sheet.labels = false;
      break;
    default: throw Error('Unknown shot preset.');
  }
  return setup;
}
