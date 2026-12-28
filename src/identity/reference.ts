import { BASIS, PROFILE_BASIS } from './basis.ts';
import type { Traits } from './traits.ts';
import { addField, shapeField, shapeFrom, type Shape } from './shape.ts';
import { agirlik, icYas, karis, SAYI } from '../yas/yas.ts';

export const MARKS = [
  'Left pupil', 'Right pupil', 'Left cheek edge', 'Right cheek edge',
  'Left jaw corner', 'Right jaw corner', 'Left nostril wing', 'Right nostril wing',
  'Left mouth corner', 'Right mouth corner', 'Bottom of chin',
] as const;
export const PROFILE_MARKS = ['Nose root', 'Upper lip', 'Nose tip', 'Front of chin', 'Crown'] as const;
export const PROFILE_KEYS = ['bridge', 'chinDepth', 'forehead'] as const;
export const FIT_KEYS = ['width', 'jaw', 'nose', 'mouth', 'chin'] as const;
type FitAxis = typeof FIT_KEYS[number];
export type Ratios = Record<FitAxis, number>;
type ProfileAxis = typeof PROFILE_KEYS[number];
export type ProfileRatios = Record<ProfileAxis, number>;
export type Reference = {
  id: string;
  sha256: string;
  age: number;
  weight: number;
} & ({ kind?: 'front'; ratios: Ratios } | { kind: 'profile'; ratios: ProfileRatios });
export const PROFILE_LIMITS: Record<ProfileAxis, [number, number]> = {
  bridge: [.025, .85], chinDepth: [-.85, .6], forehead: [.7, 3.4],
};
export type Point = [number, number];
export const LIMITS: Record<FitAxis, [number, number]> = {
  width: [1.4, 3.1], jaw: [0.9, 2.9], nose: [0.25, 1.1], mouth: [0.35, 1.5], chin: [0.95, 2.65],
};

/** Coordinates in image pixels (y down), ordered from the viewer's left.
 * Rotate into the line of the pupils and work in units of their separation. */
export function measure(points: Point[]): Ratios {
  if (points.length !== MARKS.length || points.some(p => p.length !== 2 || !p.every(Number.isFinite)))
    throw Error('Mark all eleven points on the same front view.');
  const [[x, y], [r, b]] = points;
  const dx = r - x, dy = b - y, d = dx * dx + dy * dy;
  if (dx <= 0 || Math.abs(dy) > dx * 0.55 || d < 16)
    throw Error('Check the pupil order. Use an upright front view with both eyes visible.');
  const q = points.map(([u, v]) => [((u - x) * dx + (v - y) * dy) / d, ((v - y) * dx - (u - x) * dy) / d]);
  const span = (i: number) => q[i + 1][0] - q[i][0];
  const level = (i: number) => (q[i][1] + q[i + 1][1]) / 2;
  const ratios = { width: span(2), jaw: span(4), nose: span(6), mouth: span(8), chin: q[10][1] };
  for (const k of FIT_KEYS) {
    const [low, high] = LIMITS[k];
    if (ratios[k] < low || ratios[k] > high) throw Error('Check the ' + k + ' marks and the pupil spacing.');
  }
  if (level(2) >= level(4) || level(6) <= 0 || level(6) >= level(8) || level(8) >= ratios.chin ||
      level(4) >= ratios.chin || Math.abs(q[10][0] - 0.5) > 0.48)
    throw Error('Check the order of cheeks, jaw, nose, mouth and chin. Use a straight-on view.');
  return ratios;
}

/**
 * A side view uses the root of the nose and the leading edge of the upper lip
 * as a stable reference axis. Reflect around this line when facing left.
 */
export function measureProfile(points: Point[]): ProfileRatios {
  if (points.length !== PROFILE_MARKS.length || points.some(p => p.length !== 2 || !p.every(Number.isFinite)))
    throw Error('Mark all five points on the same profile.');
  const [[x, y], [u, v]] = points;
  const dx = u - x, dy = v - y, d = dx * dx + dy * dy;
  if (dy <= 0 || Math.abs(dx) > dy * .6 || d < 16) throw Error('Check the nose root and upper lip. Choose an upright side view.');
  const q = points.map(([a,b]) => [((a-x) * dy - (b-y) * dx) / d, ((a-x) * dx + (b-y) * dy) / d]);
  const side = Math.sign(q[2][0]);
  const ratios = { bridge: Math.abs(q[2][0]), chinDepth: side * q[3][0], forehead: -q[4][1] };
  for (const key of PROFILE_KEYS) {
    const [low,high] = PROFILE_LIMITS[key];
    if (ratios[key] < low || ratios[key] > high) throw Error('Check the profile points and the root-to-lip distance.');
  }
  if (q[2][1] <= 0 || q[2][1] >= 1 || q[3][1] <= 1 || q[3][1] > 2.35 || q[4][0] * side > 0)
    throw Error('Check the profile mark order. Use a pure side view, facing either direction.');
  return ratios;
}

