import { agizKisi } from '../agiz/kisi.ts';
import { disler, disAg, Yigin, yayKur } from '../agiz/dis.ts';
import { dilAg, DIL0 } from '../agiz/dil.ts';
import { YUKARI } from '../agiz/kur.ts';
import { ceneMat } from '../fizik/denetim.ts';
import { agirlik, icYas } from '../yas/yas.ts';
import { BASIS } from '../identity/basis.ts';
import type { Surface } from './surface.ts';
import type { Hal } from '../sayfa/hal.ts';

// Keep just the visible anterior teeth and the far-view tongue topology from
// Nobody. These are proper solids behind the moving lips, shaded in the mouth.
function dentalMesh(seed: number, age: number) {
  const k = agizKisi({ tohum: seed, yas: age, erkek: 1 });
  const teeth = new Yigin();
  for (const tooth of disler(k, { ust: yayKur(true, k), alt: yayKur(false, k) }))
    if (tooth.sira < 4) disAg(teeth, tooth, k);
  const vertices: number[] = [], indices: number[] = [];
  for (const batch of [teeth, dilAg(DIL0, k)]) {
    const map = new Map<number, number>(), v = batch.v;
    for (const i of batch.u2) {
      let j = map.get(i);
      if (j === undefined) {
        j = vertices.length / 16;
        map.set(i, j);
        for (let a = 0; a < 16; a++) vertices.push(v[16*i+a]);
      }
      indices.push(j);
    }
  }
  return { v: Float32Array.from(vertices), t: Uint16Array.from(indices) };
}
const cache = new Map<string, ReturnType<typeof dentalMesh>>();
function teeth(seed: number, age: number) {
  const key = seed + '/' + age;
  let m = cache.get(key);
  if (!m) {
    m = dentalMesh(seed, age);
    if (cache.size >= 5) cache.delete(cache.keys().next().value!);
    cache.set(key, m);
  }
  return m;
}

export class Mouth {
  readonly surface: Surface;
  private start: number;
  private raw: Float32Array;
  private offsetY: number;
  private offsetZ: number;
  private width: number;

  constructor(base: Surface) {
    const age = icYas(base.age);
    const { v, t } = teeth(base.seed, age);
    this.raw = v;
    const w = agirlik(age);
    const corner = (a: number) => w.reduce((s, b, i) => s + b * (BASIS[i][8][a] + BASIS[i][9][a]) * .5, 0);
    this.offsetY = corner(1) + 55.37 * base.scale;
    this.offsetZ = corner(2) - 86.5 * base.scale;
    this.width = Math.min(1.02, w.reduce((s,b,i) => s+b*(BASIS[i][9][0]-BASIS[i][8][0])/55.7,0));
    const n = v.length / 16, start = this.start = base.pos.length / 3;
    if (start + n > 65535) throw Error('Too many mouth vertices.');
    const extend = (a: Float32Array, size = 3) => {
      const b = new Float32Array(a.length + size * n);
      b.set(a);
      return b;
    };
    const faces = new Uint16Array(base.faces.length + t.length);
    faces.set(base.faces);
    for (let j = 0; j < t.length; j++) faces[base.faces.length+j] = start + t[j];
    const collar = extend(base.collar,1), ao = extend(base.ao,1), color = extend(base.color);
    for (let j = 0; j < n; j++) {
      const i = j * 16, tongue = v[i+7] !== 0;
      collar[start+j] = -.2;
      const occlusion = Math.max(0, Math.min(1, v[i+11]));
      const depth = Math.max(.1, Math.min(1, (v[i+2] - 66) / 23));
      ao[start+j] = (tongue ? .25 : v[i+3] ? .41 : .55) * (.52 + .48 * occlusion);
      const tone = tongue ? [151,61,57] : [198,181 - 10*w[3],152 - 14*w[3]];
      for (let c=0; c<3; c++) color[3*(start+j)+c] = tone[c] * (.42 + .58 * depth) * (.65 + .35 * occlusion);
    }
    this.surface = { ...base, faces, pos: extend(base.pos), geometric: extend(base.geometric),
      n: extend(base.n), color, collar, ao };
  }

  place(h: Hal) {
    const { pos,n,scale } = this.surface;
    const { cene, ceneYan, dil, yutkunma } = h.c.huy;
    const m = ceneMat(cene, ceneYan), v = this.raw;
    for (let j=0, i=3*this.start; j<v.length; j+=16, i+=3) {
      const jaw = v[j+3], tongue = v[j+7] !== 0;
      const tip = tongue ? Math.max(0,v[j+9]) ** 2 : 0;
      const x = .001 * v[j], y = .001 * (v[j+1] + 5 * tip * dil[1] + (tongue ? 3 * yutkunma : 0));
      const z = .001 * (v[j+2] + 9 * tip * dil[0]);
      pos[i] = (x + jaw*m[3]) * this.width;
      pos[i+1] = (y + jaw*(m[5]*y + m[6]*z + m[7] - y) + .001*YUKARI) * scale + .001*this.offsetY;
      pos[i+2] = (z + jaw*(m[9]*y + m[10]*z + m[11] - z)) * scale + .001*this.offsetZ;
      n[i] = v[j+4];
      n[i+1] = v[j+5] + jaw*((m[5]-1)*v[j+5] + m[6]*v[j+6]);
      n[i+2] = v[j+6] + jaw*(m[9]*v[j+5] + (m[10]-1)*v[j+6]);
    }
  }
}
