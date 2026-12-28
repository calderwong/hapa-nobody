import { BASIS } from './basis.ts';
import { addField, shapeField, shapeFrom, type Shape } from './shape.ts';
import { agirlik, icYas, karis, SAYI } from '../yas/yas.ts';

export const MARKS = [
  'Left pupil', 'Right pupil', 'Left cheek edge', 'Right cheek edge',
  'Left jaw corner', 'Right jaw corner', 'Left nostril wing', 'Right nostril wing',
  'Left mouth corner', 'Right mouth corner', 'Bottom of chin',
] as const;
export const FIT_KEYS = ['width', 'jaw', 'nose', 'mouth', 'chin'] as const;
type FitAxis = typeof FIT_KEYS[number];
export type Ratios = Record<FitAxis, number>;
export interface Reference {
  id: string;
  sha256: string;
  age: number;
  weight: number;
  ratios: Ratios;
}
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

const rest = Float32Array.from(BASIS[2].flat(), v => v / 1000);
/** Predict the same measurements from the exact named vertices used for calibration. */
export function landmarks(age: number, shape: Shape) {
  const w = agirlik(icYas(age)), pos = new Float32Array(rest.length);
  BASIS.forEach((row, j) => row.forEach((p, i) => p.forEach((v, k) => {
    pos[i * 3 + k] += w[j] * v / 1000;
  })));
  addField(pos, shapeField(rest, shape), karis(w, SAYI.boy));
  return pos;
}
export function predict(age: number, shape: Shape): Ratios {
  const pos = landmarks(age, shape);
  return measure(MARKS.map((_, i) => [pos[i * 3] * 1000, -pos[i * 3 + 1] * 1000]));
}

/** The field is linear and the eye baseline is fixed. Fit five observable
 * ratios jointly. Keep depth, pigment and the other unobserved axes manual. */
export function fit(refs: Reference[]): { shape: Shape; limited: FitAxis[]; error: number | null } {
  const shape = shapeFrom(() => 0), limited: FitAxis[] = [];
  const sum = refs.reduce((s, r) => s + r.weight, 0);
  if (!sum) return { shape, limited, error: null };
  const rows = refs.flatMap(r => {
    const base = predict(r.age, shape);
    const probes = FIT_KEYS.map(k => predict(r.age, { ...shape, [k]: 100 }));
    return FIT_KEYS.map(k => ({
      a: probes.map(p => (p[k] - base[k]) / 100), weight: r.weight / sum, target: r.ratios[k] - base[k],
    }));
  });
  const residual = (row: typeof rows[number]) =>
    row.target - FIT_KEYS.reduce((x, k, i) => x + row.a[i] * shape[k], 0);
  // Small dense box-constrained least squares. Coordinate descent handles
  // coupling between cheek width and jaw width without a matrix dependency.
  for (let pass = 0; pass < 12; pass++) {
    FIT_KEYS.forEach((key, i) => {
      let xy = 0, xx = 0;
      for (const row of rows) {
        xy += row.weight * residual(row) * row.a[i];
        xx += row.weight * row.a[i] ** 2;
      }
      if (xx > 1e-12) shape[key] = Math.max(-100, Math.min(100, shape[key] + xy / xx));
    });
  }
  for (const k of FIT_KEYS) {
    shape[k] = Math.round(shape[k] * 10) / 10;
    if (Math.abs(shape[k]) === 100) limited.push(k);
  }
  return { shape, limited, error: Math.sqrt(rows.reduce((v, row) => v + row.weight * residual(row) ** 2, 0) / FIT_KEYS.length) };
}