const rest = Float32Array.from(BASIS[2].flat(), v => v / 1000);
const profileRest = Float32Array.from(PROFILE_BASIS[2].flat(), v => v / 1000);
export function landmarks(age: number, shape: Shape, profile = false, traits?: Traits) {
  const w = agirlik(icYas(age)), base = profile ? profileRest : rest, pos = new Float32Array(base.length);
  const rows = profile ? PROFILE_BASIS : BASIS;
  rows.forEach((row, j) => row.forEach((p, i) => p.forEach((v, k) => {
    pos[i * 3 + k] += w[j] * v / 1000;
  })));
  addField(pos, shapeField(base, shape, traits), karis(w, SAYI.boy));
  return pos;
}
export function predict(age: number, shape: Shape, traits?: Traits): Ratios {
  const pos = landmarks(age, shape, false, traits);
  return measure(MARKS.map((_, i) => [pos[i * 3] * 1000, -pos[i * 3 + 1] * 1000]));
}
export function predictProfile(age: number, shape: Shape, traits?: Traits): ProfileRatios {
  const pos = landmarks(age, shape, true, traits);
  return measureProfile(PROFILE_MARKS.map((_, i) => [pos[i * 3 + 2] * 1000, -pos[i * 3 + 1] * 1000]));
}

type Measured = FitAxis | ProfileAxis;

/** The field is linear in the trims. Solve only axes observed in a positive
 * weight reference. A profile alone must leave every frontal width unchanged. */
export function fit(refs: Reference[]) {
  const shape = shapeFrom(() => 0), limited: Measured[] = [];
  const sources = refs.filter(r => r.weight > 0);
  const sum = sources.reduce((s, r) => s + r.weight, 0);
  const keys: Measured[] = [];
  if (sources.some(r => r.kind !== 'profile')) keys.push(...FIT_KEYS);
  if (sources.some(r => r.kind === 'profile')) keys.push(...PROFILE_KEYS);
  if (!sum) return { shape, keys, limited, error: null };
  const rows = sources.flatMap(r => {
    const profile = r.kind === 'profile';
    const project = (s: Shape): Partial<Record<Measured, number>> =>
      profile ? predictProfile(r.age, s) : predict(r.age, s);
    const base = project(shape);
    const probes = keys.map(k => project({ ...shape, [k]: 100 }));
    const measures: readonly Measured[] = profile ? PROFILE_KEYS : FIT_KEYS;
    const observed: Partial<Record<Measured, number>> = r.ratios;
    return measures.map(k => ({
      a: probes.map(p => (p[k]! - base[k]!) / 100), weight: r.weight / sum / measures.length,
      target: observed[k]! - base[k]!,
    }));
  });
  const residual = (row: typeof rows[number]) =>
    row.target - keys.reduce((x, k, i) => x + row.a[i] * shape[k], 0);
  for (let pass = 0; pass < 12; pass++) {
    keys.forEach((key, i) => {
      let xy = 0, xx = 0;
      for (const row of rows) {
        xy += row.weight * residual(row) * row.a[i];
        xx += row.weight * row.a[i] ** 2;
      }
      if (xx > 1e-12) shape[key] = Math.max(-100, Math.min(100, shape[key] + xy / xx));
    });
  }
  for (const k of keys) {
    shape[k] = Math.round(shape[k] * 10) / 10;
    if (Math.abs(shape[k]) === 100) limited.push(k);
  }
  return { shape, keys, limited, error: Math.sqrt(rows.reduce((v, row) => v + row.weight * residual(row) ** 2, 0)) };
}

/** Report the discrepancy of the actual face after trims and seed blending.
 * Each image supplies an average squared residual in its own baseline units. */
export function appliedError(refs: Reference[], shape: Shape, traits?: Traits): number | null {
  let sum = 0, total = 0;
  for (const ref of refs) {
    if (!ref.weight) continue;
    const residual = ref.kind === 'profile'
      ? difference(PROFILE_KEYS, predictProfile(ref.age, shape, traits), ref.ratios)
      : difference(FIT_KEYS, predict(ref.age, shape, traits), ref.ratios);
    sum += ref.weight * residual;
    total += ref.weight;
  }
  return total ? Math.sqrt(sum / total) : null;
}
function difference<K extends string>(keys: readonly K[], a: Record<K, number>, b: Record<K, number>) {
  return keys.reduce((v, k) => v + (a[k] - b[k]) ** 2, 0) / keys.length;
}
