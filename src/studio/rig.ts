import { Mouth } from './mouth.ts';
import { channels, vertices, payload } from './motion.generated.ts';
import { KAS } from '../huy/kanal.ts';
import { etkinlik } from '../huy/canli.ts';
import type { Hal } from '../sayfa/hal.ts';
import type { Touch } from '../motion/player.ts';
import { ANAHTAR, agirlik, icYas } from '../yas/yas.ts';
import { normals, type Mesh } from './model.ts';
import { bound, eyeSize, slices, type Surface } from './surface.ts';

type Field = { at: Uint32Array; delta: Float32Array };
export type Rig = Map<string, Field>;
const smooth = (a: number) => {
  const x = bound(a);
  return x * x * (3 - 2 * x);
};

/** Only nonzero responses are retained. Bilateral muscle fields use the same
 * 12 mm crossfade as the high-detail solver (coz.wgsl, alan). */
export async function decodeRig(mesh: Mesh): Promise<Rig> {
  if (vertices !== mesh.rest.length / 3) throw Error('Incompatible motion mesh.');
  const zipped = Uint8Array.from(atob(payload), c => c.charCodeAt(0));
  const stream = new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  const view = new DataView(buffer), stride = 4 + 3 * vertices;
  if (buffer.byteLength !== stride * channels.length) throw Error('Invalid motion library.');
  const rig: Rig = new Map();
  for (const [slot, name] of channels.entries()) {
    const offset = stride * slot, unit = view.getFloat32(offset, true);
    const data = new Int8Array(buffer, offset + 4, 3 * vertices);
    const pair = slot < KAS.length, split = pair || name.includes('/');
    if (pair && name !== KAS[slot]) throw Error('Motion channel mismatch.');
    for (let side = 0; side < (split ? 2 : 1); side++) {
      const at: number[] = [], delta: number[] = [];
      for (let j = 0; j < vertices; j++) {
        const x = data[j], y = data[j + vertices], z = data[j + 2 * vertices];
        if (!(x || y || z)) continue;
        const s = (side ? -1 : 1) * mesh.rest[3 * j];
        const w = !split ? 1 : pair ? smooth(.5 + s / .012) : +(s > 0);
        if (!w) continue;
        at.push(3 * j);
        delta.push(x * unit * w, y * unit * w, z * unit * w);
      }
      rig.set(name + (split ? side : ''), { at: Uint32Array.from(at), delta: Float32Array.from(delta) });
    }
  }
  return rig;
}

// Compact equivalents of alanPay and kasSertlik, without bundling the full
// GPU solver dependencies in the quick viewer.
function activation(value: number) {
  const e = etkinlik(Math.min(value, 1));
  const s = .08 + .92 * Math.min(1, 2.5 * e);
  return 2 * e * s / (s + 1);
}
const rad = Math.PI / 180;

export class LiveSurface {
  readonly model: Surface;
  private rest: Surface;
  private rig: Rig;
  private mouth: Mouth;
  private head: Float32Array;
  private poseWeights: number[];
  private triangles: Uint16Array;
  private skin: Float32Array;
  private skinNormals: Float32Array;

  constructor(mesh: Mesh, rig: Rig, rest: Surface) {
    this.rig = rig;
    this.rest = rest;
    this.poseWeights = [...agirlik(icYas(rest.age))];
    this.mouth = new Mouth(rest);
    this.model = this.mouth.surface;
    this.head = new Float32Array(rest.skinCount);
    this.triangles = mesh.faces;
    this.skin = this.model.pos.subarray(0, rest.skinCount * 3);
    this.skinNormals = this.model.geometric.subarray(0, rest.skinCount * 3);
    for (let j = 0; j < rest.skinCount; j++) {
      const y = rest.pos[3 * j + 1] / rest.scale;
      const z = rest.pos[3 * j + 2] / rest.scale;
      this.head[j] = smooth((y + .138 + .036 * smooth((z - .031) / .047)) / .09);
    }
  }

  private add(name: string, gain: number) {
    if (Math.abs(gain) < .002) return;
    const { at, delta } = this.rig.get(name)!;
    const p = this.model.pos;
    for (let j = 0, i = 0; j < at.length; j++, i += 3) {
      const k = at[j];
      p[k] += gain * delta[i];
      p[k+1] += gain * delta[i+1];
      p[k+2] += gain * delta[i+2];
    }
  }

