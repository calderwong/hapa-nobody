import type { View } from '../identity/recipe.ts';
import { type Surface, bound, eyeSize } from './surface.ts';
import { hairPass } from './fibers.ts';
import { shadowMap, visibility } from './shadow.ts';

const rad = Math.PI / 180;
export function camera(view: View, width: number, height: number) {
  const a = rad * view.yaw, b = rad * view.pitch;
  const cy = Math.cos(a), sy = Math.sin(a), cp = Math.cos(b), sp = Math.sin(b);
  const framing = .319, distance = view.lens * framing / 36, scale = height * view.zoom / (100 * framing);
  const rotate = (v: Float32Array, position: boolean) => {
    const out = new Float32Array(v.length);
    for (let i = 0; i < v.length; i += 3) {
      const x = v[i], y = v[i + 1] - (position ? .004 : 0), z = v[i + 2] - (position ? .016 : 0);
      const f = cy * z - sy * x;
      out[i] = cy * x + sy * z;
      out[i + 1] = cp * y + sp * f;
      out[i + 2] = cp * f - sp * y;
    }
    return out;
  };
  const project = (pos: Float32Array) => {
    const out = new Float32Array(pos.length);
    for (let i = 0; i < pos.length; i += 3) {
      const z = pos[i + 2];
      const s = scale * (distance ? distance / (distance - z) : 1);
      out[i] = pos[i] * s + width / 2 - .5;
      out[i + 1] = -pos[i + 1] * s + height / 2 - .5;
      // Projected depth is linear in barycentric coordinates on the screen.
      out[i + 2] = z * s / scale;
    }
    return out;
  };
  return { rotate, project };
}

function illuminate(model: Surface, view: View, p: Float32Array, n: Float32Array, draft: boolean) {
  const color = new Float32Array(n.length);
  const oral = model.skinCount + 2 * eyeSize;
  const live = model.pos.length > 3 * oral;
  const az = rad * view.light, el = rad * view.elevation;
  const lx = Math.cos(el) * Math.sin(az), ly = Math.sin(el), lz = Math.cos(el) * Math.cos(az);
  const inv = 1 / Math.max(1e-8, Math.sqrt(lx * lx + ly * ly + (1 + lz) ** 2));
  const fill = view.fill * .01, f = view.finish;
  const map = f === 'depth' || f === 'normals' || draft ? null : shadowMap(p, lx, ly, lz, model.faces, 512);
  for (let i = 0, v = 0; i < n.length; i += 3, v++) {
    const x = n[i], y = n[i + 1], z = n[i + 2];
    if (f === 'normals') {
      color[i] = 127.5 * (x + 1); color[i + 1] = 127.5 * (y + 1); color[i + 2] = 127.5 * (z + 1);
      continue;
    }
    if (f === 'depth') {
      color[i] = color[i + 1] = color[i + 2] = 255 * bound((p[i + 2] + .113) / .244);
      continue;
    }
    const eye = v >= model.skinCount && v < oral;
    const d = lx * x + ly * y + lz * z;
    const exposed = map ? visibility(map, i) : 1;
    const ao = model.ao[v];
    const key = Math.pow(bound((d + .15) / 1.15), .67) * (.19 + .81 * exposed);
    const bounce = .89 * Math.sqrt(fill) * (.69 + .22 * y - .13 * x * Math.sin(az));
    const rim = bound(1 - Math.abs(z)) ** 3 * (.55 + .45 * bound(-x * Math.sin(az) + y));
    const spec = bound((d + z) * inv);
    const cornea = eye && live && z > .65 ?
      188 * bound(1 - 38 * ((x + .19) ** 2 + (y - .13) ** 2)) ** 2 +
       72 * bound(1 - 52 * ((x - .225) ** 2 + (y - .09) ** 2)) ** 2 : 0;
    const glint = cornea + exposed * (eye ? 230 * spec ** 550 : 20 * spec ** 31 + 7 * spec ** 9);
    const occlusion = (.19 + .81 * ao) * (.55 + .45 * ao);
    for (let k = 0; k < 3; k++) {
      const base = f === 'portrait' ? model.color[i + k] : f === 'wire' ? 29 + k * 17 : 210 - k * 15;
      if (v >= oral && f === 'portrait') {
        // The surrounding mouth blocks direct studio light. Keep a warm,
        // soft reflection from the front instead of a mirror-like wet glint.
        color[i + k] = base * (.16 + ao * (.59 + .30 * Math.max(0,z))) + glint * .23;
        continue;
      }
      const sky = (.06 + bounce * (.88 + k * .13)) * occlusion;
      const warm = key * (.81 - .043 * k) * (.46 + .54 * ao);
      color[i + k] = base * (sky + warm) + (rim * (56 + 18 * k) * ao + glint * (.98 - k * .035));
    }
  }
  return color;
}

