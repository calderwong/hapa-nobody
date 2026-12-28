import { agirlik, icYas, karis, SAYI, SIRA } from '../yas/yas.ts';
import { BASIS } from '../identity/basis.ts';
import { addField, shapeField } from '../identity/shape.ts';
import type { Identity } from '../identity/recipe.ts';

export interface Mesh {
  rest: Float32Array;
  delta: Float32Array[];
  faces: Uint16Array;
  mask: Uint8Array;
  rims: number[][];
  ao: Uint8Array;
}

export function decodeMesh(buffer: ArrayBuffer): Mesh {
  const [n, m] = new Uint32Array(buffer, 0, 2);
  if (!n || n >= 65536 || m % 3 || buffer.byteLength !== 8 + 29 * n + 2 * m + 296)
    throw Error('Invalid preview mesh.');
  const channels = new Int16Array(buffer, 8, 12 * n);
  const poses = Array.from({ length: 4 }, () => new Float32Array(3 * n));
  for (let j = 0; j < 12; j++) {
    const pose = poses[Math.floor(j / 3)];
    let v = 0;
    for (let i = 0; i < n; i++) {
      v = ((v + channels[j * n + i]) << 16) >> 16;
      pose[i * 3 + j % 3] = v * .00001;
    }
  }
  const faces = new Uint16Array(buffer, 8 + 28 * n, m).slice();
  for (let i = 1; i < m; i++) faces[i] += faces[i - 1];
  if (faces.some(i => i >= n)) throw Error('Invalid preview face.');
  const end = new DataView(buffer,8+29*n+2*m);
  const rims = Array.from({length:4},(_,i)=>Array.from({length:37},(_,k)=>end.getUint16(2*(i*37+k),true)));
  if (rims.some(r=>r.some(v=>v>=n))) throw Error('Invalid lash roots.');
  return { rims, rest: poses[0], delta: poses.slice(1), faces, ao: new Uint8Array(buffer, 8 + 28 * n + 2 * m, n).slice(), mask: new Uint8Array(buffer, 8 + 24 * n, 4 * n).slice() };
}

export function pose(mesh: Mesh, person: Identity, age: number) {
  const weights = agirlik(icYas(age));
  const scale = karis(weights, SAYI.boy);
  const pos = mesh.rest.slice();
  for (let i = 0; i < SIRA.length; i++) {
    const w = weights[SIRA[i]];
    if (w) addField(pos, mesh.delta[i], w);
  }
  addField(pos, shapeField(mesh.rest, person.shape, person.traits), scale);
  const eyes = [0, 1].map(i => new Float32Array(3).map((_, axis) =>
    weights.reduce((v, w, j) => v + w * BASIS[j][i][axis], 0) * .001));
  return { pos, eyes, scale };
}

/** Area-weighted smooth surface normals, in the original right-handed frame. */
export function normals(pos: Float32Array, faces: Uint16Array, out: Float32Array = new Float32Array(pos.length)): Float32Array {
  out.fill(0);
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i] * 3, b = faces[i + 1] * 3, c = faces[i + 2] * 3;
    const u = pos[b] - pos[a], v = pos[b + 1] - pos[a + 1], w = pos[b + 2] - pos[a + 2];
    const x = pos[c] - pos[a], y = pos[c + 1] - pos[a + 1], z = pos[c + 2] - pos[a + 2];
    const nx = v * z - w * y, ny = w * x - u * z, nz = u * y - v * x;
    out[a] += nx; out[b] += nx; out[c] += nx;
    out[a + 1] += ny; out[b + 1] += ny; out[c + 1] += ny;
    out[a + 2] += nz; out[b + 2] += nz; out[c + 2] += nz;
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = 1 / (Math.sqrt(out[i] ** 2 + out[i + 1] ** 2 + out[i + 2] ** 2) || 1);
    out[i] *= l; out[i + 1] *= l; out[i + 2] *= l;
  }
  return out;
}

export function toOBJ(mesh: Mesh, person: Identity, age: number): string {
  const { pos } = pose(mesh, person, age);
  const lines = ['# Hapa Nobody | neutral reference surface | metres | Y up, Z forward',
    '# Adapted from Nobody, copyright 2026 Ediz Ege Mercan (MIT)', 'o NeutralSurface'];
  for (let i = 0; i < pos.length; i += 3)
    lines.push('v ' + pos[i].toFixed(6) + ' ' + pos[i + 1].toFixed(6) + ' ' + pos[i + 2].toFixed(6));
  for (let i = 0; i < mesh.faces.length; i += 3)
    lines.push('f ' + (mesh.faces[i] + 1) + ' ' + (mesh.faces[i + 1] + 1) + ' ' + (mesh.faces[i + 2] + 1));
  return lines.join('\n') + '\n';
}