  private eyes(h: Hal) {
    const { skinCount, eyes, pos, n, geometric } = this.model;
    for (let side = 0; side < 2; side++) {
      const g = side ? h.c.goz.R : h.c.goz.L;
      const close = bound(g.kapali);
      const k = close + (1 - close) * smooth((close - .74) / .20);
      // Motion perpendicular to the blink path remains independent. Looking
      // down, smiling or squinting can narrow the aperture without a blink.
      const upper = (g.ust - 9.3 * close) * (1 - k);
      const lower = (g.alt - 1.5 * close) * (1 - k);
      for (let a = 0; a < 4; a++) {
        const w = this.poseWeights[a];
        if (!w) continue;
        const age = ANAHTAR[a] + '/';
        this.add(age + 'rest' + side, w);
        this.add(age + 'mid' + side, w * (1 - Math.abs(2 * k - 1)));
        this.add(age + 'shut' + side, w * Math.max(0, 2 * k - 1));
        this.add(age + (upper < 0 ? 'wide' : 'narrow') + side,
          w * Math.min(1.28, upper < 0 ? -upper / 2.6 : upper / 3));
        this.add(age + 'cheek' + side, w * Math.max(-.52, Math.min(1.35, lower / 3)));
      }
      // BASIS stores negative X first. The actor's left is positive X.
      const center = eyes[1 - side], [X, Y, Z] = g.don;
      const start = skinCount + (1 - side) * eyeSize;
      const radius = Math.min(3.45, h.c.rp) * .001;
      for (let j = 0; j < eyeSize; j++) {
        const i = 3 * (start + j);
        let x = this.rest.n[i], y = this.rest.n[i + 1], z = this.rest.n[i + 2];
        const r = Math.hypot(this.rest.pos[i] - center[0], this.rest.pos[i+1] - center[1], this.rest.pos[i+2] - center[2]);
        if (j > 0 && j < slices * 12) {
          const rho = Math.hypot(x, y) * r;
          const moved = rho <= .00206 ? rho * radius / .00206 :
            radius + (rho - .00206) * (.00555 - radius) / .00349;
          const scale = rho > 0 ? moved / rho : 1;
          x *= scale; y *= scale;
          z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
        }
        for (let a = 0; a < 3; a++) {
          const d = X[a] * x + Y[a] * y + Z[a] * z;
          geometric[i+a] = n[i+a] = d;
          pos[i+a] = center[a] + r * d;
        }
        pos[i+2] -= .0007 * k;
      }
    }
  }

  /** Skin and eyes rotate around the original neck pivot. The torso takes up
   * a fraction of that motion, with the actor's independent shoulder motion. */
  private posture(h: Hal, touch?: Touch) {
    const { pos, n, geometric, skinCount, scale } = this.model;
    const [yaw, pitch, roll] = h.bas.map(x => rad * x);
    const [tx, ty, tz] = h.basYer;
    const ca = Math.cos(yaw), sa = Math.sin(yaw), cb = Math.cos(pitch), sb = Math.sin(pitch);
    const cc = Math.cos(roll), sc = Math.sin(roll);
    const body = h.c.huy.govde;
    const py = -.11 * scale, pz = -.02 * scale, breath = h.nefes;
    const a = ca * cc - sa * sb * sc, b = -ca * sc - sa * sb * cc, c = sa * cb;
    const d = cb * sc, e = cb * cc, f = sb;
    const g = -sa * cc - ca * sb * sc, q = sa * sc - ca * sb * cc, r = ca * cb;
    this.model.axes = new Float32Array([a,d,g, b,e,q, c,f,r]);
    this.model.blink = [h.c.goz.L.kapali,h.c.goz.R.kapali];
    this.model.time = h.c.huy.t;
    this.model.weather = h.weather ?? {wind:0,wet:0};
    for (let i = 0, j = 0; i < pos.length; i += 3, j++) {
      const eye = j >= skinCount, w = eye ? 1 : this.head[j];
      let x = pos[i], y = pos[i+1] - py, z = pos[i+2] - pz;
      if (touch && !eye) {
        const weight = smooth(1 - ((x - touch.x) ** 2 + (y + py - touch.y) ** 2 + (z + pz - touch.z) ** 2) / .0016);
        x += weight * touch.dx; y += weight * touch.dy; z += weight * touch.dz;
      }
      const shoulder = breath.omuz[x > 0 ? 0 : 1];
      const dx = (w * tx + (1 - w) * body.x) * .001;
      const dy = (w * ty + (1 - w) * (body.y + shoulder)) * .001;
      const dz = (w * tz + (1 - w) * (body.z + breath.gogus)) * .001;
      pos[i] = x + w * (a*x + b*y + c*z - x) + dx;
      pos[i+1] = py + y + w * (d*x + e*y + f*z - y) + dy;
      pos[i+2] = pz + z + w * (g*x + q*y + r*z - z) + dz;
      if (eye) {
        const u = n[i], v = n[i+1], t = n[i+2];
        geometric[i] = n[i] = a*u + b*v + c*t;
        geometric[i+1] = n[i+1] = d*u + e*v + f*t;
        geometric[i+2] = n[i+2] = g*u + q*v + r*t;
      }
    }
  }

  update(h: Hal, touch?: Touch) {
    const skin = this.skin, { pos, n, scale } = this.model;
    pos.set(this.rest.pos);
    for (let i = 0; i < KAS.length; i++) {
      for (let side = 0; side < 2; side++)
        this.add(KAS[i] + side, scale * activation(h.c.kas[2 * i + side]));
    }
    const { cene, ceneYan, basinc, yutkunma } = h.c.huy;
    for (const angle of [10, 20, 30])
      this.add('jaw' + angle, scale * bound(1 - Math.abs(cene - angle) / 10));
    this.add('ceneYan', scale * ceneYan / 4);
    this.add('basinc', scale * Math.min(1.15, basinc / .8));
    this.add('yutkunma', scale * yutkunma);
    this.eyes(h);
    this.mouth.place(h);
    this.posture(h, touch);
    normals(skin, this.triangles, this.skinNormals);
    // Preserve the fine-scale smoothing correction in the moving head frame.
    // Recompute the geometric normal so smiles and folds take the light.
    for (let i = 0; i < skin.length; i += 3) {
      const x = this.skinNormals[i] + this.rest.n[i] - this.rest.geometric[i];
      const y = this.skinNormals[i+1] + this.rest.n[i+1] - this.rest.geometric[i+1];
      const z = this.skinNormals[i+2] + this.rest.n[i+2] - this.rest.geometric[i+2];
      const s = 1 / (Math.sqrt(x*x + y*y + z*z) || 1);
      n[i] = x*s; n[i+1] = y*s; n[i+2] = z*s;
    }
    return this.model;
  }
}
