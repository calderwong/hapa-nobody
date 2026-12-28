/** The large subdivision tables and age construction stay on the build side.
 * Reuse the existing raycast mesh, including its ear, lid and mouth topology. */
import { occlusion } from './occlusion.mjs';
import { kafaKur, yasAlan } from '../src/kafes/kafa.ts';
import { ADAM } from '../src/sozlesme/kisi.ts';
import { BOLGELER } from '../src/sozlesme/kafa.ts';
import { decodeMesh } from '../src/studio/model.ts';

export function packMesh() {
  const k = kafaKur(ADAM);
  const { kose: map, ucgen: faces } = k.vekil;
  const delta = yasAlan();
  const n = map.length, m = faces.length;
  if (n >= 65536 || faces.some(i => i >= n)) throw Error('Unexpected preview topology');
  // Keep the original four eyelid rim curves on the low resolution topology.
  const inverse = new Map(Array.from(map,(v,i)=>[k.asil[v],i]));
  const rims = ['ust_on_L','alt_on_L','ust_on_R','alt_on_R'].map(name=>
    Array.from(k.egri['kapak_'+name],v=>inverse.get(k.asil[v])).filter(v=>v!==undefined));
  if (rims.some(r=>r.length!==37)) throw Error('Unexpected eyelid edge');
  const buffer = new ArrayBuffer(8 + 29 * n + 2 * m + 296);
  const end = new DataView(buffer,8 + 29*n + 2*m);
  rims.flat().forEach((v,i)=>end.setUint16(2*i,v,true));
  new Uint32Array(buffer, 0, 2).set([n, m]);
  // Quantize to 0.01 mm. Delta-code each component for the inlined gzip asset.
  const values = new Int16Array(buffer, 8, 12 * n);
  const mask = new Uint8ClampedArray(buffer, 8 + 24 * n, 4 * n);
  for (let channel = 0; channel < 12; channel++) {
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const j = 3 * map[i] + channel % 3;
      const x = channel < 3 ? k.konum[j] : delta[j + (Math.floor(channel / 3) - 1) * k.konum.length];
      const value = Math.round(x * 1e5);
      if (!Number.isFinite(value) || Math.abs(value) > 32767) throw Error('Preview position out of bounds');
      values[channel * n + i] = value - prev;
      prev = value;
    }
  }
  const hair = k.maske;
  for (let i = 0; i < n; i++) {
    const v = map[i];
    const region = BOLGELER[k.bolge[v]];
    mask[4 * i] = region === 'dudak' ? 255 : region === 'kapakici' ? 110 : 0;
    mask[4 * i + 1] = 255 * Math.max(hair.kas_L[v], hair.kas_R[v]);
    mask[4 * i + 2] = region === 'agizici' || region === 'burunici' ? 255 : 0;
    mask[4 * i + 3] = 255 * Math.max(hair.sac[v], hair.favori[v], hair.biyik[v] * .55,
      hair.cenesakal[v] * .55, hair.yanaksakal[v] * .55, hair.boyunsakal[v] * .55);
  }
  const indices = new Uint16Array(buffer, 8 + 28 * n, m);
  for (let i = 0; i < m; i++) indices[i] = faces[i] - (faces[i - 1] ?? 0);
  const ao = new Uint8Array(buffer, 8 + 28 * n + 2 * m, n);
  const pos = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) pos.set(k.konum.subarray(map[i] * 3, map[i] * 3 + 3), i * 3);
  ao.set(occlusion(pos, faces));
  return buffer;
}

export function buildMesh() {
  return decodeMesh(packMesh());
}
