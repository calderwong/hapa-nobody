import type { Traits } from './traits.ts';

/**
 * Local, smooth rest-shape edits. Input and output positions are in metres.
 * One displacement per position on the 58-year rest mesh, including all copies
 * on UV seams. The upstream age field scales that displacement with head size.
 */
export const SHAPES = {
  width: 'Face width', jaw: 'Jaw width', chin: 'Chin length', chinDepth: 'Chin projection',
  cheeks: 'Cheek fullness', nose: 'Nose width', bridge: 'Nose projection',
  mouth: 'Mouth width', brow: 'Brow ridge', forehead: 'Forehead height',
} as const;
export type Axis = keyof typeof SHAPES;
export const AXES = Object.keys(SHAPES) as Axis[];
export type Shape = Record<Axis, number>;
export const shapeFrom = (f: (key: Axis) => number): Shape =>
  Object.fromEntries(AXES.map(k => [k, f(k)])) as Shape;
export const hasShape = (s?: Shape, traits?: Traits): s is Shape => !!s && (!!traits || AXES.some(k => s[k] !== 0));

function ramp(a: number, b: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
function bell(t: number): number {
  if (t >= 1 || t <= -1) return 0;
  const s = 1 - t * t;
  return s * s;
}

/** Edit magnitudes are percentages of a bounded displacement in millimetres.
 * Keep the eye contact patch and neck seam fixed. No dependence on vertex index.
 */
export function shapeField(rest: Float32Array, s: Shape, traits?: Traits): Float32Array<ArrayBuffer> {
  const out = new Float32Array(rest.length);
  for (let i = 0; i < rest.length; i += 3) {
    const x = 1000 * rest[i], y = 1000 * rest[i + 1], z = 1000 * rest[i + 2];
    if (y <= -122) continue;
    const u = Math.abs(x), side = Math.sign(x);
    const eye = Math.max(0, Math.abs(y - 16) - 10) ** 2 + Math.max(0, Math.abs(u - 32) - 18) ** 2;
    const protect = 1 - (1 - ramp(0, 225, eye)) * ramp(48, 68, z);
    const face = ramp(37, 82, z);
    const width = ramp(24, 72, u) * ramp(-101, -25, y) * ramp(135, 64, y) * ramp(-82, 5, z);
    const jaw = ramp(13, 58, u) * bell((y + 65) / 54) * ramp(-45, 9, z);
    const chin = bell((y + 92) / 30) * bell(u / 51) * ramp(40, 87, z);
    const cheek = bell((u - 47) / 32) * bell((y + 21) / 36) * face;
    const nose = bell((y + 20) / 26) * ramp(71, 100, z);
    const lips = bell((y + 54) / 20) * ramp(62, 85, z) * bell((u - 26) / 24);
    const ridge = bell((y - 40) / 18) * bell((u - 29) / 36) * face;
    const tip = bell((y + 14) / 33) * bell(u / 22) * ramp(80, 111, z);
    let dx = 8.5 * s.width * width + 10 * s.jaw * jaw + 3.5 * s.cheeks * cheek
      + 4.8 * s.nose * nose * bell((u - 17) / 17) + 4.2 * s.mouth * lips;
    let dy = 8 * s.forehead * ramp(45, 131, y) - 7 * s.chin * chin;
    let dz = 6 * s.chinDepth * chin + 5.5 * s.cheeks * cheek + 8 * s.bridge * tip + 4 * s.brow * ridge;
    if (traits) {
      // Smooth local fields keep seams closed. In particular the eye patch is
      // protected after *all* edits and the lip/teeth attachment stays fixed.
      const temple = ramp(39,75,u) * bell((y - 50)/59) * bell((z - 9)/95);
      const outerBrow = bell((y - 40)/20) * bell((u - 46)/27) * ramp(23,64,z);
      const high = bell((y + 5)/27) * bell((u - 51)/28) * ramp(20,68,z);
      const corner = bell((y + 60)/38) * ramp(33,60,u) * bell((z - 10)/56);
      const ear = ramp(61,79,u) * bell((y - 1)/52) * bell((z + 7)/38);
      dx += 6.1 * traits.temple * temple + 3.1 * traits.malar * high
        + 5.7 * traits.chinWidth * bell((u - 22)/22) * chin + 7.2 * traits.ears * ear;
      dy += 5.3 * traits.arch * outerBrow + 4.1 * traits.tip * tip
        - 7.2 * traits.angle * corner + 1.3 * traits.malar * high;
      dz += 4.2 * traits.malar * high - 2.7 * traits.angle * corner + 2.5 * traits.ears * ear;
    }
    const scale = protect / 100_000;
    out[i] = dx * scale * side;
    out[i + 1] = dy * scale;
    out[i + 2] = dz * scale;
  }
  return out;
}

export function addField(positions: Float32Array, field: Float32Array, scale: number): void {
  if (positions.length !== field.length) throw new Error('Mismatched identity and head topology');
  for (let i = 0; i < positions.length; i++) positions[i] += scale * field[i];
}