export interface Picture {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

/** A deterministic CPU rasterizer for the lightweight editor and CLI. The
 * simulation, texture bakers and storage layer are not on this import path. */
export function render(model: Surface, view: View, width: number, draft = false): Picture {
  if (!Number.isInteger(width) || width < 32 || width > 2048) throw Error('Invalid render width.');
  const height = Math.round(width * 1.25), size = width * height;
  const frame = camera(view, width, height);
  const pos = frame.rotate(model.pos, true), normals = frame.rotate(view.finish === 'normals' ? model.geometric : model.n, false);
  const p = frame.project(pos), color = illuminate(model, view, pos, normals, draft);
  const t = model.faces;
  const data = new Uint8ClampedArray(size * 4);
  const depths = new Float32Array(size).fill(-1);
  const texture = view.finish === 'portrait';
  const wire = view.finish === 'wire';
  for (let i = 0; i < t.length; i += 3) {
    const a = 3 * t[i], b = 3 * t[i + 1], c = 3 * t[i + 2];
    const x = p[a], y = p[a + 1], z = p[a + 2];
    const dx = p[b] - x, dy = p[b + 1] - y, dz = p[b + 2] - z;
    const ex = p[c] - x, ey = p[c + 1] - y, ez = p[c + 2] - z;
    const area = dy * ex - dx * ey;
    if (area <= .00001) continue;
    const l = Math.max(0, Math.ceil(Math.min(x, x + dx, x + ex)));
    const r = Math.min(width - 1, Math.floor(Math.max(x, x + dx, x + ex)));
    const top = Math.max(0, Math.ceil(Math.min(y, y + dy, y + ey)));
    const bottom = Math.min(height - 1, Math.floor(Math.max(y, y + dy, y + ey)));
    if (l > r || top > bottom) continue;
    const inv = 1 / area;
    const d1 = wire ? 1 / Math.sqrt(ex * ex + ey * ey) : 0;
    const d2 = wire ? 1 / Math.sqrt(dx * dx + dy * dy) : 0;
    const d3 = wire ? 1 / Math.sqrt((dx - ex) ** 2 + (dy - ey) ** 2) : 0;
    for (let row = top; row <= bottom; row++) {
      let u = (row - y) * ex - (l - x) * ey, v = dy * (l - x) - (row - y) * dx;
      for (let j = row * width + l, last = row * width + r; j <= last; j++, u -= ey, v += dy) {
        if (u < 0 || v < 0 || u + v > area) continue;
        const depth = z + (dz * u + ez * v) * inv;
        if (depth <= depths[j]) continue;
        depths[j] = depth;
        const f = u * inv, g = v * inv, h = 1 - f - g;
        const edge = wire ? bound(.83 - Math.min(u * d1, v * d2, (area - u - v) * d3)) : 0;
        const collar = texture ? h * model.collar[t[i]] + f * model.collar[t[i + 1]] + g * model.collar[t[i + 2]] : -1;
        for (let k = 0; k < 3; k++) {
          const value = h * color[a + k] + f * color[b + k] + g * color[c + k];
          if (collar > 0) {
            const up = h * normals[a + 1] + f * normals[b + 1] + g * normals[c + 1];
            const trim = collar < .0012 ? 1.45 : collar < .004 ? .75 : collar < .005 ? 1.12 : 1;
            data[4 * j + k] = trim * (22 + k * 5 + 20 * up + value * .10);
          } else data[4 * j + k] = value + edge * (135 - k * 4);
        }
        data[4 * j + 3] = 255;
      }
    }
  }
  const paper = view.background === 'paper', clear = view.background === 'clear';
  for (let y = 0, j = 0; y < height; y++) {
    const dy = y / height - .4;
    for (let x = 0; x < width; x++, j++) {
      const k = 4 * j;
      if (data[k + 3] === 0) {
        if (clear) continue;
        const dx = x / width - .5;
        const glow = bound(1 - 1.94 * (dx * dx + dy * dy));
        const v = paper ? 209 + 31 * glow : 19 + 28 * glow;
        data[k] = paper ? v + 6 : v;
        data[k + 1] = paper ? v + 2 : v + 7 + 4 * glow;
        data[k + 2] = paper ? v - 9 : v + 17 + 8 * glow;
        data[k + 3] = 255;
      } else if (texture && !draft) {
        // Very fine deterministic surface grain. No per-frame random state.
        let s = Math.imul(j ^ model.seed, 0x45d9f3b);
        s = Math.imul(s ^ (s >>> 16), 0x45d9f3b);
        const grain = ((s >>> 24) / 255 - .5) * (3 + model.age * .043);
        data[k] += grain; data[k + 1] += grain; data[k + 2] += grain;
      }
    }
  }
  const image = { width, height, data };
  // Leave existing recorded neutral exports byte-stable until grooming is
  // enabled. All animated portraits have the inexpensive moving strand pass.
  if (texture && (model.groomed || model.pos.length > 3*(model.skinCount + 2*eyeSize)))
    hairPass(image, p, normals, depths, model.getFibers(), view, model.scale, model.collar, draft,
      frame.rotate(model.axes,false),model.blink,model.time,model.weather);
  return image;
}
