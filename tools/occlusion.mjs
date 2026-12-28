import { normals } from '../src/studio/model.ts';
import { shadowMap, visibility } from '../src/studio/shadow.ts';

// Fixed, deterministic directions on a Fibonacci sphere. Stored as one byte
// per control vertex. The browser only builds the single movable key shadow.
export function occlusion(pos, faces) {
  const total = new Float32Array(pos.length / 3), blocked = new Float32Array(total.length);
  const n = normals(pos, faces);
  const samples = 48;
  for (let j = 0; j < samples; j++) {
    const y = 1 - 2 * (j + .5) / samples, h = Math.sqrt(1 - y * y);
    const a = j * Math.PI * (3 - Math.sqrt(5)), x = h * Math.cos(a), z = h * Math.sin(a);
    const map = shadowMap(pos, x, y, z, faces, 512);
    for (let v = 0; v < total.length; v++) {
      const i = 3 * v, w = x * n[i] + y * n[i + 1] + z * n[i + 2];
      if (w <= 0) continue;
      total[v] += w;
      blocked[v] += w * (1 - visibility(map, i));
    }
  }
  return Uint8Array.from(total, (t, i) => Math.round(255 * (1 - blocked[i] / (t || 1))));
}
